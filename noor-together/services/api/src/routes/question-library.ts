import type { LibraryQuestion, QuestionCategory, QuestionPack } from '@noor-together/types';
import { pageSchema, recommendationFeedbackSchema, recommendationSettingsSchema } from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { all, first, run, uid } from '../lib/db';
import { notFound, readBody, validate } from '../lib/http';
import { defaultRecommendationSettings, ensureRecommendationRow, feedbackFor, pickRecommended, sensitivityAllowed, scoreQuestion, type RecommendationContext, type RecommendationSettings, type ScorableQuestion } from '../lib/recommend';
import { register } from '../lib/router';

interface QuestionRow {
  id: string; category_key: string; text: string; subcategory: string; emotional_depth: number; estimated_seconds: number;
  stages: string; sensitivity: string; illustration: string | null; follow_up: string | null; premium: number;
  status: string; review_status: string; version: number; created_at: number;
  activity_type: string; interaction_type: string; choice_options: string | null; modes: string; completion_rules: string | null; curated: number;
}

const toLibrary = (r: QuestionRow, flags: { saved?: boolean; favorite?: boolean; answered?: boolean } = {}): LibraryQuestion => ({
  id: r.id, text: r.text, category: r.category_key, status: r.status as LibraryQuestion['status'], subcategory: r.subcategory,
  emotionalDepth: r.emotional_depth, estimatedSeconds: r.estimated_seconds, stages: JSON.parse(r.stages || '[]'),
  sensitivity: r.sensitivity as LibraryQuestion['sensitivity'], illustration: r.illustration, followUp: r.follow_up,
  premium: Boolean(r.premium), version: r.version, reviewStatus: r.review_status as LibraryQuestion['reviewStatus'],
  activityType: r.activity_type as LibraryQuestion['activityType'], interactionType: r.interaction_type as LibraryQuestion['interactionType'],
  choiceOptions: r.choice_options ? JSON.parse(r.choice_options) as string[] : null,
  modes: JSON.parse(r.modes || '["meaningful"]') as LibraryQuestion['modes'],
  completionRules: r.completion_rules ? JSON.parse(r.completion_rules) : null,
  curated: Boolean(r.curated), ...flags,
});

async function flagsFor(env: Env, userId: string, coupleId: string, _ids: string[] = []) {
  // Fetch the user's shelves once instead of binding hundreds of ids (D1 caps bound parameters).
  const [saved, favorite, answered] = await Promise.all([
    all<{ question_id: string }>(env, 'SELECT question_id FROM saved_questions WHERE user_id=?', userId),
    all<{ question_id: string }>(env, 'SELECT question_id FROM question_favorites WHERE user_id=?', userId),
    all<{ question_id: string }>(env,
      `SELECT DISTINCT d.question_id FROM daily_questions d JOIN question_answers a ON a.daily_question_id=d.id
       WHERE d.couple_id=? AND a.withdrawn_at IS NULL`, coupleId),
  ]);
  return { saved: new Set(saved.map((r) => r.question_id)), favorite: new Set(favorite.map((r) => r.question_id)), answered: new Set(answered.map((r) => r.question_id)) };
}

async function recommendationContext(env: Env, coupleId: string): Promise<RecommendationContext> {
  const [completed, saved, skipped, recent] = await Promise.all([
    all<{ category_key: string; n: number }>(env, `SELECT q.category_key, COUNT(*) AS n FROM daily_questions d JOIN question_answers a ON a.daily_question_id=d.id JOIN questions q ON q.id=d.question_id WHERE d.couple_id=? AND a.withdrawn_at IS NULL GROUP BY q.category_key`, coupleId),
    all<{ category_key: string; n: number }>(env, `SELECT q.category_key, COUNT(*) AS n FROM saved_questions s JOIN questions q ON q.id=s.question_id WHERE s.user_id IN (SELECT user_id FROM couple_members WHERE couple_id=? AND status='active') GROUP BY q.category_key`, coupleId),
    all<{ category_key: string; n: number }>(env, `SELECT q.category_key, COUNT(*) AS n FROM couple_seen_questions s JOIN questions q ON q.id=s.question_id WHERE s.couple_id=? AND s.reason='skipped' GROUP BY q.category_key`, coupleId),
    all<{ category_key: string; activity_type: string | null }>(env, `SELECT q.category_key, q.activity_type FROM daily_questions d JOIN questions q ON q.id=d.question_id WHERE d.couple_id=? ORDER BY d.created_at DESC LIMIT 10`, coupleId),
  ]);
  return {
    completedCategories: Object.fromEntries(completed.map((r) => [r.category_key, r.n])),
    savedCategories: Object.fromEntries(saved.map((r) => [r.category_key, r.n])),
    skippedCategories: Object.fromEntries(skipped.map((r) => [r.category_key, r.n])),
    recentCategories: recent.map((r) => r.category_key),
    recentTypes: recent.map((r) => r.activity_type).filter((x): x is string => Boolean(x)),
  };
}

async function publishedQuestions(env: Env, settings: RecommendationSettings): Promise<QuestionRow[]> {
  const rows = await all<QuestionRow>(env,
    `SELECT id,category_key,text,subcategory,emotional_depth,estimated_seconds,stages,sensitivity,illustration,follow_up,premium,status,review_status,version,created_at,activity_type,interaction_type,choice_options,modes,completion_rules,curated
     FROM questions WHERE status='published' AND review_status='approved' AND language='en' ORDER BY rowid`);
  return rows.filter((r) => sensitivityAllowed(r.sensitivity, settings.sensitivityPreference));
}

export function questionLibraryRoutes(app: Hono<AppEnv>) {
  register(app, { method: 'get', path: '/questions/categories', summary: 'Question categories with published counts', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<{ key: string; name: string | null; description: string | null; icon: string | null; illustration: string | null; accent: string | null; position: number; count: number }>(c.env,
      `SELECT c.key,c.name,c.description,c.icon,c.illustration,c.accent,c.position,
         (SELECT COUNT(*) FROM questions q WHERE q.category_key=c.key AND q.status='published' AND q.review_status='approved' AND q.language='en') AS count
       FROM question_categories c WHERE c.status='published' ORDER BY c.position`);
    return c.json({
      items: rows.map((r): QuestionCategory => ({
        key: r.key, name: r.name ?? r.key, description: r.description ?? '', icon: r.icon ?? 'chatbubble-outline',
        illustration: r.illustration ?? 'cat-love', accent: r.accent ?? '#D45D8C', position: r.position, count: r.count,
      })),
    });
  });

  register(app, { method: 'get', path: '/questions/library/discovery', summary: 'Recommendations, packs, categories and personal shelves', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const settings = await ensureRecommendationRow(c.env, coupleId);
    const ctx = await recommendationContext(c.env, coupleId);
    const feedback = await feedbackFor(c.env, coupleId);
    const published = await publishedQuestions(c.env, settings);
    const seenRows = await all<{ question_id: string }>(c.env, 'SELECT question_id FROM couple_seen_questions WHERE couple_id=?', coupleId);
    const seen = new Set(seenRows.map((r) => r.question_id));
    const seed = Math.floor(Date.now() / 86_400_000);
    const scored = (q: QuestionRow) => scoreQuestion({ ...q, category: q.category_key, stages: JSON.parse(q.stages || '[]'), modes: JSON.parse(q.modes || '[]') }, settings, ctx, seen, seed, feedback);
    const ranked = published
      .map((q) => ({ q, score: scored(q) }))
      .sort((a, b) => b.score - a.score)
      .map((x) => x.q);
    const recommended = ranked.slice(0, 12);
    const recentlyAdded = [...published].sort((a, b) => b.created_at - a.created_at || a.id.localeCompare(b.id)).slice(0, 12);
    // Popular uses only aggregate counts of completed shared reveals — never answer bodies.
    const popularRows = await all<QuestionRow & { uses: number }>(c.env,
      `SELECT q.id,q.category_key,q.text,q.subcategory,q.emotional_depth,q.estimated_seconds,q.stages,q.sensitivity,q.illustration,q.follow_up,q.premium,q.status,q.review_status,q.version,q.created_at,q.activity_type,q.interaction_type,q.choice_options,q.modes,q.completion_rules,q.curated,
         COUNT(*) AS uses
       FROM daily_questions d JOIN questions q ON q.id=d.question_id
       WHERE d.revealed_at IS NOT NULL AND q.status='published' AND q.review_status='approved'
       GROUP BY q.id ORDER BY uses DESC, q.rowid ASC LIMIT 12`);
    const popular = popularRows.filter((r) => sensitivityAllowed(r.sensitivity, settings.sensitivityPreference));
    const savedRows = await all<QuestionRow>(c.env,
      `SELECT q.id,q.category_key,q.text,q.subcategory,q.emotional_depth,q.estimated_seconds,q.stages,q.sensitivity,q.illustration,q.follow_up,q.premium,q.status,q.review_status,q.version,q.created_at,q.activity_type,q.interaction_type,q.choice_options,q.modes,q.completion_rules,q.curated
       FROM saved_questions s JOIN questions q ON q.id=s.question_id WHERE s.user_id=? AND q.status='published' ORDER BY s.created_at DESC LIMIT 12`, userId);
    const answeredRows = await all<QuestionRow>(c.env,
      `SELECT q.id,q.category_key,q.text,q.subcategory,q.emotional_depth,q.estimated_seconds,q.stages,q.sensitivity,q.illustration,q.follow_up,q.premium,q.status,q.review_status,q.version,q.created_at,q.activity_type,q.interaction_type,q.choice_options,q.modes,q.completion_rules,q.curated
       FROM daily_questions d JOIN question_answers a ON a.daily_question_id=d.id JOIN questions q ON q.id=d.question_id
       WHERE d.couple_id=? AND a.withdrawn_at IS NULL GROUP BY q.id ORDER BY MAX(d.revealed_at) DESC LIMIT 12`, coupleId);
    const cats = await all<{ key: string; name: string | null; description: string | null; icon: string | null; illustration: string | null; accent: string | null; position: number; count: number }>(c.env,
      `SELECT c.key,c.name,c.description,c.icon,c.illustration,c.accent,c.position,
         (SELECT COUNT(*) FROM questions q WHERE q.category_key=c.key AND q.status='published' AND q.review_status='approved' AND q.language='en') AS count
       FROM question_categories c WHERE c.status='published' ORDER BY c.position`);
    const packs = await packList(c.env, coupleId);
    const allIds = [...new Set([...recommended, ...recentlyAdded, ...popular, ...savedRows, ...answeredRows].map((r) => r.id))];
    const flags = await flagsFor(c.env, userId, coupleId, allIds);
    const mark = (rows: QuestionRow[]) => rows.map((r) => toLibrary(r, { saved: flags.saved.has(r.id), favorite: flags.favorite.has(r.id), answered: flags.answered.has(r.id) }));
    return c.json({
      categories: cats.map((r): QuestionCategory => ({ key: r.key, name: r.name ?? r.key, description: r.description ?? '', icon: r.icon ?? 'chatbubble-outline', illustration: r.illustration ?? 'cat-love', accent: r.accent ?? '#D45D8C', position: r.position, count: r.count })),
      packs,
      recommended: mark(recommended),
      recentlyAdded: mark(recentlyAdded),
      popular: mark(popular),
      saved: mark(savedRows),
      answered: mark(answeredRows),
      totalPublished: published.length,
    });
  });

  register(app, { method: 'get', path: '/questions/library', summary: 'Browse, search and filter the question library', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const query = validate(z.object({
      category: z.string().max(40).optional(), search: z.string().trim().max(80).optional(),
      filter: z.enum(['all', 'recommended', 'recent', 'popular', 'saved', 'favorites', 'answered', 'extra']).default('all'),
      limit: z.coerce.number().int().min(1).max(50).default(24), cursor: z.coerce.number().int().min(0).default(0),
    }), c.req.query());
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const settings = await ensureRecommendationRow(c.env, coupleId);
    const ctx = await recommendationContext(c.env, coupleId);
    const feedback = await feedbackFor(c.env, coupleId);
    const seenRows = await all<{ question_id: string }>(c.env, 'SELECT question_id FROM couple_seen_questions WHERE couple_id=?', coupleId);
    const seen = new Set(seenRows.map((r) => r.question_id));
    let rows = await publishedQuestions(c.env, settings);
    if (query.category) rows = rows.filter((r) => r.category_key === query.category);
    if (query.search) {
      const term = query.search.toLowerCase();
      rows = rows.filter((r) => r.text.toLowerCase().includes(term) || r.subcategory.toLowerCase().includes(term) || r.category_key.includes(term));
    }
    const flags = await flagsFor(c.env, userId, coupleId, rows.map((r) => r.id));
    const extraUsed = await all<{ question_id: string }>(c.env, 'SELECT DISTINCT question_id FROM question_assignments WHERE couple_id=?', coupleId);
    const extraSet = new Set(extraUsed.map((r) => r.question_id));
    if (query.filter === 'saved') rows = rows.filter((r) => flags.saved.has(r.id));
    if (query.filter === 'favorites') rows = rows.filter((r) => flags.favorite.has(r.id));
    if (query.filter === 'answered') rows = rows.filter((r) => flags.answered.has(r.id));
    if (query.filter === 'extra') rows = rows.filter((r) => extraSet.has(r.id));
    if (query.filter === 'recent') rows = [...rows].sort((a, b) => b.created_at - a.created_at);
    if (query.filter === 'recommended') {
      const seed = Math.floor(Date.now() / 86_400_000);
      const scored = (q: QuestionRow) => scoreQuestion({ ...q, category: q.category_key, stages: JSON.parse(q.stages || '[]'), modes: JSON.parse(q.modes || '[]') }, settings, ctx, seen, seed, feedback);
      rows = [...rows].sort((a, b) => scored(b) - scored(a));
    }
    if (query.filter === 'popular') {
      const counts = await all<{ question_id: string; n: number }>(c.env, 'SELECT question_id, COUNT(*) AS n FROM daily_questions WHERE revealed_at IS NOT NULL GROUP BY question_id');
      const map = new Map(counts.map((r) => [r.question_id, r.n]));
      rows = [...rows].sort((a, b) => (map.get(b.id) ?? 0) - (map.get(a.id) ?? 0));
    }
    const page = rows.slice(query.cursor, query.cursor + query.limit);
    return c.json({
      items: page.map((r) => toLibrary(r, { saved: flags.saved.has(r.id), favorite: flags.favorite.has(r.id), answered: flags.answered.has(r.id) })),
      nextCursor: query.cursor + query.limit < rows.length ? String(query.cursor + query.limit) : null,
      total: rows.length,
    });
  });

  register(app, { method: 'get', path: '/questions/packs', summary: 'Conversation packs', auth: 'couple' }, requireUser, requireCouple(), async (c) =>
    c.json({ items: await packList(c.env, c.get('coupleId')) }));

  register(app, { method: 'get', path: '/questions/packs/:key', summary: 'One conversation pack with its questions', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const key = c.req.param('key')!;
    const pack = await first<{ key: string; title: string; description: string; cover_key: string | null; category_key: string | null; premium: boolean | number }>(c.env,
      "SELECT key,title,description,cover_key,category_key,premium FROM question_packs WHERE key=? AND status='published' AND review_status='approved'", key);
    if (!pack) throw notFound();
    const rows = await all<QuestionRow>(c.env,
      `SELECT q.id,q.category_key,q.text,q.subcategory,q.emotional_depth,q.estimated_seconds,q.stages,q.sensitivity,q.illustration,q.follow_up,q.premium,q.status,q.review_status,q.version,q.created_at,q.activity_type,q.interaction_type,q.choice_options,q.modes,q.completion_rules,q.curated
       FROM question_pack_items i JOIN questions q ON q.id=i.question_id WHERE i.pack_key=? AND q.status='published' AND q.review_status='approved' ORDER BY i.position`, key);
    const flags = await flagsFor(c.env, c.get('userId'), c.get('coupleId'), rows.map((r) => r.id));
    const items = rows.map((r) => toLibrary(r, { saved: flags.saved.has(r.id), favorite: flags.favorite.has(r.id), answered: flags.answered.has(r.id) }));
    return c.json<QuestionPack>({
      key: pack.key, title: pack.title, description: pack.description, coverKey: pack.cover_key, categoryKey: pack.category_key,
      premium: Boolean(pack.premium), questionCount: items.length, completedCount: items.filter((q) => q.answered).length, questions: items,
    });
  });

  register(app, { method: 'post', path: '/questions/packs/:key/start', summary: 'Start the next unanswered question in a pack', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const key = c.req.param('key')!;
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const pack = await first<{ key: string }>(c.env, "SELECT key FROM question_packs WHERE key=? AND status='published' AND review_status='approved'", key);
    if (!pack) throw notFound();
    const questions = await all<{ id: string }>(c.env,
      `SELECT q.id FROM question_pack_items i JOIN questions q ON q.id=i.question_id WHERE i.pack_key=? AND q.status='published' AND q.review_status='approved' ORDER BY i.position`, key);
    if (!questions.length) throw notFound();
    for (const q of questions) {
      const existing = await first<{ id: string; answered: number }>(c.env,
        `SELECT a.id, EXISTS (SELECT 1 FROM question_assignment_answers x WHERE x.assignment_id=a.id AND x.user_id=?) AS answered
         FROM question_assignments a WHERE a.couple_id=? AND a.question_id=? ORDER BY a.created_at DESC LIMIT 1`, userId, coupleId, q.id);
      if (existing?.answered) continue;
      let id = existing?.id;
      if (!id) {
        id = uid();
        await run(c.env, "INSERT INTO question_assignments (id,couple_id,question_id,kind,pack_key,assigned_by,created_at) VALUES (?,?,?,'pack',?,?,?)", id, coupleId, q.id, key, userId, Date.now());
      }
      await publish(c.env, coupleId, 'activity.created', userId, { packKey: key });
      return c.json({ assignmentId: id, packKey: key, questionId: q.id }, 201);
    }
    return c.json({ assignmentId: null, packKey: key, questionId: null, completed: true });
  });

  register(app, { method: 'get', path: '/questions/recommendations/settings', summary: 'Couple question recommendation preferences', auth: 'couple' }, requireUser, requireCouple(), async (c) =>
    c.json({ settings: await ensureRecommendationRow(c.env, c.get('coupleId')) }));

  register(app, { method: 'put', path: '/questions/recommendations/settings', summary: 'Update recommendation preferences', auth: 'couple', body: recommendationSettingsSchema }, requireUser, requireCouple(), async (c) => {
    const patch = await readBody(c, recommendationSettingsSchema);
    const current = await ensureRecommendationRow(c.env, c.get('coupleId'));
    const next: RecommendationSettings = { ...defaultRecommendationSettings, ...current, ...patch };
    await run(c.env,
      `INSERT INTO couple_recommendation_settings (couple_id,settings,updated_by,updated_at) VALUES (?,?,?,?)
       ON CONFLICT (couple_id) DO UPDATE SET settings=excluded.settings, updated_by=excluded.updated_by, updated_at=excluded.updated_at`,
      c.get('coupleId'), JSON.stringify(next), c.get('userId'), Date.now());
    await publish(c.env, c.get('coupleId'), 'preference.updated', c.get('userId'), { scope: 'recommendations' });
    return c.json({ settings: next });
  });

  register(app, { method: 'post', path: '/questions/recommendations/reset', summary: 'Reset recommendations to defaults', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const current = await ensureRecommendationRow(c.env, c.get('coupleId'));
    const next = { ...defaultRecommendationSettings, coupleTimeZone: current.coupleTimeZone ?? null };
    await run(c.env, 'UPDATE couple_recommendation_settings SET settings=?, updated_by=?, updated_at=? WHERE couple_id=?', JSON.stringify(next), c.get('userId'), Date.now(), c.get('coupleId'));
    await run(c.env, 'DELETE FROM recommendation_feedback WHERE couple_id=?', c.get('coupleId'));
    await publish(c.env, c.get('coupleId'), 'preference.updated', c.get('userId'), { scope: 'recommendations' });
    return c.json({ settings: next });
  });
  register(app, { method: 'get', path: '/questions/modes', summary: 'Daily connection modes and current couple mode', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const settings = await ensureRecommendationRow(c.env, c.get('coupleId'));
    const items = [
      { key: 'quick', title: 'Quick Connection', description: 'About 30–60 seconds for busy days.', durationMinutes: '0–1 min', icon: 'flash-outline' },
      { key: 'meaningful', title: 'Meaningful Moment', description: 'Three to five thoughtful minutes with an optional follow-up.', durationMinutes: '3–5 min', icon: 'heart-outline' },
      { key: 'deep', title: 'Deep Conversation', description: 'Ten to twenty slower minutes for a real conversation.', durationMinutes: '10–20 min', icon: 'moon-outline' },
      { key: 'playful', title: 'Playful Connection', description: 'Lighthearted questions and creative prompts.', durationMinutes: '2–5 min', icon: 'happy-outline' },
      { key: 'long_distance', title: 'Long-Distance Connection', description: 'Ideas made for spouses who are apart.', durationMinutes: '3–10 min', icon: 'airplane-outline' },
      { key: 'faith', title: 'Faith & Shared Values', description: 'Respectful reflections on gratitude, kindness and family life.', durationMinutes: '3–10 min', icon: 'leaf-outline' },
    ];
    return c.json({ items, current: settings.dailyMode ?? 'meaningful', revealStyle: settings.revealStyle ?? 'envelopes' });
  });

  register(app, { method: 'get', path: '/questions/follow-up-prompts', summary: 'Curated optional follow-up prompts', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const items = await all(c.env, 'SELECT key,category,text FROM follow_up_prompts WHERE active=1 ORDER BY position');
    return c.json({ items });
  });

  register(app, { method: 'post', path: '/questions/recommendations/feedback', summary: 'Tell the recommendation engine more or less like this', auth: 'couple', body: recommendationFeedbackSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, recommendationFeedbackSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    if (input.signal === 'hide') {
      const existing = await ensureRecommendationRow(c.env, coupleId);
      if (input.targetType === 'category' && !existing.avoidCategories.includes(input.targetId)) {
        const next = { ...existing, avoidCategories: [...existing.avoidCategories, input.targetId] };
        await run(c.env, 'UPDATE couple_recommendation_settings SET settings=?, updated_by=?, updated_at=? WHERE couple_id=?', JSON.stringify(next), userId, Date.now(), coupleId);
      }
      if (input.targetType === 'activity_type') {
        const next = { ...existing, activityMix: (existing.activityMix ?? []).filter((x) => x !== input.targetId) };
        await run(c.env, 'UPDATE couple_recommendation_settings SET settings=?, updated_by=?, updated_at=? WHERE couple_id=?', JSON.stringify(next), userId, Date.now(), coupleId);
      }
    }
    await run(c.env,
      `INSERT INTO recommendation_feedback (couple_id,user_id,target_type,target_id,signal,created_at) VALUES (?,?,?,?,?,?)
       ON CONFLICT (couple_id,user_id,target_type,target_id) DO UPDATE SET signal=excluded.signal, created_at=excluded.created_at`,
      coupleId, userId, input.targetType, input.targetId, input.signal, Date.now());
    await publish(c.env, coupleId, 'preference.updated', userId, { scope: 'recommendations' });
    return c.json({ ok: true, targetType: input.targetType, targetId: input.targetId, signal: input.signal });
  });
}

async function packList(env: Env, coupleId: string): Promise<QuestionPack[]> {
  const rows = await all<{ key: string; title: string; description: string; cover_key: string | null; category_key: string | null; premium: number; question_count: number; completed_count: number }>(env,
    `SELECT p.key,p.title,p.description,p.cover_key,p.category_key,p.premium,
       (SELECT COUNT(*) FROM question_pack_items i JOIN questions q ON q.id=i.question_id WHERE i.pack_key=p.key AND q.status='published' AND q.review_status='approved') AS question_count,
       (SELECT COUNT(DISTINCT d.question_id) FROM daily_questions d JOIN question_pack_items i ON i.question_id=d.question_id JOIN question_answers a ON a.daily_question_id=d.id
        WHERE d.couple_id=? AND i.pack_key=p.key AND a.withdrawn_at IS NULL) AS completed_count
     FROM question_packs p WHERE p.status='published' AND p.review_status='approved' ORDER BY p.position`, coupleId);
  return rows.map((r) => ({
    key: r.key, title: r.title, description: r.description, coverKey: r.cover_key, categoryKey: r.category_key,
    premium: Boolean(r.premium), questionCount: r.question_count, completedCount: r.completed_count,
  }));
}

export { defaultRecommendationSettings, pickRecommended };
