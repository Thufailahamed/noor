import { Hono, type Context } from 'hono';
import { and, desc, eq } from 'drizzle-orm';
import {
  onboardingProgress,
  sessions,
  userGoals,
  userPreferences,
  userProfiles,
  users,
  verifications,
} from '@sunnahfit/database';
import { isDemoAuthAllowed } from '@sunnahfit/config';
import {
  forgotPasswordSchema,
  linkIdentityBodySchema,
  loginSchema,
  oauthAppleSchema,
  oauthGoogleSchema,
  registerSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  verifyEmailSchema,
} from '@sunnahfit/validation';
import { ApiError, created, ok, parseJson } from '../http';
import type { AppEnv } from '../env';
import {
  bearerToken,
  consumeVerificationCode,
  consumeVerificationToken,
  createVerificationRecord,
  getDb,
  hashPassword,
  recordSecurityEvent,
  requireAuth,
  revokeAllSessions,
  verifyPassword,
} from '../auth';
import {
  DEFAULT_GOALS,
  DEFAULT_ONBOARDING_DATA,
  DEMO_USER_EMAIL,
  DEMO_USER_ID,
  DEMO_USER_NAME,
  defaultPreferencesRow,
} from '../defaults';
import {
  findOrCreateOAuthUser,
  issueSessionForUser,
  linkOAuthAccount,
  provisionUser,
} from '../services/accounts';
import {
  exchangeGoogleCode,
  isAppleConfigured,
  isGoogleConfigured,
  verifyAppleIdentityToken,
  verifyGoogleIdToken,
} from '../services/oauth';
import { isDevEmailPreviewAllowed, sendTransactionalEmail } from '../services/email';

export const authRoute = new Hono<AppEnv>();

function iso(ms: number): string {
  return new Date(ms).toISOString();
}

function verificationErrorMessage(reason: string): string {
  switch (reason) {
    case 'expired':
      return 'This code has expired. Request a new one.';
    case 'too_many_attempts':
      return 'Too many incorrect attempts. Request a new code.';
    case 'already_used':
      return 'This code has already been used. Request a new one.';
    default:
      return 'The code is incorrect or no longer valid.';
  }
}

function verificationFailure(reason: string): ApiError {
  if (reason === 'too_many_attempts') {
    return new ApiError(429, 'TOO_MANY_ATTEMPTS', verificationErrorMessage(reason));
  }
  return new ApiError(400, 'INVALID_OR_EXPIRED_CODE', verificationErrorMessage(reason));
}

async function ensureDemoUser(env: AppEnv['Bindings']) {
  const db = getDb(env);
  const now = Date.now();
  await db
    .insert(users)
    .values({
      id: DEMO_USER_ID,
      email: DEMO_USER_EMAIL,
      emailVerified: true,
      passwordHash: null,
      name: DEMO_USER_NAME,
      status: 'active',
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing()
    .run();
  await db
    .insert(userProfiles)
    .values({
      id: '22222222-2222-4222-8222-222222222222',
      userId: DEMO_USER_ID,
      displayName: DEMO_USER_NAME,
      preferredName: DEMO_USER_NAME,
      avatarColor: '#10B981',
      timezone: 'UTC',
      locale: 'en',
      hijriOffsetDays: 0,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing()
    .run();
  await db
    .insert(userPreferences)
    .values({ userId: DEMO_USER_ID, ...defaultPreferencesRow(now) })
    .onConflictDoNothing()
    .run();
  await db
    .insert(onboardingProgress)
    .values({
      userId: DEMO_USER_ID,
      currentStep: 1,
      currentStepId: 'welcome',
      completed: false,
      data: DEFAULT_ONBOARDING_DATA,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing()
    .run();
  await db
    .insert(userGoals)
    .values({
      id: '33333333-3333-4333-8333-333333333333',
      userId: DEMO_USER_ID,
      objective: DEFAULT_GOALS.objective,
      targetWeightKg: DEFAULT_GOALS.targetWeightKg,
      weeklyWorkoutTarget: DEFAULT_GOALS.weeklyWorkoutTarget,
      dailyCalorieTarget: DEFAULT_GOALS.dailyCalorieTarget,
      proteinTargetG: DEFAULT_GOALS.proteinTargetG,
      carbTargetG: DEFAULT_GOALS.carbTargetG,
      fatTargetG: DEFAULT_GOALS.fatTargetG,
      waterTargetMl: DEFAULT_GOALS.waterTargetMl,
      isDemoTargets: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing()
    .run();
}

authRoute.post('/demo', async (c) => {
  if (!isDemoAuthAllowed(c.env)) {
    throw new ApiError(
      403,
      'DEMO_AUTH_DISABLED',
      'Demo authentication is disabled in this environment.',
    );
  }
  let displayName: string | undefined;
  try {
    const body = (await c.req.json()) as { displayName?: unknown };
    if (typeof body?.displayName === 'string' && body.displayName.trim()) {
      displayName = body.displayName.trim().slice(0, 60);
    }
  } catch {
    displayName = undefined;
  }
  await ensureDemoUser(c.env);
  if (displayName) {
    const db = getDb(c.env);
    await db
      .update(userProfiles)
      .set({ displayName, preferredName: displayName, updatedAt: Date.now() })
      .where(eq(userProfiles.userId, DEMO_USER_ID))
      .run();
  }
  const db = getDb(c.env);
  const session = await issueSessionForUser(
    c.env,
    db,
    {
      id: DEMO_USER_ID,
      email: DEMO_USER_EMAIL,
      name: displayName ?? DEMO_USER_NAME,
      emailVerified: true,
    },
    { isDemo: true },
  );
  return ok(c, session);
});

async function handleSignUp(c: Context<AppEnv>) {
  const input = await parseJson(c, registerSchema);
  const db = getDb(c.env);
  const existing = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, input.email))
    .limit(1)
    .all();
  if (existing.length > 0) {
    throw new ApiError(409, 'EMAIL_IN_USE', 'An account with that email already exists.');
  }
  const name = input.displayName.trim();
  const passwordHash = await hashPassword(input.password);
  const user = await provisionUser(db, {
    email: input.email,
    name,
    preferredName: input.preferredName ?? name,
    passwordHash,
    emailVerified: false,
    timezone: input.timezone,
    locale: input.locale,
    acceptTerms: input.acceptTerms,
    acceptPrivacy: input.acceptPrivacy,
  });
  const verification = await createVerificationRecord(c.env, db, {
    identifier: user.id,
    purpose: 'email_verify',
    ttlMs: 10 * 60_000,
  });
  const delivery = await sendTransactionalEmail(c.env, 'verify_email', input.email, {
    recipientName: name,
    code: verification.value,
    expiresMinutes: 10,
  });
  await recordSecurityEvent(db, {
    userId: user.id,
    eventType: 'account_registered',
    metadata: { method: 'email' },
    requestId: c.get('requestId'),
  });
  const session = await issueSessionForUser(
    c.env,
    db,
    { id: user.id, email: user.email, name: user.name, emailVerified: false },
    { isDemo: false, device: input.device, requiresEmailVerification: true },
  );
  const devPreview =
    isDevEmailPreviewAllowed(c.env) && delivery.provider === 'dev' && delivery.devCode
      ? { devCode: delivery.devCode }
      : {};
  return created(c, {
    ...session,
    emailVerification: {
      required: true,
      expiresAt: iso(verification.expiresAt),
      delivery: delivery.provider,
      sent: delivery.sent,
      ...devPreview,
    },
  });
}

authRoute.post('/register', handleSignUp);
authRoute.post('/sign-up', handleSignUp);

async function handleSignIn(c: Context<AppEnv>) {
  const input = await parseJson(c, loginSchema);
  const db = getDb(c.env);
  const rows = await db.select().from(users).where(eq(users.email, input.email)).limit(1).all();
  const user = rows[0];
  if (!user || !user.passwordHash || user.status !== 'active') {
    await recordSecurityEvent(db, {
      userId: user?.id ?? null,
      eventType: 'sign_in_failed',
      metadata: { method: 'password', reason: 'invalid_credentials' },
      requestId: c.get('requestId'),
    });
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
  }
  const valid = await verifyPassword(input.password, user.passwordHash);
  if (!valid) {
    await recordSecurityEvent(db, {
      userId: user.id,
      eventType: 'sign_in_failed',
      metadata: { method: 'password', reason: 'invalid_credentials' },
      requestId: c.get('requestId'),
    });
    throw new ApiError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
  }
  await recordSecurityEvent(db, {
    userId: user.id,
    eventType: 'sign_in_succeeded',
    metadata: { method: 'password' },
    requestId: c.get('requestId'),
  });
  const session = await issueSessionForUser(
    c.env,
    db,
    { id: user.id, email: user.email, name: user.name, emailVerified: user.emailVerified },
    { isDemo: false, device: input.device, requiresEmailVerification: !user.emailVerified },
  );
  return ok(c, session);
}

authRoute.post('/login', handleSignIn);
authRoute.post('/sign-in', handleSignIn);

async function handleSignOut(c: Context<AppEnv>) {
  const db = getDb(c.env);
  const now = Date.now();
  await db
    .update(sessions)
    .set({ revokedAt: now, updatedAt: now })
    .where(and(eq(sessions.id, c.get('sessionId')), eq(sessions.userId, c.get('userId'))))
    .run();
  await recordSecurityEvent(db, {
    userId: c.get('userId'),
    eventType: 'sign_out',
    metadata: { scope: 'current_session' },
    requestId: c.get('requestId'),
  });
  return ok(c, { signedOut: true });
}

authRoute.post('/logout', requireAuth, handleSignOut);
authRoute.post('/sign-out', requireAuth, handleSignOut);

authRoute.get('/session', requireAuth, async (c) => {
  const db = getDb(c.env);
  const rows = await db
    .select({
      id: users.id,
      email: users.email,
      name: users.name,
      emailVerified: users.emailVerified,
      expiresAt: sessions.expiresAt,
      isDemo: sessions.isDemo,
      createdAt: sessions.createdAt,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.id, c.get('sessionId')), eq(sessions.userId, c.get('userId'))))
    .limit(1)
    .all();
  const row = rows[0];
  if (!row) throw new ApiError(401, 'SESSION_EXPIRED', 'Your session has expired. Please sign in again.');
  const now = Date.now();
  await db
    .update(sessions)
    .set({ lastActiveAt: now, updatedAt: now })
    .where(eq(sessions.id, row.id))
    .run();
  const [profileRows, onboardingRows] = await Promise.all([
    db.select().from(userProfiles).where(eq(userProfiles.userId, row.id)).limit(1).all(),
    db.select().from(onboardingProgress).where(eq(onboardingProgress.userId, row.id)).limit(1).all(),
  ]);
  return ok(c, {
    user: {
      id: row.id,
      email: row.email,
      displayName: profileRows[0]?.displayName ?? row.name,
      preferredName: profileRows[0]?.preferredName ?? undefined,
      emailVerified: row.emailVerified,
    },
    expiresAt: iso(row.expiresAt),
    isDemo: row.isDemo,
    onboardingCompleted: onboardingRows[0]?.completed ?? false,
    currentStepId: onboardingRows[0]?.currentStepId ?? 'welcome',
  });
});

authRoute.post('/refresh', requireAuth, async (c) => {
  const db = getDb(c.env);
  const userId = c.get('userId');
  const sessionId = c.get('sessionId');
  let device: { deviceIdentifier?: string; deviceName?: string; deviceType?: 'mobile' | 'tablet' | 'desktop' | 'unknown'; platform?: 'ios' | 'android' | 'web' | 'unknown' } | undefined;
  try {
    const raw = (await c.req.json()) as { device?: typeof device };
    device = raw?.device;
  } catch {
    device = undefined;
  }
  const userRows = await db.select().from(users).where(eq(users.id, userId)).limit(1).all();
  const user = userRows[0];
  if (!user || user.status !== 'active') {
    throw new ApiError(401, 'SESSION_EXPIRED', 'Your session has expired. Please sign in again.');
  }
  const now = Date.now();
  await db
    .update(sessions)
    .set({ revokedAt: now, updatedAt: now })
    .where(and(eq(sessions.id, sessionId), eq(sessions.userId, userId)))
    .run();
  const session = await issueSessionForUser(
    c.env,
    db,
    { id: user.id, email: user.email, name: user.name, emailVerified: user.emailVerified },
    { isDemo: c.get('isDemo'), device, requiresEmailVerification: !user.emailVerified },
  );
  await recordSecurityEvent(db, {
    userId,
    eventType: 'session_refreshed',
    metadata: { rotated: true },
    requestId: c.get('requestId'),
  });
  return ok(c, { ...session, refreshed: true });
});

authRoute.post('/verify-email', async (c) => {
  const input = await parseJson(c, verifyEmailSchema);
  const db = getDb(c.env);
  let userId: string | null = null;
  if (input.token) {
    const result = await consumeVerificationToken(c.env, db, { purpose: 'email_verify', value: input.token });
    if (!result.ok) throw verificationFailure(result.reason);
    userId = result.identifier;
  } else if (input.email && input.code) {
    const userRows = await db.select().from(users).where(eq(users.email, input.email)).limit(1).all();
    const user = userRows[0];
    if (!user) throw verificationFailure('invalid');
    const result = await consumeVerificationCode(c.env, db, {
      identifier: user.id,
      purpose: 'email_verify',
      value: input.code,
    });
    if (!result.ok) throw verificationFailure(result.reason);
    userId = user.id;
  }
  if (!userId) throw verificationFailure('invalid');
  const userRows = await db.select().from(users).where(eq(users.id, userId)).limit(1).all();
  const user = userRows[0];
  if (!user) throw verificationFailure('invalid');
  const now = Date.now();
  if (!user.emailVerified) {
    await db.update(users).set({ emailVerified: true, updatedAt: now }).where(eq(users.id, user.id)).run();
  }
  await recordSecurityEvent(db, {
    userId: user.id,
    eventType: 'email_verified',
    metadata: { alreadyVerified: user.emailVerified },
    requestId: c.get('requestId'),
  });
  if (!user.emailVerified) {
    const profileRows = await db.select().from(userProfiles).where(eq(userProfiles.userId, user.id)).limit(1).all();
    void sendTransactionalEmail(c.env, 'welcome', user.email, {
      recipientName: profileRows[0]?.preferredName ?? user.name,
      actionUrl: c.env.AUTH_BASE_URL,
    }).catch(() => undefined);
  }
  return ok(c, {
    verified: true,
    alreadyVerified: user.emailVerified,
    user: { id: user.id, email: user.email, displayName: user.name, emailVerified: true },
  });
});

authRoute.post('/resend-verification', async (c) => {
  const input = await parseJson(c, resendVerificationSchema);
  const db = getDb(c.env);
  const response: Record<string, unknown> = {
    accepted: true,
    message: 'If that account exists and needs verification, a new code has been sent.',
    retryAfterSeconds: 60,
  };
  const userRows = await db.select().from(users).where(eq(users.email, input.email)).limit(1).all();
  const user = userRows[0];
  if (!user || user.emailVerified || user.status !== 'active') return ok(c, response);
  const latest = await db
    .select()
    .from(verifications)
    .where(and(eq(verifications.identifier, user.id), eq(verifications.purpose, 'email_verify')))
    .orderBy(desc(verifications.createdAt))
    .limit(1)
    .all();
  if (latest[0] && Date.now() - latest[0].createdAt < 60_000) {
    response.retryAfterSeconds = Math.max(1, Math.ceil((60_000 - (Date.now() - latest[0].createdAt)) / 1000));
    return ok(c, response);
  }
  const verification = await createVerificationRecord(c.env, db, {
    identifier: user.id,
    purpose: 'email_verify',
    ttlMs: 10 * 60_000,
  });
  const delivery = await sendTransactionalEmail(c.env, 'verify_email', user.email, {
    recipientName: user.name,
    code: verification.value,
    expiresMinutes: 10,
  });
  if (isDevEmailPreviewAllowed(c.env) && delivery.provider === 'dev' && delivery.devCode) {
    response.devCode = delivery.devCode;
  }
  response.expiresAt = iso(verification.expiresAt);
  return ok(c, response);
});

authRoute.post('/forgot-password', async (c) => {
  const input = await parseJson(c, forgotPasswordSchema);
  const db = getDb(c.env);
  // Always return the same response shape to avoid revealing whether an account exists.
  const response: Record<string, unknown> = {
    accepted: true,
    message: 'If that email exists, a reset code has been sent.',
  };
  const userRows = await db.select().from(users).where(eq(users.email, input.email)).limit(1).all();
  const user = userRows[0];
  if (!user || user.status !== 'active') return ok(c, response);
  const verification = await createVerificationRecord(c.env, db, {
    identifier: user.id,
    purpose: 'password_reset',
    ttlMs: 10 * 60_000,
  });
  const delivery = await sendTransactionalEmail(c.env, 'password_reset', user.email, {
    recipientName: user.name,
    code: verification.value,
    expiresMinutes: 10,
  });
  await recordSecurityEvent(db, {
    userId: user.id,
    eventType: 'password_reset_requested',
    metadata: { delivery: delivery.provider },
    requestId: c.get('requestId'),
  });
  if (isDevEmailPreviewAllowed(c.env) && delivery.provider === 'dev' && delivery.devCode) {
    response.devResetCode = delivery.devCode;
  }
  response.expiresAt = iso(verification.expiresAt);
  return ok(c, response);
});

authRoute.post('/reset-password', async (c) => {
  const input = await parseJson(c, resetPasswordSchema);
  const db = getDb(c.env);
  let userId: string | null = null;
  if (input.token) {
    const result = await consumeVerificationToken(c.env, db, { purpose: 'password_reset', value: input.token });
    if (!result.ok) throw verificationFailure(result.reason);
    userId = result.identifier;
  } else if (input.email && input.code) {
    const userRows = await db.select().from(users).where(eq(users.email, input.email)).limit(1).all();
    const user = userRows[0];
    if (!user) throw verificationFailure('invalid');
    const result = await consumeVerificationCode(c.env, db, {
      identifier: user.id,
      purpose: 'password_reset',
      value: input.code,
    });
    if (!result.ok) throw verificationFailure(result.reason);
    userId = user.id;
  }
  if (!userId) throw verificationFailure('invalid');
  const userRows = await db.select().from(users).where(eq(users.id, userId)).limit(1).all();
  const user = userRows[0];
  if (!user) throw verificationFailure('invalid');
  const now = Date.now();
  const passwordHash = await hashPassword(input.password);
  await db
    .update(users)
    .set({ passwordHash, updatedAt: now })
    .where(eq(users.id, user.id))
    .run();
  const revoked = await revokeAllSessions(c.env, db, user.id);
  await recordSecurityEvent(db, {
    userId: user.id,
    eventType: 'password_reset_completed',
    metadata: { sessionsRevoked: revoked },
    requestId: c.get('requestId'),
  });
  void sendTransactionalEmail(c.env, 'password_changed', user.email, {
    recipientName: user.name,
    actionUrl: c.env.AUTH_BASE_URL,
  }).catch(() => undefined);
  return ok(c, { reset: true, sessionsRevoked: revoked });
});

authRoute.post('/oauth/google', async (c) => {
  if (!isGoogleConfigured(c.env)) {
    throw new ApiError(
      501,
      'OAUTH_NOT_CONFIGURED',
      'Google sign-in is not configured on this server yet. Add Google OAuth credentials to enable it.',
    );
  }
  const input = await parseJson(c, oauthGoogleSchema);
  const identity = input.idToken
    ? await verifyGoogleIdToken(c.env, input.idToken)
    : await exchangeGoogleCode(c.env, {
        code: input.code!,
        redirectUri: input.redirectUri!,
        codeVerifier: input.codeVerifier,
      });
  const db = getDb(c.env);
  const { user } = await findOrCreateOAuthUser(c.env, db, identity, {
    device: input.device,
    requestId: c.get('requestId'),
  });
  const session = await issueSessionForUser(c.env, db, user, {
    isDemo: false,
    device: input.device,
    requiresEmailVerification: !user.emailVerified,
  });
  return ok(c, session);
});

authRoute.post('/oauth/apple', async (c) => {
  if (!isAppleConfigured(c.env)) {
    throw new ApiError(
      501,
      'OAUTH_NOT_CONFIGURED',
      'Apple sign-in is not configured on this server yet. Add your Apple bundle/client configuration to enable it.',
    );
  }
  const input = await parseJson(c, oauthAppleSchema);
  const identity = await verifyAppleIdentityToken(c.env, input.identityToken, input.nonce);
  const db = getDb(c.env);
  const { user } = await findOrCreateOAuthUser(c.env, db, identity, {
    fullName: input.fullName,
    device: input.device,
    requestId: c.get('requestId'),
  });
  const session = await issueSessionForUser(c.env, db, user, {
    isDemo: false,
    device: input.device,
    requiresEmailVerification: false,
  });
  return ok(c, session);
});

authRoute.post('/link/google', requireAuth, async (c) => {
  if (!isGoogleConfigured(c.env)) {
    throw new ApiError(501, 'OAUTH_NOT_CONFIGURED', 'Google sign-in is not configured on this server yet.');
  }
  const input = await parseJson(c, linkIdentityBodySchema);
  if (!input.idToken && !(input.code && input.redirectUri)) {
    throw new ApiError(422, 'VALIDATION_ERROR', 'Provide a Google ID token or authorization code.');
  }
  const identity = input.idToken
    ? await verifyGoogleIdToken(c.env, input.idToken)
    : await exchangeGoogleCode(c.env, {
        code: input.code!,
        redirectUri: input.redirectUri!,
        codeVerifier: input.codeVerifier,
      });
  const result = await linkOAuthAccount(c.env, getDb(c.env), c.get('userId'), identity, c.get('requestId'));
  return ok(c, result);
});

authRoute.post('/link/apple', requireAuth, async (c) => {
  if (!isAppleConfigured(c.env)) {
    throw new ApiError(501, 'OAUTH_NOT_CONFIGURED', 'Apple sign-in is not configured on this server yet.');
  }
  const input = await parseJson(c, linkIdentityBodySchema);
  if (!input.identityToken) {
    throw new ApiError(422, 'VALIDATION_ERROR', 'Provide an Apple identity token.');
  }
  const identity = await verifyAppleIdentityToken(c.env, input.identityToken, input.nonce);
  const result = await linkOAuthAccount(c.env, getDb(c.env), c.get('userId'), identity, c.get('requestId'));
  return ok(c, result);
});

/** Utility used by tests: confirms the demo session helper never leaks tokens in logs. */
export function extractToken(header: string | undefined): string | null {
  return bearerToken(header);
}
