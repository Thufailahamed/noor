import { addDays, dateInZone } from '@noor-together/shared-utils';
import type { EmotionalReflection, Mood, MoodEntry } from '@noor-together/types';
import { moodReactionSchema, moodSchema, moodUpdateSchema, reflectionSchema, reflectionUpdateSchema } from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { notifySafe, recordConnectionEvent } from '../lib/connection';
import { all, first, run, track, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { register } from '../lib/router';

interface MoodRow {
  id: string; user_id: string; mood: string; note: string | null; intensity: number | null; support_preference: string | null;
  what_happened?: string | null; support_note?: string | null;
  visibility: 'private' | 'shared'; created_at: number;
}

const toMood = (r: MoodRow, reactions?: MoodEntry['reactions']): MoodEntry => ({
  id: r.id, userId: r.user_id, mood: r.mood, note: r.note, intensity: r.intensity, supportPreference: r.support_preference,
  whatHappened: r.what_happened ?? null, supportNote: r.support_note ?? null,
  visibility: r.visibility, createdAt: r.created_at, ...(reactions ? { reactions } : {}),
});

async function reactionsFor(env: Env, ids: string[]) {
  if (!ids.length) return new Map<string, NonNullable<MoodEntry['reactions']>>();
  const rows = await all<{ id: string; mood_entry_id: string; user_id: string; reaction: string; message: string | null; created_at: number }>(env,
    `SELECT id,mood_entry_id,user_id,reaction,message,created_at FROM mood_reactions WHERE mood_entry_id IN (${ids.map(() => '?').join(',')}) ORDER BY created_at`, ...ids);
  const map = new Map<string, NonNullable<MoodEntry['reactions']>>();
  for (const r of rows) {
    const list = map.get(r.mood_entry_id) ?? [];
    list.push({ id: r.id, userId: r.user_id, reaction: r.reaction, message: r.message, createdAt: r.created_at });
    map.set(r.mood_entry_id, list);
  }
  return map;
}

async function partnerMoodFor(env: Env, userId: string, coupleId: string): Promise<MoodEntry | null> {
  const row = await first<MoodRow & { partner_share: number }>(env,
    `SELECT m.id,m.user_id,m.mood,m.note,m.intensity,m.support_preference,m.what_happened,m.support_note,m.visibility,m.created_at, p.share_mood AS partner_share
     FROM mood_entries m JOIN user_preferences p ON p.user_id=m.user_id
     WHERE m.couple_id=? AND m.user_id<>? AND m.visibility='shared' AND m.deleted_at IS NULL AND p.share_mood=1
     ORDER BY m.created_at DESC LIMIT 1`, coupleId, userId);
  if (!row) return null;
  const reactions = await reactionsFor(env, [row.id]);
  return toMood(row, reactions.get(row.id) ?? []);
}

export function moodRoutes(app: Hono<AppEnv>) {
  register(app, { method: 'get', path: '/moods/definitions', summary: 'Mood illustrations and support preferences catalog', auth: 'user' }, requireUser, async (c) => {
    const [moods, supports] = await Promise.all([
      all<{ key: string; name: string; illustration: string; hue: string; position: number }>(c.env, 'SELECT key,name,illustration,hue,position FROM mood_definitions WHERE active=1 ORDER BY position'),
      all<{ key: string; label: string; description: string }>(c.env, 'SELECT key,label,description FROM mood_support_options WHERE active=1 ORDER BY position'),
    ]);
    return c.json({ moods, supports });
  });

  register(app, { method: 'get', path: '/moods', summary: "Recent moods, honouring sharing settings", auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<MoodRow>(c.env,
      `SELECT m.id,m.user_id,m.mood,m.note,m.intensity,m.support_preference,m.what_happened,m.support_note,m.visibility,m.created_at
       FROM mood_entries m JOIN user_preferences p ON p.user_id=m.user_id
       WHERE m.couple_id=? AND m.deleted_at IS NULL AND (m.user_id=? OR (m.visibility='shared' AND p.share_mood=1))
       ORDER BY m.created_at DESC LIMIT 30`, c.get('coupleId'), c.get('userId'));
    const reactions = await reactionsFor(c.env, rows.map((r) => r.id));
    return c.json({ items: rows.map((r) => toMood(r, reactions.get(r.id) ?? [])) satisfies Mood[] });
  });

  register(app, { method: 'get', path: '/moods/partner', summary: "Partner's most recent voluntarily shared mood", auth: 'couple' }, requireUser, requireCouple(), async (c) =>
    c.json({ mood: await partnerMoodFor(c.env, c.get('userId'), c.get('coupleId')) }));

  register(app, { method: 'post', path: '/moods', summary: 'Voluntary emotional check-in', auth: 'couple', body: moodSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, moodSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const pref = await first<{ share_mood: number }>(c.env, 'SELECT share_mood FROM user_preferences WHERE user_id=?', userId);
    const visibility = input.visibility ?? (pref?.share_mood ? 'shared' : 'private');
    const shares = visibility === 'shared' && Boolean(pref?.share_mood);
    const id = uid();
    const now = Date.now();
    await run(c.env,
      `INSERT INTO mood_entries (id,couple_id,user_id,mood,note,what_happened,intensity,support_preference,support_note,visibility,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      id, coupleId, userId, input.mood, input.note, input.whatHappened, input.intensity, input.supportPreference, input.supportNote, visibility, now, now);
    await track(c.env, 'mood_checkin_completed', userId, coupleId);
    if (shares) {
      await recordConnectionEvent(c.env, { coupleId, actorId: userId, kind: 'mood_shared', refId: id, title: 'Shared a mood check-in' });
      await notifySafe(c.env, { userId: c.get('partnerId'), coupleId, category: 'mood', route: '/connect/partner-mood' });
      await publish(c.env, coupleId, 'mood.updated', userId, { moodId: id });
    }
    return c.json({ ...toMood({ id, user_id: userId, mood: input.mood, note: input.note, what_happened: input.whatHappened, intensity: input.intensity, support_preference: input.supportPreference, support_note: input.supportNote, visibility, created_at: now }) }, 201);
  });

  register(app, { method: 'get', path: '/moods/history', summary: 'Personal emotional journal (own entries only)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const query = validate(z.object({
      mood: z.string().max(30).optional(), visibility: z.enum(['private', 'shared']).optional(),
      from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      limit: z.coerce.number().int().min(1).max(200).default(100),
    }), c.req.query());
    const userId = c.get('userId');
    const rows = await all<MoodRow>(c.env,
      `SELECT id,user_id,mood,note,what_happened,intensity,support_preference,support_note,visibility,created_at FROM mood_entries
       WHERE user_id=? AND deleted_at IS NULL AND (? IS NULL OR mood=?) AND (? IS NULL OR visibility=?)
       ORDER BY created_at DESC LIMIT ?`,
      userId, query.mood ?? null, query.mood ?? null, query.visibility ?? null, query.visibility ?? null, query.limit);
    const reactions = await reactionsFor(c.env, rows.map((r) => r.id));
    const journal = await all<{ id: string; user_id: string; mood_entry_id: string | null; body: string; visibility: 'private' | 'shared'; created_at: number }>(c.env,
      `SELECT id,user_id,mood_entry_id,body,visibility,created_at FROM emotional_reflections
       WHERE user_id=? ORDER BY created_at DESC LIMIT 100`, userId);
    const counts = await all<{ mood: string; count: number }>(c.env, 'SELECT mood, COUNT(*) AS count FROM mood_entries WHERE user_id=? AND deleted_at IS NULL GROUP BY mood ORDER BY count DESC', userId);
    const profile = await first<{ time_zone: string }>(c.env, 'SELECT time_zone FROM user_profiles WHERE user_id=?', userId);
    const today = dateInZone(Date.now(), profile?.time_zone ?? 'UTC');
    const weekStart = addDays(today, -6);
    const week = await first<{ shared: number; private_count: number }>(c.env,
      `SELECT COALESCE(SUM(CASE WHEN visibility='shared' THEN 1 ELSE 0 END),0) AS shared,
              COALESCE(SUM(CASE WHEN visibility='private' THEN 1 ELSE 0 END),0) AS private_count
       FROM mood_entries WHERE user_id=? AND deleted_at IS NULL AND substr(date(created_at/1000,'unixepoch'),1,10)>=?`, userId, weekStart);
    const topMood = counts.find((x) => rows.some((r) => r.mood === x.mood))?.mood ?? counts[0]?.mood ?? null;
    const ownReflections: EmotionalReflection[] = journal.map((r) => ({
      id: r.id, userId: r.user_id, moodEntryId: r.mood_entry_id, body: r.body, visibility: r.visibility, createdAt: r.created_at,
    }));
    return c.json({
      items: rows.map((r) => toMood(r, reactions.get(r.id) ?? [])),
      reflections: ownReflections,
      counts,
      weeklySummary: { shared: week?.shared ?? 0, private: week?.private_count ?? 0, topMood },
    });
  });

  register(app, { method: 'patch', path: '/moods/:id', summary: 'Update or change sharing of a check-in (owner only)', auth: 'couple', body: moodUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, moodUpdateSchema);
    const userId = c.get('userId');
    const id = c.req.param('id')!;
    const row = await first<{ id: string; visibility: string }>(c.env, 'SELECT id,visibility FROM mood_entries WHERE id=? AND user_id=? AND couple_id=? AND deleted_at IS NULL', id, userId, c.get('coupleId'));
    if (!row) throw notFound();
    if (input.visibility) {
      await run(c.env, 'UPDATE mood_entries SET visibility=?, updated_at=? WHERE id=?', input.visibility, Date.now(), id);
      if (input.visibility === 'private') {
        await run(c.env, 'DELETE FROM mood_reactions WHERE mood_entry_id=? AND user_id<>?', id, userId);
        await run(c.env, "DELETE FROM connection_events WHERE couple_id=? AND kind='mood_shared' AND ref_id=?", c.get('coupleId'), id);
      }
    }
    if (input.note !== undefined) await run(c.env, 'UPDATE mood_entries SET note=?, updated_at=? WHERE id=?', input.note, Date.now(), id);
    if (input.whatHappened !== undefined) await run(c.env, 'UPDATE mood_entries SET what_happened=?, updated_at=? WHERE id=?', input.whatHappened, Date.now(), id);
    if (input.intensity !== undefined) await run(c.env, 'UPDATE mood_entries SET intensity=?, updated_at=? WHERE id=?', input.intensity, Date.now(), id);
    if (input.supportPreference !== undefined) await run(c.env, 'UPDATE mood_entries SET support_preference=?, updated_at=? WHERE id=?', input.supportPreference, Date.now(), id);
    if (input.supportNote !== undefined) await run(c.env, 'UPDATE mood_entries SET support_note=?, updated_at=? WHERE id=?', input.supportNote, Date.now(), id);
    if (input.visibility || input.note !== undefined || input.whatHappened !== undefined || input.intensity !== undefined || input.supportPreference !== undefined || input.supportNote !== undefined) {
      await publish(c.env, c.get('coupleId'), 'mood.updated', userId, { moodId: id });
    }
    return c.json({ ok: true });
  });

  register(app, { method: 'delete', path: '/moods/:id', summary: 'Remove a check-in from shared view and journal', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const userId = c.get('userId');
    const id = c.req.param('id')!;
    const row = await first<{ id: string }>(c.env, 'SELECT id FROM mood_entries WHERE id=? AND user_id=? AND couple_id=? AND deleted_at IS NULL', id, userId, c.get('coupleId'));
    if (!row) throw notFound();
    await run(c.env, 'UPDATE mood_entries SET visibility=?, deleted_at=?, updated_at=? WHERE id=?', 'private', Date.now(), Date.now(), id);
    await run(c.env, 'DELETE FROM mood_reactions WHERE mood_entry_id=? AND user_id<>?', id, userId);
    await run(c.env, "DELETE FROM connection_events WHERE couple_id=? AND kind='mood_shared' AND ref_id=?", c.get('coupleId'), id);
    await publish(c.env, c.get('coupleId'), 'mood.updated', userId, { moodId: id });
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/moods/:id/reactions', summary: 'Supportive response to a shared mood', auth: 'couple', body: moodReactionSchema }, requireUser, requireCouple(), async (c) => {
    const { reaction, message } = await readBody(c, moodReactionSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const id = c.req.param('id')!;
    const row = await first<{ user_id: string; visibility: string }>(c.env,
      `SELECT m.user_id, m.visibility FROM mood_entries m JOIN user_preferences p ON p.user_id=m.user_id
       WHERE m.id=? AND m.couple_id=? AND m.deleted_at IS NULL AND m.visibility='shared' AND p.share_mood=1`, id, coupleId);
    if (!row) throw notFound();
    if (row.user_id === userId) throw new ApiError(400, 'own_mood', 'Choose a supportive gesture for your spouse instead');
    const rid = uid();
    const now = Date.now();
    await run(c.env, 'INSERT INTO mood_reactions (id,mood_entry_id,user_id,reaction,message,created_at) VALUES (?,?,?,?,?,?)', rid, id, userId, reaction, message, now);
    await recordConnectionEvent(c.env, { coupleId, actorId: userId, kind: 'mood_response', refId: id, title: 'Responded to a shared mood' });
    await publish(c.env, coupleId, 'mood.reaction', userId, { moodId: id });
    return c.json({ id: rid, userId, reaction, message, createdAt: now }, 201);
  });

  register(app, { method: 'get', path: '/moods/reflections', summary: 'Personal reflections and shared reflections with spouse', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<{ id: string; user_id: string; mood_entry_id: string | null; body: string; visibility: 'private' | 'shared'; created_at: number; updated_at: number }>(c.env,
      `SELECT id,user_id,mood_entry_id,body,visibility,created_at,updated_at FROM emotional_reflections
       WHERE couple_id=? AND (user_id=? OR visibility='shared') ORDER BY created_at DESC LIMIT 100`, c.get('coupleId'), c.get('userId'));
    const sharedConnection = await all<{ id: string; user_id: string; source_type: string; source_id: string | null; body: string; created_at: number; updated_at: number }>(c.env,
      "SELECT id,user_id,source_type,source_id,body,created_at,updated_at FROM connection_reflections WHERE couple_id=? AND visibility='shared' ORDER BY created_at DESC LIMIT 50", c.get('coupleId'));
    return c.json({
      items: rows.map((r) => ({ id: r.id, userId: r.user_id, moodEntryId: r.mood_entry_id, body: r.body, visibility: r.visibility, createdAt: r.created_at, updatedAt: r.updated_at })),
      shared: sharedConnection.map((r) => ({ id: r.id, userId: r.user_id, sourceType: r.source_type, sourceId: r.source_id, body: r.body, createdAt: r.created_at })),
    });
  });

  register(app, { method: 'post', path: '/moods/reflections', summary: 'Write a private or shared reflection', auth: 'couple', body: reflectionSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, reflectionSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    if (input.moodEntryId && !(await first(c.env, 'SELECT 1 AS ok FROM mood_entries WHERE id=? AND user_id=?', input.moodEntryId, userId))) throw notFound();
    const id = uid();
    const now = Date.now();
    if (input.sourceType) {
      await run(c.env, 'INSERT INTO connection_reflections (id,couple_id,user_id,source_type,source_id,body,visibility,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)',
        id, coupleId, userId, input.sourceType, input.sourceId ?? null, input.body, input.visibility, now, now);
    }
    if (input.moodEntryId || !input.sourceType) {
      await run(c.env, 'INSERT INTO emotional_reflections (id,couple_id,user_id,mood_entry_id,body,visibility,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)',
        uid(), coupleId, userId, input.moodEntryId ?? null, input.body, input.visibility, now, now);
    }
    if (input.visibility === 'shared') {
      await recordConnectionEvent(c.env, { coupleId, actorId: userId, kind: 'reflection_shared', refId: id, title: 'Shared a reflection' });
      await publish(c.env, coupleId, 'activity.created', userId, { reflectionId: id });
    }
    return c.json({ id, body: input.body, visibility: input.visibility, createdAt: now }, 201);
  });

  register(app, { method: 'patch', path: '/moods/reflections/:id', summary: 'Edit a reflection (owner only)', auth: 'couple', body: reflectionUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, reflectionUpdateSchema);
    const userId = c.get('userId');
    const id = c.req.param('id')!;
    const table = await first<{ table_name: 'e' | 'c' }>(c.env,
      'SELECT table_name FROM (SELECT \'e\' AS table_name,id,user_id,couple_id FROM emotional_reflections UNION ALL SELECT \'c\',id,user_id,couple_id FROM connection_reflections) WHERE id=? AND couple_id=? AND user_id=?', id, c.get('coupleId'), userId);
    if (!table) throw notFound();
    const tbl = table.table_name === 'e' ? 'emotional_reflections' : 'connection_reflections';
    if (input.body !== undefined) await run(c.env, `UPDATE ${tbl} SET body=?, updated_at=? WHERE id=?`, input.body, Date.now(), id);
    if (input.visibility !== undefined) await run(c.env, `UPDATE ${tbl} SET visibility=?, updated_at=? WHERE id=?`, input.visibility, Date.now(), id);
    return c.json({ ok: true });
  });

  register(app, { method: 'delete', path: '/moods/reflections/:id', summary: 'Delete a reflection (owner only)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const userId = c.get('userId');
    const id = c.req.param('id')!;
    const [e, cr] = await Promise.all([
      run(c.env, 'DELETE FROM emotional_reflections WHERE id=? AND user_id=? AND couple_id=?', id, userId, c.get('coupleId')),
      run(c.env, 'DELETE FROM connection_reflections WHERE id=? AND user_id=? AND couple_id=?', id, userId, c.get('coupleId')),
    ]);
    if (!e.meta.changes && !cr.meta.changes) throw notFound();
    return c.body(null, 204);
  });
}
