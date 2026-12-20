import { notify } from '@noor-together/notifications';
import type { CoupleSummary, CreatedInvitation, Invitation, PairingStatus } from '@noor-together/types';
import { coupleSchema, joinSchema, unlinkSchema } from '@noor-together/validation';
import type { Hono } from 'hono';
import { invitationCode, sha256 } from '../auth/crypto';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { dissolve, membershipOf, publish, requireCouple } from '../lib/couple';
import { audit, first, isUnique, run, stmt, track, uid } from '../lib/db';
import { idempotent } from '../lib/idempotency';
import { ApiError, clientIp, limit, notFound, readBody } from '../lib/http';
import { register } from '../lib/router';

export const INVITE_TTL_MS = 48 * 60 * 60 * 1000;

export async function coupleSummary(env: Env, userId: string): Promise<CoupleSummary | null> {
  const m = await membershipOf(env, userId);
  if (!m) return null;
  const couple = (await first<{ wedding_date: string | null; created_at: number }>(env, 'SELECT wedding_date,created_at FROM couples WHERE id=?', m.coupleId))!;
  const partner = m.partnerId
    ? await first<{ display_name: string | null; role: 'husband' | 'wife' | null }>(env,
      'SELECT p.display_name, u.role FROM user_profiles p LEFT JOIN user_preferences u ON u.user_id=p.user_id WHERE p.user_id=?', m.partnerId)
    : null;
  return {
    id: m.coupleId, status: m.partnerId ? 'paired' : 'solo', weddingDate: couple.wedding_date, createdAt: couple.created_at,
    partner: m.partnerId ? { id: m.partnerId, displayName: partner?.display_name ?? null, role: partner?.role ?? null } : null,
  };
}

async function requireVerified(env: Env, userId: string) {
  if (env.REQUIRE_VERIFIED_EMAIL !== 'true') return;
  const u = await first<{ email_verified: number }>(env, 'SELECT email_verified FROM users WHERE id=?', userId);
  if (!u?.email_verified) throw new ApiError(403, 'email_unverified', 'Verify your email before pairing');
}

async function pairingStatus(env: Env, userId: string): Promise<PairingStatus> {
  const couple = await coupleSummary(env, userId);
  const now = Date.now();
  const out = couple && await first<{ id: string; status: Invitation['status']; expires_at: number; display_name: string | null; email: string | null }>(env,
    `SELECT i.id,i.status,i.expires_at,p.display_name,u.email FROM couple_invitations i
     LEFT JOIN users u ON u.id=i.requester_id LEFT JOIN user_profiles p ON p.user_id=i.requester_id
     WHERE i.couple_id=? AND i.status IN ('pending','requested') AND i.expires_at>?`, couple.id, now);
  const inc = await first<{ id: string; status: Invitation['status']; expires_at: number; display_name: string | null }>(env,
    `SELECT i.id,i.status,i.expires_at,p.display_name FROM couple_invitations i JOIN user_profiles p ON p.user_id=i.inviter_id
     WHERE i.requester_id=? AND i.status IN ('requested','rejected') AND i.expires_at>? ORDER BY i.updated_at DESC LIMIT 1`, userId, now);
  return {
    couple,
    outgoing: out ? { id: out.id, status: out.status, expiresAt: out.expires_at, requester: out.email ? { displayName: out.display_name, email: out.email } : null } : null,
    incoming: inc && couple?.status !== 'paired' ? { id: inc.id, status: inc.status, inviterName: inc.display_name, expiresAt: inc.expires_at } : null,
  };
}

export function coupleRoutes(app: Hono<AppEnv>) {
  register(app, { method: 'get', path: '/couples/status', summary: 'Pairing status', auth: 'user' }, requireUser, async (c) =>
    c.json(await pairingStatus(c.env, c.get('userId'))));

  register(app, { method: 'post', path: '/couples', summary: 'Create a private couple space', auth: 'user', body: coupleSchema }, requireUser, idempotent, async (c) => {
    const { weddingDate } = await readBody(c, coupleSchema);
    const userId = c.get('userId');
    await requireVerified(c.env, userId);
    const id = uid();
    const now = Date.now();
    try {
      await c.env.DB.batch([
        stmt(c.env, 'INSERT INTO couples (id,created_by,wedding_date,created_at,updated_at) VALUES (?,?,?,?,?)', id, userId, weddingDate, now, now),
        stmt(c.env, 'INSERT INTO couple_members (couple_id,user_id,joined_at) VALUES (?,?,?)', id, userId, now),
      ]);
    } catch (error) {
      if (isUnique(error, 'couple_members.user_id')) throw new ApiError(409, 'already_in_couple', 'You already have a couple space');
      throw error;
    }
    return c.json({ couple: await coupleSummary(c.env, userId) }, 201);
  });

  register(app, { method: 'patch', path: '/couples/current', summary: 'Update shared couple details', auth: 'couple', body: coupleSchema }, requireUser, requireCouple(), async (c) => {
    const { weddingDate } = await readBody(c, coupleSchema);
    await run(c.env, 'UPDATE couples SET wedding_date=?, updated_at=? WHERE id=?', weddingDate, Date.now(), c.get('coupleId'));
    await publish(c.env, c.get('coupleId'), 'couple.updated', c.get('userId'));
    return c.json({ couple: await coupleSummary(c.env, c.get('userId')) });
  });

  register(app, { method: 'delete', path: '/couples/current', summary: 'Unlink. Shared access ends immediately', auth: 'couple', body: unlinkSchema }, requireUser, requireCouple(), idempotent, async (c) => {
    await readBody(c, unlinkSchema);
    const coupleId = c.get('coupleId');
    const partnerId = c.get('partnerId');
    await dissolve(c.env, coupleId);
    await audit(c.env, c.get('userId'), 'couple.unlinked', 'couple', coupleId).run();
    if (partnerId) await notify(c.env, { userId: partnerId, coupleId: null, category: 'account', route: '/settings/relationship' });
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/invitations', summary: 'Create a single-use invitation. Replaces any open one', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    if (c.get('partnerId')) throw new ApiError(409, 'already_paired', 'You are already paired');
    await requireVerified(c.env, c.get('userId'));
    await limit(c.env.JOIN_LIMITER, `invite:${c.get('userId')}`);
    const code = invitationCode();
    const id = uid();
    const now = Date.now();
    await c.env.DB.batch([
      stmt(c.env, "UPDATE couple_invitations SET status='revoked', updated_at=? WHERE couple_id=? AND status IN ('pending','requested')", now, c.get('coupleId')),
      stmt(c.env, 'INSERT INTO couple_invitations (id,couple_id,inviter_id,code_hash,expires_at,created_at,updated_at) VALUES (?,?,?,?,?,?,?)',
        id, c.get('coupleId'), c.get('userId'), await sha256(code), now + INVITE_TTL_MS, now, now),
    ]);
    await track(c.env, 'invitation_created', c.get('userId'), c.get('coupleId'));
    return c.json<CreatedInvitation>({ id, status: 'pending', expiresAt: now + INVITE_TTL_MS, requester: null, code, link: `${c.env.INVITE_BASE_URL}?code=${code}` }, 201);
  });

  register(app, { method: 'delete', path: '/invitations/:id', summary: 'Revoke a pending invitation', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const res = await run(c.env, "UPDATE couple_invitations SET status='revoked', updated_at=? WHERE id=? AND couple_id=? AND status IN ('pending','requested')",
      Date.now(), c.req.param('id'), c.get('coupleId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/invitations/join', summary: 'Request to join with a code', auth: 'user', body: joinSchema }, requireUser, async (c) => {
    const userId = c.get('userId');
    await limit(c.env.JOIN_LIMITER, `join:${userId}`);
    await limit(c.env.JOIN_LIMITER, `join-ip:${clientIp(c)}`);
    const { code } = await readBody(c, joinSchema);
    await requireVerified(c.env, userId);
    if ((await membershipOf(c.env, userId))?.partnerId) throw new ApiError(409, 'already_paired', 'You are already paired');
    const now = Date.now();
    // Single use: the code is claimed by the first requester. Every failure looks the same.
    const claimed = await first<{ id: string; inviter_id: string; couple_id: string }>(c.env,
      `UPDATE couple_invitations SET status='requested', requester_id=?1, updated_at=?2
       WHERE code_hash=?3 AND status='pending' AND expires_at>?2 AND inviter_id<>?1 RETURNING id,inviter_id,couple_id`,
      userId, now, await sha256(code));
    if (!claimed) throw new ApiError(404, 'invalid_invitation', 'That code is wrong, used or expired');
    await notify(c.env, { userId: claimed.inviter_id, coupleId: claimed.couple_id, category: 'invitation', route: '/onboarding/invite' });
    return c.json(await pairingStatus(c.env, userId), 202);
  });

  register(app, { method: 'post', path: '/invitations/:id/accept', summary: 'Inviter accepts the pairing request', auth: 'couple' }, requireUser, requireCouple(), idempotent, async (c) => {
    const coupleId = c.get('coupleId');
    const inviteId = c.req.param('id')!;
    const now = Date.now();
    const invite = await first<{ requester_id: string }>(c.env,
      "SELECT requester_id FROM couple_invitations WHERE id=? AND couple_id=? AND status='requested' AND expires_at>? AND requester_id IS NOT NULL", inviteId, coupleId, now);
    if (!invite) throw notFound();
    const other = invite.requester_id;
    // Re-checked inside the transaction: the invite must still be open when the member row is written.
    const open = "EXISTS (SELECT 1 FROM couple_invitations WHERE id=?1 AND status='requested' AND requester_id=?2)";
    // The requester's own unshared space, if any, is closed as part of the same transaction.
    const solo = `SELECT couple_id FROM couple_members WHERE user_id=?2 AND status='active' AND couple_id<>?3
      AND (SELECT COUNT(*) FROM couple_members x WHERE x.couple_id=couple_members.couple_id AND x.status='active')=1`;
    try {
      const results = await c.env.DB.batch([
        stmt(c.env, `UPDATE couples SET status='dissolved', dissolved_at=?4, purge_after=?4 WHERE id IN (${solo}) AND ${open}`, inviteId, other, coupleId, now),
        stmt(c.env, `UPDATE couple_members SET status='left', left_at=?4 WHERE user_id=?2 AND status='active' AND couple_id IN (SELECT id FROM couples WHERE status='dissolved') AND ${open} AND couple_id<>?3`, inviteId, other, coupleId, now),
        stmt(c.env, `INSERT INTO couple_members (couple_id,user_id,joined_at) SELECT ?3,?2,?4 WHERE ${open}
          ON CONFLICT (couple_id,user_id) DO UPDATE SET status='active', left_at=NULL`, inviteId, other, coupleId, now),
        stmt(c.env, "UPDATE couple_invitations SET status='accepted', updated_at=?2 WHERE id=?1 AND status='requested'", inviteId, now),
        stmt(c.env, "UPDATE couple_invitations SET status='revoked', updated_at=?2 WHERE inviter_id=?1 AND status IN ('pending','requested')", other, now),
      ]);
      if (!results[2]!.meta.changes) throw new ApiError(409, 'invitation_changed', 'This invitation is no longer open');
    } catch (error) {
      if (error instanceof ApiError) throw error;
      const text = `${error} ${(error as Error).cause ?? ''}`;
      if (isUnique(error, 'couple_members.user_id') || text.includes('couple_full')) {
        throw new ApiError(409, 'pairing_conflict', 'One of you is already paired');
      }
      throw error;
    }
    await track(c.env, 'spouse_paired', c.get('userId'), coupleId);
    await notify(c.env, { userId: other, coupleId, category: 'invitation', route: '/home' });
    await publish(c.env, coupleId, 'couple.updated', c.get('userId'));
    return c.json(await pairingStatus(c.env, c.get('userId')));
  });

  register(app, { method: 'post', path: '/invitations/:id/reject', summary: 'Inviter rejects the pairing request', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rejected = await first<{ requester_id: string }>(c.env,
      "UPDATE couple_invitations SET status='rejected', updated_at=? WHERE id=? AND couple_id=? AND status='requested' RETURNING requester_id",
      Date.now(), c.req.param('id'), c.get('coupleId'));
    if (!rejected) throw notFound();
    await notify(c.env, { userId: rejected.requester_id, coupleId: null, category: 'invitation', route: '/onboarding/join' });
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/invitations/:id/cancel', summary: 'Requester withdraws their request', auth: 'user' }, requireUser, async (c) => {
    const res = await run(c.env, "UPDATE couple_invitations SET status='revoked', updated_at=? WHERE id=? AND requester_id=? AND status='requested'",
      Date.now(), c.req.param('id'), c.get('userId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });
}
