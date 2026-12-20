/** Couple membership is always derived from the session. A couple id from the client is never trusted. */
import type { RealtimeEvent, ServerEventType } from '@noor-together/types';
import type { MiddlewareHandler } from 'hono';
import type { AppEnv, Env } from '../env';
import { first, stmt } from './db';
import { ApiError } from './http';

export interface Membership { coupleId: string; partnerId: string | null }

export async function membershipOf(env: Env, userId: string): Promise<Membership | null> {
  const row = await first<{ couple_id: string; partner_id: string | null }>(env,
    `SELECT m.couple_id, (SELECT p.user_id FROM couple_members p WHERE p.couple_id=m.couple_id AND p.user_id<>m.user_id AND p.status='active') AS partner_id
     FROM couple_members m JOIN couples c ON c.id=m.couple_id WHERE m.user_id=? AND m.status='active' AND c.status='active'`,
    userId);
  return row ? { coupleId: row.couple_id, partnerId: row.partner_id } : null;
}

export const requireCouple = (needsPartner = false): MiddlewareHandler<AppEnv> => async (c, next) => {
  const m = await membershipOf(c.env, c.get('userId'));
  if (!m) throw new ApiError(403, 'no_couple', 'Create or join a couple space first');
  if (needsPartner && !m.partnerId) throw new ApiError(403, 'not_paired', 'This needs your spouse to join first');
  c.set('coupleId', m.coupleId);
  c.set('partnerId', m.partnerId);
  await next();
};

export const publish = (env: Env, coupleId: string, type: ServerEventType, actorId: string | null, data?: RealtimeEvent['data']) =>
  env.COUPLE_CHANNEL.getByName(coupleId).publish(type, actorId, data);

/** Ends a couple space. Access stops immediately; rows are purged after the retention window. */
export async function dissolve(env: Env, coupleId: string, retentionDays = 30): Promise<void> {
  const now = Date.now();
  await env.DB.batch([
    stmt(env, "UPDATE couples SET status='dissolved', dissolved_at=?, purge_after=?, updated_at=? WHERE id=? AND status='active'",
      now, now + retentionDays * 86_400_000, now, coupleId),
    stmt(env, "UPDATE couple_members SET status='left', left_at=? WHERE couple_id=? AND status='active'", now, coupleId),
    stmt(env, "UPDATE couple_invitations SET status='revoked', updated_at=? WHERE couple_id=? AND status IN ('pending','requested')", now, coupleId),
    // Undelivered time capsules are cancelled at once; neither spouse can retrieve them after unlinking.
    stmt(env, "UPDATE future_letters SET status='cancelled', cancelled_at=?, updated_at=? WHERE couple_id=? AND status='scheduled'", now, now, coupleId),
    // Sealed and draft memory capsules are cancelled on unlink; access stops immediately via membership.
    stmt(env, "UPDATE time_capsules SET status='cancelled', cancelled_at=?, updated_at=? WHERE couple_id=? AND status IN ('draft','sealed')", now, now, coupleId),
    stmt(env, "UPDATE time_capsule_delivery_jobs SET status='cancelled', updated_at=? WHERE couple_id=? AND status IN ('queued','processing')", now, coupleId),
    stmt(env, "INSERT INTO future_letter_delivery_events (id,future_letter_id,status,detail,created_at) SELECT lower(hex(randomblob(16))), id, 'cancelled', 'couple_dissolved', ? FROM future_letters WHERE couple_id=? AND status='cancelled' AND cancelled_at=?", now, coupleId, now),
    stmt(env, "UPDATE game_sessions SET status='cancelled', updated_at=? WHERE couple_id=? AND status IN ('invited','lobby','active')", now, coupleId),
    // Pause active journeys and cancel scheduled creative gifts / live viewing sessions metadata.
    stmt(env, "UPDATE couple_journeys SET status='abandoned', updated_at=? WHERE couple_id=? AND status IN ('active','paused')", now, coupleId),
    stmt(env, "DELETE FROM scheduled_gift_deliveries WHERE couple_id=? AND status IN ('queued','processing')", coupleId),
    stmt(env, "UPDATE film_viewing_sessions SET status='ended', playing=0, ended_at=?, updated_at=? WHERE couple_id=? AND status<>'ended'", now, now, coupleId),
    // Our Life: cancel future reminders and external connections immediately. Couple-scoped rows stay
    // inaccessible via membership and are removed by the retention purge; personal exports remain available via /life/export while authorized.
    stmt(env, "UPDATE life_reminders SET status='cancelled', next_trigger_at=NULL, updated_at=? WHERE couple_id=? AND status IN ('active','paused')", now, coupleId),
    stmt(env, "UPDATE calendar_external_connections SET status='revoked', revoked_at=?, token_ref=NULL, updated_at=? WHERE couple_id=? AND status<>'revoked'", now, now, coupleId),
    stmt(env, "UPDATE shared_decisions SET status='archived', updated_at=? WHERE couple_id=? AND status<>'archived'", now, coupleId),
    // Academy: shared learning sessions end immediately on unlink; personal progress/journal rows stay owner-scoped and inaccessible through the dissolved couple.
    stmt(env, "UPDATE academy_shared_sessions SET status='cancelled', updated_at=? WHERE couple_id=? AND status IN ('invited','active','paused')", now, coupleId),
    // Shared journal/worksheet records return to private on unlink; personal entries stay with their owner.
    stmt(env, "UPDATE academy_journal_entries SET visibility='private', couple_id=NULL WHERE couple_id=? AND visibility='shared'", coupleId),
    stmt(env, "UPDATE academy_worksheet_responses SET visibility='private', couple_id=NULL WHERE couple_id=? AND visibility='shared'", coupleId),
    stmt(env, "UPDATE academy_workshop_runs SET status='cancelled', updated_at=? WHERE couple_id=? AND status IN ('invited','active','paused')", now, coupleId),
    stmt(env, 'DELETE FROM realtime_tickets WHERE user_id IN (SELECT user_id FROM couple_members WHERE couple_id=?)', coupleId),
  ]);
  await env.COUPLE_CHANNEL.getByName(coupleId).disconnectAll();
}
