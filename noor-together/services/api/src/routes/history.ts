import { daysBetween, isTimeZone, dateInZone } from '@noor-together/shared-utils';
import type { ConnectionSettings, ConnectionEvent, CoupleJourney, EmotionalInteraction, LoveNote, MoodEntry } from '@noor-together/types';
import { connectionSettingsSchema, memorySaveSchema } from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { coupleTimeZone, notifySafe } from '../lib/connection';
import { all, first, run, track, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { ensureRecommendationRow } from '../lib/recommend';
import { register } from '../lib/router';
import { loadDaily } from './connect';
import { buildInbox } from './inbox';

export function historyRoutes(app: Hono<AppEnv>) {
  register(app, { method: 'get', path: '/connection/overview', summary: 'Aggregated Connect tab data (authorization applied per section)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const partnerId = c.get('partnerId');
    let daily = null;
    try { daily = await loadDaily(c.env, userId, coupleId); } catch { daily = null; }
    const profile = await first<{ time_zone: string }>(c.env, 'SELECT time_zone FROM user_profiles WHERE user_id=?', userId);
    const today = dateInZone(Date.now(), profile?.time_zone ?? 'UTC');
    const [partnerMood, myMood, notes, interactions, journey, upcoming, events, unread, settings, inboxItems, longDistance, together] = await Promise.all([
      partnerId ? first<{ id: string; user_id: string; mood: string; note: string | null; intensity: number | null; support_preference: string | null; what_happened: string | null; support_note: string | null; visibility: 'private' | 'shared'; created_at: number }>(c.env,
        `SELECT m.id,m.user_id,m.mood,m.note,m.intensity,m.support_preference,m.what_happened,m.support_note,m.visibility,m.created_at
         FROM mood_entries m JOIN user_preferences p ON p.user_id=m.user_id
         WHERE m.couple_id=? AND m.user_id=? AND m.visibility='shared' AND m.deleted_at IS NULL AND p.share_mood=1
         ORDER BY m.created_at DESC LIMIT 1`, coupleId, partnerId) : Promise.resolve(null),
      first<{ id: string; user_id: string; mood: string; note: string | null; intensity: number | null; support_preference: string | null; what_happened: string | null; support_note: string | null; visibility: 'private' | 'shared'; created_at: number }>(c.env,
        "SELECT id,user_id,mood,note,what_happened,intensity,support_preference,support_note,visibility,created_at FROM mood_entries WHERE user_id=? AND deleted_at IS NULL AND date(created_at/1000,'unixepoch')=date(?) ORDER BY created_at DESC LIMIT 1", userId, today),
      all<{ id: string; author_id: string; title: string | null; body: string; kind: LoveNote['kind']; stationery_key: string | null; media_id: string | null; status: LoveNote['status']; read_at: number | null; delivered_at: number | null; opened_at: number | null; reply_to_id: string | null; created_at: number; updated_at: number }>(c.env,
        "SELECT id,author_id,title,body,kind,stationery_key,media_id,status,read_at,delivered_at,opened_at,reply_to_id,created_at,updated_at FROM love_notes WHERE couple_id=? AND status IN ('sent','delivered') AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 3", coupleId),
      all<{ id: string; sender_id: string; recipient_id: string | null; interaction_key: string; message: string | null; delivery_state: EmotionalInteraction['deliveryState']; seen_at: number | null; reaction: string | null; reacted_at: number | null; home_visible: number; created_at: number }>(c.env,
        'SELECT id,sender_id,recipient_id,interaction_key,message,delivery_state,seen_at,reaction,reacted_at,home_visible,created_at FROM emotional_interactions WHERE couple_id=? ORDER BY created_at DESC LIMIT 5', coupleId),
      first<{ id: string; journey_key: string; status: CoupleJourney['status']; current_day: number; started_at: number; paused_at: number | null; completed_at: number | null; title: string; cover_key: string; duration_days: number }>(c.env,
        `SELECT j.id,j.journey_key,j.status,j.current_day,j.started_at,j.paused_at,j.completed_at,d.title,d.cover_key,d.duration_days
         FROM couple_journeys j JOIN journey_definitions d ON d.key=j.journey_key
         WHERE j.couple_id=? AND j.status IN ('active','paused') ORDER BY j.updated_at DESC LIMIT 1`, coupleId),
      partnerId ? all<{ id: string; deliver_on: string | null; deliver_at: number; stationery_key: string | null }>(c.env,
        "SELECT id,deliver_on,deliver_at,stationery_key FROM future_letters WHERE couple_id=? AND author_id=? AND status='scheduled' AND delivered_at IS NULL ORDER BY deliver_at LIMIT 3", coupleId, partnerId) : Promise.resolve([]),
      all<{ id: string; kind: string; actor_id: string | null; ref_id: string | null; title: string | null; detail: string | null; created_at: number; saved: number }>(c.env,
        `SELECT e.id,e.kind,e.actor_id,e.ref_id,e.title,e.detail,e.created_at,
           EXISTS (SELECT 1 FROM connection_memories m WHERE m.couple_id=e.couple_id AND m.source_id=e.ref_id LIMIT 1) AS saved
         FROM connection_events e WHERE e.couple_id=? AND e.visibility='shared' ORDER BY e.created_at DESC LIMIT 6`, coupleId),
      first<{ n: number }>(c.env, "SELECT COUNT(*) AS n FROM love_notes WHERE couple_id=? AND author_id<>? AND status IN ('sent','delivered') AND opened_at IS NULL AND deleted_at IS NULL", coupleId, userId),
      ensureRecommendationRow(c.env, coupleId),
      buildInbox(c.env, coupleId, userId),
      first<{ enabled: number; reunion_date: string | null }>(c.env, 'SELECT enabled,reunion_date FROM couple_long_distance WHERE couple_id=?', coupleId),
      first<{ id: string }>(c.env, "SELECT id FROM together_sessions WHERE couple_id=? AND status IN ('invited','active') LIMIT 1", coupleId),
    ]);
    const inboxUnread = inboxItems.filter((i) => !i.opened && !i.archived).length;
    const todayForReunion = dateInZone(Date.now(), await coupleTimeZone(c.env, coupleId));
    const reunionDays = longDistance?.reunion_date ? Math.max(0, daysBetween(todayForReunion, longDistance.reunion_date)) : null;
    const toMood = (m: typeof partnerMood): MoodEntry | null => m ? { id: m.id, userId: m.user_id, mood: m.mood, note: m.note, intensity: m.intensity, supportPreference: m.support_preference, whatHappened: m.what_happened, supportNote: m.support_note, visibility: m.visibility, createdAt: m.created_at } : null;
    let suggestion: { kind: string; title: string; body: string; route: string };
    if (daily && !daily.mine) suggestion = { kind: 'question', title: 'A question for today', body: 'Take a quiet minute to share your answer. Only you can see it until you both respond.', route: '/connect/question' };
    else if (daily && !daily.partner.answered) suggestion = { kind: 'waiting', title: 'While you wait', body: 'Send a warm gesture or check in with how you feel.', route: '/connect/send-love' };
    else if (daily?.revealed) suggestion = { kind: 'reveal', title: 'See what you both shared', body: 'Your answers are ready to read side by side.', route: '/connect/reveal' };
    else if (journey) suggestion = { kind: 'journey', title: 'Continue your journey', body: `${journey.title} · Day ${journey.current_day} of ${journey.duration_days}`, route: `/connect/journey?key=${journey.journey_key}` };
    else if (!notes.length) suggestion = { kind: 'letter', title: 'Write a short letter', body: 'Pick a stationery you love and leave a few words for your spouse.', route: '/connect/note-composer' };
    else suggestion = { kind: 'journey', title: 'Explore a connection journey', body: 'A gentle, flexible activity you can pause and resume anytime.', route: '/connect/journeys' };
    return c.json({
      daily, partnerMood: toMood(partnerMood), myMoodToday: toMood(myMood),
      recentNotes: notes.map((n) => ({ id: n.id, authorId: n.author_id, title: n.title, body: n.body, kind: n.kind, stationeryKey: n.stationery_key, mediaId: n.media_id, status: n.status, readAt: n.read_at, deliveredAt: n.delivered_at, openedAt: n.opened_at, replyToId: n.reply_to_id, createdAt: n.created_at, updatedAt: n.updated_at })),
      recentInteractions: interactions.map((r) => ({ id: r.id, senderId: r.sender_id, recipientId: r.recipient_id, interactionKey: r.interaction_key, message: r.message, deliveryState: r.delivery_state, seenAt: r.seen_at, reaction: r.reaction, reactedAt: r.reacted_at, homeVisible: Boolean(r.home_visible), createdAt: r.created_at })),
      activeJourney: journey ? { id: journey.id, journeyKey: journey.journey_key, status: journey.status, currentDay: journey.current_day, startedAt: journey.started_at, pausedAt: journey.paused_at, completedAt: journey.completed_at, title: journey.title, coverKey: journey.cover_key, durationDays: journey.duration_days } : null,
      upcomingLetters: upcoming,
      suggestion,
      recentEvents: events.map((e) => ({ id: e.id, kind: e.kind, actorId: e.actor_id, refId: e.ref_id, title: e.title, detail: e.detail, createdAt: e.created_at, saved: Boolean(e.saved) })),
      settings, unreadNotes: unread?.n ?? 0,
      inboxUnread, longDistance: longDistance ? { enabled: Boolean(longDistance.enabled), reunionDays } : null, togetherActive: Boolean(together),
    });
  });

  register(app, { method: 'get', path: '/connection/timeline', summary: 'Shared relationship interaction timeline (shared events only)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const query = validate(z.object({
      kind: z.string().max(40).optional(), search: z.string().trim().max(80).optional(), saved: z.enum(['1', '0']).optional(),
      cursor: z.coerce.number().int().positive().optional(), limit: z.coerce.number().int().min(1).max(50).default(30),
    }), c.req.query());
    const where = ["e.couple_id=?", "e.visibility='shared'"];
    const args: unknown[] = [c.get('coupleId')];
    if (query.kind) { where.push('e.kind LIKE ?'); args.push(`${query.kind}%`); }
    if (query.search) {
      const escaped = query.search.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_');
      where.push("(e.title LIKE ? ESCAPE '\\' OR e.detail LIKE ? ESCAPE '\\')");
      args.push(`%${escaped}%`, `%${escaped}%`);
    }
    if (query.saved === '1') where.push('EXISTS (SELECT 1 FROM connection_memories m WHERE m.couple_id=e.couple_id AND m.source_id=e.ref_id)');
    if (query.cursor) { where.push('e.rowid<?'); args.push(query.cursor); }
    const rows = await all<{ rowid_: number; id: string; kind: string; actor_id: string | null; ref_id: string | null; title: string | null; detail: string | null; created_at: number; saved: number }>(c.env,
      `SELECT e.rowid AS rowid_, e.id,e.kind,e.actor_id,e.ref_id,e.title,e.detail,e.created_at,
         EXISTS (SELECT 1 FROM connection_memories m WHERE m.couple_id=e.couple_id AND m.source_id=e.ref_id LIMIT 1) AS saved
       FROM connection_events e WHERE ${where.join(' AND ')} ORDER BY e.created_at DESC LIMIT ?`, ...args, query.limit);
    const months = await all<{ month: string; kind: string; n: number }>(c.env,
      `SELECT strftime('%Y-%m', created_at/1000, 'unixepoch') AS month, kind, COUNT(*) AS n
       FROM connection_events WHERE couple_id=? AND visibility='shared' GROUP BY month, kind ORDER BY month DESC LIMIT 40`, c.get('coupleId'));
    const byMonth = new Map<string, { month: string; total: number; kinds: Record<string, number> }>();
    for (const m of months) {
      const entry = byMonth.get(m.month) ?? { month: m.month, total: 0, kinds: {} };
      entry.total += m.n;
      entry.kinds[m.kind] = m.n;
      byMonth.set(m.month, entry);
    }
    return c.json({
      items: rows.map((r): ConnectionEvent => ({ id: r.id, kind: r.kind, actorId: r.actor_id, refId: r.ref_id, title: r.title, detail: r.detail, createdAt: r.created_at, saved: Boolean(r.saved) })),
      nextCursor: rows.length === query.limit ? String(rows[rows.length - 1]!.rowid_) : null,
      monthlyHighlights: [...byMonth.values()].slice(0, 3),
    });
  });

  register(app, { method: 'get', path: '/connection/memories', summary: 'Saved shared memories', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<{ id: string; source_type: string; source_id: string; title: string; note: string | null; created_at: number }>(c.env,
      'SELECT id,source_type,source_id,title,note,created_at FROM connection_memories WHERE couple_id=? ORDER BY created_at DESC LIMIT 100', c.get('coupleId'));
    return c.json({ items: rows.map((r) => ({ id: r.id, sourceType: r.source_type, sourceId: r.source_id, title: r.title, note: r.note, createdAt: r.created_at })) });
  });

  register(app, { method: 'post', path: '/connection/memories', summary: 'Save a shared exchange as a memory', auth: 'couple', body: memorySaveSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, memorySaveSchema);
    const coupleId = c.get('coupleId');
    const checks: Record<string, string> = {
      question: 'SELECT 1 AS ok FROM daily_questions WHERE id=? AND couple_id=? AND revealed_at IS NOT NULL',
      love_note: "SELECT 1 AS ok FROM love_notes WHERE id=? AND couple_id=? AND status IN ('sent','delivered') AND deleted_at IS NULL",
      appreciation: 'SELECT 1 AS ok FROM appreciations WHERE id=? AND couple_id=?',
      journey: 'SELECT 1 AS ok FROM couple_journeys WHERE id=? AND couple_id=?',
      interaction: 'SELECT 1 AS ok FROM emotional_interactions WHERE id=? AND couple_id=?',
      message: 'SELECT 1 AS ok FROM messages WHERE id=? AND couple_id=? AND deleted_at IS NULL',
    };
    if (!(await first(c.env, checks[input.sourceType]!, input.sourceId, coupleId))) throw notFound();
    const id = uid();
    await run(c.env,
      `INSERT INTO connection_memories (id,couple_id,created_by,source_type,source_id,title,note,created_at) VALUES (?,?,?,?,?,?,?,?)
       ON CONFLICT (couple_id,source_type,source_id) DO UPDATE SET title=excluded.title, note=excluded.note`,
      id, coupleId, c.get('userId'), input.sourceType, input.sourceId, input.title, input.note ?? null, Date.now());
    const row = (await first<{ id: string; source_type: string; source_id: string; title: string; note: string | null; created_at: number }>(c.env,
      'SELECT id,source_type,source_id,title,note,created_at FROM connection_memories WHERE couple_id=? AND source_type=? AND source_id=?', coupleId, input.sourceType, input.sourceId))!;
    await run(c.env, "INSERT INTO connection_events (id,couple_id,actor_id,kind,ref_id,title,visibility,created_at) VALUES (?,?,?,'memory_saved',?,?,'shared',?)", uid(), coupleId, c.get('userId'), row.id, 'Saved a shared memory', Date.now());
    await publish(c.env, coupleId, 'activity.created', c.get('userId'), { memoryId: row.id });
    await track(c.env, 'connection_memory_saved', c.get('userId'), coupleId);
    return c.json({ id: row.id, sourceType: row.source_type, sourceId: row.source_id, title: row.title, note: row.note, createdAt: row.created_at }, 201);
  });

  register(app, { method: 'delete', path: '/connection/memories/:id', summary: 'Remove a saved memory', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const res = await run(c.env, 'DELETE FROM connection_memories WHERE id=? AND couple_id=?', c.req.param('id'), c.get('coupleId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  register(app, { method: 'get', path: '/connection/home-actions', summary: 'Configurable virtual-home interaction points, shared gift state and explicitly pinned notes', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const [actions, gifts, pinned] = await Promise.all([
      all<{ id: string; object_key: string; action_key: string; label: string; description: string; route: string; illustration_key: string | null; position: number }>(c.env,
        'SELECT id,object_key,action_key,label,description,route,illustration_key,position FROM home_object_actions WHERE enabled=1 ORDER BY position'),
      all<{ id: string; interaction_key: string; created_at: number }>(c.env,
        'SELECT e.id,e.interaction_key,e.created_at FROM emotional_interactions e JOIN emotional_interaction_definitions d ON d.key=e.interaction_key WHERE e.couple_id=? AND e.home_visible=1 ORDER BY e.created_at DESC LIMIT 8', c.get('coupleId')),
      all<{ id: string; author_id: string; body: string; card_key: string; pinned_at: number }>(c.env,
        'SELECT id,author_id,body,card_key,pinned_at FROM appreciations WHERE couple_id=? AND pinned_at IS NOT NULL ORDER BY pinned_at DESC LIMIT 5', c.get('coupleId')),
    ]);
    return c.json({
      actions: actions.map((a) => ({ id: a.id, objectKey: a.object_key, actionKey: a.action_key, label: a.label, description: a.description, route: a.route, illustrationKey: a.illustration_key, position: a.position })),
      recentGifts: gifts,
      featuredAppreciations: pinned.map((p) => ({ id: p.id, authorId: p.author_id, body: p.body, cardKey: p.card_key, pinnedAt: p.pinned_at })),
    });
  });

  register(app, { method: 'get', path: '/connection/privacy', summary: 'Transparent privacy summary and controls', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const settings = await connectionSettings(c.env, c.get('userId'), c.get('coupleId'), c.get('partnerId'));
    return c.json({
      settings,
      policy: {
        privateByDefault: ['draftAnswers', 'privateMoods', 'privateReflections', 'futureLetters', 'relationshipPreferences', 'drafts'],
        sharedOnlyWhenAuthorized: ['revealedAnswers', 'sharedMoods', 'loveNotes', 'appreciations', 'interactions', 'messages', 'journeys', 'ritualResponses'],
        endToEndEncryption: false,
        transportEncryption: true,
        adminAccessToPrivateContent: false,
        aiProcessingOfPrivateContent: false,
        unlinkBehavior: 'Access ends immediately. Undelivered future letters are cancelled. Shared and personal rows are purged after 30 days; the surviving spouse keeps their own account.',
        lockScreenContent: settings.notifyPrivacy ? 'Neutral by default; no answers, notes, moods or messages on the lock screen.' : 'You opted in to notification previews. Shared content may appear on your lock screen.',
      },
    });
  });

  register(app, { method: 'get', path: '/connection/settings', summary: 'Connection notification and privacy settings', auth: 'couple' }, requireUser, requireCouple(), async (c) =>
    c.json(await connectionSettings(c.env, c.get('userId'), c.get('coupleId'), c.get('partnerId'))));

  register(app, { method: 'patch', path: '/connection/settings', summary: 'Update connection notification, privacy and schedule settings', auth: 'couple', body: connectionSettingsSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, connectionSettingsSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const now = Date.now();
    if (input.coupleTimeZone !== undefined) {
      if (input.coupleTimeZone !== null && !isTimeZone(input.coupleTimeZone)) throw new ApiError(400, 'validation_failed', 'Unknown time zone');
      await run(c.env, 'UPDATE couples SET time_zone=?, updated_at=? WHERE id=?', input.coupleTimeZone, now, coupleId);
      const rec = await ensureRecommendationRow(c.env, coupleId);
      await run(c.env, 'UPDATE couple_recommendation_settings SET settings=?, updated_by=?, updated_at=? WHERE couple_id=?', JSON.stringify({ ...rec, coupleTimeZone: input.coupleTimeZone }), userId, now, coupleId);
    }
    if (input.category && input.enabled !== undefined) {
      const allowed = ['daily_question', 'partner_answer', 'answers_ready', 'love_note', 'interaction', 'appreciation', 'mood', 'future_letter', 'ritual', 'journey', 'message', 'connection', 'together', 'postcard', 'voice_letter', 'open_when', 'date_idea', 'studio', 'anniversary', 'new_memory', 'album_contribution', 'scrapbook_update', 'time_capsule', 'on_this_day', 'export_completed', 'shared_keepsake'];
      if (!allowed.includes(input.category)) throw new ApiError(400, 'validation_failed', 'Unknown notification category');
      await run(c.env,
        `INSERT INTO notification_preferences (user_id,category,enabled,updated_at) VALUES (?,?,?,?)
         ON CONFLICT (user_id,category) DO UPDATE SET enabled=excluded.enabled, updated_at=excluded.updated_at`,
        userId, input.category, input.enabled ? 1 : 0, now);
      const prefs = await first<{ muted_categories: string }>(c.env, 'SELECT muted_categories FROM user_preferences WHERE user_id=?', userId);
      const muted = new Set(JSON.parse(prefs?.muted_categories ?? '[]') as string[]);
      if (input.enabled) muted.delete(input.category); else muted.add(input.category);
      await run(c.env, 'UPDATE user_preferences SET muted_categories=?, updated_at=? WHERE user_id=?', JSON.stringify([...muted]), now, userId);
      await notifySafe(c.env, { userId: null, coupleId, category: 'connection' });
    }
    const prefPatch: string[] = [];
    const prefArgs: unknown[] = [];
    if (input.quietStart !== undefined) { prefPatch.push('quiet_start=?'); prefArgs.push(input.quietStart); }
    if (input.quietEnd !== undefined) { prefPatch.push('quiet_end=?'); prefArgs.push(input.quietEnd); }
    if (input.notifyPrivacy !== undefined) { prefPatch.push('notify_privacy=?'); prefArgs.push(input.notifyPrivacy ? 1 : 0); }
    if (input.readReceipts !== undefined) { prefPatch.push('read_receipts=?'); prefArgs.push(input.readReceipts ? 1 : 0); }
    if (input.shareMood !== undefined) { prefPatch.push('share_mood=?'); prefArgs.push(input.shareMood ? 1 : 0); }
    if (input.contentSensitivity !== undefined) { prefPatch.push('content_sensitivity=?'); prefArgs.push(input.contentSensitivity); }
    if (prefPatch.length) await run(c.env, `UPDATE user_preferences SET ${prefPatch.join(',')}, updated_at=? WHERE user_id=?`, ...prefArgs, now, userId);
    if (prefPatch.length) await publish(c.env, coupleId, 'preference.updated', userId, { scope: 'settings' });
    return c.json(await connectionSettings(c.env, userId, coupleId, c.get('partnerId')));
  });
}

async function connectionSettings(env: Env, userId: string, coupleId: string, partnerId: string | null) {
  const defaults: Record<string, boolean> = {
    daily_question: false, ritual: false, journey: false,
    partner_answer: true, answers_ready: true, love_note: true, interaction: true, appreciation: true, mood: true, future_letter: true, message: true, connection: true, together: true, postcard: true, voice_letter: true, open_when: true, date_idea: true, studio: true,
  };
  const [prefs, explicit, profile, coupleTz, partnerReceipts] = await Promise.all([
    first<{ quiet_start: number | null; quiet_end: number | null; notify_privacy: number; read_receipts: number; share_mood: number; content_sensitivity: string }>(env,
      'SELECT quiet_start,quiet_end,notify_privacy,read_receipts,share_mood,content_sensitivity FROM user_preferences WHERE user_id=?', userId),
    all<{ category: string; enabled: number }>(env, 'SELECT category,enabled FROM notification_preferences WHERE user_id=?', userId),
    first<{ time_zone: string }>(env, 'SELECT time_zone FROM user_profiles WHERE user_id=?', userId),
    coupleTimeZone(env, coupleId),
    partnerId ? readReceipts(env, partnerId) : Promise.resolve(false),
  ]);
  const notifications: Record<string, boolean> = { ...defaults };
  for (const row of explicit) notifications[row.category] = Boolean(row.enabled);
  return {
    notifications, quietStart: prefs?.quiet_start ?? null, quietEnd: prefs?.quiet_end ?? null,
    notifyPrivacy: prefs?.notify_privacy !== 0, readReceipts: prefs?.read_receipts !== 0,
    shareMood: prefs?.share_mood !== 0, contentSensitivity: (prefs?.content_sensitivity ?? 'reflective') as ConnectionSettings['contentSensitivity'],
    coupleTimeZone: coupleTz, userTimeZone: profile?.time_zone ?? 'UTC', partnerReadReceipts: partnerReceipts,
  } as ConnectionSettings & { userTimeZone: string; partnerReadReceipts: boolean };
}

async function readReceipts(env: Env, userId: string): Promise<boolean> {
  const r = await first<{ read_receipts: number }>(env, 'SELECT read_receipts FROM user_preferences WHERE user_id=?', userId);
  return r?.read_receipts !== 0;
}
