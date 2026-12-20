import { describe, expect, it } from 'vitest';
import { env, exports } from 'cloudflare:workers';
import { app } from '../src/index';
import { buildEmailMessage } from '../src/services/email';
import type { Env } from '../src/env';

const worker = (exports as unknown as { default: { fetch(request: Request): Promise<Response> } }).default;
const testEnv = env as unknown as Env & { DB: D1Database };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = Record<string, any>;

async function call(
  method: string,
  path: string,
  options: { token?: string; body?: unknown; rawBody?: string; ip?: string; headers?: Record<string, string> } = {},
): Promise<{ status: number; body: Json; headers: Headers }> {
  const headers: Record<string, string> = {
    'cf-connecting-ip': options.ip ?? crypto.randomUUID(),
    ...(options.headers ?? {}),
  };
  if (options.token) headers.authorization = `Bearer ${options.token}`;
  if (options.body !== undefined || options.rawBody !== undefined) headers['content-type'] = 'application/json';
  const response = await worker.fetch(
    new Request(`http://api.test${path}`, {
      method,
      headers,
      body: options.rawBody ?? (options.body === undefined ? undefined : JSON.stringify(options.body)),
    }),
  );
  const text = await response.text();
  return { status: response.status, body: text ? (JSON.parse(text) as Json) : {}, headers: response.headers };
}

async function signUp(email = `phase3-${crypto.randomUUID()}@example.com`) {
  const response = await call('POST', '/api/v1/auth/sign-up', {
    body: {
      email,
      password: 'StrongPass123!',
      displayName: 'Aisha Rahman',
      preferredName: 'Aisha',
      timezone: 'Asia/Colombo',
      acceptTerms: true,
      acceptPrivacy: true,
      device: {
        deviceIdentifier: `device-${crypto.randomUUID()}`,
        deviceName: 'Test Phone',
        deviceType: 'mobile',
        platform: 'ios',
      },
    },
  });
  expect(response.status).toBe(201);
  return {
    email,
    token: response.body.data.token as string,
    userId: response.body.data.user.id as string,
    devCode: response.body.data.emailVerification.devCode as string,
  };
}

async function verifyUser(email: string, devCode: string) {
  const verified = await call('POST', '/api/v1/auth/verify-email', { body: { email, code: devCode } });
  expect(verified.status).toBe(200);
  expect(verified.body.data.verified).toBe(true);
}

async function login(email: string, password = 'StrongPass123!') {
  const response = await call('POST', '/api/v1/auth/sign-in', { body: { email, password } });
  expect(response.status).toBe(200);
  return response.body.data.token as string;
}

const TODAY = new Date().toISOString().slice(0, 10);

describe('phase 3 email authentication and verification', () => {
  it('registers, rejects duplicates, verifies a six-digit code and signs in', async () => {
    const user = await signUp();
    expect(user.devCode).toMatch(/^\d{6}$/);

    const duplicate = await call('POST', '/api/v1/auth/sign-up', {
      body: { email: user.email, password: 'StrongPass123!', displayName: 'Duplicate' },
    });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('EMAIL_IN_USE');

    const invalid = await call('POST', '/api/v1/auth/sign-up', {
      body: { email: 'bad-email', password: 'short', displayName: '' },
    });
    expect(invalid.status).toBe(422);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');

    const wrong = await call('POST', '/api/v1/auth/verify-email', {
      body: { email: user.email, code: user.devCode === '000000' ? '111111' : '000000' },
    });
    expect(wrong.status).toBe(400);

    await verifyUser(user.email, user.devCode);
    const token = await login(user.email);
    const session = await call('GET', '/api/v1/auth/session', { token });
    expect(session.status).toBe(200);
    expect(session.body.data.user.emailVerified).toBe(true);
    expect(session.body.data.user.preferredName).toBe('Aisha');
  });

  it('expires verification codes, limits attempts and invalidates used codes', async () => {
    const expired = await signUp();
    await testEnv.DB.prepare('UPDATE verifications SET expires_at = ? WHERE identifier = ?')
      .bind(Date.now() - 1000, expired.userId)
      .run();
    const expiredAttempt = await call('POST', '/api/v1/auth/verify-email', {
      body: { email: expired.email, code: expired.devCode },
    });
    expect(expiredAttempt.status).toBe(400);
    expect(expiredAttempt.body.error.message).toContain('expired');

    const lockout = await signUp();
    const wrongCode = lockout.devCode === '000000' ? '111111' : '000000';
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const res = await call('POST', '/api/v1/auth/verify-email', {
        body: { email: lockout.email, code: wrongCode },
      });
      expect(res.status).toBe(400);
    }
    const locked = await call('POST', '/api/v1/auth/verify-email', {
      body: { email: lockout.email, code: lockout.devCode },
    });
    expect(locked.status).toBe(429);
    expect(locked.body.error.code).toBe('TOO_MANY_ATTEMPTS');

    const fresh = await signUp();
    await verifyUser(fresh.email, fresh.devCode);
    const reuse = await call('POST', '/api/v1/auth/verify-email', {
      body: { email: fresh.email, code: fresh.devCode },
    });
    expect(reuse.status).toBe(400);
  });

  it('resends verification codes with a cooldown and keeps forgot-password generic', async () => {
    const user = await signUp();
    const immediate = await call('POST', '/api/v1/auth/resend-verification', { body: { email: user.email } });
    expect(immediate.status).toBe(200);
    expect(immediate.body.data.accepted).toBe(true);
    expect(immediate.body.data.retryAfterSeconds).toBeGreaterThan(0);
    const unknown = await call('POST', '/api/v1/auth/resend-verification', {
      body: { email: 'nobody@example.com' },
    });
    expect(unknown.status).toBe(200);
    expect(unknown.body.data.accepted).toBe(true);

    const forgot = await call('POST', '/api/v1/auth/forgot-password', { body: { email: user.email } });
    expect(forgot.status).toBe(200);
    expect(forgot.body.data.devResetCode).toMatch(/^\d{6}$/);
    const forgotUnknown = await call('POST', '/api/v1/auth/forgot-password', {
      body: { email: 'nobody@example.com' },
    });
    expect(forgotUnknown.status).toBe(200);
    expect(forgotUnknown.body.data.accepted).toBe(true);
    expect(forgotUnknown.body.data.devResetCode).toBeUndefined();
  });

  it('resets password, invalidates all sessions and signs in with the new password', async () => {
    const user = await signUp();
    await verifyUser(user.email, user.devCode);
    const oldToken = await login(user.email);
    const forgot = await call('POST', '/api/v1/auth/forgot-password', { body: { email: user.email } });
    const resetCode = forgot.body.data.devResetCode as string;
    const reset = await call('POST', '/api/v1/auth/reset-password', {
      body: { email: user.email, code: resetCode, password: 'NewStrongPass456!' },
    });
    expect(reset.status).toBe(200);
    expect(reset.body.data.reset).toBe(true);
    expect(reset.body.data.sessionsRevoked).toBeGreaterThanOrEqual(1);
    expect((await call('GET', '/api/v1/auth/session', { token: oldToken })).status).toBe(401);
    expect((await call('POST', '/api/v1/auth/login', { body: { email: user.email, password: 'StrongPass123!' } })).status).toBe(401);
    expect((await call('POST', '/api/v1/auth/login', { body: { email: user.email, password: 'NewStrongPass456!' } })).status).toBe(200);
    const reuse = await call('POST', '/api/v1/auth/reset-password', {
      body: { email: user.email, code: resetCode, password: 'AnotherPass789!' },
    });
    expect(reuse.status).toBe(400);
  });

  it('renders branded transactional email templates without leaking secrets', () => {
    const templates = [
      ['verify_email', { code: '123456' }],
      ['welcome', {}],
      ['password_reset', { code: '654321' }],
      ['password_changed', {}],
      ['security_notification', { detail: 'A new device signed in.' }],
      ['account_deletion', {}],
    ] as const;
    for (const [template, payload] of templates) {
      const message = buildEmailMessage(template, 'user@example.com', payload as never);
      expect(message.html).toContain('Sunnah Fit');
      expect(message.html).toContain('max-width:560px');
      expect(message.to).toBe('user@example.com');
      if ('code' in payload) {
        expect(message.html).toContain(payload.code);
        expect(message.text).toContain(payload.code);
      }
      expect(message.html).not.toContain('passwordHash');
      expect(message.html).not.toContain('tokenHash');
    }
  });
});

describe('phase 3 sessions and account security', () => {
  it('rotates sessions on refresh, lists devices, revokes one or all sessions', async () => {
    const user = await signUp();
    await verifyUser(user.email, user.devCode);
    const tokenA = await login(user.email);
    const second = await call('POST', '/api/v1/auth/sign-in', {
      body: {
        email: user.email,
        password: 'StrongPass123!',
        device: {
          deviceIdentifier: `device-${crypto.randomUUID()}`,
          deviceName: 'Second Phone',
          deviceType: 'mobile',
          platform: 'android',
        },
      },
    });
    expect(second.status).toBe(200);
    const tokenB = second.body.data.token as string;

    const list = await call('GET', '/api/v1/account/sessions', { token: tokenA });
    expect(list.status).toBe(200);
    expect(list.body.data.length).toBeGreaterThanOrEqual(3);
    expect(list.body.data.filter((item: Json) => item.isCurrent)).toHaveLength(1);
    expect(JSON.stringify(list.body.data)).not.toContain('tokenHash');
    expect(list.body.data.every((item: Json) => item.platform && item.deviceType)).toBe(true);

    const refreshed = await call('POST', '/api/v1/auth/refresh', { token: tokenA, body: {} });
    expect(refreshed.status).toBe(200);
    const newToken = refreshed.body.data.token as string;
    expect(newToken).not.toBe(tokenA);
    expect((await call('GET', '/api/v1/auth/session', { token: tokenA })).status).toBe(401);
    expect((await call('GET', '/api/v1/auth/session', { token: newToken })).status).toBe(200);

    const sessionsAfterRefresh = await call('GET', '/api/v1/account/sessions', { token: newToken });
    const target = sessionsAfterRefresh.body.data
      .filter((item: Json) => !item.isCurrent)
      .at(-1) as Json;
    expect(target).toBeTruthy();
    const revoked = await call('DELETE', `/api/v1/account/sessions/${target.id}`, { token: newToken });
    expect(revoked.status).toBe(200);

    const other = await call('POST', '/api/v1/auth/sign-up', {
      body: { email: `other-${crypto.randomUUID()}@example.com`, password: 'StrongPass123!', displayName: 'Other' },
    });
    const otherToken = other.body.data.token as string;
    const foreign = await call('DELETE', `/api/v1/account/sessions/${target.id}`, { token: otherToken });
    expect(foreign.status).toBe(404);

    const all = await call('POST', '/api/v1/account/sign-out-all', { token: tokenB, body: {} });
    expect(all.status).toBe(200);
    expect(all.body.data.signedOut).toBe(true);
    expect((await call('GET', '/api/v1/auth/session', { token: tokenB })).status).toBe(401);
    expect((await call('GET', '/api/v1/account/sessions', {})).status).toBe(401);
  });

  it('changes password and email with reauthentication and protects sessions', async () => {
    const user = await signUp();
    await verifyUser(user.email, user.devCode);
    const token = await login(user.email);
    const wrong = await call('POST', '/api/v1/account/password', {
      token,
      body: { currentPassword: 'WrongPass123!', newPassword: 'BrandNewPass123!' },
    });
    expect(wrong.status).toBe(401);
    const changed = await call('POST', '/api/v1/account/password', {
      token,
      body: { currentPassword: 'StrongPass123!', newPassword: 'BrandNewPass123!' },
    });
    expect(changed.status).toBe(200);
    const newEmail = `new-${crypto.randomUUID()}@example.com`;
    const emailChanged = await call('POST', '/api/v1/account/email', {
      token,
      body: { email: newEmail, password: 'BrandNewPass123!' },
    });
    expect(emailChanged.status).toBe(200);
    expect(emailChanged.body.data.requiresEmailVerification).toBe(true);
    expect(emailChanged.body.data.emailVerification.devCode).toMatch(/^\d{6}$/);
    expect((await call('POST', '/api/v1/auth/login', { body: { email: user.email, password: 'BrandNewPass123!' } })).status).toBe(401);
    expect((await call('POST', '/api/v1/auth/login', { body: { email: newEmail, password: 'BrandNewPass123!' } })).status).toBe(200);
  });

  it('records security events without passwords, emails or tokens', async () => {
    const email = `audit-${crypto.randomUUID()}@example.com`;
    await call('POST', '/api/v1/auth/sign-up', {
      body: { email, password: 'StrongPass123!', displayName: 'Audit User' },
    });
    await call('POST', '/api/v1/auth/sign-in', { body: { email, password: 'WrongPass999!' } });
    const rows = await testEnv.DB.prepare(
      "SELECT event_type, metadata FROM security_events WHERE event_type IN ('sign_in_failed','account_registered') ORDER BY created_at DESC LIMIT 10",
    ).all<{ event_type: string; metadata: string }>();
    expect(rows.results.length).toBeGreaterThan(0);
    for (const row of rows.results) {
      const serialized = `${row.event_type}:${row.metadata ?? ''}`;
      expect(serialized).not.toContain(email);
      expect(serialized).not.toContain('StrongPass123!');
      expect(serialized).not.toContain('WrongPass999!');
    }
  });
});

describe('phase 3 preferences, onboarding and personalization', () => {
  it('persists preference sections and isolates accounts', async () => {
    const userA = await signUp();
    await verifyUser(userA.email, userA.devCode);
    const userB = await signUp();
    await verifyUser(userB.email, userB.devCode);

    const fitness = await call('PATCH', '/api/v1/preferences/fitness', {
      token: userA.token,
      body: {
        fitnessGoal: { primary: 'build_muscle', secondary: ['improve_strength'], avoidWeightFocus: false, isMinor: false },
        training: { experience: 'intermediate', activityLevel: 'moderate', preferredTraining: ['home', 'strength'], preferredLocation: 'home' },
        equipment: { available: ['dumbbells', 'mat'], noEquipment: false },
        availability: { days: [1, 3, 5], workoutsPerWeek: 4, durationMinutes: 45, timeOfDay: 'after_isha', flexible: false, respectsPrayerWindows: true, ramadanAdjusted: false },
        measurements: { heightCm: 176.5, currentWeightKg: 78.2, targetWeightKg: 74 },
      },
    });
    expect(fitness.status).toBe(200);
    expect(fitness.body.data.fitnessGoal.primary).toBe('build_muscle');
    expect(fitness.body.data.equipment.available).toEqual(['dumbbells', 'mat']);
    expect(fitness.body.data.availability.timeOfDay).toBe('after_isha');

    const nutrition = await call('PATCH', '/api/v1/preferences/nutrition', {
      token: userA.token,
      body: {
        nutrition: { dietaryPreferences: ['halal', 'high_protein'], foodBudget: 'budget', cookingPreferences: ['cook_at_home'] },
        dietaryRestrictions: { allergies: ['Peanuts'], dislikedIngredients: ['Olives'], hasProfessionalGuidance: false, avoidAutomatedTargets: false },
        cuisine: { selected: ['Sri Lankan', 'Pakistani'], cookingPreferences: ['cook_at_home'], foodBudget: 'budget' },
      },
    });
    expect(nutrition.status).toBe(200);
    expect(nutrition.body.data.dietaryRestrictions.allergies).toEqual(['Peanuts']);
    expect(nutrition.body.data.cuisine.selected).toEqual(['Sri Lankan', 'Pakistani']);

    const prayer = await call('PATCH', '/api/v1/preferences/prayer', {
      token: userA.token,
      body: { enabled: true, schedulingAware: true, showOnDashboard: false, reminders: true, cityName: 'Colombo', timezone: 'Asia/Colombo', calculationMethod: 'karachi' },
    });
    expect(prayer.status).toBe(200);
    expect(prayer.body.data.cityName).toBe('Colombo');
    expect(prayer.body.data.showOnDashboard).toBe(false);

    const ramadanOn = await call('PATCH', '/api/v1/preferences/ramadan', {
      token: userA.token,
      body: { enabled: true, focus: ['maintain_fitness', 'hydration'], workoutPeriods: ['after_iftar'], nonFastingDays: [3], suhoorReminders: true, iftarReminders: true },
    });
    expect(ramadanOn.status).toBe(200);
    expect(ramadanOn.body.data.enabled).toBe(true);
    const appPrefs = await call('PATCH', '/api/v1/preferences', {
      token: userA.token,
      body: { units: 'imperial', ramadanModeEnabled: false, privacyPrefs: { analytics: false } },
    });
    expect(appPrefs.status).toBe(200);
    expect(appPrefs.body.data.units).toBe('imperial');
    expect(appPrefs.body.data.ramadanModeEnabled).toBe(false);
    const ramadanAfterDisable = await call('GET', '/api/v1/preferences/ramadan', { token: userA.token });
    expect(ramadanAfterDisable.body.data.enabled).toBe(false);
    expect(ramadanAfterDisable.body.data.focus).toEqual(['maintain_fitness', 'hydration']);

    const bFitness = await call('GET', '/api/v1/preferences/fitness', { token: userB.token });
    expect(bFitness.body.data.fitnessGoal.primary).toBe('general_wellness');
    expect(bFitness.body.data.equipment.available).toEqual([]);
    const bNutrition = await call('GET', '/api/v1/preferences/nutrition', { token: userB.token });
    expect(bNutrition.body.data.dietaryRestrictions.allergies).toEqual([]);
    expect(bNutrition.body.data.cuisine.selected).toEqual([]);
    const bPrayer = await call('GET', '/api/v1/preferences/prayer', { token: userB.token });
    expect(bPrayer.body.data.enabled).toBe(false);

    const invalid = await call('PATCH', '/api/v1/preferences/fitness', {
      token: userB.token,
      body: { availability: { workoutsPerWeek: 99 } },
    });
    expect(invalid.status).toBe(422);
    expect((await call('GET', '/api/v1/preferences/fitness', {})).status).toBe(401);
  });

  it('saves adaptive onboarding progress, answers and completion', async () => {
    const user = await signUp();
    await verifyUser(user.email, user.devCode);
    const initial = await call('GET', '/api/v1/onboarding', { token: user.token });
    expect(initial.status).toBe(200);
    expect(initial.body.data.completed).toBe(false);
    expect(initial.body.data.answers).toEqual([]);

    const step = await call('PATCH', '/api/v1/onboarding', {
      token: user.token,
      body: {
        stepId: 'personal_info',
        stepNumber: 2,
        currentStepId: 'goal',
        stepData: { name: 'Aisha', preferredName: 'Aisha', age: 31, countryCode: 'LK', units: 'metric' },
      },
    });
    expect(step.status).toBe(200);
    expect(step.body.data.data.preferredName).toBe('Aisha');
    expect(step.body.data.data.completedStepIds).toContain('personal_info');
    expect(step.body.data.answers.some((item: Json) => item.stepId === 'personal_info')).toBe(true);

    const goal = await call('PATCH', '/api/v1/onboarding', {
      token: user.token,
      body: {
        stepId: 'goal',
        stepNumber: 3,
        currentStepId: 'measurements',
        stepData: { goal: 'ramadan_fitness', ramadanModeEnabled: true, ramadanFocus: ['maintain_strength'], ramadanWorkoutPeriods: ['after_taraweeh'] },
      },
    });
    expect(goal.status).toBe(200);
    const resumed = await call('GET', '/api/v1/onboarding', { token: user.token });
    expect(resumed.body.data.currentStepId).toBe('measurements');
    expect(resumed.body.data.answers).toHaveLength(2);

    const completed = await call('POST', '/api/v1/onboarding/complete', {
      token: user.token,
      body: {
        currentStepId: 'summary',
        currentStep: 15,
        data: {
          equipment: ['dumbbells'],
          trainingPreferences: ['home', 'strength'],
          preferredWorkoutDays: [1, 3],
          weeklyWorkoutFrequency: 2,
          workoutDurationMinutes: 30,
          workoutLocation: 'home',
          dietaryPreferences: ['halal', 'high_protein'],
          cuisines: ['Pakistani'],
          prayerIntegration: false,
          prayerVisibility: false,
        },
      },
    });
    expect(completed.status).toBe(200);
    expect(completed.body.data.completed).toBe(true);
    expect(completed.body.data.currentStepId).toBe('summary');
    const again = await call('POST', '/api/v1/onboarding/complete', { token: user.token, body: {} });
    expect(again.status).toBe(200);
    expect(again.body.data.completed).toBe(true);

    const fitness = await call('GET', '/api/v1/preferences/fitness', { token: user.token });
    expect(fitness.body.data.equipment.available).toEqual(['dumbbells']);
    expect(fitness.body.data.availability.preferredWorkoutDays ?? fitness.body.data.availability.days).toBeDefined();
    expect(fitness.body.data.availability.workoutsPerWeek).toBe(2);
    const ramadan = await call('GET', '/api/v1/preferences/ramadan', { token: user.token });
    expect(ramadan.body.data.enabled).toBe(true);
    expect(ramadan.body.data.focus).toEqual(['maintain_strength']);
    const prayer = await call('GET', '/api/v1/preferences/prayer', { token: user.token });
    expect(prayer.body.data.enabled).toBe(false);
    const dashboard = await call('GET', `/api/v1/dashboard?localDate=2099-05-01`, { token: user.token });
    expect(dashboard.status).toBe(200);
    expect(dashboard.body.data.meals).toEqual([]);
    expect(dashboard.body.data.nutrition.calories).toBe(0);
    expect(dashboard.body.data.hydrationMl).toBe(0);
    expect(dashboard.body.data.todayWorkout).toBeTruthy();
  });
});

describe('phase 3 guest migration', () => {
  const guestPayload = (guestId: string, suffix: string) => ({
    guestId,
    clientOperationId: `op-${suffix}`,
    onboarding: {
      currentStep: 15,
      completed: true,
      data: {
        name: 'Guest Aisha',
        goal: 'general_wellness',
        cuisines: ['Sri Lankan'],
        dietaryPreferences: ['halal'],
      },
    },
    profile: { displayName: 'Guest Aisha', countryCode: 'LK', timezone: 'Asia/Colombo' },
    preferences: { units: 'imperial', theme: 'light' },
    summary: { meals: 1, hydration: 1, weights: 1, fastingLogs: 1, workoutSessions: 1 },
    records: {
      meals: [
        {
          id: `guest-meal-${suffix}`,
          localDate: TODAY,
          mealType: 'lunch',
          source: 'manual',
          loggedAt: '2026-01-02T10:30:00.000Z',
          createdAt: '2026-01-02T10:30:00.000Z',
          updatedAt: '2026-01-02T10:30:00.000Z',
          items: [
            {
              id: `guest-item-${suffix}`,
              name: 'Guest rice bowl',
              servingLabel: '1 bowl',
              quantity: 1,
              grams: 300,
              nutrition: { calories: 420, proteinG: 18, carbsG: 60, fatG: 12 },
            },
          ],
        },
      ],
      hydration: [
        {
          id: `guest-water-${suffix}`,
          amountMl: 250,
          localDate: TODAY,
          loggedAt: '2026-01-02T11:00:00.000Z',
          createdAt: '2026-01-02T11:00:00.000Z',
          source: 'quick_add',
        },
      ],
      weights: [
        {
          id: `guest-weight-${suffix}`,
          weightKg: 66.4,
          localDate: TODAY,
          loggedAt: '2026-01-02T07:00:00.000Z',
          createdAt: '2026-01-02T07:00:00.000Z',
        },
      ],
      fastingLogs: [
        {
          id: `guest-fast-${suffix}`,
          localDate: TODAY,
          fastingType: 'monday_thursday',
          status: 'fasted',
          suhoorLogged: true,
        },
      ],
    },
  });

  it('migrates guest records idempotently and preserves original timestamps', async () => {
    const user = await signUp();
    const payload = guestPayload(`guest-${crypto.randomUUID()}`, crypto.randomUUID());
    const first = await call('POST', '/api/v1/sync/guest-migration', { token: user.token, body: payload });
    expect(first.status).toBe(200);
    expect(first.body.data.migrated.meals).toBe(1);
    expect(first.body.data.migrated.hydration).toBe(1);
    expect(first.body.data.migrated.weights).toBe(1);
    expect(first.body.data.migrated.fastingLogs).toBe(1);
    expect(first.body.data.preservedTimestamps).toBe(true);
    expect(first.body.data.alreadyProcessed).toBe(false);

    const meals = await call('GET', `/api/v1/meals?localDate=${TODAY}`, { token: user.token });
    expect(meals.body.data).toHaveLength(1);
    expect(meals.body.data[0].id).toBe(payload.records.meals[0]!.id);
    expect(meals.body.data[0].loggedAt).toBe('2026-01-02T10:30:00.000Z');

    const replay = await call('POST', '/api/v1/sync/guest-migration', { token: user.token, body: payload });
    expect(replay.status).toBe(200);
    expect(replay.body.data.alreadyProcessed).toBe(true);
    const mealsAfterReplay = await call('GET', `/api/v1/meals?localDate=${TODAY}`, { token: user.token });
    expect(mealsAfterReplay.body.data).toHaveLength(1);

    const onboarding = await call('GET', '/api/v1/onboarding', { token: user.token });
    expect(onboarding.body.data.completed).toBe(true);
    expect(onboarding.body.data.data.cuisines).toEqual(['Sri Lankan']);
    const status = await call('GET', '/api/v1/sync/status', { token: user.token });
    expect(status.status).toBe(200);
    expect(status.body.data.guestMigrationSupported).toBe(true);
  });

  it('requires explicit confirmation to merge into an existing account and never overwrites it', async () => {
    const user = await signUp();
    const existingMeal = await call('POST', '/api/v1/meals', {
      token: user.token,
      body: {
        localDate: TODAY,
        mealType: 'breakfast',
        items: [
          {
            id: 'account-own-item',
            name: 'Account breakfast',
            servingLabel: '1 plate',
            quantity: 1,
            grams: 200,
            nutrition: { calories: 300, proteinG: 20, carbsG: 30, fatG: 10 },
          },
        ],
      },
    });
    expect(existingMeal.status).toBe(201);
    const payload = guestPayload(`guest-${crypto.randomUUID()}`, crypto.randomUUID());
    const blocked = await call('POST', '/api/v1/sync/guest-migration', { token: user.token, body: payload });
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe('CONFIRMATION_REQUIRED');
    const merged = await call('POST', '/api/v1/sync/guest-migration', {
      token: user.token,
      body: { ...payload, confirmMerge: true },
    });
    expect(merged.status).toBe(200);
    expect(merged.body.data.migrated.meals).toBe(1);
    expect(merged.body.data.conflicts).toContain('preferences.units');
    const preferences = await call('GET', '/api/v1/settings', { token: user.token });
    expect(preferences.body.data.units).toBe('metric');
    const meals = await call('GET', `/api/v1/meals?localDate=${TODAY}`, { token: user.token });
    expect(meals.body.data).toHaveLength(2);
  });
});

describe('phase 3 profile media, export and deletion', () => {
  const pngBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);

  it('uploads and serves private profile photographs with type and ownership checks', async () => {
    const user = await signUp();
    await verifyUser(user.email, user.devCode);
    const other = await signUp();
    const unauthorized = await call('POST', '/api/v1/profile/avatar', { body: {} });
    expect(unauthorized.status).toBe(401);

    const invalidForm = new FormData();
    invalidForm.append('file', new Blob(['not an image'], { type: 'text/plain' }), 'file.txt');
    const invalidResponse = await worker.fetch(
      new Request('http://api.test/api/v1/profile/avatar', {
        method: 'POST',
        headers: { authorization: `Bearer ${user.token}` },
        body: invalidForm,
      }),
    );
    expect(invalidResponse.status).toBe(422);

    const form = new FormData();
    form.append('file', new Blob([pngBytes], { type: 'image/png' }), 'avatar.png');
    const uploadResponse = await worker.fetch(
      new Request('http://api.test/api/v1/profile/avatar', {
        method: 'POST',
        headers: { authorization: `Bearer ${user.token}` },
        body: form,
      }),
    );
    const uploadBody = (await uploadResponse.json()) as Json;
    expect(uploadResponse.status).toBe(201);
    expect(uploadBody.data.contentType).toBe('image/png');
    expect(uploadBody.data.url).toBe('/api/v1/profile/avatar');

    const imageResponse = await worker.fetch(
      new Request('http://api.test/api/v1/profile/avatar', {
        headers: { authorization: `Bearer ${user.token}` },
      }),
    );
    expect(imageResponse.status).toBe(200);
    expect(imageResponse.headers.get('content-type')).toBe('image/png');
    expect(new Uint8Array(await imageResponse.arrayBuffer())).toEqual(pngBytes);

    const otherResponse = await worker.fetch(
      new Request('http://api.test/api/v1/profile/avatar', {
        headers: { authorization: `Bearer ${other.token}` },
      }),
    );
    expect(otherResponse.status).toBe(404);

    const deleted = await call('DELETE', '/api/v1/profile/avatar', { token: user.token });
    expect(deleted.status).toBe(200);
    const afterDelete = await worker.fetch(
      new Request('http://api.test/api/v1/profile/avatar', {
        headers: { authorization: `Bearer ${user.token}` },
      }),
    );
    expect(afterDelete.status).toBe(404);
  });

  it('issues one-time short-lived exports excluding secrets', async () => {
    const user = await signUp();
    await verifyUser(user.email, user.devCode);
    await call('POST', '/api/v1/meals', {
      token: user.token,
      body: {
        localDate: TODAY,
        mealType: 'lunch',
        items: [
          {
            name: 'Export meal',
            servingLabel: '1 bowl',
            quantity: 1,
            grams: 200,
            nutrition: { calories: 300, proteinG: 20, carbsG: 30, fatG: 10 },
          },
        ],
      },
    });
    expect((await call('POST', '/api/v1/account/export', { body: {} })).status).toBe(401);
    const requested = await call('POST', '/api/v1/account/export', { token: user.token, body: {} });
    expect(requested.status).toBe(200);
    expect(requested.body.data.oneTime).toBe(true);
    expect(requested.body.data.expiresAt).toBeTruthy();
    const downloadPath = requested.body.data.downloadPath as string;
    const downloaded = await call('GET', downloadPath);
    expect(downloaded.status).toBe(200);
    expect(downloaded.body.data.format).toBe('sunnahfit.export.v2');
    expect(downloaded.body.data.account.email).toBe(user.email);
    expect(downloaded.body.data.meals).toHaveLength(1);
    const serialized = JSON.stringify(downloaded.body.data);
    expect(serialized).not.toContain('passwordHash');
    expect(serialized).not.toContain('tokenHash');
    expect(serialized).not.toContain('"token"');
    const reused = await call('GET', downloadPath);
    expect(reused.status).toBe(400);
  });

  it('deletes an account with reauthentication, clears media and removes access', async () => {
    const user = await signUp();
    await verifyUser(user.email, user.devCode);
    const form = new FormData();
    form.append('file', new Blob([pngBytes], { type: 'image/png' }), 'avatar.png');
    const uploadResponse = await worker.fetch(
      new Request('http://api.test/api/v1/profile/avatar', {
        method: 'POST',
        headers: { authorization: `Bearer ${user.token}` },
        body: form,
      }),
    );
    expect(uploadResponse.status).toBe(201);
    const denied = await call('DELETE', '/api/v1/account', {
      token: user.token,
      body: { confirmation: 'DELETE', password: 'WrongPass!' },
    });
    expect(denied.status).toBe(401);
    expect(denied.body.error.code).toBe('REAUTHENTICATION_REQUIRED');
    const deleted = await call('DELETE', '/api/v1/account', {
      token: user.token,
      body: { confirmation: 'DELETE', password: 'StrongPass123!' },
    });
    expect(deleted.status).toBe(200);
    expect(deleted.body.data.deleted).toBe(true);
    expect((await call('GET', '/api/v1/auth/session', { token: user.token })).status).toBe(401);
    expect((await call('POST', '/api/v1/auth/login', { body: { email: user.email, password: 'StrongPass123!' } })).status).toBe(401);
    const deletionRow = await testEnv.DB.prepare(
      'SELECT status FROM account_deletion_requests WHERE id = ?',
    )
      .bind(deleted.body.data.deletionRequestId)
      .first<{ status: string }>();
    expect(deletionRow?.status).toBe('completed');
    const remaining = await testEnv.DB.prepare('SELECT COUNT(*) as count FROM user_profiles WHERE user_id = ?')
      .bind(user.userId)
      .first<{ count: number }>();
    expect(remaining?.count).toBe(0);
  });
});

void app;
