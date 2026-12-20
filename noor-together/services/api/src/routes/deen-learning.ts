/**
 * Our Deen — Islamic learning collections, Sunnah-inspired activities, Hajj & Umrah planning,
 * Sadaqah Together, educational Zakat planning and the Islamic audio library index.
 *
 * Sensitive religious guidance (marriage fiqh, pilgrimage ritual instructions, Ramadan rulings,
 * Zakat rules) is only returned when the content workflow has scholarly approval. Savings, charity
 * and Zakat records are user-entered planning data only: no bank connections, no money movement,
 * no claims about acceptance, and no virtual currency rewards.
 */
import type {
  CharityContributionDto, CharityIntentionDto, DeenActivityDto, LearningCollectionDto, LearningLessonDto, PilgrimagePlanDto, SavingsGoalDto, ZakatPlanDto,
} from '@noor-together/types';
import {
  activityActionSchema, charityContributionSchema, charityIntentionSchema, learningProgressSchema, pilgrimagePlanSchema, pilgrimageUpdateSchema,
  savingsContributionSchema, savingsGoalSchema, zakatPlanSchema,
} from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { membershipOf, requireCouple } from '../lib/couple';
import { PUBLISHED_CONTENT_SQL, enableSharingScope, mapContentRow, notifyDeen, publishDeen, safeJson, type ContentJoinRow } from '../lib/deen';
import { all, first, run, track, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { register } from '../lib/router';

interface LessonProgressRow { saved: number; completed_at: number | null; reflection: string | null; shared: number }

async function mapLesson(env: Env, l: { id: string; collection_id: string; position: number; title: string; summary: string; body: string; classification: LearningLessonDto['classification']; citations: string; source_ids: string; estimated_minutes: number; status: string; review_status: string; reflection_questions?: string; discussion_prompts?: string }, collectionKey: string, userId: string): Promise<LearningLessonDto> {
  const p = await first<LessonProgressRow>(env, 'SELECT saved,completed_at,reflection,shared FROM deen_learning_progress WHERE user_id=? AND lesson_id=?', userId, l.id);
  return {
    id: l.id, collectionKey, position: l.position, title: l.title, summary: l.summary, body: l.body, classification: l.classification,
    sourceIds: safeJson<string[]>(l.source_ids, []), citations: safeJson<string[]>(l.citations, []), reviewStatus: l.review_status, status: l.status,
    estimatedMinutes: l.estimated_minutes, reflectionQuestions: safeJson<string[]>(l.reflection_questions, []), discussionPrompts: safeJson<string[]>(l.discussion_prompts, []),
    saved: Boolean(p?.saved), completedAt: p?.completed_at ?? null, reflection: p?.reflection ?? null, sharedReflection: Boolean(p?.shared),
  };
}

const ZAKAT_NOTICE = 'This is an educational planning estimate built only from figures you enter. Zakat rules depend on asset type, circumstances, deductions and scholarly interpretation. It is not a ruling and must not be treated as authoritative; consult a qualified scholar.';

function zakatEstimate(input: { assets: { valueMinor: number }[]; liabilities: { valueMinor: number }[]; assumptions: { nisabBasis: string; goldPriceMinor?: number | null; silverPriceMinor?: number | null; ratePercent: number } }): number | null {
  const net = input.assets.reduce((s, a) => s + Math.max(0, a.valueMinor), 0) - input.liabilities.reduce((s, a) => s + Math.max(0, a.valueMinor), 0);
  if (net <= 0) return 0;
  let nisab: number | null = null;
  // 85 g gold and 595 g silver are commonly cited thresholds; used only with the user's own price entry.
  if (input.assumptions.nisabBasis === 'gold' && input.assumptions.goldPriceMinor) nisab = 85 * input.assumptions.goldPriceMinor;
  if (input.assumptions.nisabBasis === 'silver' && input.assumptions.silverPriceMinor) nisab = 595 * input.assumptions.silverPriceMinor;
  if (nisab === null) return null;
  return net >= nisab ? Math.round(net * (input.assumptions.ratePercent / 100)) : 0;
}

interface CheckItem { id: string; label: string; done: boolean; owner: 'shared' | 'mine' | 'partner' }
function mapChecklist(raw: string, viewerId: string): CheckItem[] {
  const items = safeJson<{ id: string; label: string; done: boolean; owner: string }[]>(raw, []);
  return items
    .filter((i) => i.owner === 'shared' || i.owner === viewerId || !i.owner)
    .map((i) => ({ id: i.id, label: i.label, done: i.done, owner: i.owner === 'shared' || !i.owner ? 'shared' : i.owner === viewerId ? 'mine' : 'partner' }));
}
function mergeChecklist(existingRaw: string, incoming: { id: string; label: string; done: boolean; owner?: 'shared' | 'mine' | 'partner' | null }[], viewerId: string, partnerId: string | null): string {
  const existing = safeJson<{ id: string; label: string; done: boolean; owner: string }[]>(existingRaw, []);
  const hidden = existing.filter((i) => i.owner !== 'shared' && i.owner !== viewerId);
  const mapped = incoming.map((i) => ({ id: i.id || uid(), label: i.label, done: i.done, owner: i.owner === 'shared' || !i.owner ? 'shared' : i.owner === 'mine' ? viewerId : (partnerId ?? 'shared') }));
  const ids = new Set(mapped.map((i) => i.id));
  return JSON.stringify([...mapped, ...hidden.filter((h) => !ids.has(h.id))]);
}

export function deenLearningRoutes(app: Hono<AppEnv>) {
  // ---- Learning collections -------------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/deen/learning', summary: 'Published Islamic marriage and lifestyle learning collections', auth: 'user' }, requireUser, async (c) => {
    const userId = c.get('userId');
    const cols = await all<{ id: string; key: string; title: string; description: string; category: string; cover: string; review_status: string; status: string }>(c.env,
      "SELECT id,key,title,description,category,cover,review_status,status FROM deen_learning_collections WHERE status='published' ORDER BY position");
    const lessons = await all<{ id: string; collection_id: string }>(c.env, "SELECT id,collection_id FROM deen_learning_lessons WHERE status='published'");
    const progress = await all<{ lesson_id: string; completed_at: number | null; saved: number }>(c.env, 'SELECT lesson_id,completed_at,saved FROM deen_learning_progress WHERE user_id=?', userId);
    const collByLesson = new Map(lessons.map((l) => [l.id, l.collection_id]));
    const countByCollection = new Map<string, number>();
    for (const l of lessons) countByCollection.set(l.collection_id, (countByCollection.get(l.collection_id) ?? 0) + 1);
    const completed = new Map<string, number>();
    const saved = new Map<string, number>();
    for (const p of progress) {
      const cid = collByLesson.get(p.lesson_id);
      if (!cid) continue;
      if (p.completed_at) completed.set(cid, (completed.get(cid) ?? 0) + 1);
      if (p.saved) saved.set(cid, (saved.get(cid) ?? 0) + 1);
    }
    const items: LearningCollectionDto[] = cols.map((col) => ({
      id: col.id, key: col.key, title: col.title, description: col.description, category: col.category, cover: col.cover,
      lessonCount: countByCollection.get(col.id) ?? 0, completedCount: completed.get(col.id) ?? 0, savedCount: saved.get(col.id) ?? 0,
      reviewStatus: col.review_status, status: col.status,
    }));
    return c.json({
      items,
      notice: 'Lessons are original general relationship guidance, clearly distinguished from Quranic or jurisprudential rulings. Completing lessons does not guarantee any outcome and is not a substitute for qualified counselling or religious advice.',
    });
  });

  register(app, { method: 'get', path: '/deen/learning/lessons/:id', summary: 'One published lesson with your private progress', auth: 'user' }, requireUser, async (c) => {
    const row = await first<{ id: string; collection_id: string; position: number; title: string; summary: string; body: string; classification: LearningLessonDto['classification']; citations: string; source_ids: string; estimated_minutes: number; status: string; review_status: string; reflection_questions?: string; discussion_prompts?: string; collection_key: string; collection_status: string }>(c.env,
      `SELECT l.*, c.key AS collection_key, c.status AS collection_status FROM deen_learning_lessons l JOIN deen_learning_collections c ON c.id=l.collection_id
       WHERE l.id=? AND l.status='published' AND c.status='published'`, c.req.param('id')!);
    if (!row) throw notFound();
    const lesson = await mapLesson(c.env, row, row.collection_key, c.get('userId'));
    return c.json({ lesson, notice: 'Editorial guidance. Not a fatwa or religious ruling.' });
  });

  register(app, { method: 'put', path: '/deen/learning/lessons/:id/progress', summary: 'Save, complete or add a private reflection to a lesson', auth: 'user', body: learningProgressSchema }, requireUser, async (c) => {
    const input = await readBody(c, learningProgressSchema);
    const userId = c.get('userId');
    const row = await first<{ id: string; collection_id: string; position: number; title: string; summary: string; body: string; classification: LearningLessonDto['classification']; citations: string; source_ids: string; estimated_minutes: number; status: string; review_status: string; reflection_questions?: string; discussion_prompts?: string; collection_key: string }>(c.env,
      `SELECT l.*, c.key AS collection_key FROM deen_learning_lessons l JOIN deen_learning_collections c ON c.id=l.collection_id
       WHERE l.id=? AND l.status='published' AND c.status='published'`, c.req.param('id')!);
    if (!row) throw notFound();
    const existing = await first<LessonProgressRow>(c.env, 'SELECT saved,completed_at,reflection,shared FROM deen_learning_progress WHERE user_id=? AND lesson_id=?', userId, row.id);
    const now = Date.now();
    const savedVal = input.saved === undefined ? (existing?.saved ?? 0) : input.saved ? 1 : 0;
    const completedAt = input.completed === undefined ? (existing?.completed_at ?? null) : input.completed ? (existing?.completed_at ?? now) : null;
    const reflection = input.reflection === undefined ? (existing?.reflection ?? null) : input.reflection;
    const shared = input.shared === undefined ? (existing?.shared ?? 0) : input.shared ? 1 : 0;
    const m = await membershipOf(c.env, userId);
    if (shared && m?.partnerId) await enableSharingScope(c.env, userId, 'learning');
    await run(c.env,
      `INSERT INTO deen_learning_progress (user_id,lesson_id,saved,completed_at,reflection,shared,updated_at) VALUES (?,?,?,?,?,?,?)
       ON CONFLICT(user_id,lesson_id) DO UPDATE SET saved=excluded.saved, completed_at=excluded.completed_at, reflection=excluded.reflection, shared=excluded.shared, updated_at=excluded.updated_at`,
      userId, row.id, savedVal, completedAt, reflection, shared, now);
    if (completedAt) await track(c.env, 'deen_learning_completed', userId, m?.coupleId ?? null);
    if (shared && m) await publishDeen(c.env, m.coupleId, 'deen.learning.progress', userId, { lessonId: row.id });
    return c.json({ lesson: await mapLesson(c.env, row, row.collection_key, userId) });
  });

  register(app, { method: 'get', path: '/deen/learning/:key', summary: 'A learning collection with lessons and progress', auth: 'user' }, requireUser, async (c) => {
    const col = await first<{ id: string; key: string; title: string; description: string; category: string; cover: string; review_status: string; status: string }>(c.env,
      "SELECT id,key,title,description,category,cover,review_status,status FROM deen_learning_collections WHERE key=? AND status='published'", c.req.param('key')!);
    if (!col) throw notFound();
    const lessons = await all<{ id: string; collection_id: string; position: number; title: string; summary: string; body: string; classification: LearningLessonDto['classification']; citations: string; source_ids: string; estimated_minutes: number; status: string; review_status: string; reflection_questions?: string; discussion_prompts?: string }>(c.env,
      "SELECT * FROM deen_learning_lessons WHERE collection_id=? AND status='published' ORDER BY position", col.id);
    const mapped = await Promise.all(lessons.map((l) => mapLesson(c.env, l, col.key, c.get('userId'))));
    const collection: LearningCollectionDto = {
      id: col.id, key: col.key, title: col.title, description: col.description, category: col.category, cover: col.cover,
      lessonCount: mapped.length, completedCount: mapped.filter((l) => l.completedAt).length, savedCount: mapped.filter((l) => l.saved).length,
      reviewStatus: col.review_status, status: col.status,
    };
    return c.json({ collection, lessons: mapped, notice: 'Original editorial lessons on general relationship guidance; not religious rulings.' });
  });

  // ---- Daily knowledge & Sunnah-inspired activities --------------------------------------------------------------
  register(app, { method: 'get', path: '/deen/activities', summary: 'Curated activities (Sunnah-labelled only when sourced and reviewed)', auth: 'user' }, requireUser, async (c) => {
    const userId = c.get('userId');
    const m = await membershipOf(c.env, userId);
    const defs = await all<{ key: string; title: string; description: string; category: string; classification: DeenActivityDto['classification']; source: string | null; review_status: string; status: string }>(c.env,
      "SELECT key,title,description,category,classification,source,review_status,status FROM deen_activity_definitions WHERE status='published' ORDER BY position");
    const coupleActs = m ? await all<{ activity_key: string; status: string; reflection: string | null; saved: number; done_at: number | null }>(c.env,
      'SELECT activity_key,status,reflection,saved,done_at FROM deen_activities WHERE couple_id=?', m.coupleId) : [];
    const byKey = new Map(coupleActs.map((a) => [a.activity_key, a]));
    const items: DeenActivityDto[] = defs.map((d) => {
      const a = byKey.get(d.key);
      const statusForCouple: DeenActivityDto['statusForCouple'] = (a?.status as DeenActivityDto['statusForCouple']) ?? 'available';
      return {
        key: d.key, title: d.title, description: d.description, category: d.category, classification: d.classification, source: d.source,
        reviewStatus: d.review_status, status: d.status, saved: Boolean(a?.saved), statusForCouple, reflection: a?.reflection ?? null, completedAt: a?.done_at ?? null,
      };
    });
    return c.json({
      items,
      notice: 'Only activities labelled Sunnah carry a verified citation and scholarly review. Other ideas are general beneficial suggestions with no religious merit score, proof requirement or spouse verification.',
    });
  });

  register(app, { method: 'post', path: '/deen/activities/:key/action', summary: 'Save, suggest, accept, decline or complete a shared activity', auth: 'couple', body: activityActionSchema }, requireUser, requireCouple(true), async (c) => {
    const input = await readBody(c, activityActionSchema);
    const key = c.req.param('key')!;
    const def = await first<{ key: string; title: string; category: string; classification: DeenActivityDto['classification']; source: string | null }>(c.env,
      "SELECT key,title,category,classification,source FROM deen_activity_definitions WHERE key=? AND status='published'", key);
    if (!def) throw notFound();
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const existing = await first<{ id: string; status: string; saved: number; reflection: string | null; done_at: number | null }>(c.env,
      'SELECT id,status,saved,reflection,done_at FROM deen_activities WHERE couple_id=? AND activity_key=?', coupleId, key);
    const now = Date.now();
    let status = existing?.status ?? 'available';
    let saved = existing?.saved ?? 0;
    let reflection = existing?.reflection ?? null;
    let doneAt = existing?.done_at ?? null;
    switch (input.action) {
      case 'save': saved = 1; if (status === 'available') status = 'saved'; break;
      case 'unsave': saved = 0; if (status === 'saved') status = 'available'; break;
      case 'suggest': status = 'suggested'; saved = 1; break;
      case 'accept': status = 'accepted'; break;
      case 'decline': status = 'declined'; break;
      case 'complete': status = 'completed'; doneAt = now; break;
      case 'reset': status = 'available'; saved = existing?.saved ?? 0; doneAt = null; reflection = null; break;
    }
    if (input.reflection !== undefined) reflection = input.reflection;
    if (existing) {
      await run(c.env, 'UPDATE deen_activities SET status=?, saved=?, reflection=?, done_at=?, updated_at=? WHERE id=? AND couple_id=?', status, saved, reflection, doneAt, now, existing.id, coupleId);
    } else {
      await run(c.env,
        'INSERT INTO deen_activities (id,couple_id,kind,title,status,saved,reflection,done_at,activity_key,classification,source,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
        uid(), coupleId, def.category, def.title, status, saved, reflection, doneAt, key, def.classification, def.source, userId, now, now);
    }
    if (input.action === 'suggest') await notifyDeen(c.env, { userId: c.get('partnerId'), coupleId, category: 'deen', route: '/deen/activities' });
    if (input.action === 'complete') await track(c.env, 'deen_activity_completed', userId, coupleId);
    await publishDeen(c.env, coupleId, 'deen.activity.updated', userId, { activityKey: key, status });
    const dto: DeenActivityDto = {
      key: def.key, title: def.title, description: '', category: def.category, classification: def.classification, source: def.source,
      reviewStatus: 'editorial_approved', status: 'published', saved: Boolean(saved), statusForCouple: status as DeenActivityDto['statusForCouple'], reflection, completedAt: doneAt,
    };
    return c.json(dto);
  });

  // ---- Hajj and Umrah planning ----------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/deen/pilgrimage', summary: 'Hajj/Umrah plans, reviewed guide availability and official resources', auth: 'user' }, requireUser, async (c) => {
    const userId = c.get('userId');
    const m = await membershipOf(c.env, userId);
    const rows = m ? await all<{ id: string; kind: 'hajj' | 'umrah'; title: string | null; target_year: number | null; target_date: string | null; status: string; checklist: string; notes: string | null; itinerary?: string; contacts?: string; expenses?: string; packing?: string; created_by: string | null; created_at: number; updated_at: number }>(c.env,
      'SELECT * FROM pilgrimage_goals WHERE couple_id=? ORDER BY updated_at DESC', m.coupleId) : [];
    const plans: PilgrimagePlanDto[] = rows.map((r) => ({
      id: r.id, kind: r.kind, title: r.title ?? (r.kind === 'hajj' ? 'Our Hajj plan' : 'Our Umrah plan'), targetYear: r.target_year, targetDate: r.target_date,
      status: (r.status as PilgrimagePlanDto['status']) ?? 'planning', checklist: mapChecklist(r.checklist, userId),
      notes: r.notes, createdBy: r.created_by ?? '', createdAt: r.created_at, updatedAt: r.updated_at,
      itinerary: safeJson(r.itinerary ?? '[]', []), contacts: safeJson(r.contacts ?? '[]', []), expenses: safeJson(r.expenses ?? '[]', []), packing: safeJson(r.packing ?? '[]', []),
    }));
    const guides = await all<ContentJoinRow>(c.env,
      `SELECT i.*, s.title AS source_title FROM islamic_content i LEFT JOIN content_sources s ON s.id=i.source_id
       WHERE ${PUBLISHED_CONTENT_SQL} AND i.content_type='pilgrimage_guide' ORDER BY i.id`);
    const pending = await all<{ id: string; title: string }>(c.env,
      "SELECT id,title FROM islamic_content WHERE content_type='pilgrimage_guide' AND publication_status<>'published' ORDER BY updated_at DESC LIMIT 20");
    const duas = await all<ContentJoinRow>(c.env,
      `SELECT i.*, s.title AS source_title FROM islamic_content i LEFT JOIN content_sources s ON s.id=i.source_id
       WHERE ${PUBLISHED_CONTENT_SQL} AND i.content_type IN ('dua','dhikr') AND (i.metadata LIKE '%hajj%' OR i.metadata LIKE '%umrah%' OR i.metadata LIKE '%travel%') ORDER BY i.id LIMIT 30`);
    return c.json({
      plans,
      guides: guides.map((g) => ({ id: g.id, title: g.title, reviewStatus: g.workflow_status, status: g.publication_status })),
      pendingGuides: pending,
      duas: duas.map(mapContentRow),
      resources: [
        { name: 'Saudi Ministry of Hajj and Umrah', url: 'https://www.haj.gov.sa', note: 'Official current requirements and procedures.' },
        { name: 'Nusuk', url: 'https://www.nusuk.sa', note: 'Official Saudi platform for Hajj and Umrah services.' },
      ],
      notice: 'Check current official sources for costs, visas and procedures; nothing here is verified as current official guidance. Reviewed ritual instructions are only published after qualified religious review.',
    });
  });

  register(app, { method: 'post', path: '/deen/pilgrimage/plans', summary: 'Create a shared Hajj or Umrah plan (user-entered data only)', auth: 'couple', body: pilgrimagePlanSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, pilgrimagePlanSchema);
    const userId = c.get('userId');
    const partnerId = c.get('partnerId');
    const id = uid();
    const now = Date.now();
    const checklist = input.checklist ? mergeChecklist('[]', input.checklist, userId, partnerId) : '[]';
    const itinerary = JSON.stringify((input.itinerary ?? []).map((i) => ({ ...i, id: i.id || uid(), day: i.day ?? null, note: i.note ?? null, done: Boolean(i.done) })));
    const contacts = JSON.stringify((input.contacts ?? []).map((x) => ({ ...x, id: x.id || uid() })));
    const expenses = JSON.stringify((input.expenses ?? []).map((x) => ({ ...x, id: x.id || uid(), note: x.note ?? null })));
    const packing = JSON.stringify((input.packing ?? []).map((x) => ({ ...x, id: x.id || uid(), done: Boolean(x.done) })));
    await run(c.env,
      'INSERT INTO pilgrimage_goals (id,couple_id,kind,target_year,checklist,created_at,updated_at,title,target_date,status,notes,created_by,itinerary,contacts,expenses,packing) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
      id, c.get('coupleId'), input.kind, input.targetYear ?? null, checklist, now, now, input.title, input.targetDate ?? null, input.status ?? 'planning', input.notes ?? null, userId, itinerary, contacts, expenses, packing);
    await publishDeen(c.env, c.get('coupleId'), 'deen.pilgrimage.plan.updated', userId, { planId: id });
    return c.json({
      id, kind: input.kind, title: input.title, targetYear: input.targetYear ?? null, targetDate: input.targetDate ?? null, status: input.status ?? 'planning',
      checklist: mapChecklist(checklist, userId), notes: input.notes ?? null, createdBy: userId, createdAt: now, updatedAt: now,
      itinerary: safeJson(itinerary, []), contacts: safeJson(contacts, []), expenses: safeJson(expenses, []), packing: safeJson(packing, []),
    } satisfies PilgrimagePlanDto, 201);
  });

  register(app, { method: 'patch', path: '/deen/pilgrimage/plans/:id', summary: 'Edit a shared Hajj or Umrah plan and its checklists', auth: 'couple', body: pilgrimageUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, pilgrimageUpdateSchema);
    const userId = c.get('userId');
    const partnerId = c.get('partnerId');
    const row = await first<{ id: string; kind: 'hajj' | 'umrah'; title: string | null; target_year: number | null; target_date: string | null; status: string; checklist: string; notes: string | null; itinerary?: string; contacts?: string; expenses?: string; packing?: string; created_by: string | null; created_at: number; updated_at: number }>(c.env,
      'SELECT * FROM pilgrimage_goals WHERE id=? AND couple_id=?', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    const checklist = input.checklist ? mergeChecklist(row.checklist, input.checklist, userId, partnerId) : row.checklist;
    const itinerary = input.itinerary === undefined ? (row.itinerary ?? '[]') : JSON.stringify(input.itinerary.map((i) => ({ ...i, id: i.id || uid(), day: i.day ?? null, note: i.note ?? null, done: Boolean(i.done) })));
    const contacts = input.contacts === undefined ? (row.contacts ?? '[]') : JSON.stringify(input.contacts.map((x) => ({ ...x, id: x.id || uid() })));
    const expenses = input.expenses === undefined ? (row.expenses ?? '[]') : JSON.stringify(input.expenses.map((x) => ({ ...x, id: x.id || uid(), note: x.note ?? null })));
    const packing = input.packing === undefined ? (row.packing ?? '[]') : JSON.stringify(input.packing.map((x) => ({ ...x, id: x.id || uid(), done: Boolean(x.done) })));
    await run(c.env,
      'UPDATE pilgrimage_goals SET title=?, target_year=?, target_date=?, status=?, checklist=?, notes=?, itinerary=?, contacts=?, expenses=?, packing=?, updated_at=? WHERE id=? AND couple_id=?',
      input.title ?? row.title, input.targetYear === undefined ? row.target_year : input.targetYear, input.targetDate === undefined ? row.target_date : input.targetDate,
      input.status ?? row.status, checklist, input.notes === undefined ? row.notes : input.notes, itinerary, contacts, expenses, packing, Date.now(), row.id, c.get('coupleId'));
    await publishDeen(c.env, c.get('coupleId'), 'deen.pilgrimage.plan.updated', userId, { planId: row.id });
    return c.json({
      id: row.id, kind: row.kind, title: input.title ?? row.title ?? '', targetYear: input.targetYear === undefined ? row.target_year : input.targetYear,
      targetDate: input.targetDate === undefined ? row.target_date : input.targetDate, status: (input.status ?? row.status) as PilgrimagePlanDto['status'],
      checklist: mapChecklist(checklist, userId), notes: input.notes === undefined ? row.notes : input.notes, createdBy: row.created_by ?? '', createdAt: row.created_at, updatedAt: Date.now(),
      itinerary: safeJson(itinerary, []), contacts: safeJson(contacts, []), expenses: safeJson(expenses, []), packing: safeJson(packing, []),
    } satisfies PilgrimagePlanDto);
  });

  register(app, { method: 'delete', path: '/deen/pilgrimage/plans/:id', summary: 'Delete a Hajj or Umrah plan', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const res = await run(c.env, 'DELETE FROM pilgrimage_goals WHERE id=? AND couple_id=?', c.req.param('id')!, c.get('coupleId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  // ---- Savings goals (pilgrimage / shared) -----------------------------------------------------------------------
  const savingsFor = async (env: Env, coupleId: string, userId: string): Promise<SavingsGoalDto[]> => {
    const goals = await all<{ id: string; kind: SavingsGoalDto['kind']; title: string; target_minor: number; currency: string; target_date: string | null; created_at: number; updated_at: number }>(env,
      'SELECT id,kind,title,target_minor,currency,target_date,created_at,updated_at FROM deen_savings_goals WHERE couple_id=? ORDER BY created_at DESC', coupleId);
    const out: SavingsGoalDto[] = [];
    for (const g of goals) {
      const cs = await all<{ id: string; user_id: string; amount_minor: number; note: string | null; visibility: 'private' | 'shared'; created_at: number }>(env,
        "SELECT * FROM deen_savings_contributions WHERE goal_id=? AND (user_id=? OR visibility='shared') ORDER BY created_at DESC", g.id, userId);
      const totalSharedMinor = cs.filter((c) => c.visibility === 'shared').reduce((s, c) => s + c.amount_minor, 0);
      const myContributionMinor = (await first<{ total: number | null }>(env, 'SELECT SUM(amount_minor) AS total FROM deen_savings_contributions WHERE goal_id=? AND user_id=?', g.id, userId))?.total ?? 0;
      out.push({
        id: g.id, kind: g.kind, title: g.title, targetMinor: g.target_minor, currency: g.currency, targetDate: g.target_date,
        totalSharedMinor, myContributionMinor,
        contributions: cs.map((c) => ({ id: c.id, userId: c.user_id, amountMinor: c.amount_minor, note: c.note, visibility: c.visibility, createdAt: c.created_at, mine: c.user_id === userId })),
        createdAt: g.created_at, updatedAt: g.updated_at,
        notice: 'All amounts are entered manually. No bank connection, no money movement. Private contributions stay hidden from your spouse.',
      });
    }
    return out;
  };

  register(app, { method: 'get', path: '/deen/pilgrimage/savings', summary: 'Shared pilgrimage savings goals with private-by-default contributions', auth: 'couple' }, requireUser, requireCouple(), async (c) => c.json({ items: await savingsFor(c.env, c.get('coupleId'), c.get('userId')) }));

  register(app, { method: 'post', path: '/deen/pilgrimage/savings', summary: 'Create a shared savings goal (manual entries only)', auth: 'couple', body: savingsGoalSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, savingsGoalSchema);
    const id = uid();
    const now = Date.now();
    await run(c.env, 'INSERT INTO deen_savings_goals (id,couple_id,kind,title,target_minor,currency,target_date,created_by,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
      id, c.get('coupleId'), input.kind, input.title, input.targetMinor, input.currency, input.targetDate ?? null, c.get('userId'), now, now);
    await publishDeen(c.env, c.get('coupleId'), 'deen.pilgrimage.plan.updated', c.get('userId'), { savingsId: id });
    return c.json({ id, kind: input.kind, title: input.title, targetMinor: input.targetMinor, currency: input.currency, targetDate: input.targetDate ?? null, createdAt: now, updatedAt: now }, 201);
  });

  register(app, { method: 'post', path: '/deen/pilgrimage/savings/:id/contributions', summary: 'Record a manual contribution (private by default)', auth: 'couple', body: savingsContributionSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, savingsContributionSchema);
    const goal = await first<{ id: string }>(c.env, 'SELECT id FROM deen_savings_goals WHERE id=? AND couple_id=?', c.req.param('id')!, c.get('coupleId'));
    if (!goal) throw notFound();
    const userId = c.get('userId');
    const visibility = input.visibility === 'shared' ? 'shared' : 'private';
    if (visibility === 'shared') await enableSharingScope(c.env, userId, 'charity');
    const id = uid();
    const now = Date.now();
    await run(c.env, 'INSERT INTO deen_savings_contributions (id,goal_id,user_id,amount_minor,note,visibility,created_at) VALUES (?,?,?,?,?,?,?)',
      id, goal.id, userId, input.amountMinor, input.note ?? null, visibility, now);
    await run(c.env, 'UPDATE deen_savings_goals SET updated_at=? WHERE id=?', now, goal.id);
    await publishDeen(c.env, c.get('coupleId'), 'deen.pilgrimage.plan.updated', userId, { savingsId: goal.id });
    return c.json({ id, goalId: goal.id, userId, amountMinor: input.amountMinor, note: input.note ?? null, visibility, createdAt: now }, 201);
  });

  register(app, { method: 'delete', path: '/deen/pilgrimage/savings/contributions/:id', summary: 'Delete your own savings contribution', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const res = await run(c.env,
      'DELETE FROM deen_savings_contributions WHERE id=? AND user_id=? AND goal_id IN (SELECT id FROM deen_savings_goals WHERE couple_id=?)', c.req.param('id')!, c.get('userId'), c.get('coupleId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  // ---- Sadaqah Together -----------------------------------------------------------------------------------------
  const charityView = async (env: Env, coupleId: string, userId: string) => {
    const intentions = await all<{ id: string; title: string; category: string; currency: string; target_minor: number | null; visibility: 'private' | 'shared'; note: string | null; active: number; created_by: string; created_at: number; updated_at: number }>(env,
      "SELECT * FROM charity_intentions WHERE couple_id=? AND (visibility='shared' OR created_by=?) ORDER BY created_at DESC", coupleId, userId);
    const contributions = await all<{ id: string; intention_id: string | null; amount_minor: number; currency: string; note: string | null; contributed_on: string; visibility: 'private' | 'shared'; user_id: string; created_at: number }>(env,
      "SELECT * FROM charity_contributions WHERE couple_id=? AND (user_id=? OR visibility='shared') ORDER BY contributed_on DESC, created_at DESC", coupleId, userId);
    const ints: (CharityIntentionDto & { myContributionMinor: number; totalSharedMinor: number })[] = [];
    for (const i of intentions) {
      const shared = contributions.filter((c) => c.intention_id === i.id && c.visibility === 'shared').reduce((s, c) => s + c.amount_minor, 0);
      const mine = (await first<{ total: number | null }>(env, 'SELECT SUM(amount_minor) AS total FROM charity_contributions WHERE intention_id=? AND user_id=?', i.id, userId))?.total ?? 0;
      ints.push({
        id: i.id, title: i.title, category: i.category, currency: i.currency, targetMinor: i.target_minor, visibility: i.visibility, note: i.note, active: Boolean(i.active),
        totalSharedMinor: shared, myContributionMinor: mine, createdBy: i.created_by, createdAt: i.created_at, updatedAt: i.updated_at,
      });
    }
    const cs: CharityContributionDto[] = contributions.map((c) => ({
      id: c.id, intentionId: c.intention_id, amountMinor: c.amount_minor, currency: c.currency, note: c.note, contributedOn: c.contributed_on,
      visibility: c.visibility, userId: c.user_id, mine: c.user_id === userId, createdAt: c.created_at,
    }));
    return { intentions: ints, contributions: cs };
  };

  register(app, { method: 'get', path: '/deen/charity', summary: 'Sadaqah Together: private/shared charity intentions and contributions', auth: 'couple' }, requireUser, requireCouple(), async (c) => c.json({
    ...(await charityView(c.env, c.get('coupleId'), c.get('userId'))),
    notice: 'This is a private planning journal only. No donations are processed here, no amount is compared between spouses, and no claim is made about acceptance.',
  }));

  register(app, { method: 'post', path: '/deen/charity/intentions', summary: 'Create a private or shared charity intention', auth: 'couple', body: charityIntentionSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, charityIntentionSchema);
    const id = uid();
    const now = Date.now();
    await run(c.env,
      'INSERT INTO charity_intentions (id,couple_id,created_by,title,category,currency,target_minor,visibility,note,active,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      id, c.get('coupleId'), c.get('userId'), input.title, input.category, input.currency, input.targetMinor ?? null, input.visibility, input.note ?? null, input.active === false ? 0 : 1, now, now);
    if (input.visibility === 'shared' && c.get('partnerId')) await notifyDeen(c.env, { userId: c.get('partnerId'), coupleId: c.get('coupleId'), category: 'charity', route: '/deen/charity' });
    await publishDeen(c.env, c.get('coupleId'), 'deen.charity.goal.updated', c.get('userId'), { intentionId: id, shared: input.visibility === 'shared' });
    return c.json({
      id, title: input.title, category: input.category, currency: input.currency, targetMinor: input.targetMinor ?? null, visibility: input.visibility,
      note: input.note ?? null, active: input.active !== false, totalSharedMinor: 0, myContributionMinor: 0, createdBy: c.get('userId'), createdAt: now, updatedAt: now,
    } satisfies CharityIntentionDto, 201);
  });

  register(app, { method: 'patch', path: '/deen/charity/intentions/:id', summary: 'Edit or archive your charity intention', auth: 'couple', body: charityIntentionSchema.partial() }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, charityIntentionSchema.partial());
    const row = await first<{ id: string; title: string; category: string; currency: string; target_minor: number | null; visibility: 'private' | 'shared'; note: string | null; active: number; created_by: string; created_at: number; updated_at: number }>(c.env,
      'SELECT * FROM charity_intentions WHERE id=? AND couple_id=?', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    if (row.created_by !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the creator can edit this intention');
    const visibility = input.visibility ?? row.visibility;
    await run(c.env, 'UPDATE charity_intentions SET title=?, category=?, currency=?, target_minor=?, visibility=?, note=?, active=?, updated_at=? WHERE id=?',
      input.title ?? row.title, input.category ?? row.category, input.currency ?? row.currency, input.targetMinor === undefined ? row.target_minor : input.targetMinor,
      visibility, input.note === undefined ? row.note : input.note, input.active === undefined ? row.active : input.active ? 1 : 0, Date.now(), row.id);
    if (visibility === 'private' && row.visibility === 'shared') {
      // Contributions attached to a now-private intention must also stop being visible to the spouse.
      await run(c.env, "UPDATE charity_contributions SET visibility='private' WHERE intention_id=? AND user_id<>?", row.id, c.get('userId'));
    }
    await publishDeen(c.env, c.get('coupleId'), 'deen.charity.goal.updated', c.get('userId'), { intentionId: row.id, shared: visibility === 'shared' });
    const view = await charityView(c.env, c.get('coupleId'), c.get('userId'));
    return c.json(view.intentions.find((i) => i.id === row.id) ?? null);
  });

  register(app, { method: 'post', path: '/deen/charity/contributions', summary: 'Record a voluntary contribution (private by default)', auth: 'couple', body: charityContributionSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, charityContributionSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    let visibility: 'private' | 'shared' = input.visibility === 'shared' ? 'shared' : 'private';
    if (input.intentionId) {
      const intention = await first<{ id: string; visibility: string; created_by: string }>(c.env, 'SELECT id,visibility,created_by FROM charity_intentions WHERE id=? AND couple_id=?', input.intentionId, coupleId);
      if (!intention) throw notFound();
      if (intention.visibility === 'private' && intention.created_by !== userId) throw notFound();
      if (intention.visibility === 'private') visibility = 'private';
    }
    if (visibility === 'shared') await enableSharingScope(c.env, userId, 'charity');
    const id = uid();
    const now = Date.now();
    await run(c.env,
      'INSERT INTO charity_contributions (id,intention_id,couple_id,user_id,amount_minor,currency,note,contributed_on,visibility,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
      id, input.intentionId ?? null, coupleId, userId, input.amountMinor, input.currency, input.note ?? null, input.contributedOn ?? new Date(now).toISOString().slice(0, 10), visibility, now, now);
    await track(c.env, 'deen_charity_logged', userId, coupleId);
    await publishDeen(c.env, coupleId, 'deen.charity.goal.updated', userId, { contributionId: id, shared: visibility === 'shared' });
    return c.json({
      id, intentionId: input.intentionId ?? null, amountMinor: input.amountMinor, currency: input.currency, note: input.note ?? null,
      contributedOn: input.contributedOn ?? new Date(now).toISOString().slice(0, 10), visibility, userId, mine: true, createdAt: now,
    } satisfies CharityContributionDto, 201);
  });

  register(app, { method: 'patch', path: '/deen/charity/contributions/:id', summary: 'Edit your contribution or change its visibility', auth: 'couple', body: charityContributionSchema.partial() }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, charityContributionSchema.partial());
    const userId = c.get('userId');
    const row = await first<{ id: string; amount_minor: number; currency: string; note: string | null; contributed_on: string; visibility: 'private' | 'shared'; intention_id: string | null }>(c.env,
      'SELECT * FROM charity_contributions WHERE id=? AND user_id=? AND couple_id=?', c.req.param('id')!, userId, c.get('coupleId'));
    if (!row) throw notFound();
    const visibility = input.visibility ?? row.visibility;
    if (visibility === 'shared') await enableSharingScope(c.env, userId, 'charity');
    await run(c.env, 'UPDATE charity_contributions SET amount_minor=?, currency=?, note=?, contributed_on=?, visibility=?, updated_at=? WHERE id=? AND user_id=?',
      input.amountMinor ?? row.amount_minor, input.currency ?? row.currency, input.note === undefined ? row.note : input.note,
      input.contributedOn ?? row.contributed_on, visibility, Date.now(), row.id, userId);
    await publishDeen(c.env, c.get('coupleId'), 'deen.charity.goal.updated', userId, { contributionId: row.id, shared: visibility === 'shared' });
    return c.json({ id: row.id, visibility, updated: true });
  });

  register(app, { method: 'delete', path: '/deen/charity/contributions/:id', summary: 'Delete your contribution record', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const res = await run(c.env, 'DELETE FROM charity_contributions WHERE id=? AND user_id=? AND couple_id=?', c.req.param('id')!, c.get('userId'), c.get('coupleId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  register(app, { method: 'get', path: '/deen/charity/export', summary: 'Export your own charity planning records', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ format: z.enum(['json', 'text']).default('json') }), c.req.query());
    const view = await charityView(c.env, c.get('coupleId'), c.get('userId'));
    const mine = view.contributions.filter((x) => x.mine);
    if (q.format === 'text') {
      const text = mine.map((x) => `${x.contributedOn} · ${(x.amountMinor / 100).toFixed(2)} ${x.currency} · ${x.note ?? ''}`).join('\n');
      return c.json({ format: 'text', content: text, count: mine.length });
    }
    return c.json({ format: 'json', intentions: view.intentions.filter((i) => i.createdBy === c.get('userId')), contributions: mine });
  });

  // ---- Zakat planning foundation --------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/deen/zakat', summary: 'Your educational Zakat planning drafts (private by default)', auth: 'user' }, requireUser, async (c) => {
    const q = validate(z.object({ includeShared: z.enum(['1', 'true']).optional() }), c.req.query());
    const userId = c.get('userId');
    const rows = await all<{ id: string; user_id: string; year_label: string; currency: string; assets: string; liabilities: string; assumptions: string; estimate_minor: number | null; shared: number; created_at: number; updated_at: number }>(c.env,
      'SELECT * FROM zakat_plans WHERE user_id=? ORDER BY updated_at DESC', userId);
    let shared: ZakatPlanDto[] = [];
    if (q.includeShared) {
      const m = await membershipOf(c.env, userId);
      if (m?.partnerId) {
        const partnerRows = await all<typeof rows[number]>(c.env, 'SELECT * FROM zakat_plans WHERE user_id=? AND shared=1 ORDER BY updated_at DESC', m.partnerId);
        shared = partnerRows.map(toZakat);
      }
    }
    return c.json({ items: rows.map(toZakat), shared, notice: ZAKAT_NOTICE });
  });

  register(app, { method: 'post', path: '/deen/zakat/plans', summary: 'Save an educational Zakat planning draft', auth: 'user', body: zakatPlanSchema }, requireUser, async (c) => {
    const input = await readBody(c, zakatPlanSchema);
    const userId = c.get('userId');
    const m = await membershipOf(c.env, userId);
    const estimateMinor = zakatEstimate(input);
    const id = uid();
    const now = Date.now();
    await run(c.env,
      'INSERT INTO zakat_plans (id,user_id,couple_id,year_label,currency,assets,liabilities,assumptions,estimate_minor,shared,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)',
      id, userId, m?.coupleId ?? null, input.yearLabel, input.currency, JSON.stringify(input.assets), JSON.stringify(input.liabilities),
      JSON.stringify(input.assumptions), estimateMinor, input.shared ? 1 : 0, now, now);
    if (input.shared) await enableSharingScope(c.env, userId, 'charity');
    const row = await first<{ id: string; year_label: string; currency: string; assets: string; liabilities: string; assumptions: string; estimate_minor: number | null; shared: number; created_at: number; updated_at: number }>(c.env, 'SELECT * FROM zakat_plans WHERE id=?', id);
    return c.json(toZakat(row!), 201);
  });

  register(app, { method: 'patch', path: '/deen/zakat/plans/:id', summary: 'Edit your Zakat planning draft and recalculate the user-entered estimate', auth: 'user', body: zakatPlanSchema.partial() }, requireUser, async (c) => {
    const input = await readBody(c, zakatPlanSchema.partial());
    const userId = c.get('userId');
    const row = await first<{ id: string; year_label: string; currency: string; assets: string; liabilities: string; assumptions: string; shared: number; created_at: number }>(c.env,
      'SELECT * FROM zakat_plans WHERE id=? AND user_id=?', c.req.param('id')!, userId);
    if (!row) throw notFound();
    const assets = input.assets ?? safeJson<{ category: string; label: string; valueMinor: number }[]>(row.assets, []);
    const liabilities = input.liabilities ?? safeJson<{ label: string; valueMinor: number }[]>(row.liabilities, []);
    const assumptions = input.assumptions ?? safeJson<{ nisabBasis: string; goldPriceMinor?: number | null; silverPriceMinor?: number | null; ratePercent: number; notes: string }>(row.assumptions, { nisabBasis: 'silver', ratePercent: 2.5, notes: '' });
    const estimateMinor = zakatEstimate({ assets, liabilities, assumptions });
    await run(c.env, 'UPDATE zakat_plans SET year_label=?, currency=?, assets=?, liabilities=?, assumptions=?, estimate_minor=?, shared=?, updated_at=? WHERE id=? AND user_id=?',
      input.yearLabel ?? row.year_label, input.currency ?? row.currency, JSON.stringify(assets), JSON.stringify(liabilities), JSON.stringify(assumptions), estimateMinor,
      input.shared === undefined ? row.shared : input.shared ? 1 : 0, Date.now(), row.id, userId);
    const fresh = await first<{ id: string; year_label: string; currency: string; assets: string; liabilities: string; assumptions: string; estimate_minor: number | null; shared: number; created_at: number; updated_at: number }>(c.env, 'SELECT * FROM zakat_plans WHERE id=?', row.id);
    return c.json(toZakat(fresh!));
  });

  register(app, { method: 'delete', path: '/deen/zakat/plans/:id', summary: 'Delete your Zakat planning draft', auth: 'user' }, requireUser, async (c) => {
    const res = await run(c.env, 'DELETE FROM zakat_plans WHERE id=? AND user_id=?', c.req.param('id')!, c.get('userId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  // ---- Islamic audio library index ------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/deen/audio', summary: 'Licensed Islamic audio index (Quran recitations and published audio content)', auth: 'user' }, requireUser, async (c) => {
    const content = await all<ContentJoinRow>(c.env,
      `SELECT i.*, s.title AS source_title FROM islamic_content i LEFT JOIN content_sources s ON s.id=i.source_id
       WHERE ${PUBLISHED_CONTENT_SQL} AND i.content_type='audio' ORDER BY i.published_at DESC LIMIT 50`);
    const reciters = await all<{ id: number; name: string; style: string | null; license: string; source_url: string | null }>(c.env, "SELECT id,name,style,license,source_url FROM quran_reciters WHERE status='published' ORDER BY position");
    return c.json({
      items: content.map(mapContentRow),
      reciters,
      notice: 'Only licensed audio is offered. Audio is streamed directly from the authorised source; downloaded files are managed on-device. Reciters become available when Quran Foundation credentials are configured.',
    });
  });
}

function toZakat(r: { id: string; year_label: string; currency: string; assets: string; liabilities: string; assumptions: string; estimate_minor: number | null; shared: number; created_at: number; updated_at: number }): ZakatPlanDto {
  return {
    id: r.id, yearLabel: r.year_label, currency: r.currency,
    assets: safeJson(r.assets, []), liabilities: safeJson(r.liabilities, []),
    assumptions: safeJson(r.assumptions, { nisabBasis: 'silver', goldPriceMinor: null, silverPriceMinor: null, ratePercent: 2.5, notes: '' }),
    estimateMinor: r.estimate_minor, shared: Boolean(r.shared), createdAt: r.created_at, updatedAt: r.updated_at, notice: ZAKAT_NOTICE,
  };
}
