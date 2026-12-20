import type { CoupleJourney, JourneyActivity, JourneyDefinition, JourneyDetails } from '@noor-together/types';
import { journeyCompleteSchema, journeyStartSchema, journeyUpdateSchema } from '@noor-together/validation';
import type { Hono } from 'hono';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { notifySafe, recordConnectionEvent } from '../lib/connection';
import { all, first, run, stmt, track, uid } from '../lib/db';
import { ApiError, notFound, readBody } from '../lib/http';
import { register } from '../lib/router';

interface JourneyRow { key: string; title: string; description: string; cover_key: string; duration_days: number; category: string; premium: number; professional_review: string | null }
interface EnrollmentRow { id: string; journey_key: string; status: CoupleJourney['status']; current_day: number; started_at: number; paused_at: number | null; completed_at: number | null }

const toJourney = (r: JourneyRow, e?: EnrollmentRow | null): JourneyDefinition => ({
  key: r.key, title: r.title, description: r.description, coverKey: r.cover_key, durationDays: r.duration_days,
  category: r.category, premium: Boolean(r.premium), professionalReview: r.professional_review,
  enrollment: e ? toEnrollment(e) : null,
});
const toEnrollment = (r: EnrollmentRow): CoupleJourney => ({
  id: r.id, journeyKey: r.journey_key, status: r.status, currentDay: r.current_day, startedAt: r.started_at,
  pausedAt: r.paused_at, completedAt: r.completed_at,
});

async function latestEnrollment(env: Env, coupleId: string, journeyKey?: string): Promise<EnrollmentRow | null> {
  return first<EnrollmentRow>(env,
    `SELECT id,journey_key,status,current_day,started_at,paused_at,completed_at FROM couple_journeys
     WHERE couple_id=? AND (? IS NULL OR journey_key=?) ORDER BY CASE status WHEN 'active' THEN 0 WHEN 'paused' THEN 1 WHEN 'completed' THEN 2 ELSE 3 END, started_at DESC LIMIT 1`,
    coupleId, journeyKey ?? null, journeyKey ?? null);
}

async function detailsFor(env: Env, coupleId: string, key: string, viewerId?: string): Promise<JourneyDetails | null> {
  const journey = await first<JourneyRow>(env, "SELECT key,title,description,cover_key,duration_days,category,premium,professional_review FROM journey_definitions WHERE key=? AND status='published' AND review_status='approved'", key);
  if (!journey) return null;
  const enrollment = await latestEnrollment(env, coupleId, key);
  const activities = await all<{ id: string; day_number: number; title: string; activity: string; question: string | null; reflection_prompt: string | null; optional: number }>(env,
    'SELECT id,day_number,title,activity,question,reflection_prompt,optional FROM journey_activities WHERE journey_key=? ORDER BY day_number, position', key);
  const completions = enrollment
    ? await all<{ activity_id: string; user_id: string; reflection: string | null; private_reflection: string | null; skipped: number; completed_at: number; id: string }>(env,
      'SELECT id,activity_id,user_id,reflection,private_reflection,skipped,completed_at FROM journey_activity_completions WHERE couple_journey_id=? ORDER BY completed_at', enrollment.id)
    : [];
  const mapped: JourneyActivity[] = activities.map((a) => {
    const done = completions.filter((c) => c.activity_id === a.id);
    const own = viewerId ? done.find((c) => c.user_id === viewerId && c.private_reflection?.trim()) : undefined;
    return {
      id: a.id, dayNumber: a.day_number, title: a.title, activity: a.activity, question: a.question,
      reflectionPrompt: a.reflection_prompt, optional: Boolean(a.optional),
      completedBy: [...new Set(done.filter((c) => !c.skipped).map((c) => c.user_id))],
      reflections: done.filter((c) => c.reflection?.trim()).map((c) => ({ id: c.id, userId: c.user_id, body: c.reflection!, createdAt: c.completed_at })),
      privateReflection: own?.private_reflection ?? null,
    };
  });
  const completedCount = mapped.filter((a) => (a.completedBy?.length ?? 0) > 0).length;
  const keepsakeRow = enrollment
    ? await first<{ id: string; journey_key: string; enrollment_id: string; title: string; cover_key: string | null; note: string | null; completed_at: number }>(env,
      'SELECT id,journey_key,enrollment_id,title,cover_key,note,completed_at FROM journey_keepsakes WHERE enrollment_id=?', enrollment.id)
    : null;
  return {
    journey: toJourney(journey, enrollment), activities: mapped, enrollment: enrollment ? toEnrollment(enrollment) : null, completedCount,
    keepsake: keepsakeRow ? { id: keepsakeRow.id, journeyKey: keepsakeRow.journey_key, enrollmentId: keepsakeRow.enrollment_id, title: keepsakeRow.title, coverKey: keepsakeRow.cover_key, note: keepsakeRow.note, completedAt: keepsakeRow.completed_at } : null,
  };
}

export function journeyRoutes(app: Hono<AppEnv>) {
  register(app, { method: 'get', path: '/journeys', summary: 'Connection journey catalog with shared progress', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<JourneyRow>(c.env, "SELECT key,title,description,cover_key,duration_days,category,premium,professional_review FROM journey_definitions WHERE status='published' AND review_status='approved' ORDER BY position");
    const enrollments = await all<EnrollmentRow>(c.env, "SELECT id,journey_key,status,current_day,started_at,paused_at,completed_at FROM couple_journeys WHERE couple_id=? AND status<>'abandoned' ORDER BY started_at DESC", c.get('coupleId'));
    const byKey = new Map<string, EnrollmentRow>();
    for (const e of enrollments) if (!byKey.has(e.journey_key)) byKey.set(e.journey_key, e);
    return c.json({ items: rows.map((r) => toJourney(r, byKey.get(r.key) ?? null)) });
  });

  register(app, { method: 'get', path: '/journeys/active', summary: 'Current active or paused journey for this couple', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const e = await latestEnrollment(c.env, c.get('coupleId'));
    if (!e || e.status === 'completed' || e.status === 'abandoned') return c.json({ active: null });
    const details = await detailsFor(c.env, c.get('coupleId'), e.journey_key, c.get('userId'));
    return c.json({ active: details });
  });

  register(app, { method: 'get', path: '/journeys/keepsakes', summary: 'Completion keepsakes from your shared journeys', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<{ id: string; journey_key: string; enrollment_id: string; title: string; cover_key: string | null; note: string | null; completed_at: number }>(c.env,
      'SELECT id,journey_key,enrollment_id,title,cover_key,note,completed_at FROM journey_keepsakes WHERE couple_id=? ORDER BY completed_at DESC LIMIT 30', c.get('coupleId'));
    return c.json({ items: rows.map((r) => ({ id: r.id, journeyKey: r.journey_key, enrollmentId: r.enrollment_id, title: r.title, coverKey: r.cover_key, note: r.note, completedAt: r.completed_at })) });
  });

  register(app, { method: 'get', path: '/journeys/:key', summary: 'Journey details, activities and shared progress', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const details = await detailsFor(c.env, c.get('coupleId'), c.req.param('key')!, c.get('userId'));
    if (!details) throw notFound();
    return c.json(details);
  });

  register(app, { method: 'post', path: '/journeys/start', summary: 'Enroll in a connection journey', auth: 'couple', body: journeyStartSchema }, requireUser, requireCouple(), async (c) => {
    const { journeyKey } = await readBody(c, journeyStartSchema);
    const coupleId = c.get('coupleId');
    const userId = c.get('userId');
    const journey = await first<JourneyRow>(c.env, "SELECT key,title,description,cover_key,duration_days,category,premium,professional_review FROM journey_definitions WHERE key=? AND status='published' AND review_status='approved'", journeyKey);
    if (!journey) throw notFound();
    const existing = await latestEnrollment(c.env, coupleId, journeyKey);
    if (existing && (existing.status === 'active' || existing.status === 'paused')) {
      return c.json(await detailsFor(c.env, coupleId, journeyKey, userId));
    }
    const id = uid();
    const now = Date.now();
    await run(c.env, "INSERT INTO couple_journeys (id,couple_id,journey_key,status,current_day,started_by,started_at,updated_at) VALUES (?,?,?,'active',1,?,?,?)", id, coupleId, journeyKey, userId, now, now);
    await recordConnectionEvent(c.env, { coupleId, actorId: userId, kind: 'journey_started', refId: id, title: `Started ${journey.title}` });
    await track(c.env, 'journey_started', userId, coupleId);
    await publish(c.env, coupleId, 'journey.updated', userId, { journeyKey, enrollmentId: id });
    return c.json(await detailsFor(c.env, coupleId, journeyKey, userId));
  });

  register(app, { method: 'post', path: '/journeys/enrollments/:id/complete', summary: 'Complete or skip a journey activity (shared progress)', auth: 'couple', body: journeyCompleteSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, journeyCompleteSchema);
    const coupleId = c.get('coupleId');
    const userId = c.get('userId');
    const id = c.req.param('id')!;
    const enrollment = await first<EnrollmentRow>(c.env, 'SELECT id,journey_key,status,current_day,started_at,paused_at,completed_at FROM couple_journeys WHERE id=? AND couple_id=?', id, coupleId);
    if (!enrollment) throw notFound();
    if (enrollment.status !== 'active') throw new ApiError(409, 'journey_not_active', 'Resume this journey before continuing');
    const journey = await first<{ duration_days: number; title: string }>(c.env, 'SELECT duration_days,title FROM journey_definitions WHERE key=?', enrollment.journey_key);
    if (!journey) throw notFound();
    const activity = await first<{ id: string; day_number: number }>(c.env, 'SELECT id,day_number FROM journey_activities WHERE id=? AND journey_key=?', input.activityId, enrollment.journey_key);
    if (!activity) throw notFound();
    if (activity.day_number > enrollment.current_day) throw new ApiError(409, 'not_yet', 'Continue in order, one gentle day at a time');
    const now = Date.now();
    await run(c.env,
      `INSERT INTO journey_activity_completions (id,couple_journey_id,activity_id,user_id,reflection,private_reflection,skipped,completed_at) VALUES (?,?,?,?,?,?,?,?)
       ON CONFLICT (couple_journey_id,activity_id,user_id) DO UPDATE SET reflection=COALESCE(excluded.reflection, journey_activity_completions.reflection), private_reflection=COALESCE(excluded.private_reflection, journey_activity_completions.private_reflection), skipped=excluded.skipped, completed_at=excluded.completed_at`,
      uid(), id, activity.id, userId, input.reflection?.trim() || null, input.privateReflection?.trim() || null, input.skipped ? 1 : 0, now);
    // Shared progress: an activity counts as reached when either spouse completes or skips it.
    const doneRows = await all<{ day_number: number }>(c.env,
      `SELECT DISTINCT a.day_number FROM journey_activity_completions c JOIN journey_activities a ON a.id=c.activity_id
       WHERE c.couple_journey_id=? AND a.journey_key=?`, id, enrollment.journey_key);
    const doneDays = new Set(doneRows.map((r) => r.day_number));
    let nextDay = 1;
    while (doneDays.has(nextDay) && nextDay <= journey.duration_days) nextDay++;
    const completed = nextDay > journey.duration_days;
    await run(c.env, 'UPDATE couple_journeys SET current_day=?, status=?, completed_at=?, updated_at=? WHERE id=?',
      Math.min(nextDay, journey.duration_days), completed ? 'completed' : 'active', completed ? now : null, now, id);
    await run(c.env, "INSERT INTO connection_events (id,couple_id,actor_id,kind,ref_id,title,visibility,created_at) VALUES (?,?,?,?,?,?,'shared',?)",
      uid(), coupleId, userId, input.skipped ? 'journey_activity_skipped' : 'journey_activity_completed', activity.id, input.skipped ? 'Skipped a journey activity' : 'Completed a journey activity', now);
    if (input.reflection?.trim()) {
      await run(c.env, "INSERT INTO connection_reflections (id,couple_id,user_id,source_type,source_id,body,visibility,created_at,updated_at) VALUES (?,?,?,'journey',?,?,'shared',?,?)",
        uid(), coupleId, userId, activity.id, input.reflection.trim(), now, now);
    }
    if (completed) {
      await run(c.env,
        `INSERT OR IGNORE INTO journey_keepsakes (id,couple_id,enrollment_id,journey_key,title,cover_key,note,completed_at,created_at)
         SELECT ?,?,?,?,?,?,?,?,? FROM journey_definitions WHERE key=?`,
        uid(), coupleId, id, enrollment.journey_key, `Completed ${journey.title}`, 'journey-keepsake', 'A keepsake from your shared journey.', now, now, enrollment.journey_key);
      await publish(c.env, coupleId, 'journey.keepsake', userId, { enrollmentId: id });
      await run(c.env,
        `INSERT OR IGNORE INTO reward_transactions (id,couple_id,actor_id,currency,amount,reason,dedupe_key,created_at)
         SELECT ?,?,?,currency,amount,key,?,? FROM reward_definitions WHERE key='journey_completed'`, uid(), coupleId, userId, `journey:${id}`, now);
      await recordConnectionEvent(c.env, { coupleId, actorId: userId, kind: 'journey_completed', refId: id, title: `Completed ${journey.title}` });
      await track(c.env, 'journey_completed', userId, coupleId);
      await notifySafe(c.env, { userId: c.get('partnerId'), coupleId, category: 'journey', route: `/connect/journey?key=${enrollment.journey_key}` });
    }
    await publish(c.env, coupleId, 'journey.updated', userId, { enrollmentId: id, journeyKey: enrollment.journey_key });
    return c.json(await detailsFor(c.env, coupleId, enrollment.journey_key, userId));
  });

  register(app, { method: 'patch', path: '/journeys/enrollments/:id', summary: 'Pause, resume, restart or abandon a journey', auth: 'couple', body: journeyUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const { action } = await readBody(c, journeyUpdateSchema);
    const coupleId = c.get('coupleId');
    const userId = c.get('userId');
    const id = c.req.param('id')!;
    const enrollment = await first<EnrollmentRow>(c.env, 'SELECT id,journey_key,status,current_day,started_at,paused_at,completed_at FROM couple_journeys WHERE id=? AND couple_id=?', id, coupleId);
    if (!enrollment) throw notFound();
    const now = Date.now();
    if (action === 'pause') {
      if (enrollment.status !== 'active') throw new ApiError(409, 'journey_not_active', 'Only an active journey can be paused');
      await run(c.env, "UPDATE couple_journeys SET status='paused', paused_at=?, updated_at=? WHERE id=?", now, now, id);
    } else if (action === 'resume') {
      if (enrollment.status !== 'paused') throw new ApiError(409, 'journey_not_paused', 'Only a paused journey can be resumed');
      await run(c.env, "UPDATE couple_journeys SET status='active', paused_at=NULL, updated_at=? WHERE id=?", now, id);
    } else if (action === 'abandon') {
      await run(c.env, "UPDATE couple_journeys SET status='abandoned', updated_at=? WHERE id=? AND status IN ('active','paused')", now, id);
    } else if (action === 'restart') {
      const freshId = uid();
      await run(c.env, "UPDATE couple_journeys SET status='abandoned', updated_at=? WHERE id=?", now, id);
      await run(c.env, "INSERT INTO couple_journeys (id,couple_id,journey_key,status,current_day,started_by,started_at,updated_at) VALUES (?,?,?,'active',1,?,?,?)", freshId, coupleId, enrollment.journey_key, userId, now, now);
    }
    await publish(c.env, coupleId, 'journey.updated', userId, { enrollmentId: id, journeyKey: enrollment.journey_key });
    return c.json(await detailsFor(c.env, coupleId, enrollment.journey_key, userId));
  });

}
