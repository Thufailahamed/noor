import {
  auditLogs,
  bookmarkCollections,
  bookmarks,
  collectionItems,
  profiles,
  readingPositions,
  readingSessions,
  userNotes,
  userPreferences,
  users,
} from '@noor/database';
import { deleteAccountSchema, loginSchema, refreshSchema, registerSchema } from '@noor/validation';
import { eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { Hono } from 'hono';
import { z } from 'zod';
import { hashPassword, NO_PASSWORD, verifyPassword } from '../auth/crypto';
import { createSession, requireUser, revokeFamily, rotateSession } from '../auth/session';
import type { AppEnv } from '../env';
import { exportCircles, leaveAllCircles } from './circles';
import { googleAuth, googleProof, redeemGoogle } from './google-auth';
import { revokeAccountPresence } from './wave';
import { ApiError, clientIp, rateLimit, readBody } from '../http';

export const auth = new Hono<AppEnv>();
auth.route('/google', googleAuth);

const limitByIp = rateLimit(
  (c) => c.env.AUTH_LIMITER,
  (c) => `${c.req.path}:${clientIp(c)}`,
);

// A real hash of a random value, so unknown emails cost the same time as wrong passwords.
let decoyHash: Promise<string> | undefined;

auth.post('/register', limitByIp, async (c) => {
  const input = await readBody(c, registerSchema);
  const db = drizzle(c.env.DB);
  const id = crypto.randomUUID();
  const now = Date.now();
  const passwordHash = await hashPassword(input.password);

  try {
    await db.batch([
      db.insert(users).values({ id, email: input.email, passwordHash, createdAt: now, updatedAt: now }),
      db.insert(profiles).values({ id: crypto.randomUUID(), userId: id, displayName: input.displayName, createdAt: now }),
      db.insert(userPreferences).values({ userId: id, updatedAt: now }),
    ]);
  } catch (error) {
    if (`${error} ${(error as Error).cause}`.includes('UNIQUE constraint failed: users.email')) {
      throw new ApiError(409, 'email_taken', 'An account with this email already exists');
    }
    throw error;
  }
  return c.json({ user: { id, email: input.email }, tokens: await createSession(c.env.DB, id) }, 201);
});

auth.post('/login', limitByIp, async (c) => {
  const input = await readBody(c, loginSchema);
  await rateLimit(
    (ctx) => ctx.env.AUTH_LIMITER,
    () => `login-email:${input.email}`,
  )(c, async () => {});

  const user = await drizzle(c.env.DB).select().from(users).where(eq(users.email, input.email)).get();
  decoyHash ??= hashPassword(crypto.randomUUID());
  const passwordEnabled = user && user.passwordHash !== NO_PASSWORD;
  const matches = await verifyPassword(input.password, passwordEnabled ? user.passwordHash : await decoyHash);
  if (!user || !passwordEnabled || !matches || user.accountStatus !== 'active') {
    throw new ApiError(401, 'invalid_credentials', 'Email or password is incorrect');
  }
  return c.json({
    user: { id: user.id, email: user.email, googleConnected: Boolean(user.googleSubject), passwordEnabled: true },
    tokens: await createSession(c.env.DB, user.id),
  });
});

auth.post('/refresh', limitByIp, async (c) => {
  const { refreshToken } = await readBody(c, refreshSchema);
  return c.json({ tokens: await rotateSession(c.env.DB, refreshToken) });
});

auth.post('/logout', requireUser, async (c) => {
  await revokeFamily(c.env.DB, c.get('sessionFamilyId'));
  return c.body(null, 204);
});

auth.get('/me', requireUser, async (c) => {
  const user = await drizzle(c.env.DB)
    .select({
      id: users.id,
      email: users.email,
      emailVerified: users.emailVerified,
      displayName: profiles.displayName,
      createdAt: users.createdAt,
    })
    .from(users)
    .leftJoin(profiles, eq(profiles.userId, users.id))
    .where(eq(users.id, c.get('userId')))
    .get();
  return c.json({ user });
});

auth.get('/me/export', requireUser, async (c) => {
  const db = drizzle(c.env.DB);
  const id = c.get('userId');
  const [account, profile, preferences, marks, collections, items, notes, position, history] = await db.batch([
    db.select({ email: users.email, createdAt: users.createdAt }).from(users).where(eq(users.id, id)),
    db.select().from(profiles).where(eq(profiles.userId, id)),
    db.select().from(userPreferences).where(eq(userPreferences.userId, id)),
    db.select().from(bookmarks).where(eq(bookmarks.userId, id)),
    db.select().from(bookmarkCollections).where(eq(bookmarkCollections.userId, id)),
    db
      .select({
        collectionId: collectionItems.collectionId,
        surahNumber: collectionItems.surahNumber,
        ayahNumber: collectionItems.ayahNumber,
      })
      .from(collectionItems)
      .innerJoin(bookmarkCollections, eq(bookmarkCollections.id, collectionItems.collectionId))
      .where(eq(bookmarkCollections.userId, id)),
    db.select().from(userNotes).where(eq(userNotes.userId, id)),
    db.select().from(readingPositions).where(eq(readingPositions.userId, id)),
    db.select().from(readingSessions).where(eq(readingSessions.userId, id)),
  ]);
  return c.json({
    exportedAt: Date.now(),
    account: account[0],
    profile: profile[0],
    preferences: preferences[0],
    bookmarks: marks,
    collections,
    collectionItems: items,
    notes,
    readingPosition: position[0] ?? null,
    readingSessions: history,
    circles: await exportCircles(c.env.DB, id),
  });
});

auth.delete('/me', requireUser, limitByIp, async (c) => {
  const proof = await readBody(c, z.union([deleteAccountSchema, z.object({ google: googleProof })]));
  const db = drizzle(c.env.DB);
  const id = c.get('userId');
  const user = await db.select().from(users).where(eq(users.id, id)).get();
  if (!user) throw new ApiError(403, 'invalid_credentials', 'Account could not be verified');
  if ('google' in proof) {
    const identity = await redeemGoogle(db, proof.google);
    if (!user.googleSubject || identity.subject !== user.googleSubject) {
      throw new ApiError(403, 'google_email_mismatch', 'Choose the Google account connected to Noor');
    }
  } else if (!(await verifyPassword(proof.password, user.passwordHash))) {
    throw new ApiError(403, 'invalid_credentials', 'Password is incorrect');
  }
  // Circles this account owns pass to another member first, so a family's circle outlives one account.
  await leaveAllCircles(c.env.DB, id);
  // Public Wave sessions end now rather than at their lease; the identities go with the account below.
  await revokeAccountPresence(c.env, id).catch(() => undefined);
  // Foreign keys cascade to all personal data.
  await db.batch([
    db.delete(users).where(eq(users.id, id)),
    db.insert(auditLogs).values({
      id: crypto.randomUUID(),
      action: 'account.deleted',
      resourceType: 'user',
      resourceId: id,
      createdAt: Date.now(),
    }),
  ]);
  return c.body(null, 204);
});

// These need a transactional email provider, which is not configured yet.
for (const path of ['/forgot-password', '/reset-password', '/verify-email']) {
  auth.post(path, () => {
    throw new ApiError(501, 'not_available', 'Email features are not available yet');
  });
}
