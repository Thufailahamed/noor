/** Opaque server-side sessions. Only token hashes are stored; refresh tokens rotate and reuse revokes the family. */
import type { Tokens } from '@noor-together/types';
import type { MiddlewareHandler } from 'hono';
import type { AppEnv, Env } from '../env';
import { first, run, uid } from '../lib/db';
import { ApiError } from '../lib/http';
import { newToken, sha256 } from './crypto';

const ACCESS_TTL_MS = 15 * 60 * 1000;
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export async function createSession(env: Env, userId: string, familyId = uid()): Promise<Tokens> {
  const now = Date.now();
  const tokens: Tokens = {
    accessToken: newToken(), accessExpiresAt: now + ACCESS_TTL_MS,
    refreshToken: newToken(), refreshExpiresAt: now + REFRESH_TTL_MS,
  };
  await run(env,
    'INSERT INTO user_sessions (id,user_id,family_id,access_hash,refresh_hash,access_expires_at,refresh_expires_at,created_at) VALUES (?,?,?,?,?,?,?,?)',
    uid(), userId, familyId, await sha256(tokens.accessToken), await sha256(tokens.refreshToken),
    tokens.accessExpiresAt, tokens.refreshExpiresAt, now);
  return tokens;
}

export const revokeFamily = (env: Env, familyId: string) =>
  run(env, 'UPDATE user_sessions SET revoked_at=? WHERE family_id=? AND revoked_at IS NULL', Date.now(), familyId);

export const revokeAll = (env: Env, userId: string) =>
  run(env, 'UPDATE user_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL', Date.now(), userId);

export async function rotateSession(env: Env, refreshToken: string): Promise<Tokens> {
  const invalid = new ApiError(401, 'invalid_refresh_token', 'Please sign in again');
  const row = await first<{ id: string; user_id: string; family_id: string; revoked_at: number | null; refresh_expires_at: number; status: string }>(env,
    'SELECT s.id,s.user_id,s.family_id,s.revoked_at,s.refresh_expires_at,u.status FROM user_sessions s JOIN users u ON u.id=s.user_id WHERE s.refresh_hash=?',
    await sha256(refreshToken));
  if (!row || row.revoked_at || row.refresh_expires_at <= Date.now() || row.status !== 'active') throw invalid;
  // Claim atomically. Losing the claim means the token was already used: treat as theft.
  const claimed = await run(env, 'UPDATE user_sessions SET rotated_at=?, access_expires_at=0 WHERE id=? AND rotated_at IS NULL', Date.now(), row.id);
  if (claimed.meta.changes === 0) {
    await revokeFamily(env, row.family_id);
    throw invalid;
  }
  return createSession(env, row.user_id, row.family_id);
}

export const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  const unauthorized = new ApiError(401, 'unauthorized', 'Sign in required');
  const token = c.req.header('authorization')?.match(/^Bearer ([\w-]{20,200})$/)?.[1];
  if (!token) throw unauthorized;
  const row = await first<{ user_id: string; family_id: string; status: string }>(c.env,
    'SELECT s.user_id,s.family_id,u.status FROM user_sessions s JOIN users u ON u.id=s.user_id WHERE s.access_hash=? AND s.access_expires_at>? AND s.revoked_at IS NULL',
    await sha256(token), Date.now());
  if (!row || row.status !== 'active') throw unauthorized;
  c.set('userId', row.user_id);
  c.set('familyId', row.family_id);
  await next();
};
