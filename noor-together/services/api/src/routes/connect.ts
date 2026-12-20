import { notify } from '@noor-together/notifications';
import { dateInZone } from '@noor-together/shared-utils';
import type { DailyQuestion, Mood, Page } from '@noor-together/types';
import {
  answerDraftSchema, answerFollowUpSchema, answerSchema, moodSchema, pageSchema, questionFeedbackSchema,
  questionReactionSchema, questionSkipSchema,
} from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { recordConnectionEvent } from '../lib/connection';
import { entitlementsFor } from '../lib/entitlements';
import { all, first, run, stmt, track, uid, isUnique } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import {
  ensureRecommendationRow, feedbackFor, pickRecommended, sensitivityAllowed, type RecommendationContext, type ScorableQuestion,
} from '../lib/recommend';
import { register } from '../lib/router';

/** The couple shares one calendar day, taken from the couple's configured time zone (creator fallback). */
export async function coupleDate(env: Env, coupleId: string) {
  const r = await first<{ time_zone: string | null; creator_tz: string | null }>(env,
    'SELECT c.time_zone, p.time_zone AS creator_tz FROM couples c LEFT JOIN user_profiles p ON p.user_id=c.created_by WHERE c.id=?', coupleId);
  return dateInZone(Date.now(), r?.time_zone || r?.creator_tz || 'UTC');
}

/**
 * The only query that reads answers. The spouse's body is selected only when the reader has also answered AND the
 * server has recorded the reveal event, so no request parameter or client change can reveal it early.
 */
const dailySelect = `
  SELECT d.id, d.local_date, d.status, d.revealed_at, q.id AS question_id, q.category_key, q.text,
    q.subcategory, q.sensitivity, q.estimated_seconds, q.illustration, q.follow_up,
    q.activity_type, q.interaction_type, q.choice_options, q.modes, q.completion_rules, q.curated,
    mine.body AS my_body, mine.created_at AS my_at, mine.media_id AS my_media, mine.drawing_id AS my_drawing,
    mine.response_choice AS my_choice, mine.response_meta AS my_meta,
    theirs.id IS NOT NULL AS partner_answered,
    CASE WHEN d.revealed_at IS NOT NULL AND mine.id IS NOT NULL AND theirs.id IS NOT NULL THEN theirs.body END AS partner_body,
    CASE WHEN d.revealed_at IS NOT NULL AND mine.id IS NOT NULL AND theirs.id IS NOT NULL THEN theirs.media_id END AS partner_media,
    CASE WHEN d.revealed_at IS NOT NULL AND mine.id IS NOT NULL AND theirs.id IS NOT NULL THEN theirs.drawing_id END AS partner_drawing,
    CASE WHEN d.revealed_at IS NOT NULL AND mine.id IS NOT NULL AND theirs.id IS NOT NULL THEN theirs.response_choice END AS partner_choice,
    CASE WHEN d.revealed_at IS NOT NULL AND mine.id IS NOT NULL AND theirs.id IS NOT NULL THEN theirs.response_meta END AS partner_meta,
    draft.body AS draft_body,
    (SELECT reaction FROM question_answer_reactions r WHERE r.daily_question_id=d.id AND r.user_id=?1) AS my_reaction,
    (SELECT reaction FROM question_answer_reactions r WHERE r.daily_question_id=d.id AND r.user_id<>?1 LIMIT 1) AS partner_reaction
  FROM daily_questions d
  JOIN questions q ON q.id=d.question_id
  LEFT JOIN question_answers mine ON mine.daily_question_id=d.id AND mine.user_id=?1 AND mine.withdrawn_at IS NULL
  LEFT JOIN question_answers theirs ON theirs.daily_question_id=d.id AND theirs.user_id<>?1 AND theirs.withdrawn_at IS NULL
  LEFT JOIN question_drafts draft ON draft.daily_question_id=d.id AND draft.user_id=?1
  WHERE d.couple_id=?2`;

interface DailyRow {
  id: string; local_date: string; status: string; revealed_at: number | null; question_id: string; category_key: string; text: string;
  subcategory: string | null; sensitivity: string | null; estimated_seconds: number | null; illustration: string | null; follow_up: string | null;
  activity_type: string | null; interaction_type: string | null; choice_options: string | null; modes: string | null; completion_rules: string | null; curated: number | null;
  my_body: string | null; my_at: number | null; my_media: string | null; my_drawing: string | null; my_choice: string | null; my_meta: string | null;
  partner_answered: number; partner_body: string | null; partner_media: string | null; partner_drawing: string | null; partner_choice: string | null; partner_meta: string | null;
  draft_body: string | null; my_reaction: string | null; partner_reaction: string | null;
}

const safeJson = <T,>(value: string | null | undefined, fallback: T): T => { try { return value ? (JSON.parse(value) as T) : fallback; } catch { return fallback; } };

const toDaily = (r: DailyRow): DailyQuestion => {
  const revealed = r.revealed_at !== null && r.my_body !== null && r.partner_body !== null;
  return {
    id: r.id, date: r.local_date,
    question: {
      id: r.question_id, category: r.category_key, text: r.text, subcategory: r.subcategory ?? undefined,
      sensitivity: r.sensitivity ?? undefined, estimatedSeconds: r.estimated_seconds ?? undefined,
      illustration: r.illustration, followUp: r.follow_up,
      activityType: (r.activity_type as DailyQuestion['question']['activityType']) ?? 'open_question',
      interactionType: (r.interaction_type as DailyQuestion['question']['interactionType']) ?? 'text',
      choiceOptions: safeJson<string[] | null>(r.choice_options, null),
      modes: safeJson<DailyQuestion['question']['modes']>(r.modes, ['meaningful']),
      completionRules: safeJson<DailyQuestion['question']['completionRules']>(r.completion_rules, null),
      curated: Boolean(r.curated),
    },
    mine: r.my_body === null ? null : { body: r.my_body, answeredAt: r.my_at! },
    // Keep partner shape stable and content-free until reveal.
    partner: { answered: Boolean(r.partner_answered), body: r.partner_body },
    revealed,
    status: (r.status as DailyQuestion['status']) ?? 'active',
    draft: r.draft_body ?? '',
    reaction: r.my_reaction,
    partnerReaction: r.partner_reaction,
    myExtra: r.my_body === null ? undefined : { mediaId: r.my_media, drawingId: r.my_drawing, choice: r.my_choice },
    partnerExtra: revealed ? { mediaId: r.partner_media, drawingId: r.partner_drawing, choice: r.partner_choice } : null,
  };
};

async function contextFor(env: Env, coupleId: string): Promise<RecommendationContext> {
  const [skipped, completed, saved, recent] = await Promise.all([
    all<{ category_key: string; n: number }>(env, `SELECT q.category_key, COUNT(*) AS n FROM couple_seen_questions s JOIN questions q ON q.id=s.question_id WHERE s.couple_id=? AND s.reason='skipped' GROUP BY q.category_key`, coupleId),
    all<{ category_key: string; n: number }>(env, `SELECT q.category_key, COUNT(*) AS n FROM daily_questions d JOIN question_answers a ON a.daily_question_id=d.id JOIN questions q ON q.id=d.question_id WHERE d.couple_id=? AND a.withdrawn_at IS NULL GROUP BY q.category_key`, coupleId),
    all<{ category_key: string; n: number }>(env, `SELECT q.category_key, COUNT(*) AS n FROM saved_questions s JOIN questions q ON q.id=s.question_id WHERE s.user_id IN (SELECT user_id FROM couple_members WHERE couple_id=? AND status='active') GROUP BY q.category_key`, coupleId),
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

async function chooseQuestion(env: Env, coupleId: string, userId: string): Promise<{ id: string; text: string; category_key: string } | null> {
  const settings = await ensureRecommendationRow(env, coupleId);
  const ctx = await contextFor(env, coupleId);
  const feedback = await feedbackFor(env, coupleId);
  const seenRows = await all<{ question_id: string }>(env, 'SELECT question_id FROM couple_seen_questions WHERE couple_id=?', coupleId);
  const seen = new Set(seenRows.map((r) => r.question_id));
  const plus = (await entitlementsFor(env, userId)).includes('questions.library');
  const candidates = await all<Omit<ScorableQuestion, 'stages' | 'modes'> & { text: string; category_key: string; stages: string; modes: string; activity_type: string; estimated_seconds: number }>(env,
    `SELECT id, category_key, subcategory, text, emotional_depth, sensitivity, stages, modes, activity_type, estimated_seconds FROM questions
     WHERE status='published' AND review_status='approved' AND language='en' AND (?1=1 OR premium=0)`, plus ? 1 : 0);
  const mode = settings.dailyMode ?? 'meaningful';
  const modeFiltered = candidates.filter((q) => {
    const modes = safeJson<string[]>(q.modes, ['meaningful']);
    if (modes.includes(mode)) return true;
    // Quick mode also allows short 45-60s activities; other modes require explicit tagging.
    return mode === 'quick' && q.estimated_seconds <= 60;
  });
  const scoped = (modeFiltered.length ? modeFiltered : candidates)
    .filter((q) => sensitivityAllowed(q.sensitivity, settings.sensitivityPreference))
    .map((q) => ({ ...q, category: q.category_key, stages: safeJson<string[]>(q.stages, []), modes: safeJson<string[]>(q.modes, []) }));
  const picked = pickRecommended(scoped, settings, ctx, seen, Math.floor(Date.now() / 86_400_000), feedback);
  if (!picked) return null;
  return { id: picked.id, text: picked.text, category_key: picked.category_key };
}

async function ensureDaily(env: Env, coupleId: string, userId: string, date?: string): Promise<DailyRow> {
  const localDate = date ?? await coupleDate(env, coupleId);
  let row = await first<DailyRow>(env, `${dailySelect} AND d.local_date=?3`, userId, coupleId, localDate);
  if (row && row.status !== 'active') {
    // A skipped day is seamlessly replaced with a fresh question when one is available.
    if (await first(env, 'SELECT 1 AS ok FROM question_answers WHERE daily_question_id=? AND withdrawn_at IS NULL', row.id)) {
      // Cannot replace after an answer survived (defensive; skip deletes answers).
      throw new ApiError(409, 'question_skipped', 'This question was skipped');
    }
    const next = await chooseQuestion(env, coupleId, userId);
    if (next) {
      const now = Date.now();
      await env.DB.batch([
        stmt(env, "UPDATE daily_questions SET question_id=?, status='active', skipped_at=NULL, skipped_by=NULL, replaced_at=?, revealed_at=NULL WHERE id=? AND couple_id=? AND status='skipped'", next.id, now, row.id, coupleId),
        stmt(env, "DELETE FROM question_drafts WHERE daily_question_id=?", row.id),
        stmt(env, "DELETE FROM question_answer_reactions WHERE daily_question_id=?", row.id),
        stmt(env, "INSERT OR IGNORE INTO couple_seen_questions (couple_id,question_id,reason,created_at) SELECT ?,?,'assigned',? WHERE EXISTS (SELECT 1 FROM daily_questions WHERE id=? AND question_id=?)", coupleId, next.id, now, row.id, next.id),
      ]);
      row = await first<DailyRow>(env, `${dailySelect} AND d.id=?3`, userId, coupleId, row.id);
    }
  }
  if (!row) {
    const chosen = await chooseQuestion(env, coupleId, userId);
    if (!chosen) throw new ApiError(404, 'no_question', 'There are no new questions yet');
    const id = uid();
    const now = Date.now();
    // Both spouses racing here is fine: UNIQUE(couple_id, local_date) lets one insert win and both read that row.
    const inserted = await stmt(env,
      `INSERT OR IGNORE INTO daily_questions (id,couple_id,question_id,local_date,status,source,created_at) VALUES (?,?,?,?,'active','daily',?)`,
      id, coupleId, chosen.id, localDate, now).run();
    if (inserted.meta.changes) {
      await run(env, 'INSERT OR IGNORE INTO couple_seen_questions (couple_id,question_id,reason,created_at) VALUES (?,?,?,?)', coupleId, chosen.id, 'assigned', now);
      await track(env, 'daily_question_opened', userId, coupleId);
    }
    row = await first<DailyRow>(env, `${dailySelect} AND d.local_date=?3`, userId, coupleId, localDate);
  }
  if (!row) throw new ApiError(404, 'no_question', 'There are no new questions yet');
  return row;
}

async function followsFor(env: Env, coupleId: string, dailyId: string) {
  const rows = await all<{ id: string; user_id: string; body: string; created_at: number }>(env,
    "SELECT id,user_id,body,created_at FROM connection_reflections WHERE couple_id=? AND source_type='question_followup' AND source_id=? AND visibility='shared' ORDER BY created_at", coupleId, dailyId);
  return rows.map((r) => ({ id: r.id, authorId: r.user_id, body: r.body, createdAt: r.created_at }));
}

/** Shared skip/replace implementation. Removes draft answers and assigns a fresh question without penalty. */
async function skipDaily(env: Env, userId: string, coupleId: string, dailyId: string, reason: string) {
  const row = await first<{ id: string; question_id: string; revealed_at: number | null; local_date: string }>(env,
    'SELECT id,question_id,revealed_at,local_date FROM daily_questions WHERE id=? AND couple_id=?', dailyId, coupleId);
  if (!row) throw notFound();
  if (row.revealed_at !== null) throw new ApiError(409, 'already_revealed', 'This question has already been revealed');
  const now = Date.now();
  await env.DB.batch([
    stmt(env, 'DELETE FROM question_answers WHERE daily_question_id=?', dailyId),
    stmt(env, 'DELETE FROM question_drafts WHERE daily_question_id=?', dailyId),
    stmt(env, 'DELETE FROM question_answer_reactions WHERE daily_question_id=?', dailyId),
    stmt(env, 'DELETE FROM answer_reveal_events WHERE daily_question_id=?', dailyId),
    stmt(env, "UPDATE daily_questions SET status='skipped', skipped_at=?, skipped_by=? WHERE id=? AND couple_id=?", now, userId, dailyId, coupleId),
    stmt(env, "INSERT INTO couple_seen_questions (couple_id,question_id,reason,created_at) VALUES (?,?,?,?) ON CONFLICT (couple_id,question_id) DO UPDATE SET reason='skipped'", coupleId, row.question_id, 'skipped', now),
  ]);
  const next = await chooseQuestion(env, coupleId, userId);
  if (next) {
    await env.DB.batch([
      stmt(env, "UPDATE daily_questions SET question_id=?, status='active', skipped_at=NULL, skipped_by=NULL, replaced_at=?, revealed_at=NULL WHERE id=? AND couple_id=? AND status='skipped'", next.id, now, dailyId, coupleId),
      stmt(env, "INSERT OR IGNORE INTO couple_seen_questions (couple_id,question_id,reason,created_at) VALUES (?,?,?,?)", coupleId, next.id, 'assigned', now),
    ]);
  }
  await recordConnectionEvent(env, { coupleId, actorId: userId, kind: 'question_skipped', refId: dailyId, title: reason === 'prefer_another' ? 'A different question was chosen' : 'A question was skipped' });
  await track(env, 'question_skipped', userId, coupleId);
  await publish(env, coupleId, 'question.replaced', userId, { dailyId });
  await publish(env, coupleId, 'question.skipped', userId, { dailyId });
  const read = await first<DailyRow>(env, `${dailySelect} AND d.id=?3`, userId, coupleId, dailyId);
  return { daily: read ? toDaily(read) : null, skipped: true };
}

export function connectRoutes(app: Hono<AppEnv>) {
  register(app, { method: 'get', path: '/questions/daily', summary: "Today's activity with redacted spouse answer", auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await ensureDaily(c.env, c.get('coupleId'), c.get('userId'));
    const settings = await ensureRecommendationRow(c.env, c.get('coupleId'));
    return c.json({ ...toDaily(row), mode: settings.dailyMode ?? 'meaningful', revealStyle: settings.revealStyle ?? 'envelopes' });
  });

  register(app, { method: 'post', path: '/questions/daily/skip', summary: 'Skip or replace today\'s question without penalty', auth: 'couple', body: questionSkipSchema }, requireUser, requireCouple(), async (c) => {
    const { reason } = await readBody(c, questionSkipSchema);
    const row = await ensureDaily(c.env, c.get('coupleId'), c.get('userId'));
    return c.json(await skipDaily(c.env, c.get('userId'), c.get('coupleId'), row.id, reason));
  });

  register(app, { method: 'post', path: '/questions/daily/replace', summary: 'Request another question for today', auth: 'couple', body: questionSkipSchema }, requireUser, requireCouple(), async (c) => {
    await readBody(c, questionSkipSchema);
    const row = await ensureDaily(c.env, c.get('coupleId'), c.get('userId'));
    return c.json(await skipDaily(c.env, c.get('userId'), c.get('coupleId'), row.id, 'prefer_another'));
  });

  register(app, { method: 'get', path: '/questions/history', summary: 'Past questions and revealed exchanges, same redaction', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const { cursor, limit } = validate(pageSchema, c.req.query());
    const base = dailySelect.replace('SELECT d.id,', 'SELECT d.rowid AS rowid_, d.id,');
    const rows = await all<DailyRow & { rowid_: number }>(c.env,
      `${base} AND d.status='active' AND (?3 IS NULL OR d.rowid<?3) ORDER BY d.rowid DESC LIMIT ?4`,
      c.get('userId'), c.get('coupleId'), cursor ?? null, limit);
    const items = await Promise.all(rows.map(async (r) => ({ ...toDaily(r), followUps: await followsFor(c.env, c.get('coupleId'), r.id) })));
    return c.json<Page<DailyQuestion>>({ items, nextCursor: rows.length === limit ? String(rows.at(-1)!.rowid_) : null });
  });

  const resolveAnswer = async (env: Env, userId: string, coupleId: string, questionId: string, input: { body: string; mediaId?: string | null; drawingId?: string | null; choice?: string | null }) => {
    const q = await first<{ interaction_type: string; activity_type: string; choice_options: string | null; completion_rules: string | null }>(env,
      'SELECT interaction_type,activity_type,choice_options,completion_rules FROM questions WHERE id=?', questionId);
    const interaction = q?.interaction_type ?? 'text';
    const options = safeJson<string[]>(q?.choice_options, []);
    const rules = safeJson<{ mode?: string; requireText?: boolean }>(q?.completion_rules, {});
    let body = input.body ?? '';
    const mediaId: string | null = input.mediaId ?? null;
    const drawingId: string | null = input.drawingId ?? null;
    const choice: string | null = input.choice ?? null;
    if (interaction === 'choice' && choice) {
      if (options.length && !options.includes(choice)) throw new ApiError(400, 'validation_failed', 'Choose one of the available options');
      body = body || choice;
    } else if ((interaction === 'photo' || interaction === 'voice') && mediaId) {
      const media = await first<{ mime: string }>(env, 'SELECT mime FROM media_assets WHERE id=? AND couple_id=?', mediaId, coupleId);
      if (!media) throw new ApiError(400, 'invalid_media', 'That attachment is not part of your private space');
      if (interaction === 'photo' && !media.mime.startsWith('image/')) throw new ApiError(400, 'validation_failed', 'Choose an image for this activity');
      if (interaction === 'voice' && !media.mime.startsWith('audio/')) throw new ApiError(400, 'validation_failed', 'Record a voice reflection for this activity');
    } else if (interaction === 'drawing' && drawingId) {
      const drawing = await first<{ id: string }>(env, "SELECT id FROM drawings WHERE id=? AND couple_id=? AND author_id=? AND status<>'deleted'", drawingId, coupleId, userId);
      if (!drawing) throw new ApiError(400, 'invalid_drawing', 'That drawing is not available');
      body = body || 'A drawing for you';
    } else if (interaction === 'check') {
      body = body || 'Done';
    } else if (!body.trim()) {
      // Text fallback keeps older clients and text-only answers working for every activity type.
      if (interaction === 'choice') throw new ApiError(400, 'validation_failed', 'Choose one of the available options');
      if (interaction === 'photo') throw new ApiError(400, 'validation_failed', 'Add a photo for this activity');
      if (interaction === 'voice') throw new ApiError(400, 'validation_failed', 'Record a voice reflection for this activity');
      if (interaction === 'drawing') throw new ApiError(400, 'validation_failed', 'Create a small drawing for this activity');
      if (rules.requireText !== false) throw new ApiError(400, 'validation_failed', 'Write a few words before sharing');
      body = 'Done';
    }
    return { body: body.trim(), mediaId, drawingId, choice, meta: q ? JSON.stringify({ activityType: q.activity_type, interactionType: interaction }) : null };
  };

  register(app, { method: 'post', path: '/answers/:dailyId', summary: 'Submit answer. Mutual reveal is authorized only when both spouses have answered', auth: 'couple', body: answerSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, answerSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const dailyId = c.req.param('dailyId')!;
    const daily = await first<{ status: string; revealed_at: number | null; question_id: string }>(c.env, 'SELECT status,revealed_at,question_id FROM daily_questions WHERE id=? AND couple_id=?', dailyId, coupleId);
    if (!daily) throw notFound();
    if (daily.status !== 'active') throw new ApiError(409, 'question_skipped', 'This question was skipped');
    if (daily.revealed_at !== null) {
      if (await first(c.env, 'SELECT 1 AS ok FROM question_answers WHERE daily_question_id=? AND user_id=? AND withdrawn_at IS NULL', dailyId, userId)) {
        throw new ApiError(409, 'already_revealed', 'This answer has already been revealed');
      }
    }
    const now = Date.now();
    const resolved = await resolveAnswer(c.env, userId, coupleId, daily.question_id, input);
    try {
      await run(c.env, 'INSERT INTO question_answers (id,couple_id,daily_question_id,user_id,body,media_id,drawing_id,response_choice,response_meta,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
        uid(), coupleId, dailyId, userId, resolved.body, resolved.mediaId, resolved.drawingId, resolved.choice, resolved.meta, now, now);
    } catch (error) {
      if (isUnique(error, 'question_answers')) throw new ApiError(409, 'already_answered', 'You have already answered this question');
      throw error;
    }
    // Concurrent safe: the conditional update fires once; the reveal event row is unique per daily question.
    const revealed = await run(c.env,
      'UPDATE daily_questions SET revealed_at=?1 WHERE id=?2 AND revealed_at IS NULL AND (SELECT COUNT(*) FROM question_answers WHERE daily_question_id=?2 AND withdrawn_at IS NULL)=2', now, dailyId);
    const didReveal = Boolean(revealed.meta.changes);
    await track(c.env, 'question_answered', userId, coupleId);
    if (didReveal) {
      await run(c.env, 'INSERT OR IGNORE INTO answer_reveal_events (id,couple_id,daily_question_id,trigger_user_id,revealed_at) VALUES (?,?,?,?,?)', uid(), coupleId, dailyId, userId, now);
      await stmt(c.env,
        `INSERT OR IGNORE INTO reward_transactions (id,couple_id,actor_id,currency,amount,reason,dedupe_key,created_at)
         SELECT ?,?,?,currency,amount,key,?,? FROM reward_definitions WHERE key='daily_question_revealed'`,
        uid(), coupleId, userId, `question:${dailyId}`, now).run();
      await track(c.env, 'daily_activity_completed', userId, coupleId);
      await track(c.env, 'mutual_reveal_completed', userId, coupleId);
      const q = await first<{ text: string }>(c.env, 'SELECT q.text FROM daily_questions d JOIN questions q ON q.id=d.question_id WHERE d.id=?', dailyId);
      await recordConnectionEvent(c.env, { coupleId, actorId: userId, kind: 'question_revealed', refId: dailyId, title: 'You both answered a question', detail: q?.text.slice(0, 140) ?? null });
    }
    const partnerId = c.get('partnerId');
    if (partnerId) {
      const category = didReveal ? 'answers_ready' : 'partner_answer';
      await notify(c.env, { userId: partnerId, coupleId, category, route: '/connect/question' });
    }
    await publish(c.env, coupleId, didReveal ? 'question.revealed' : 'question.answered', userId, { dailyId });
    const row = await first<DailyRow>(c.env, `${dailySelect} AND d.id=?3`, userId, coupleId, dailyId);
    return c.json(toDaily(row!), 201);
  });

  register(app, { method: 'put', path: '/answers/:dailyId', summary: 'Edit an answer before mutual reveal', auth: 'couple', body: answerSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, answerSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const dailyId = c.req.param('dailyId')!;
    const daily = await first<{ revealed_at: number | null; status: string; question_id: string }>(c.env, 'SELECT revealed_at,status,question_id FROM daily_questions WHERE id=? AND couple_id=?', dailyId, coupleId);
    if (!daily) throw notFound();
    if (daily.revealed_at !== null) throw new ApiError(409, 'already_revealed', 'Answers cannot be changed after the reveal');
    if (daily.status !== 'active') throw new ApiError(409, 'question_skipped', 'This question was skipped');
    const resolved = await resolveAnswer(c.env, userId, coupleId, daily.question_id, input);
    const res = await run(c.env, 'UPDATE question_answers SET body=?, media_id=?, drawing_id=?, response_choice=?, response_meta=?, updated_at=? WHERE daily_question_id=? AND user_id=? AND withdrawn_at IS NULL',
      resolved.body, resolved.mediaId, resolved.drawingId, resolved.choice, resolved.meta, Date.now(), dailyId, userId);
    if (!res.meta.changes) throw notFound();
    await run(c.env, 'DELETE FROM question_drafts WHERE daily_question_id=? AND user_id=?', dailyId, userId);
    await publish(c.env, coupleId, 'answer.updated', userId, { dailyId });
    const row = await first<DailyRow>(c.env, `${dailySelect} AND d.id=?3`, userId, coupleId, dailyId);
    return c.json(toDaily(row!));
  });

  register(app, { method: 'delete', path: '/answers/:dailyId', summary: 'Withdraw an answer before mutual reveal', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const dailyId = c.req.param('dailyId')!;
    const daily = await first<{ revealed_at: number | null }>(c.env, 'SELECT revealed_at FROM daily_questions WHERE id=? AND couple_id=?', dailyId, coupleId);
    if (!daily) throw notFound();
    if (daily.revealed_at !== null) throw new ApiError(409, 'already_revealed', 'Answers cannot be withdrawn after the reveal');
    await run(c.env, 'DELETE FROM question_answers WHERE daily_question_id=? AND user_id=?', dailyId, userId);
    await publish(c.env, coupleId, 'answer.withdrawn', userId, { dailyId });
    return c.body(null, 204);
  });

  register(app, { method: 'put', path: '/questions/daily/:dailyId/draft', summary: 'Save a private answer draft', auth: 'couple', body: answerDraftSchema }, requireUser, requireCouple(), async (c) => {
    const { body } = await readBody(c, answerDraftSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const dailyId = c.req.param('dailyId')!;
    const daily = await first<{ status: string; revealed_at: number | null }>(c.env, 'SELECT status,revealed_at FROM daily_questions WHERE id=? AND couple_id=?', dailyId, coupleId);
    if (!daily) throw notFound();
    if (daily.status !== 'active' || daily.revealed_at !== null) throw new ApiError(409, 'not_draftable', 'This question can no longer take a draft');
    const now = Date.now();
    await run(c.env,
      `INSERT INTO question_drafts (id,couple_id,daily_question_id,user_id,body,created_at,updated_at) VALUES (?,?,?,?,?,?,?)
       ON CONFLICT (daily_question_id,user_id) DO UPDATE SET body=excluded.body, updated_at=excluded.updated_at`,
      uid(), coupleId, dailyId, userId, body, now, now);
    return c.json({ saved: true, updatedAt: now });
  });

  register(app, { method: 'delete', path: '/questions/daily/:dailyId/draft', summary: 'Discard a draft', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const dailyId = c.req.param('dailyId')!;
    const exists = await first(c.env, 'SELECT 1 AS ok FROM daily_questions WHERE id=? AND couple_id=?', dailyId, c.get('coupleId'));
    if (!exists) throw notFound();
    await run(c.env, 'DELETE FROM question_drafts WHERE daily_question_id=? AND user_id=?', dailyId, c.get('userId'));
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/questions/:dailyId/reaction', summary: 'React to a revealed exchange', auth: 'couple', body: questionReactionSchema }, requireUser, requireCouple(), async (c) => {
    const { reaction } = await readBody(c, questionReactionSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const dailyId = c.req.param('dailyId')!;
    const daily = await first<{ revealed_at: number | null }>(c.env, 'SELECT revealed_at FROM daily_questions WHERE id=? AND couple_id=?', dailyId, coupleId);
    if (!daily) throw notFound();
    if (daily.revealed_at === null) throw new ApiError(403, 'not_revealed', 'Answers are not ready to react to yet');
    const now = Date.now();
    await run(c.env,
      `INSERT INTO question_answer_reactions (daily_question_id,user_id,reaction,created_at,updated_at) VALUES (?,?,?,?,?)
       ON CONFLICT (daily_question_id,user_id) DO UPDATE SET reaction=excluded.reaction, updated_at=excluded.updated_at`,
      dailyId, userId, reaction, now, now);
    await publish(c.env, coupleId, 'question.reaction', userId, { dailyId });
    return c.json({ dailyId, reaction });
  });

  register(app, { method: 'post', path: '/questions/:dailyId/follow-ups', summary: 'Continue the conversation after reveal', auth: 'couple', body: answerFollowUpSchema }, requireUser, requireCouple(), async (c) => {
    const { body } = await readBody(c, answerFollowUpSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const dailyId = c.req.param('dailyId')!;
    const daily = await first<{ revealed_at: number | null }>(c.env, 'SELECT revealed_at FROM daily_questions WHERE id=? AND couple_id=?', dailyId, coupleId);
    if (!daily) throw notFound();
    if (daily.revealed_at === null) throw new ApiError(403, 'not_revealed', 'You can continue the conversation after the reveal');
    const id = uid();
    const now = Date.now();
    await run(c.env,
      "INSERT INTO connection_reflections (id,couple_id,user_id,source_type,source_id,body,visibility,created_at,updated_at) VALUES (?,?,?,'question_followup',?,?,'shared',?,?)",
      id, coupleId, userId, dailyId, body, now, now);
    await run(c.env, "INSERT INTO connection_events (id,couple_id,actor_id,kind,ref_id,title,visibility,created_at) VALUES (?,?,?,'question_conversation',?,?,'shared',?)", uid(), coupleId, userId, dailyId, 'Continued a question conversation', now);
    await publish(c.env, coupleId, 'activity.created', userId, { dailyId });
    return c.json({ id, authorId: userId, body, createdAt: now }, 201);
  });

  register(app, { method: 'get', path: '/questions/:dailyId/follow-ups', summary: 'Follow-up messages on a revealed exchange', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const dailyId = c.req.param('dailyId')!;
    const daily = await first<{ revealed_at: number | null }>(c.env, 'SELECT revealed_at FROM daily_questions WHERE id=? AND couple_id=?', dailyId, c.get('coupleId'));
    if (!daily) throw notFound();
    if (daily.revealed_at === null) return c.json({ items: [] });
    return c.json({ items: await followsFor(c.env, c.get('coupleId'), dailyId) });
  });

  register(app, { method: 'post', path: '/questions/:id/favorite', summary: 'Favorite a library question', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const questionId = c.req.param('id')!;
    if (!(await first(c.env, "SELECT 1 AS ok FROM questions WHERE id=? AND status='published'", questionId))) throw notFound();
    await run(c.env, 'INSERT OR IGNORE INTO question_favorites (user_id,question_id,created_at) VALUES (?,?,?)', c.get('userId'), questionId, Date.now());
    return c.body(null, 204);
  });

  register(app, { method: 'delete', path: '/questions/:id/favorite', summary: 'Remove favorite', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    await run(c.env, 'DELETE FROM question_favorites WHERE user_id=? AND question_id=?', c.get('userId'), c.req.param('id'));
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/questions/:id/save', summary: 'Save a library question', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const questionId = c.req.param('id')!;
    if (!(await first(c.env, "SELECT 1 AS ok FROM questions WHERE id=? AND status='published'", questionId))) throw notFound();
    await run(c.env, 'INSERT OR IGNORE INTO saved_questions (user_id,question_id,created_at) VALUES (?,?,?)', c.get('userId'), questionId, Date.now());
    return c.body(null, 204);
  });

  register(app, { method: 'delete', path: '/questions/:id/save', summary: 'Remove saved question', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    await run(c.env, 'DELETE FROM saved_questions WHERE user_id=? AND question_id=?', c.get('userId'), c.req.param('id'));
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/questions/:id/report', summary: 'Report an uncomfortable or unclear question', auth: 'couple', body: questionFeedbackSchema }, requireUser, requireCouple(), async (c) => {
    const { reason, note } = await readBody(c, questionFeedbackSchema);
    const questionId = c.req.param('id')!;
    if (!(await first(c.env, 'SELECT 1 AS ok FROM questions WHERE id=?', questionId))) throw notFound();
    const id = uid();
    await run(c.env, 'INSERT INTO question_reports (id,reporter_id,question_id,reason,note,created_at) VALUES (?,?,?,?,?,?)', id, c.get('userId'), questionId, reason, note ?? null, Date.now());
    await run(c.env, 'INSERT INTO content_reports (id,reporter_id,target_type,target_id,reason,created_at) VALUES (?,?,?,?,?,?)', uid(), c.get('userId'), 'question', questionId, reason, Date.now());
    return c.json({ id }, 201);
  });

  // Optional additional questions answered with the same secure mutual reveal rules.
  const extraSchema = z.object({ questionId: z.string().min(1).max(64) });
  const extraAnswerSchema = z.object({ body: z.string().trim().min(1).max(2000) });
  const extraSelect = `
    SELECT a.id, a.question_id, a.created_at, q.category_key, q.text, q.subcategory, q.sensitivity, q.follow_up,
      mine.body AS my_body, mine.created_at AS my_at,
      theirs.id IS NOT NULL AS partner_answered,
      CASE WHEN mine.id IS NOT NULL AND theirs.id IS NOT NULL THEN theirs.body END AS partner_body
    FROM question_assignments a JOIN questions q ON q.id=a.question_id
    LEFT JOIN question_assignment_answers mine ON mine.assignment_id=a.id AND mine.user_id=?1
    LEFT JOIN question_assignment_answers theirs ON theirs.assignment_id=a.id AND theirs.user_id<>?1
    WHERE a.couple_id=?2`;
  const toExtra = (r: { id: string; question_id: string; created_at: number; category_key: string; text: string; subcategory: string | null; sensitivity: string | null; follow_up: string | null; my_body: string | null; my_at: number | null; partner_answered: number; partner_body: string | null }) => ({
    id: r.id, questionId: r.question_id, question: { id: r.question_id, category: r.category_key, text: r.text, subcategory: r.subcategory ?? undefined, sensitivity: r.sensitivity ?? undefined, followUp: r.follow_up },
    mine: r.my_body === null ? null : { body: r.my_body, answeredAt: r.my_at! },
    partner: { answered: Boolean(r.partner_answered), body: r.partner_body },
    revealed: r.my_body !== null && r.partner_body !== null, createdAt: r.created_at,
  });

  register(app, { method: 'get', path: '/questions/extra', summary: 'Optional additional questions for this couple', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<Parameters<typeof toExtra>[0]>(c.env, `${extraSelect} ORDER BY a.created_at DESC LIMIT 20`, c.get('userId'), c.get('coupleId'));
    return c.json({ items: rows.map(toExtra) });
  });

  register(app, { method: 'post', path: '/questions/extra', summary: 'Start an optional extra question', auth: 'couple', body: extraSchema }, requireUser, requireCouple(), async (c) => {
    const { questionId } = await readBody(c, extraSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const q = await first<{ id: string; status: string; review_status: string; sensitivity: string }>(c.env, 'SELECT id,status,review_status,sensitivity FROM questions WHERE id=?', questionId);
    if (!q || q.status !== 'published' || q.review_status !== 'approved') throw notFound();
    const settings = await ensureRecommendationRow(c.env, coupleId);
    if (!sensitivityAllowed(q.sensitivity, settings.sensitivityPreference)) throw new ApiError(403, 'sensitivity_blocked', 'This question is outside your sensitivity setting');
    const existing = await first<{ id: string }>(c.env, 'SELECT id FROM question_assignments WHERE couple_id=? AND question_id=? ORDER BY created_at DESC LIMIT 1', coupleId, questionId);
    let id = existing?.id;
    if (!id) {
      id = uid();
      await run(c.env, "INSERT INTO question_assignments (id,couple_id,question_id,kind,assigned_by,created_at) VALUES (?,?,?,'extra',?,?)", id, coupleId, questionId, userId, Date.now());
    }
    const row = await first<Parameters<typeof toExtra>[0]>(c.env, `${extraSelect} AND a.id=?3`, userId, coupleId, id);
    return c.json(toExtra(row!), 201);
  });

  register(app, { method: 'post', path: '/questions/extra/:id/answer', summary: 'Answer an optional extra question', auth: 'couple', body: extraAnswerSchema }, requireUser, requireCouple(), async (c) => {
    const { body } = await readBody(c, extraAnswerSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const id = c.req.param('id')!;
    if (!(await first(c.env, 'SELECT 1 AS ok FROM question_assignments WHERE id=? AND couple_id=?', id, coupleId))) throw notFound();
    try {
      await run(c.env, 'INSERT INTO question_assignment_answers (id,assignment_id,couple_id,user_id,body,created_at,updated_at) VALUES (?,?,?,?,?,?,?)', uid(), id, coupleId, userId, body, Date.now(), Date.now());
    } catch (error) {
      if (isUnique(error, 'question_assignment_answers')) throw new ApiError(409, 'already_answered', 'You have already answered this question');
      throw error;
    }
    await publish(c.env, coupleId, 'question.answered', userId, { assignmentId: id });
    const row = await first<Parameters<typeof toExtra>[0]>(c.env, `${extraSelect} AND a.id=?3`, userId, coupleId, id);
    return c.json(toExtra(row!), 201);
  });
}

/** Convenience wrapper used by the Connect overview. */
export async function loadDaily(env: Env, userId: string, coupleId: string): Promise<DailyQuestion> {
  return toDaily(await ensureDaily(env, coupleId, userId));
}

// Kept for modules that still import mood helpers from this route file.
export const legacyMoodHelpers = { moodSchema, coupleDate };
