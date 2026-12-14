/**
 * Opaque, server side sessions. Only token hashes are stored, so a database leak yields
 * no usable credentials, and revocation takes effect immediately.
 */
import { sessions, users } from '@noor/database';
import type { SessionTokens } from '@noor/validation';
import { and, eq, gt, isNull } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import type { MiddlewareHandler } from 'hono';
import type { AppEnv } from '../env';
import { ApiError } from '../http';
import { newToken, sha256 } from './crypto';

export const ACCESS_TTL_MS = 15 * 60 * 1000;
export const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;

export async function createSession(
  d1: D1Database,
  userId: string,
  familyId: string = crypto.randomUUID(),
): Promise<SessionTokens> {
  const now = Date.now();
  const tokens: SessionTokens = {
    accessToken: newToken(),
    accessExpiresAt: now + ACCESS_TTL_MS,
    refreshToken: newToken(),
    refreshExpiresAt: now + REFRESH_TTL_MS,
  };
  await drizzle(d1).insert(sessions).values({
    id: crypto.randomUUID(),
    userId,
    familyId,
    accessTokenHash: await sha256(tokens.accessToken),
    refreshTokenHash: await sha256(tokens.refreshToken),
    accessExpiresAt: tokens.accessExpiresAt,
    refreshExpiresAt: tokens.refreshExpiresAt,
    createdAt: now,
  });
  return tokens;
}

export async function revokeFamily(d1: D1Database, familyId: string): Promise<void> {
  await drizzle(d1)
    .update(sessions)
    .set({ revokedAt: Date.now() })
    .where(and(eq(sessions.familyId, familyId), isNull(sessions.revokedAt)));
}

export async function rotateSession(d1: D1Database, refreshToken: string): Promise<SessionTokens> {
  const db = drizzle(d1);
  const invalid = new ApiError(401, 'invalid_refresh_token', 'Please sign in again');
  const hash = await sha256(refreshToken);
  const row = await db
    .select({
      id: sessions.id,
      userId: sessions.userId,
      familyId: sessions.familyId,
      rotatedAt: sessions.rotatedAt,
      revokedAt: sessions.revokedAt,
      refreshExpiresAt: sessions.refreshExpiresAt,
      status: users.accountStatus,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(eq(sessions.refreshTokenHash, hash))
    .get();

  if (!row || row.revokedAt || row.refreshExpiresAt <= Date.now() || row.status !== 'active') throw invalid;

  // Claim the row atomically. Losing the claim means the token was already used: treat as theft.
  const claimed = await db
    .update(sessions)
    .set({ rotatedAt: Date.now(), accessExpiresAt: 0 })
    .where(and(eq(sessions.id, row.id), isNull(sessions.rotatedAt)))
    .returning({ id: sessions.id });
  if (claimed.length === 0) {
    await revokeFamily(d1, row.familyId);
    throw invalid;
  }
  return createSession(d1, row.userId, row.familyId);
}

export const requireUser: MiddlewareHandler<AppEnv> = async (c, next) => {
  const token = c.req.header('authorization')?.match(/^Bearer ([\w-]{20,200})$/)?.[1];
  const unauthorized = new ApiError(401, 'unauthorized', 'Sign in required');
  if (!token) throw unauthorized;

  const row = await drizzle(c.env.DB)
    .select({ userId: sessions.userId, familyId: sessions.familyId, status: users.accountStatus })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(
      and(
        eq(sessions.accessTokenHash, await sha256(token)),
        gt(sessions.accessExpiresAt, Date.now()),
        isNull(sessions.revokedAt),
      ),
    )
    .get();
  if (!row || row.status !== 'active') throw unauthorized;

  c.set('userId', row.userId);
  c.set('sessionFamilyId', row.familyId);
  await next();
};
