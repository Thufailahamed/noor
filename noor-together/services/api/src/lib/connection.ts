import { dateInZone } from '@noor-together/shared-utils';
import { notify, type Category } from '@noor-together/notifications';
import type { RealtimeEvent } from '@noor-together/types';
import type { Env } from '../env';
import { first, run, stmt, uid } from './db';

/** Couple-level question schedule time zone. Configurable; falls back to creator profile time zone, then UTC. */
export async function coupleTimeZone(env: Env, coupleId: string): Promise<string> {
  const row = await first<{ time_zone: string | null; creator_tz: string | null }>(env,
    `SELECT c.time_zone, p.time_zone AS creator_tz FROM couples c LEFT JOIN user_profiles p ON p.user_id=c.created_by WHERE c.id=?`, coupleId);
  return row?.time_zone || row?.creator_tz || 'UTC';
}

export async function coupleDate(env: Env, coupleId: string, now = Date.now()): Promise<string> {
  return dateInZone(now, await coupleTimeZone(env, coupleId));
}

export async function recordConnectionEvent(env: Env, input: {
  coupleId: string; actorId: string | null; kind: string; refId?: string | null; title?: string | null;
  detail?: string | null; visibility?: 'shared' | 'private';
}): Promise<void> {
  // Timeline metadata only. Never a private body or unrevealed answer.
  await run(env,
    'INSERT INTO connection_events (id,couple_id,actor_id,kind,ref_id,title,detail,visibility,created_at) VALUES (?,?,?,?,?,?,?,?,?)',
    uid(), input.coupleId, input.actorId, input.kind, input.refId ?? null, input.title ?? null, input.detail ?? null, input.visibility ?? 'shared', Date.now());
}

export async function notifySafe(env: Env, input: { userId: string | null; coupleId: string | null; category: Category; route?: string }): Promise<void> {
  if (!input.userId) return;
  try {
    await notify(env, { userId: input.userId, coupleId: input.coupleId, category: input.category, route: input.route });
  } catch {
    // A notification failure must never fail the relationship action itself.
  }
}

export function publishTo(env: Env, coupleId: string, type: Parameters<typeof import('./couple').publish>[2], actorId: string | null, data?: RealtimeEvent['data']) {
  return import('./couple').then(({ publish }) => publish(env, coupleId, type, actorId, data));
}

export const nowMs = () => Date.now();

/** Every couple has at most one private conversation, created lazily. */
export async function ensureConversation(env: Env, coupleId: string): Promise<string> {
  const existing = await first<{ id: string }>(env, 'SELECT id FROM couple_conversations WHERE couple_id=?', coupleId);
  if (existing) return existing.id;
  const id = uid();
  await run(env, 'INSERT OR IGNORE INTO couple_conversations (id,couple_id,created_at,updated_at) VALUES (?,?,?,?)', id, coupleId, Date.now(), Date.now());
  return (await first<{ id: string }>(env, 'SELECT id FROM couple_conversations WHERE couple_id=?', coupleId))!.id;
}
