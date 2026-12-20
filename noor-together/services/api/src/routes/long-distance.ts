/** Optional long-distance mode: time zones, reunion countdown and consensual availability. No location tracking. */
import { daysBetween, dateInZone } from '@noor-together/shared-utils';
import { longDistanceSchema } from '@noor-together/validation';
import type { Hono } from 'hono';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { coupleTimeZone } from '../lib/connection';
import { all, first, run, track } from '../lib/db';
import { notFound, readBody } from '../lib/http';
import { register } from '../lib/router';

function localTime(zone: string, now = Date.now()): string {
  try {
    return new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);
  } catch {
    return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(now);
  }
}

async function stateFor(env: Env, userId: string, coupleId: string, partnerId: string | null) {
  const [couple, mine, profile, partnerProfile, mineAvail, partnerAvail] = await Promise.all([
    first<{ enabled: number; reunion_date: string | null; updated_at: number }>(env, 'SELECT enabled,reunion_date,updated_at FROM couple_long_distance WHERE couple_id=?', coupleId),
    first<{ enabled: number; reunion_date: string | null; updated_at: number }>(env, 'SELECT enabled,reunion_date,updated_at FROM couple_long_distance WHERE couple_id=?', coupleId),
    first<{ time_zone: string }>(env, 'SELECT time_zone FROM user_profiles WHERE user_id=?', userId),
    partnerId ? first<{ time_zone: string }>(env, 'SELECT time_zone FROM user_profiles WHERE user_id=?', partnerId) : Promise.resolve(null),
    first<{ share_availability: number; slots: string }>(env, 'SELECT share_availability,slots FROM long_distance_availability WHERE user_id=?', userId),
    partnerId ? first<{ share_availability: number; slots: string }>(env, 'SELECT share_availability,slots FROM long_distance_availability WHERE user_id=?', partnerId) : Promise.resolve(null),
  ]);
  const myTz = profile?.time_zone ?? 'UTC';
  const partnerTz = partnerProfile?.time_zone ?? null;
  const coupleTz = await coupleTimeZone(env, coupleId);
  const today = dateInZone(Date.now(), partnerTz ? myTz : coupleTz);
  const reunionDays = couple?.reunion_date ? Math.max(0, daysBetween(today, couple.reunion_date)) : null;
  const partnerShares = Boolean(partnerAvail?.share_availability);
  return {
    enabled: Boolean(couple?.enabled), reunionDate: couple?.reunion_date ?? null,
    myTimeZone: myTz, partnerTimeZone: partnerTz, myLocalTime: localTime(myTz), partnerLocalTime: partnerTz ? localTime(partnerTz) : null,
    myAvailability: { share: Boolean(mineAvail?.share_availability), slots: JSON.parse(mineAvail?.slots ?? '[]') as string[] },
    // Availability is only exposed when the partner explicitly shares it.
    partnerAvailability: partnerShares ? { share: true, slots: JSON.parse(partnerAvail?.slots ?? '[]') as string[] } : null,
    reunionDays, updatedAt: couple?.updated_at ?? null,
    _mine: mine,
  };
}

export function longDistanceRoutes(app: Hono<AppEnv>) {
  register(app, { method: 'get', path: '/long-distance', summary: 'Optional long-distance overview with local times and reunion countdown', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const state = await stateFor(c.env, c.get('userId'), c.get('coupleId'), c.get('partnerId'));
    const { _mine: _ignored, ...clean } = state;
    return c.json(clean);
  });

  register(app, { method: 'patch', path: '/long-distance', summary: 'Enable/disable long-distance mode, set reunion date and personal availability', auth: 'paired', body: longDistanceSchema }, requireUser, requireCouple(true), async (c) => {
    const input = await readBody(c, longDistanceSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const now = Date.now();
    const existing = await first<{ enabled: number; reunion_date: string | null }>(c.env, 'SELECT enabled,reunion_date FROM couple_long_distance WHERE couple_id=?', coupleId);
    const enabled = input.enabled ?? Boolean(existing?.enabled);
    const reunionDate = input.reunionDate !== undefined ? input.reunionDate : existing?.reunion_date ?? null;
    await run(c.env,
      `INSERT INTO couple_long_distance (couple_id,enabled,reunion_date,updated_by,updated_at) VALUES (?,?,?,?,?)
       ON CONFLICT (couple_id) DO UPDATE SET enabled=excluded.enabled, reunion_date=excluded.reunion_date, updated_by=excluded.updated_by, updated_at=excluded.updated_at`,
      coupleId, enabled ? 1 : 0, reunionDate, userId, now);
    if (input.shareAvailability !== undefined || input.slots !== undefined) {
      const current = await first<{ share_availability: number; slots: string }>(c.env, 'SELECT share_availability,slots FROM long_distance_availability WHERE user_id=?', userId);
      const share = input.shareAvailability ?? Boolean(current?.share_availability);
      const slots = input.slots ?? JSON.parse(current?.slots ?? '[]') as string[];
      await run(c.env,
        `INSERT INTO long_distance_availability (user_id,couple_id,share_availability,slots,updated_at) VALUES (?,?,?,?,?)
         ON CONFLICT (user_id) DO UPDATE SET couple_id=excluded.couple_id, share_availability=excluded.share_availability, slots=excluded.slots, updated_at=excluded.updated_at`,
        userId, coupleId, share ? 1 : 0, JSON.stringify(slots), now);
    }
    if (input.enabled === true) await track(c.env, 'long_distance_mode_enabled', userId, coupleId);
    await publish(c.env, coupleId, 'long_distance.updated', userId, { enabled });
    const state = await stateFor(c.env, userId, coupleId, c.get('partnerId'));
    const { _mine: _ignored, ...clean } = state;
    return c.json(clean);
  });
}
