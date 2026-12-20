import { describe, expect, it } from 'vitest';
import { env, exports } from 'cloudflare:workers';
import { app } from '../src/index';
import type { Env } from '../src/env';

const worker = (exports as unknown as { default: { fetch(request: Request): Promise<Response> } }).default;
const testEnv = env as unknown as Env;

// Test assertions intentionally walk dynamic JSON response envelopes.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = Record<string, any>;

async function call(
  method: string,
  path: string,
  options: { token?: string; body?: unknown; rawBody?: string; ip?: string } = {},
): Promise<{ status: number; body: Json; headers: Headers }> {
  const headers: Record<string, string> = { 'cf-connecting-ip': options.ip ?? crypto.randomUUID() };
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

async function demoToken(): Promise<string> {
  const response = await call('POST', '/api/v1/auth/demo', { body: {} });
  expect(response.status).toBe(200);
  return response.body.data.token as string;
}

async function registerUser(): Promise<{ token: string; id: string; email: string }> {
  const email = `user-${crypto.randomUUID()}@example.com`;
  const response = await call('POST', '/api/v1/auth/register', {
    body: { email, password: 'strong-password-123', displayName: 'Test User', timezone: 'UTC' },
  });
  expect(response.status).toBe(201);
  return { token: response.body.data.token, id: response.body.data.user.id, email };
}

// Seed date is computed in the Node process (same timezone as vitest config).
const { toISODate } = await import('@sunnahfit/shared');
const TODAY = toISODate(new Date());

describe('health and auth', () => {
  it('returns a healthy envelope with request id', async () => {
    const response = await call('GET', '/api/v1/health');
    expect(response.status).toBe(200);
    expect(response.body.success).toBe(true);
    expect(response.body.data.status).toBe('ok');
    expect(response.body.data.database).toBe(true);
    expect(response.headers.get('x-request-id')).toBeTruthy();
  });

  it('creates a development demo session and retrieves the profile', async () => {
    const token = await demoToken();
    const profile = await call('GET', '/api/v1/profile', { token });
    expect(profile.status).toBe(200);
    expect(profile.body.data.displayName).toBe('Thufail');
    expect(profile.body.data.email).toBe('demo@sunnahfit.example');
  });

  it('requires authentication for private routes', async () => {
    const response = await call('GET', '/api/v1/dashboard');
    expect(response.status).toBe(401);
    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('supports register, login, session and logout', async () => {
    const user = await registerUser();
    const session = await call('GET', '/api/v1/auth/session', { token: user.token });
    expect(session.status).toBe(200);
    expect(session.body.data.user.email).toBe(user.email);
    expect(session.body.data.isDemo).toBe(false);

    const login = await call('POST', '/api/v1/auth/login', {
      body: { email: user.email, password: 'strong-password-123' },
    });
    expect(login.status).toBe(200);
    const token2 = login.body.data.token as string;
    expect(token2).not.toBe(user.token);

    const logout = await call('POST', '/api/v1/auth/logout', { token: token2 });
    expect(logout.status).toBe(200);
    const afterLogout = await call('GET', '/api/v1/auth/session', { token: token2 });
    expect(afterLogout.status).toBe(401);

    const wrong = await call('POST', '/api/v1/auth/login', {
      body: { email: user.email, password: 'wrong-password' },
    });
    expect(wrong.status).toBe(401);
    expect(wrong.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('returns typed unavailable responses for unconfigured OAuth and validates reset tokens', async () => {
    const oauth = await call('POST', '/api/v1/auth/oauth/google', { body: {} });
    expect(oauth.status).toBe(501);
    expect(oauth.body.error.code).toBe('OAUTH_NOT_CONFIGURED');
    const forgot = await call('POST', '/api/v1/auth/forgot-password', { body: { email: 'demo@sunnahfit.example' } });
    expect(forgot.status).toBe(200);
    expect(forgot.body.data.accepted).toBe(true);
    const reset = await call('POST', '/api/v1/auth/reset-password', {
      body: { token: 'a'.repeat(24), password: 'new-password-123' },
    });
    expect(reset.status).toBe(400);
    expect(reset.body.error.code).toBe('INVALID_OR_EXPIRED_CODE');
  });

  it('disables demo auth in production even if the flag is misconfigured', async () => {
    const productionEnv = new Proxy(testEnv, {
      get(target, prop) {
        if (prop === 'ENVIRONMENT') return 'production';
        if (prop === 'ALLOW_DEMO_AUTH') return 'true';
        return Reflect.get(target, prop);
      },
    });
    const response = await app.request(
      'http://api.test/api/v1/auth/demo',
      { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' },
      productionEnv,
    );
    expect(response.status).toBe(403);
    const body = (await response.json()) as Json;
    expect(body.error.code).toBe('DEMO_AUTH_DISABLED');
  });
});

describe('profile, onboarding, goals and preferences', () => {
  it('updates the profile with validation', async () => {
    const token = await demoToken();
    const bad = await call('PATCH', '/api/v1/profile', { token, body: { age: 5 } });
    expect(bad.status).toBe(422);
    expect(bad.body.error.code).toBe('VALIDATION_ERROR');
    const updated = await call('PATCH', '/api/v1/profile', { token, body: { displayName: 'Thufail QA', age: 30 } });
    expect(updated.status).toBe(200);
    expect(updated.body.data.displayName).toBe('Thufail QA');
    expect(updated.body.data.age).toBe(30);
    // restore for other tests
    await call('PATCH', '/api/v1/profile', { token, body: { displayName: 'Thufail' } });
  });

  it('saves and restores onboarding progress', async () => {
    const token = await demoToken();
    const saved = await call('PUT', '/api/v1/onboarding', {
      token,
      body: {
        currentStep: 25,
        completed: true,
        data: { name: 'Thufail', goal: 'build_muscle', weeklyWorkoutFrequency: 4, units: 'metric' },
      },
    });
    expect(saved.status).toBe(200);
    expect(saved.body.data.completed).toBe(true);
    expect(saved.body.data.data.goal).toBe('build_muscle');
    const loaded = await call('GET', '/api/v1/onboarding', { token });
    expect(loaded.body.data.data.goal).toBe('build_muscle');
    // restore seed state for goals test
    await call('PUT', '/api/v1/goals', {
      token,
      body: {
        objective: 'lose_fat',
        targetWeightKg: 74,
        weeklyWorkoutTarget: 4,
        dailyCalorieTarget: 2200,
        proteinTargetG: 150,
        carbTargetG: 250,
        fatTargetG: 67,
        waterTargetMl: 2500,
        isDemoTargets: true,
      },
    });
  });

  it('updates goals and settings persistently', async () => {
    const token = await demoToken();
    const goals = await call('PUT', '/api/v1/goals', {
      token,
      body: {
        objective: 'general_wellness',
        weeklyWorkoutTarget: 3,
        dailyCalorieTarget: 2200,
        proteinTargetG: 150,
        carbTargetG: 250,
        fatTargetG: 67,
        waterTargetMl: 2500,
        isDemoTargets: true,
      },
    });
    expect(goals.status).toBe(200);
    expect(goals.body.data.objective).toBe('general_wellness');

    const settings = await call('PUT', '/api/v1/settings', {
      token,
      body: { theme: 'dark', units: 'imperial', ramadanModeEnabled: true, notificationPrefs: { weeklyReport: false } },
    });
    expect(settings.status).toBe(200);
    expect(settings.body.data.theme).toBe('dark');
    expect(settings.body.data.units).toBe('imperial');
    expect(settings.body.data.ramadanModeEnabled).toBe(true);
    expect(settings.body.data.notificationPrefs.weeklyReport).toBe(false);
    expect(settings.body.data.notificationPrefs.workoutReminders).toBe(true);
    const loaded = await call('GET', '/api/v1/settings', { token });
    expect(loaded.body.data.theme).toBe('dark');
    expect(loaded.body.data.units).toBe('imperial');
    // restore for dashboard tests
    await call('PUT', '/api/v1/settings', { token, body: { theme: 'system', units: 'metric', ramadanModeEnabled: false } });
  });
});

describe('dashboard and nutrition flows', () => {
  it('computes the dashboard summary from underlying seeded records', async () => {
    const token = await demoToken();
    const response = await call('GET', `/api/v1/dashboard?localDate=${TODAY}`, { token });
    expect(response.status).toBe(200);
    const data = response.body.data;
    expect(data.targets.dailyCalorieTarget).toBe(2200);
    expect(data.nutrition.calories).toBe(1340);
    expect(data.remainingCalories).toBe(860);
    expect(data.nutrition.proteinG).toBe(87);
    expect(data.nutrition.carbsG).toBe(158);
    expect(data.nutrition.fatG).toBe(42);
    expect(data.hydrationMl).toBe(1250);
    expect(data.hydrationTargetMl).toBe(2500);
    expect(data.activityCalories).toBe(320);
    expect(data.weightKg).toBe(78.4);
    expect(data.weekly).toHaveLength(7);
    expect(data.todayWorkout.id).toBe('workout_full_body_foundation');
    expect(data.workoutCompleted).toBe(false);
    expect(data.prayerSchedule.isSample).toBe(true);
    expect(data.nextPrayer).toBeTruthy();
    expect(data.unreadNotifications).toBe(2);
  });

  it('searches seeded foods with pagination metadata', async () => {
    const token = await demoToken();
    const response = await call('GET', '/api/v1/foods?q=biryani', { token });
    expect(response.status).toBe(200);
    expect(response.body.data.some((food: Json) => food.id === 'food_chicken_biryani')).toBe(true);
    expect(response.body.meta.total).toBeGreaterThanOrEqual(1);
    const food = await call('GET', '/api/v1/foods/food_oats_dates', { token });
    expect(food.status).toBe(200);
    expect(food.body.data.servings.length).toBeGreaterThanOrEqual(2);
    expect(food.body.data.verificationStatus).toBe('demonstration');
  });

  it('creates, retrieves, aggregates and deletes meal logs', async () => {
    const token = await demoToken();
    const date = '2099-02-01';
    const created = await call('POST', '/api/v1/meals', {
      token,
      body: {
        localDate: date,
        mealType: 'lunch',
        source: 'manual',
        items: [
          {
            foodId: 'food_grilled_chicken',
            name: 'Grilled chicken breast',
            servingLabel: '1 breast',
            quantity: 1,
            grams: 180,
            nutrition: { calories: 248, proteinG: 46, carbsG: 0, fatG: 6 },
            verificationStatus: 'demonstration',
          },
        ],
      },
    });
    expect(created.status).toBe(201);
    expect(created.body.data.items).toHaveLength(1);
    const mealId = created.body.data.id as string;

    const list = await call('GET', `/api/v1/meals?localDate=${date}`, { token });
    expect(list.body.data).toHaveLength(1);
    const nutrition = await call('GET', `/api/v1/nutrition?localDate=${date}`, { token });
    expect(nutrition.body.data.consumed.calories).toBe(248);
    expect(nutrition.body.data.remainingCalories).toBe(2200 - 248);
    expect(nutrition.body.data.byMealType.lunch.proteinG).toBe(46);

    const removed = await call('DELETE', `/api/v1/meals/${mealId}`, { token });
    expect(removed.status).toBe(200);
    const after = await call('GET', `/api/v1/meals?localDate=${date}`, { token });
    expect(after.body.data).toHaveLength(0);
  });

  it('validates malformed meal input', async () => {
    const token = await demoToken();
    const response = await call('POST', '/api/v1/meals', { token, body: { localDate: 'not-a-date', items: [] } });
    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
    const malformed = await call('POST', '/api/v1/meals', { token, rawBody: '{bad json' });
    expect(malformed.status).toBe(400);
    expect(malformed.body.error.code).toBe('INVALID_JSON');
  });

  it('creates and retrieves hydration logs', async () => {
    const token = await demoToken();
    const date = '2099-02-02';
    const created = await call('POST', '/api/v1/hydration', { token, body: { amountMl: 500, localDate: date } });
    expect(created.status).toBe(201);
    expect(created.body.data.amountMl).toBe(500);
    await call('POST', '/api/v1/hydration', { token, body: { amountMl: 250, localDate: date } });
    const list = await call('GET', `/api/v1/hydration?localDate=${date}`, { token });
    expect(list.body.data).toHaveLength(2);
    expect(list.body.data.reduce((sum: number, log: Json) => sum + log.amountMl, 0)).toBe(750);
  });

  it('returns seeded recipes and meal plan templates', async () => {
    const token = await demoToken();
    const recipes = await call('GET', '/api/v1/recipes', { token });
    expect(recipes.status).toBe(200);
    expect(recipes.body.data.length).toBeGreaterThanOrEqual(3);
    const plans = await call('GET', '/api/v1/meal-plans', { token });
    expect(plans.status).toBe(200);
    expect(plans.body.data.some((plan: Json) => plan.planType === 'ramadan')).toBe(true);
  });
});

describe('fitness flows', () => {
  it('retrieves seeded exercises, workouts and programs', async () => {
    const token = await demoToken();
    const exercises = await call('GET', '/api/v1/exercises?limit=5', { token });
    expect(exercises.status).toBe(200);
    expect(exercises.body.data).toHaveLength(5);
    expect(exercises.body.meta.total).toBeGreaterThanOrEqual(20);
    const filtered = await call('GET', '/api/v1/exercises?muscleGroup=chest', { token });
    expect(filtered.body.data.every((exercise: Json) => exercise.primaryMuscleGroup === 'chest')).toBe(true);
    const workouts = await call('GET', '/api/v1/workouts', { token });
    expect(workouts.body.data.some((workout: Json) => workout.id === 'workout_full_body_foundation')).toBe(true);
    const programs = await call('GET', '/api/v1/workouts/programs', { token });
    expect(programs.body.data).toHaveLength(8);
    const program = programs.body.data.find((item: Json) => item.id === 'prog_beginner_home');
    expect(program.workoutIds).toContain('workout_full_body_foundation');
    const workout = await call('GET', '/api/v1/workouts/workout_full_body_foundation', { token });
    expect(workout.body.data.exercises.length).toBeGreaterThanOrEqual(5);
    expect(workout.body.data.exercises[0].exerciseName).toBeTruthy();
  });

  it('creates and completes a workout session and updates personal records', async () => {
    const token = await demoToken();
    const created = await call('POST', '/api/v1/workout-sessions', {
      token,
      body: { workoutId: 'workout_strength_a', localDate: '2099-02-03', timezone: 'UTC' },
    });
    expect(created.status).toBe(201);
    const session = created.body.data;
    expect(session.status).toBe('in_progress');
    expect(session.sets.length).toBeGreaterThan(0);
    const squatSets = session.sets.filter((set: Json) => set.exerciseId === 'ex_goblet_squat');
    const completed = await call('POST', `/api/v1/workout-sessions/${session.id}/complete`, {
      token,
      body: {
        durationSeconds: 1800,
        sets: [
          { ...squatSets[0], reps: 10, weightKg: 22, completed: true },
          { ...squatSets[1], reps: 10, weightKg: 22, completed: true },
        ],
      },
    });
    expect(completed.status).toBe(200);
    expect(completed.body.data.status).toBe('completed');
    expect(completed.body.data.totalVolumeKg).toBe(440);
    expect(completed.body.data.caloriesBurnedEstimated).toBeGreaterThan(0);

    const progress = await call('GET', '/api/v1/progress?period=all', { token });
    expect(progress.status).toBe(200);
    expect(progress.body.data.workouts.some((item: Json) => item.id === session.id)).toBe(true);
    const record = progress.body.data.personalRecords.find(
      (item: Json) => item.exerciseId === 'ex_goblet_squat' && item.recordType === 'max_weight',
    );
    expect(record.value).toBe(22);
  });
});

describe('weight, islamic and AI flows', () => {
  it('upserts weight logs by local date and reflects them in progress', async () => {
    const token = await demoToken();
    const date = '2099-02-04';
    const first = await call('POST', '/api/v1/weight', { token, body: { weightKg: 77.8, localDate: date } });
    expect(first.status).toBe(201);
    const second = await call('POST', '/api/v1/weight', { token, body: { weightKg: 77.5, localDate: date } });
    expect(second.status).toBe(201);
    const list = await call('GET', '/api/v1/weight?limit=365', { token });
    const matches = list.body.data.filter((log: Json) => log.localDate === date);
    expect(matches).toHaveLength(1);
    expect(matches[0].weightKg).toBe(77.5);
    const progress = await call('GET', '/api/v1/progress?period=all', { token });
    expect(progress.body.data.weights.some((log: Json) => log.localDate === date && log.weightKg === 77.5)).toBe(true);
  });

  it('serves sample prayer, fasting and Ramadan data with clear sample flags', async () => {
    const token = await demoToken();
    const prayer = await call('GET', `/api/v1/prayer?localDate=${TODAY}`, { token });
    expect(prayer.status).toBe(200);
    expect(prayer.body.data.schedule.isSample).toBe(true);
    expect(prayer.body.data.schedule.times).toHaveLength(5);
    expect(prayer.body.data.preferences.calculationMethod).toBe('muslim_world_league');

    const fasting = await call('GET', '/api/v1/fasting', { token });
    expect(fasting.status).toBe(200);
    expect(fasting.body.data.preferences.showNonFastingDays).toBe(true);
    expect(fasting.body.data.logs.length).toBeGreaterThanOrEqual(10);
    const logged = await call('POST', '/api/v1/fasting/logs', {
      token,
      body: { localDate: '2099-02-05', fastingType: 'monday_thursday', status: 'not_fasted' },
    });
    expect(logged.status).toBe(201);
    expect(logged.body.data.status).toBe('not_fasted');

    const ramadan = await call('GET', `/api/v1/ramadan?localDate=${TODAY}`, { token });
    expect(ramadan.status).toBe(200);
    expect(ramadan.body.data.isSample).toBe(true);
    expect(ramadan.body.data.overview.dayNumber).toBe(12);
    expect(ramadan.body.data.calendar).toHaveLength(30);
    expect(ramadan.body.data.overview.hydrationMl).toBe(1250);
  });

  it('returns demonstration coach replies and structured cards', async () => {
    const token = await demoToken();
    const response = await call('POST', '/api/v1/coach/messages', {
      token,
      body: { personalityId: 'maryam', message: 'What should I eat for Suhoor?' },
    });
    expect(response.status).toBe(201);
    expect(response.body.data.reply.isDemo).toBe(true);
    expect(response.body.data.card.kind).toBe('meal_recommendation');
    expect(response.body.data.card.items.length).toBeGreaterThan(0);

    const weekly = await call('POST', '/api/v1/coach/messages', {
      token,
      body: { personalityId: 'amina', message: 'How is my weekly progress?' },
    });
    expect(weekly.body.data.card.kind).toBe('weekly_report');

    const blocked = await call('POST', '/api/v1/coach/messages', {
      token,
      body: { personalityId: 'zayd', message: 'Can you diagnose me with diabetes?' },
    });
    expect(blocked.status).toBe(201);
    expect(blocked.body.data.card).toBeUndefined();
    expect(blocked.body.data.reply.content.toLowerCase()).toContain('diagnose');

    const usage = await call('GET', '/api/v1/ai/usage', { token });
    expect(usage.status).toBe(200);
    expect(usage.body.data.requests).toBeGreaterThanOrEqual(2);
  });

  it('returns clearly marked sample food analysis and never claims real recognition', async () => {
    const token = await demoToken();
    const response = await call('POST', '/api/v1/ai/food-analysis', {
      token,
      body: { mode: 'food', hasImage: true },
    });
    expect(response.status).toBe(200);
    expect(response.body.data.isDemo).toBe(true);
    expect(response.body.data.provider).toBe('mock');
    expect(response.body.data.items.length).toBe(2);
    expect(response.body.data.note).toContain('Sample analysis');
  });

  it('never fakes subscription purchases or restore', async () => {
    const token = await demoToken();
    const plans = await call('GET', '/api/v1/subscriptions/plans', { token });
    expect(plans.body.data).toHaveLength(4);
    const current = await call('GET', '/api/v1/subscriptions/current', { token });
    expect(current.body.data.tier).toBe('free');
    expect(current.body.data.isSimulated).toBe(true);
    const select = await call('POST', '/api/v1/subscriptions/select', { token, body: { planId: 'annual' } });
    expect(select.status).toBe(501);
    expect(select.body.error.code).toBe('BILLING_NOT_CONFIGURED');
    const restore = await call('POST', '/api/v1/subscriptions/restore', { token, body: {} });
    expect(restore.status).toBe(501);
  });

  it('lists notifications and achievements and marks notifications read', async () => {
    const token = await demoToken();
    const notifications = await call('GET', '/api/v1/notifications', { token });
    expect(notifications.body.data.length).toBeGreaterThanOrEqual(3);
    const read = await call('POST', '/api/v1/notifications/read', { token, body: { all: true } });
    expect(read.body.data.updated).toBeGreaterThanOrEqual(1);
    const after = await call('GET', '/api/v1/notifications', { token });
    expect(after.body.data.every((item: Json) => Boolean(item.readAt))).toBe(true);
    const achievements = await call('GET', '/api/v1/achievements', { token });
    expect(achievements.body.data.length).toBeGreaterThanOrEqual(7);
    expect(achievements.body.data.some((item: Json) => item.progress.unlockedAt)).toBe(true);
  });
});

describe('user data isolation', () => {
  it('keeps meals, hydration, weights, workouts and AI conversations scoped to their owner', async () => {
    const userA = await registerUser();
    const userB = await registerUser();
    const date = '2099-03-01';

    const mealA = await call('POST', '/api/v1/meals', {
      token: userA.token,
      body: {
        localDate: date,
        mealType: 'breakfast',
        items: [
          {
            name: 'Private meal A',
            servingLabel: '1 bowl',
            quantity: 1,
            grams: 200,
            nutrition: { calories: 300, proteinG: 20, carbsG: 30, fatG: 10 },
          },
        ],
      },
    });
    expect(mealA.status).toBe(201);
    const mealId = mealA.body.data.id as string;

    await call('POST', '/api/v1/hydration', { token: userA.token, body: { amountMl: 500, localDate: date } });
    await call('POST', '/api/v1/weight', { token: userA.token, body: { weightKg: 71.2, localDate: date } });
    const sessionA = await call('POST', '/api/v1/workout-sessions', {
      token: userA.token,
      body: { workoutId: 'workout_full_body_foundation', localDate: date },
    });
    expect(sessionA.status).toBe(201);

    // User B sees none of A's records.
    const mealsB = await call('GET', `/api/v1/meals?localDate=${date}`, { token: userB.token });
    expect(mealsB.body.data).toHaveLength(0);
    const hydrationB = await call('GET', `/api/v1/hydration?localDate=${date}`, { token: userB.token });
    expect(hydrationB.body.data).toHaveLength(0);
    const weightsB = await call('GET', '/api/v1/weight', { token: userB.token });
    expect(weightsB.body.data).toHaveLength(0);
    const sessionsB = await call('GET', '/api/v1/workout-sessions', { token: userB.token });
    expect(sessionsB.body.data).toHaveLength(0);
    const dashboardB = await call('GET', `/api/v1/dashboard?localDate=${date}`, { token: userB.token });
    expect(dashboardB.body.data.nutrition.calories).toBe(0);
    expect(dashboardB.body.data.meals).toHaveLength(0);

    // User B cannot delete or fetch A's resources.
    const deleteMeal = await call('DELETE', `/api/v1/meals/${mealId}`, { token: userB.token });
    expect(deleteMeal.status).toBe(404);
    const getSession = await call('GET', `/api/v1/workout-sessions/${sessionA.body.data.id}`, { token: userB.token });
    expect(getSession.status).toBe(404);

    // A can still access their own records.
    const mealsA = await call('GET', `/api/v1/meals?localDate=${date}`, { token: userA.token });
    expect(mealsA.body.data).toHaveLength(1);
    const dashboardA = await call('GET', `/api/v1/dashboard?localDate=${date}`, { token: userA.token });
    expect(dashboardA.body.data.nutrition.calories).toBe(300);
    expect(dashboardA.body.data.hydrationMl).toBe(500);
    expect(dashboardA.body.data.weightKg).toBe(71.2);

    // Delete account removes data and invalidates session.
    const deleted = await call('DELETE', '/api/v1/users/me', { token: userA.token, body: { confirmation: 'DELETE' } });
    expect(deleted.status).toBe(200);
    const afterDelete = await call('GET', '/api/v1/profile', { token: userA.token });
    expect(afterDelete.status).toBe(401);
  });

  it('returns the unified error envelope for unknown routes', async () => {
    const response = await call('GET', '/api/v1/does-not-exist');
    expect(response.status).toBe(404);
    expect(response.body.success).toBe(false);
    expect(response.body.error.code).toBe('NOT_FOUND');
    expect(response.body.error.requestId).toBeTruthy();
  });
});
