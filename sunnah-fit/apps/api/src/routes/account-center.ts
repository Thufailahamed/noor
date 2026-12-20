import { Hono } from 'hono';
import { and, desc, eq, gt, isNull, ne } from 'drizzle-orm';
import { z } from 'zod';
import {
  accountDeletionRequests,
  accounts,
  profileAssets,
  sessions,
  userConsents,
  users,
} from '@sunnahfit/database';
import {
  accountDeleteSchema,
  consentSchema,
  emailSchema,
  passwordSchema,
} from '@sunnahfit/validation';
import { ApiError, ok, parseJson } from '../http';
import type { AppEnv } from '../env';
import {
  consumeVerificationToken,
  createVerificationRecord,
  generateToken,
  getDb,
  hashPassword,
  recordSecurityEvent,
  revokeAllSessions,
  requireAuth,
  verifyPassword,
} from '../auth';
import { recordConsent } from '../services/accounts';
import { buildUserExport } from '../services/export';
import { isDevEmailPreviewAllowed, sendTransactionalEmail } from '../services/email';
import { loadProfile } from '../services/dashboard';

export const accountCenterRoute = new Hono<AppEnv>();

const changeEmailSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128).optional(),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128).optional(),
  newPassword: passwordSchema,
});

const signOutAllSchema = z.object({
  keepCurrent: z.boolean().optional(),
});

// The one-time export download authenticates with its short-lived token instead of a session.
accountCenterRoute.use('*', async (c, next) => {
  const path = c.req.path;
  if (c.req.method === 'GET' && /^\/api\/v1\/account\/export\/[A-Fa-f0-9]{64}$/.test(path)) {
    await next();
    return;
  }
  return requireAuth(c, next);
});

accountCenterRoute.get('/identities', async (c) => {
  const db = getDb(c.env);
  const rows = await db
    .select({ provider: accounts.provider, createdAt: accounts.createdAt })
    .from(accounts)
    .where(eq(accounts.userId, c.get('userId')))
    .all();
  return ok(
    c,
    rows.map((row) => ({
      provider: row.provider,
      connectedAt: new Date(row.createdAt).toISOString(),
    })),
  );
});

accountCenterRoute.get('/sessions', async (c) => {
  const db = getDb(c.env);
  const userId = c.get('userId');
  const now = Date.now();
  const rows = await db
    .select()
    .from(sessions)
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt), gt(sessions.expiresAt, now)))
    .orderBy(desc(sessions.createdAt))
    .all();
  return ok(
    c,
    rows.map((row) => ({
      id: row.id,
      deviceName: row.deviceName ?? 'This device',
      deviceType: row.deviceType ?? 'unknown',
      platform: row.platform ?? 'unknown',
      lastActiveAt: new Date(row.lastActiveAt ?? row.createdAt).toISOString(),
      createdAt: new Date(row.createdAt).toISOString(),
      expiresAt: new Date(row.expiresAt).toISOString(),
      isCurrent: row.id === c.get('sessionId'),
      isDemo: row.isDemo,
    })),
  );
});

accountCenterRoute.delete('/sessions/:id', async (c) => {
  const db = getDb(c.env);
  const userId = c.get('userId');
  const sessionId = c.req.param('id');
  const rows = await db
    .select()
    .from(sessions)
    .where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId)))
    .limit(1)
    .all();
  if (!rows[0]) throw new ApiError(404, 'SESSION_NOT_FOUND', 'That session could not be found.');
  const now = Date.now();
  await db
    .update(sessions)
    .set({ revokedAt: rows[0].revokedAt ?? now, updatedAt: now })
    .where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId)))
    .run();
  await recordSecurityEvent(db, {
    userId,
    eventType: 'session_revoked',
    metadata: { self: sessionId === c.get('sessionId') },
    requestId: c.get('requestId'),
  });
  return ok(c, { revoked: true, sessionId });
});

accountCenterRoute.post('/sign-out-all', async (c) => {
  const db = getDb(c.env);
  const userId = c.get('userId');
  let input: { keepCurrent?: boolean } = {};
  try {
    const raw = await c.req.json();
    const parsed = signOutAllSchema.safeParse(raw);
    if (parsed.success) input = parsed.data;
  } catch {
    input = {};
  }
  const revoked = await revokeAllSessions(c.env, db, userId, {
    exceptSessionId: input.keepCurrent ? c.get('sessionId') : undefined,
  });
  await recordSecurityEvent(db, {
    userId,
    eventType: 'sign_out_all',
    metadata: { revoked },
    requestId: c.get('requestId'),
  });
  return ok(c, { signedOut: true, revokedSessions: revoked });
});

accountCenterRoute.post('/export', async (c) => {
  const db = getDb(c.env);
  const userId = c.get('userId');
  const verification = await createVerificationRecord(c.env, db, {
    identifier: userId,
    purpose: 'data_export',
    ttlMs: 15 * 60_000,
    value: generateToken(32),
  });
  await recordSecurityEvent(db, {
    userId,
    eventType: 'data_export_requested',
    metadata: { expiresInMinutes: 15 },
    requestId: c.get('requestId'),
  });
  return ok(c, {
    exportId: verification.id,
    expiresAt: new Date(verification.expiresAt).toISOString(),
    downloadPath: `/api/v1/account/export/${verification.value}`,
    oneTime: true,
    format: 'sunnahfit.export.v2',
  });
});

accountCenterRoute.get('/export/:token', async (c) => {
  const token = c.req.param('token');
  if (!/^[A-Fa-f0-9]{64}$/.test(token)) {
    throw new ApiError(400, 'INVALID_EXPORT_TOKEN', 'This export link is invalid or has expired.');
  }
  const db = getDb(c.env);
  const consumed = await consumeVerificationToken(c.env, db, { purpose: 'data_export', value: token });
  if (!consumed.ok) {
    throw new ApiError(400, 'INVALID_EXPORT_TOKEN', 'This export link is invalid, expired or already used.');
  }
  const payload = await buildUserExport(db, consumed.identifier);
  if (!payload) throw new ApiError(404, 'NOT_FOUND', 'Account not found.');
  c.header('cache-control', 'no-store');
  return ok(c, payload);
});

accountCenterRoute.delete('/', async (c) => {
  const input = await parseJson(c, accountDeleteSchema);
  const db = getDb(c.env);
  const userId = c.get('userId');
  const userRows = await db.select().from(users).where(eq(users.id, userId)).limit(1).all();
  const user = userRows[0];
  if (!user) throw new ApiError(404, 'NOT_FOUND', 'Account not found.');
  let confirmationMethod = 'password';
  if (user.passwordHash) {
    if (!input.password || !(await verifyPassword(input.password, user.passwordHash))) {
      await recordSecurityEvent(db, {
        userId,
        eventType: 'account_deletion_denied',
        metadata: { reason: 'reauthentication_failed' },
        requestId: c.get('requestId'),
      });
      throw new ApiError(401, 'REAUTHENTICATION_REQUIRED', 'Confirm your password to delete your account.');
    }
  } else {
    // OAuth-only accounts require a recent authentication session instead of a password.
    if (Date.now() - c.get('sessionCreatedAt') > 15 * 60_000) {
      throw new ApiError(
        403,
        'REAUTHENTICATION_REQUIRED',
        'For your security, sign in again before deleting your account.',
      );
    }
    confirmationMethod = 'recent_session';
  }
  const now = Date.now();
  const requestId = crypto.randomUUID();
  await db
    .insert(accountDeletionRequests)
    .values({
      id: requestId,
      userId,
      status: 'processing',
      confirmationMethod,
      requestedAt: now,
      createdAt: now,
      updatedAt: now,
    })
    .run();
  // Remove private profile media from R2 before deleting the database rows.
  const assets = await db
    .select()
    .from(profileAssets)
    .where(and(eq(profileAssets.userId, userId), isNull(profileAssets.deletedAt)))
    .all();
  try {
    for (const asset of assets) {
      if (c.env.MEDIA) await c.env.MEDIA.delete(asset.objectKey);
      await db
        .update(profileAssets)
        .set({ deletedAt: now, updatedAt: now })
        .where(eq(profileAssets.id, asset.id))
        .run();
    }
  } catch {
    await db
      .update(accountDeletionRequests)
      .set({ status: 'failed', failureCode: 'MEDIA_DELETION_FAILED', updatedAt: Date.now() })
      .where(eq(accountDeletionRequests.id, requestId))
      .run();
    await recordSecurityEvent(db, {
      userId,
      eventType: 'account_deletion_failed',
      metadata: { reason: 'media_deletion_failed' },
      requestId: c.get('requestId'),
    });
    throw new ApiError(
      503,
      'DELETION_RETRY_REQUIRED',
      'Your profile media could not be removed yet, so your account was kept intact. Please try again.',
    );
  }
  const email = user.email;
  const name = user.name;
  await db.delete(users).where(eq(users.id, userId)).run();
  await db
    .update(accountDeletionRequests)
    .set({ status: 'completed', processedAt: Date.now(), updatedAt: Date.now() })
    .where(eq(accountDeletionRequests.id, requestId))
    .run();
  await recordSecurityEvent(db, {
    userId: null,
    eventType: 'account_deleted',
    metadata: { deletionRequestId: requestId },
    requestId: c.get('requestId'),
  });
  void sendTransactionalEmail(c.env, 'account_deletion', email, { recipientName: name }).catch(() => undefined);
  return ok(c, { deleted: true, deletionRequestId: requestId });
});

accountCenterRoute.post('/email', async (c) => {
  const input = await parseJson(c, changeEmailSchema);
  const db = getDb(c.env);
  const userId = c.get('userId');
  const userRows = await db.select().from(users).where(eq(users.id, userId)).limit(1).all();
  const user = userRows[0];
  if (!user) throw new ApiError(404, 'NOT_FOUND', 'Account not found.');
  if (user.passwordHash) {
    if (!input.password || !(await verifyPassword(input.password, user.passwordHash))) {
      throw new ApiError(401, 'REAUTHENTICATION_REQUIRED', 'Confirm your password to change your email.');
    }
  } else if (Date.now() - c.get('sessionCreatedAt') > 15 * 60_000) {
    throw new ApiError(403, 'REAUTHENTICATION_REQUIRED', 'Sign in again before changing your email.');
  }
  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.email, input.email), ne(users.id, userId)))
    .limit(1)
    .all();
  if (existing[0]) throw new ApiError(409, 'EMAIL_IN_USE', 'An account with that email already exists.');
  const now = Date.now();
  await db
    .update(users)
    .set({ email: input.email, emailVerified: false, updatedAt: now })
    .where(eq(users.id, userId))
    .run();
  await revokeAllSessions(c.env, db, userId, { exceptSessionId: c.get('sessionId') });
  const verification = await createVerificationRecord(c.env, db, {
    identifier: userId,
    purpose: 'email_verify',
    ttlMs: 10 * 60_000,
  });
  const delivery = await sendTransactionalEmail(c.env, 'verify_email', input.email, {
    recipientName: user.name,
    code: verification.value,
    expiresMinutes: 10,
  });
  await recordSecurityEvent(db, {
    userId,
    eventType: 'email_changed',
    metadata: { verificationSent: delivery.sent },
    requestId: c.get('requestId'),
  });
  return ok(c, {
    changed: true,
    email: input.email,
    requiresEmailVerification: true,
    emailVerification: {
      expiresAt: new Date(verification.expiresAt).toISOString(),
      delivery: delivery.provider,
      sent: delivery.sent,
      ...(isDevEmailPreviewAllowed(c.env) && delivery.provider === 'dev' && delivery.devCode
        ? { devCode: delivery.devCode }
        : {}),
    },
  });
});

accountCenterRoute.post('/password', async (c) => {
  const input = await parseJson(c, changePasswordSchema);
  const db = getDb(c.env);
  const userId = c.get('userId');
  const userRows = await db.select().from(users).where(eq(users.id, userId)).limit(1).all();
  const user = userRows[0];
  if (!user) throw new ApiError(404, 'NOT_FOUND', 'Account not found.');
  if (user.passwordHash) {
    if (!input.currentPassword || !(await verifyPassword(input.currentPassword, user.passwordHash))) {
      throw new ApiError(401, 'REAUTHENTICATION_REQUIRED', 'Your current password is incorrect.');
    }
  } else if (Date.now() - c.get('sessionCreatedAt') > 15 * 60_000) {
    throw new ApiError(403, 'REAUTHENTICATION_REQUIRED', 'Sign in again before setting a password.');
  }
  const now = Date.now();
  const passwordHash = await hashPassword(input.newPassword);
  await db.update(users).set({ passwordHash, updatedAt: now }).where(eq(users.id, userId)).run();
  const revoked = await revokeAllSessions(c.env, db, userId, { exceptSessionId: c.get('sessionId') });
  await recordSecurityEvent(db, {
    userId,
    eventType: 'password_changed',
    metadata: { revokedSessions: revoked },
    requestId: c.get('requestId'),
  });
  void sendTransactionalEmail(c.env, 'password_changed', user.email, {
    recipientName: user.name,
    actionUrl: c.env.AUTH_BASE_URL,
  }).catch(() => undefined);
  return ok(c, { changed: true, revokedOtherSessions: revoked });
});

accountCenterRoute.get('/consents', async (c) => {
  const db = getDb(c.env);
  const rows = await db
    .select()
    .from(userConsents)
    .where(eq(userConsents.userId, c.get('userId')))
    .all();
  return ok(
    c,
    rows.map((row) => ({
      id: row.id,
      consentType: row.consentType,
      granted: row.granted,
      version: row.version,
      source: row.source,
      grantedAt: row.grantedAt ? new Date(row.grantedAt).toISOString() : null,
      revokedAt: row.revokedAt ? new Date(row.revokedAt).toISOString() : null,
      createdAt: new Date(row.createdAt).toISOString(),
    })),
  );
});

accountCenterRoute.post('/consents', async (c) => {
  const input = await parseJson(c, consentSchema);
  const db = getDb(c.env);
  await recordConsent(db, c.get('userId'), input.consentType, input.granted, input.version, 'account');
  return ok(c, { recorded: true, consentType: input.consentType, granted: input.granted, version: input.version });
});

// Keeps the session response shape available after an email change verification.
accountCenterRoute.get('/me', async (c) => {
  const db = getDb(c.env);
  const profile = await loadProfile(db, c.get('userId'));
  if (!profile) throw new ApiError(404, 'PROFILE_NOT_FOUND', 'Profile not found.');
  return ok(c, profile);
});
