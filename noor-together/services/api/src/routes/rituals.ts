import { addDays, dateInZone } from '@noor-together/shared-utils';
import type { RitualCompletion, RitualDefinition, RitualStep } from '@noor-together/types';
import { customRitualSchema, ritualCompleteSchema, ritualSettingsSchema } from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { recordConnectionEvent } from '../lib/connection';
import { all, first, run, track, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { register } from '../lib/router';

async function userDate(env: Env, userId: string) {
  const p = await first<{ time_zone: string }>(env, 'SELECT time_zone FROM user_profiles WHERE user_id=?', userId);
  return dateInZone(Date.now(), p?.time_zone ?? 'UTC');
}

export function ritualRoutes(app: Hono<AppEnv>) {
  register(app, { method: 'get', path: '/rituals', summary: 'Daily and weekly connection rituals with personal settings', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const userId = c.get('userId');
    const rows = await all<{ key: string; title: string; description: string; period: RitualDefinition['period']; steps: string; icon: string | null; enabled: number | null; reminder_minute: number | null; custom: number; schedule_note: string | null }>(c.env,
      `SELECT r.key,r.title,r.description,r.period,r.steps,r.icon,s.enabled,s.reminder_minute,r.custom,r.schedule_note
       FROM ritual_definitions r LEFT JOIN user_ritual_settings s ON s.ritual_key=r.key AND s.user_id=?
       WHERE r.active=1 AND (r.couple_id IS NULL OR r.couple_id=?)
       ORDER BY r.custom, r.position`, userId, c.get('coupleId'));
    const today = await userDate(c.env, userId);
    const completions = await all<{ id: string; ritual_key: string; user_id: string; local_date: string; responses: string; completed_at: number }>(c.env,
      'SELECT id,ritual_key,user_id,local_date,responses,completed_at FROM ritual_completions WHERE couple_id=? AND local_date=?', c.get('coupleId'), today);
    return c.json({
      items: rows.map((r): RitualDefinition => ({
        key: r.key, title: r.title, description: r.description, period: r.period, steps: JSON.parse(r.steps) as RitualStep[],
        icon: r.icon, enabled: Boolean(r.enabled), reminderMinute: r.reminder_minute, custom: Boolean(r.custom), scheduleNote: r.schedule_note,
      })),
      today: {
        date: today,
        completions: completions.map((r): RitualCompletion => ({
          id: r.id, ritualKey: r.ritual_key, userId: r.user_id, localDate: r.local_date, responses: JSON.parse(r.responses), completedAt: r.completed_at,
        })),
      },
    });
  });

  register(app, { method: 'put', path: '/rituals/:key/settings', summary: 'Personal ritual enablement and reminder time', auth: 'couple', body: ritualSettingsSchema }, requireUser, requireCouple(), async (c) => {
    const { enabled, reminderMinute } = await readBody(c, ritualSettingsSchema);
    const key = c.req.param('key')!;
    if (!(await first(c.env, "SELECT 1 AS ok FROM ritual_definitions WHERE key=? AND active=1 AND (couple_id IS NULL OR couple_id=?)", key, c.get('coupleId')))) throw notFound();
    await run(c.env,
      `INSERT INTO user_ritual_settings (user_id,ritual_key,enabled,reminder_minute,updated_at) VALUES (?,?,?,?,?)
       ON CONFLICT (user_id,ritual_key) DO UPDATE SET enabled=excluded.enabled, reminder_minute=COALESCE(excluded.reminder_minute, user_ritual_settings.reminder_minute), updated_at=excluded.updated_at`,
      c.get('userId'), key, enabled ? 1 : 0, reminderMinute ?? null, Date.now());
    await publish(c.env, c.get('coupleId'), 'preference.updated', c.get('userId'), { scope: 'ritual', ritualKey: key });
    return c.json({ key, enabled, reminderMinute: reminderMinute ?? null });
  });

  register(app, { method: 'post', path: '/rituals/:key/complete', summary: 'Record a voluntary ritual completion', auth: 'couple', body: ritualCompleteSchema }, requireUser, requireCouple(), async (c) => {
    const { responses } = await readBody(c, ritualCompleteSchema);
    const key = c.req.param('key')!;
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const ritual = await first<{ key: string; title: string; steps: string }>(c.env, "SELECT key,title,steps FROM ritual_definitions WHERE key=? AND active=1 AND (couple_id IS NULL OR couple_id=?)", key, coupleId);
    if (!ritual) throw notFound();
    const allowed = new Set((JSON.parse(ritual.steps) as RitualStep[]).map((s) => s.key));
    const clean = Object.fromEntries(Object.entries(responses).filter(([k]) => allowed.has(k)));
    const localDate = await userDate(c.env, userId);
    const now = Date.now();
    const id = uid();
    await run(c.env,
      `INSERT INTO ritual_completions (id,couple_id,ritual_key,user_id,local_date,responses,completed_at) VALUES (?,?,?,?,?,?,?)
       ON CONFLICT (couple_id,ritual_key,user_id,local_date) DO UPDATE SET responses=excluded.responses, completed_at=excluded.completed_at`,
      id, coupleId, key, userId, localDate, JSON.stringify(clean), now);
    await run(c.env,
      `INSERT OR IGNORE INTO reward_transactions (id,couple_id,actor_id,currency,amount,reason,dedupe_key,created_at)
       SELECT ?,?,?,currency,amount,key,?,? FROM reward_definitions WHERE key='ritual_completed'`, uid(), coupleId, userId, `ritual:${coupleId}:${key}:${userId}:${localDate}`, now);
    await recordConnectionEvent(c.env, { coupleId, actorId: userId, kind: 'ritual_completed', refId: key, title: `Completed ${ritual.title}` });
    await track(c.env, 'ritual_completed', userId, coupleId);
    await publish(c.env, coupleId, 'ritual.completed', userId, { ritualKey: key });
    const row = await first<{ id: string; completed_at: number }>(c.env, 'SELECT id,completed_at FROM ritual_completions WHERE couple_id=? AND ritual_key=? AND user_id=? AND local_date=?', coupleId, key, userId, localDate);
    return c.json<RitualCompletion>({ id: row!.id, ritualKey: key, userId, localDate, responses: clean, completedAt: row!.completed_at }, 201);
  });

  register(app, { method: 'post', path: '/rituals/custom', summary: 'Create a custom couple ritual', auth: 'couple', body: customRitualSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, customRitualSchema);
    const coupleId = c.get('coupleId');
    const existing = await first<{ n: number }>(c.env, 'SELECT COUNT(*) AS n FROM ritual_definitions WHERE couple_id=? AND custom=1', coupleId);
    if ((existing?.n ?? 0) >= 12) throw new ApiError(400, 'limit_reached', 'You can keep up to 12 custom rituals');
    const key = `custom-${uid()}`;
    const now = Date.now();
    await run(c.env,
      "INSERT INTO ritual_definitions (key,title,description,period,steps,icon,position,active,created_at,updated_at,couple_id,custom,schedule_note) VALUES (?,?,?,?,?,?,?,?,?,?,?,1,?)",
      key, input.name, input.scheduleNote ?? 'A custom ritual you share together.', input.period, JSON.stringify(input.steps), 'heart-outline', 100, input.active === false ? 0 : 1, now, now, coupleId, input.scheduleNote ?? null);
    await publish(c.env, coupleId, 'ritual.updated', c.get('userId'), { ritualKey: key });
    return c.json({ key, title: input.name, description: input.scheduleNote ?? 'A custom ritual you share together.', period: input.period, steps: input.steps, icon: 'heart-outline', enabled: false, reminderMinute: null, custom: true, scheduleNote: input.scheduleNote ?? null }, 201);
  });

  register(app, { method: 'patch', path: '/rituals/custom/:key', summary: 'Edit a custom couple ritual', auth: 'couple', body: customRitualSchema.partial() }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, customRitualSchema.partial());
    const key = c.req.param('key')!;
    const coupleId = c.get('coupleId');
    const row = await first<{ key: string; title: string; description: string; period: string; steps: string; active: number; schedule_note: string | null }>(c.env, 'SELECT key,title,description,period,steps,active,schedule_note FROM ritual_definitions WHERE key=? AND couple_id=? AND custom=1', key, coupleId);
    if (!row) throw notFound();
    const nextTitle = input.name ?? row.title;
    const nextDesc = input.scheduleNote !== undefined ? (input.scheduleNote ?? row.description) : row.description;
    await run(c.env, 'UPDATE ritual_definitions SET title=?, description=?, period=?, steps=?, active=?, schedule_note=?, updated_at=? WHERE key=? AND couple_id=?',
      nextTitle, nextDesc, input.period ?? row.period, input.steps ? JSON.stringify(input.steps) : row.steps, input.active !== undefined ? (input.active ? 1 : 0) : row.active, input.scheduleNote !== undefined ? input.scheduleNote : row.schedule_note, Date.now(), key, coupleId);
    await publish(c.env, coupleId, 'ritual.updated', c.get('userId'), { ritualKey: key });
    return c.json({ key, title: nextTitle, custom: true });
  });

  register(app, { method: 'delete', path: '/rituals/custom/:key', summary: 'Delete a custom couple ritual', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const key = c.req.param('key')!;
    const res = await run(c.env, 'DELETE FROM ritual_definitions WHERE key=? AND couple_id=? AND custom=1', key, c.get('coupleId'));
    if (!res.meta.changes) throw notFound();
    await publish(c.env, c.get('coupleId'), 'ritual.updated', c.get('userId'), { ritualKey: key });
    return c.body(null, 204);
  });

  register(app, { method: 'get', path: '/rituals/history', summary: 'Recent ritual completions shared between spouses', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const { days } = validate(z.object({ days: z.coerce.number().int().min(1).max(90).default(30) }), c.req.query());
    const since = addDays(await userDate(c.env, c.get('userId')), -days);
    const rows = await all<{ id: string; ritual_key: string; user_id: string; local_date: string; responses: string; completed_at: number }>(c.env,
      'SELECT id,ritual_key,user_id,local_date,responses,completed_at FROM ritual_completions WHERE couple_id=? AND local_date>=? ORDER BY completed_at DESC LIMIT 200', c.get('coupleId'), since);
    return c.json({
      items: rows.map((r): RitualCompletion => ({
        id: r.id, ritualKey: r.ritual_key, userId: r.user_id, localDate: r.local_date, responses: JSON.parse(r.responses), completedAt: r.completed_at,
      })),
    });
  });
}
