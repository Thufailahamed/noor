import { and, eq } from 'drizzle-orm';
import {
  accounts,
  onboardingProgress,
  userConsents,
  userGoals,
  userPreferences,
  userProfiles,
  users,
  type SunnahDatabase,
} from '@sunnahfit/database';
import type { Env } from '../env';
import { ApiError } from '../http';
import {
  createSessionRecord,
  hashPassword,
  recordSecurityEvent,
  type DeviceMetadataInput,
} from '../auth';
import { DEFAULT_GOALS, DEFAULT_ONBOARDING_DATA, defaultPreferencesRow } from '../defaults';
import { sendTransactionalEmail } from './email';
import type { VerifiedProviderIdentity } from './oauth';

export interface ProvisionUserInput {
  email: string;
  name: string;
  preferredName?: string;
  passwordHash?: string | null;
  emailVerified: boolean;
  timezone?: string;
  locale?: string;
  countryCode?: string;
  acceptTerms?: boolean;
  acceptPrivacy?: boolean;
}

export interface ProvisionedUser {
  id: string;
  email: string;
  name: string;
}

export async function provisionUser(
  db: SunnahDatabase,
  input: ProvisionUserInput,
  now = Date.now(),
): Promise<ProvisionedUser> {
  const userId = crypto.randomUUID();
  const email = input.email.trim().toLowerCase();
  await db
    .insert(users)
    .values({
      id: userId,
      email,
      emailVerified: input.emailVerified,
      passwordHash: input.passwordHash ?? null,
      name: input.name,
      status: 'active',
      createdAt: now,
      updatedAt: now,
    })
    .run();
  await db
    .insert(userProfiles)
    .values({
      id: crypto.randomUUID(),
      userId,
      displayName: input.name,
      preferredName: input.preferredName ?? input.name,
      countryCode: input.countryCode ?? null,
      avatarColor: '#007A50',
      timezone: input.timezone ?? 'UTC',
      locale: input.locale ?? 'en',
      hijriOffsetDays: 0,
      version: 1,
      createdAt: now,
      updatedAt: now,
    })
    .run();
  await db
    .insert(userPreferences)
    .values({ userId, ...defaultPreferencesRow(now), version: 1, createdAt: now, updatedAt: now })
    .run();
  await db
    .insert(onboardingProgress)
    .values({
      userId,
      currentStep: 1,
      currentStepId: 'welcome',
      completed: false,
      data: { ...DEFAULT_ONBOARDING_DATA },
      flowVersion: 3,
      version: 1,
      createdAt: now,
      updatedAt: now,
    })
    .run();
  await db
    .insert(userGoals)
    .values({
      id: crypto.randomUUID(),
      userId,
      objective: DEFAULT_GOALS.objective,
      secondaryGoals: [],
      targetWeightKg: DEFAULT_GOALS.targetWeightKg,
      weeklyWorkoutTarget: DEFAULT_GOALS.weeklyWorkoutTarget,
      dailyCalorieTarget: DEFAULT_GOALS.dailyCalorieTarget,
      proteinTargetG: DEFAULT_GOALS.proteinTargetG,
      carbTargetG: DEFAULT_GOALS.carbTargetG,
      fatTargetG: DEFAULT_GOALS.fatTargetG,
      waterTargetMl: DEFAULT_GOALS.waterTargetMl,
      isDemoTargets: true,
      isActive: true,
      version: 1,
      createdAt: now,
      updatedAt: now,
    })
    .run();
  await recordConsent(db, userId, 'terms', input.acceptTerms === true, '2026-12', 'sign_up', now);
  await recordConsent(db, userId, 'privacy', input.acceptPrivacy === true, '2026-12', 'sign_up', now);
  return { id: userId, email, name: input.name };
}

export async function recordConsent(
  db: SunnahDatabase,
  userId: string,
  consentType: string,
  granted: boolean,
  version: string,
  source: string,
  now = Date.now(),
): Promise<void> {
  const existing = await db
    .select()
    .from(userConsents)
    .where(eq(userConsents.userId, userId))
    .all();
  const match = existing.find((row) => row.consentType === consentType && row.version === version);
  if (match) {
    await db
      .update(userConsents)
      .set({
        granted,
        source,
        grantedAt: granted ? now : match.grantedAt,
        revokedAt: granted ? null : now,
      })
      .where(eq(userConsents.id, match.id))
      .run();
    return;
  }
  await db
    .insert(userConsents)
    .values({
      id: crypto.randomUUID(),
      userId,
      consentType,
      granted,
      version,
      source,
      grantedAt: granted ? now : null,
      revokedAt: granted ? null : now,
      createdAt: now,
    })
    .run();
}

export interface AuthSessionResponse {
  user: { id: string; email: string; displayName: string; emailVerified: boolean };
  token: string;
  expiresAt: string;
  isDemo: boolean;
  requiresEmailVerification: boolean;
}

export async function issueSessionForUser(
  env: Env,
  db: SunnahDatabase,
  user: { id: string; email: string; name: string; emailVerified: boolean },
  options: { isDemo: boolean; device?: DeviceMetadataInput; requiresEmailVerification?: boolean },
): Promise<AuthSessionResponse> {
  const session = await createSessionRecord(env, db, { id: user.id }, {
    isDemo: options.isDemo,
    device: options.device,
  });
  return {
    user: {
      id: user.id,
      email: user.email,
      displayName: user.name,
      emailVerified: user.emailVerified,
    },
    token: session.token,
    expiresAt: new Date(session.expiresAt).toISOString(),
    isDemo: options.isDemo,
    requiresEmailVerification: options.requiresEmailVerification ?? !user.emailVerified,
  };
}

export async function findOrCreateOAuthUser(
  env: Env,
  db: SunnahDatabase,
  identity: VerifiedProviderIdentity,
  options: {
    fullName?: { givenName?: string; familyName?: string };
    device?: DeviceMetadataInput;
    requestId?: string;
  } = {},
): Promise<{ user: { id: string; email: string; name: string; emailVerified: boolean }; created: boolean }> {
  const now = Date.now();
  const existingAccount = await db
    .select()
    .from(accounts)
    .where(
      and(
        eq(accounts.provider, identity.provider),
        eq(accounts.providerAccountId, identity.providerAccountId),
      ),
    )
    .limit(1)
    .all();
  const linked = existingAccount[0];
  if (linked) {
    const userRows = await db.select().from(users).where(eq(users.id, linked.userId)).limit(1).all();
    const user = userRows[0];
    if (!user || user.status !== 'active') {
      throw new ApiError(403, 'ACCOUNT_DISABLED', 'This account is not available. Please contact support.');
    }
    await db.update(accounts).set({ updatedAt: now }).where(eq(accounts.id, linked.id)).run();
    await recordSecurityEvent(db, {
      userId: user.id,
      eventType: 'oauth_sign_in',
      metadata: { provider: identity.provider },
      requestId: options.requestId,
    });
    return {
      user: { id: user.id, email: user.email, name: user.name, emailVerified: user.emailVerified },
      created: false,
    };
  }

  // Never silently link by email — require a signed-in session and explicit linking.
  const existingUsers = await db
    .select()
    .from(users)
    .where(eq(users.email, identity.email))
    .limit(1)
    .all();
  if (existingUsers[0]) {
    await recordSecurityEvent(db, {
      userId: existingUsers[0].id,
      eventType: 'oauth_link_required',
      metadata: { provider: identity.provider },
      requestId: options.requestId,
    });
    throw new ApiError(
      409,
      'ACCOUNT_EXISTS_REQUIRE_LINK',
      'An account with this email already exists. Sign in first, then connect this provider in Account settings.',
    );
  }

  const fullName = [options.fullName?.givenName, options.fullName?.familyName]
    .map((part) => part?.trim())
    .filter(Boolean)
    .join(' ');
  const displayName = (identity.name || fullName || identity.email.split('@')[0] || 'Friend').slice(0, 80);
  const created = await provisionUser(db, {
    email: identity.email,
    name: displayName,
    preferredName: displayName.split(' ')[0],
    passwordHash: null,
    emailVerified: identity.emailVerified || identity.provider === 'apple',
  });
  await db
    .insert(accounts)
    .values({
      id: crypto.randomUUID(),
      userId: created.id,
      provider: identity.provider,
      providerAccountId: identity.providerAccountId,
      createdAt: now,
      updatedAt: now,
    })
    .run();
  await recordSecurityEvent(db, {
    userId: created.id,
    eventType: 'oauth_sign_up',
    metadata: { provider: identity.provider },
    requestId: options.requestId,
  });
  if (identity.emailVerified) {
    void sendTransactionalEmail(env, 'welcome', identity.email, {
      recipientName: displayName,
      actionUrl: env.AUTH_BASE_URL,
    }).catch(() => undefined);
  }
  return {
    user: { id: created.id, email: created.email, name: created.name, emailVerified: identity.emailVerified || identity.provider === 'apple' },
    created: true,
  };
}

export async function linkOAuthAccount(
  env: Env,
  db: SunnahDatabase,
  userId: string,
  identity: VerifiedProviderIdentity,
  requestId?: string,
): Promise<{ linked: true; provider: string }> {
  const now = Date.now();
  const existingByProvider = await db
    .select()
    .from(accounts)
    .where(
      and(
        eq(accounts.provider, identity.provider),
        eq(accounts.providerAccountId, identity.providerAccountId),
      ),
    )
    .limit(1)
    .all();
  if (existingByProvider[0]) {
    if (existingByProvider[0].userId !== userId) {
      throw new ApiError(409, 'IDENTITY_ALREADY_LINKED', 'This sign-in is already connected to another account.');
    }
    return { linked: true, provider: identity.provider };
  }
  await db
    .insert(accounts)
    .values({
      id: crypto.randomUUID(),
      userId,
      provider: identity.provider,
      providerAccountId: identity.providerAccountId,
      createdAt: now,
      updatedAt: now,
    })
    .run();
  await recordSecurityEvent(db, {
    userId,
    eventType: 'identity_linked',
    metadata: { provider: identity.provider },
    requestId,
  });
  void env;
  return { linked: true, provider: identity.provider };
}

export async function passwordHashFor(password: string): Promise<string> {
  return hashPassword(password);
}
