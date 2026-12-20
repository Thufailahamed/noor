import { Hono } from 'hono';
import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import {
  activityLogs,
  fastingLogs,
  hydrationLogs,
  mealItems,
  mealLogs,
  onboardingAnswers,
  onboardingProgress,
  personalRecords,
  profileAssets,
  userGoals,
  userPreferences,
  userProfiles,
  users,
  weightLogs,
  workoutSessions,
  workoutSets,
} from '@sunnahfit/database';
import {
  onboardingCompleteSchema,
  onboardingPatchSchema,
  goalsSchema,
  onboardingProgressSchema,
  preferencesPatchSchema,
  profileUpdateSchema,
} from '@sunnahfit/validation';
import {
  ONBOARDING_STEP_DEFINITIONS,
  resolveOnboardingStepId,
} from '@sunnahfit/personalization';
import { ApiError, created, ok, parseJson } from '../http';
import type { AppEnv } from '../env';
import { getDb, requireAuth } from '../auth';
import {
  rowToGoals,
  rowToHydrationLog,
  rowToMealLog,
  rowToOnboarding,
  rowToWeightLog,
} from '../mappers';
import { defaultPreferencesRow } from '../defaults';
import { loadGoals, loadPreferences, loadProfile } from '../services/dashboard';
import { applyOnboardingToPersonalization } from '../services/personalization';

export const profileRoute = new Hono<AppEnv>();
profileRoute.use('*', requireAuth);

profileRoute.get('/', async (c) => {
  const profile = await loadProfile(getDb(c.env), c.get('userId'));
  if (!profile) throw new ApiError(404, 'PROFILE_NOT_FOUND', 'Profile not found.');
  return ok(c, profile);
});

profileRoute.patch('/', async (c) => {
  const input = await parseJson(c, profileUpdateSchema);
  const db = getDb(c.env);
  const userId = c.get('userId');
  const now = Date.now();
  if (input.displayName) {
    await db.update(users).set({ name: input.displayName, updatedAt: now }).where(eq(users.id, userId)).run();
  }
  const profilePatch: Partial<typeof userProfiles.$inferInsert> = { updatedAt: now };
  if (input.displayName !== undefined) {
    profilePatch.displayName = input.displayName;
    profilePatch.preferredName = input.preferredName ?? input.displayName;
  }
  if (input.preferredName !== undefined) profilePatch.preferredName = input.preferredName;
  if (input.countryCode !== undefined) profilePatch.countryCode = input.countryCode;
  if (input.avatarColor !== undefined) profilePatch.avatarColor = input.avatarColor;
  if (input.gender !== undefined) profilePatch.gender = input.gender;
  if (input.age !== undefined) profilePatch.age = input.age;
  if (input.heightCm !== undefined) profilePatch.heightCm = Math.round(input.heightCm);
  if (input.timezone !== undefined) profilePatch.timezone = input.timezone;
  if (input.locale !== undefined) profilePatch.locale = input.locale;
  if (input.hijriOffsetDays !== undefined) profilePatch.hijriOffsetDays = input.hijriOffsetDays;
  const result = await db.update(userProfiles).set(profilePatch).where(eq(userProfiles.userId, userId)).run();
  if (!result.meta.changes) {
    await db
      .insert(userProfiles)
      .values({
        id: crypto.randomUUID(),
        userId,
        displayName: input.displayName ?? input.preferredName ?? 'Friend',
        preferredName: input.preferredName ?? input.displayName ?? null,
        countryCode: input.countryCode ?? null,
        avatarColor: input.avatarColor ?? '#007A50',
        gender: input.gender,
        age: input.age,
        heightCm: input.heightCm != null ? Math.round(input.heightCm) : null,
        timezone: input.timezone ?? 'UTC',
        locale: input.locale ?? 'en',
        hijriOffsetDays: input.hijriOffsetDays ?? 0,
        createdAt: now,
        updatedAt: now,
      })
      .run();
  }
  const profile = await loadProfile(db, userId);
  if (!profile) throw new ApiError(404, 'PROFILE_NOT_FOUND', 'Profile not found.');
  return ok(c, profile);
});

function detectImageType(buffer: ArrayBuffer): { contentType: string; extension: string } | null {
  const bytes = new Uint8Array(buffer);
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { contentType: 'image/jpeg', extension: 'jpg' };
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return { contentType: 'image/png', extension: 'png' };
  }
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return { contentType: 'image/webp', extension: 'webp' };
  }
  return null;
}

const MAX_AVATAR_BYTES = 2 * 1024 * 1024;

profileRoute.post('/avatar', async (c) => {
  const db = getDb(c.env);
  const userId = c.get('userId');
  let file: File | null = null;
  try {
    const form = await c.req.formData();
    const entry = form.get('file');
    if (entry && typeof entry !== 'string') file = entry as File;
  } catch {
    throw new ApiError(422, 'VALIDATION_ERROR', 'Upload a profile photograph as multipart form data.');
  }
  if (!file) throw new ApiError(422, 'VALIDATION_ERROR', 'Choose a photograph to upload.');
  if (file.size <= 0) throw new ApiError(422, 'VALIDATION_ERROR', 'The photograph is empty.');
  if (file.size > MAX_AVATAR_BYTES) {
    throw new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Profile photographs must be 2 MB or smaller.');
  }
  const buffer = await file.arrayBuffer();
  const detected = detectImageType(buffer);
  if (!detected) {
    throw new ApiError(422, 'INVALID_FILE_TYPE', 'Only JPEG, PNG or WebP photographs are supported.');
  }
  if (!c.env.MEDIA) {
    throw new ApiError(503, 'MEDIA_STORAGE_UNAVAILABLE', 'Profile photo storage is not configured.');
  }
  const now = Date.now();
  const assetId = crypto.randomUUID();
  const objectKey = `avatars/${userId}/${assetId}.${detected.extension}`;
  const digest = await crypto.subtle.digest('SHA-256', buffer);
  const checksum = Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
  await c.env.MEDIA.put(objectKey, buffer, {
    httpMetadata: { contentType: detected.contentType },
  });
  const previous = await db
    .select()
    .from(profileAssets)
    .where(and(eq(profileAssets.userId, userId), eq(profileAssets.kind, 'avatar'), isNull(profileAssets.deletedAt)))
    .all();
  await db
    .insert(profileAssets)
    .values({
      id: assetId,
      userId,
      kind: 'avatar',
      objectKey,
      contentType: detected.contentType,
      sizeBytes: buffer.byteLength,
      checksum,
      createdAt: now,
      updatedAt: now,
    })
    .run();
  const existingProfile = await db.select().from(userProfiles).where(eq(userProfiles.userId, userId)).limit(1).all();
  if (existingProfile[0]) {
    await db
      .update(userProfiles)
      .set({ avatarUrl: '/api/v1/profile/avatar', updatedAt: now })
      .where(eq(userProfiles.userId, userId))
      .run();
  } else {
    await db
      .insert(userProfiles)
      .values({
        id: crypto.randomUUID(),
        userId,
        displayName: 'Friend',
        avatarUrl: '/api/v1/profile/avatar',
        avatarColor: '#007A50',
        timezone: 'UTC',
        locale: 'en',
        hijriOffsetDays: 0,
        createdAt: now,
        updatedAt: now,
      })
      .run();
  }
  for (const old of previous) {
    try {
      await c.env.MEDIA.delete(old.objectKey);
    } catch {
      // The old object is no longer referenced; cleanup is best effort.
    }
    await db
      .update(profileAssets)
      .set({ deletedAt: now, updatedAt: now })
      .where(eq(profileAssets.id, old.id))
      .run();
  }
  return created(c, {
    assetId,
    url: '/api/v1/profile/avatar',
    contentType: detected.contentType,
    sizeBytes: buffer.byteLength,
  });
});

profileRoute.get('/avatar', async (c) => {
  const db = getDb(c.env);
  const userId = c.get('userId');
  const assets = await db
    .select()
    .from(profileAssets)
    .where(and(eq(profileAssets.userId, userId), eq(profileAssets.kind, 'avatar'), isNull(profileAssets.deletedAt)))
    .orderBy(desc(profileAssets.createdAt))
    .limit(1)
    .all();
  const asset = assets[0];
  if (!asset) throw new ApiError(404, 'AVATAR_NOT_FOUND', 'No profile photograph is set.');
  if (!c.env.MEDIA) throw new ApiError(503, 'MEDIA_STORAGE_UNAVAILABLE', 'Profile photo storage is not configured.');
  const object = await c.env.MEDIA.get(asset.objectKey);
  if (!object) throw new ApiError(404, 'AVATAR_NOT_FOUND', 'Profile photograph could not be found.');
  return new Response(object.body as ReadableStream, {
    status: 200,
    headers: {
      'content-type': asset.contentType,
      'cache-control': 'private, max-age=30',
      'content-disposition': 'inline',
    },
  });
});

profileRoute.delete('/avatar', async (c) => {
  const db = getDb(c.env);
  const userId = c.get('userId');
  const assets = await db
    .select()
    .from(profileAssets)
    .where(and(eq(profileAssets.userId, userId), eq(profileAssets.kind, 'avatar'), isNull(profileAssets.deletedAt)))
    .all();
  const now = Date.now();
  for (const asset of assets) {
    if (c.env.MEDIA) {
      try {
        await c.env.MEDIA.delete(asset.objectKey);
      } catch {
        throw new ApiError(503, 'MEDIA_DELETION_FAILED', 'The profile photograph could not be removed. Please try again.');
      }
    }
    await db
      .update(profileAssets)
      .set({ deletedAt: now, updatedAt: now })
      .where(eq(profileAssets.id, asset.id))
      .run();
  }
  await db
    .update(userProfiles)
    .set({ avatarUrl: null, updatedAt: now })
    .where(eq(userProfiles.userId, userId))
    .run();
  return ok(c, { deleted: true });
});

export const usersRoute = new Hono<AppEnv>();
usersRoute.use('*', requireAuth);

usersRoute.get('/me', async (c) => {
  const profile = await loadProfile(getDb(c.env), c.get('userId'));
  if (!profile) throw new ApiError(404, 'PROFILE_NOT_FOUND', 'Profile not found.');
  return ok(c, profile);
});

usersRoute.get('/me/export', async (c) => {
  const db = getDb(c.env);
  const userId = c.get('userId');
  const [profile, preferences, goals, onboardingRows, logs, hydrationRows, weightRows, sessions, sets, fasting, records, activity] =
    await Promise.all([
      loadProfile(db, userId),
      loadPreferences(db, userId),
      loadGoals(db, userId),
      db.select().from(onboardingProgress).where(eq(onboardingProgress.userId, userId)).all(),
      db.select().from(mealLogs).where(eq(mealLogs.userId, userId)).orderBy(desc(mealLogs.loggedAt)).all(),
      db.select().from(hydrationLogs).where(eq(hydrationLogs.userId, userId)).orderBy(desc(hydrationLogs.loggedAt)).all(),
      db.select().from(weightLogs).where(eq(weightLogs.userId, userId)).orderBy(asc(weightLogs.localDate)).all(),
      db.select().from(workoutSessions).where(eq(workoutSessions.userId, userId)).orderBy(desc(workoutSessions.startedAt)).all(),
      db.select().from(workoutSets).all(),
      db.select().from(fastingLogs).where(eq(fastingLogs.userId, userId)).orderBy(desc(fastingLogs.localDate)).all(),
      db.select().from(personalRecords).where(eq(personalRecords.userId, userId)).all(),
      db.select().from(activityLogs).where(eq(activityLogs.userId, userId)).orderBy(desc(activityLogs.localDate)).all(),
    ]);
  const mealIds = logs.map((log) => log.id);
  const items = mealIds.length ? await db.select().from(mealItems).where(inArray(mealItems.mealLogId, mealIds)).all() : [];
  const itemsByMeal = new Map<string, typeof items>();
  for (const item of items) {
    const list = itemsByMeal.get(item.mealLogId) ?? [];
    list.push(item);
    itemsByMeal.set(item.mealLogId, list);
  }
  const sessionIds = new Set(sessions.map((session) => session.id));
  return ok(c, {
    exportedAt: new Date().toISOString(),
    format: 'sunnahfit.export.v1',
    profile,
    preferences,
    goals,
    onboarding: rowToOnboarding(onboardingRows[0]),
    meals: logs.map((log) => rowToMealLog(log, itemsByMeal.get(log.id) ?? [])),
    hydration: hydrationRows.map(rowToHydrationLog),
    weights: weightRows.map(rowToWeightLog),
    workoutSessions: sessions.map((session) => ({
      ...session,
      sets: sets.filter((set) => set.sessionId === session.id),
    })),
    fastingLogs: fasting,
    personalRecords: records,
    activityLogs: activity,
    exportedSessionIds: [...sessionIds],
  });
});

const deleteAccountSchema = z.object({ confirmation: z.literal('DELETE') });

usersRoute.delete('/me', async (c) => {
  await parseJson(c, deleteAccountSchema);
  const db = getDb(c.env);
  await db.delete(users).where(eq(users.id, c.get('userId'))).run();
  return ok(c, { deleted: true });
});

async function loadOnboardingAnswers(db: ReturnType<typeof getDb>, userId: string) {
  const rows = await db
    .select()
    .from(onboardingAnswers)
    .where(eq(onboardingAnswers.userId, userId))
    .orderBy(asc(onboardingAnswers.stepNumber))
    .all();
  return rows.map((row) => ({
    stepId: row.stepId,
    stepNumber: row.stepNumber,
    answer: row.answer,
    completed: row.completed,
    skipped: row.skipped,
    answeredAt: new Date(row.answeredAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
    version: row.version,
  }));
}

async function saveStepAnswer(
  db: ReturnType<typeof getDb>,
  userId: string,
  input: { stepId: string; stepNumber: number; answer: unknown; completed: boolean; skipped: boolean },
  now: number,
) {
  const existing = await db
    .select()
    .from(onboardingAnswers)
    .where(and(eq(onboardingAnswers.userId, userId), eq(onboardingAnswers.stepId, input.stepId)))
    .limit(1)
    .all();
  if (existing[0]) {
    await db
      .update(onboardingAnswers)
      .set({
        stepNumber: input.stepNumber,
        answer: input.answer,
        completed: input.completed,
        skipped: input.skipped,
        answeredAt: now,
        updatedAt: now,
        version: existing[0].version + 1,
      })
      .where(eq(onboardingAnswers.id, existing[0].id))
      .run();
  } else {
    await db
      .insert(onboardingAnswers)
      .values({
        id: crypto.randomUUID(),
        userId,
        stepId: input.stepId,
        stepNumber: input.stepNumber,
        answer: input.answer,
        completed: input.completed,
        skipped: input.skipped,
        version: 1,
        answeredAt: now,
        createdAt: now,
        updatedAt: now,
      })
      .run();
  }
}

async function reflectOnboardingData(
  db: ReturnType<typeof getDb>,
  userId: string,
  data: Record<string, unknown>,
  now: number,
) {
  const onboarding = data as import('@sunnahfit/shared').OnboardingData;
  const profilePatch: Partial<typeof userProfiles.$inferInsert> = { updatedAt: now };
  const displayName = onboarding.preferredName?.trim() || onboarding.name?.trim();
  if (displayName) {
    profilePatch.displayName = displayName;
    profilePatch.preferredName = displayName;
    await db.update(users).set({ name: displayName, updatedAt: now }).where(eq(users.id, userId)).run();
  }
  if (onboarding.countryCode) profilePatch.countryCode = onboarding.countryCode.toUpperCase();
  if (onboarding.age !== undefined) profilePatch.age = onboarding.age;
  if (onboarding.gender !== undefined) profilePatch.gender = onboarding.gender;
  if (onboarding.heightCm !== undefined) profilePatch.heightCm = Math.round(onboarding.heightCm);
  if (onboarding.language !== undefined) profilePatch.locale = onboarding.language;
  if (Object.keys(profilePatch).length > 1) {
    const updated = await db.update(userProfiles).set(profilePatch).where(eq(userProfiles.userId, userId)).run();
    if (!updated.meta.changes) {
      await db
        .insert(userProfiles)
        .values({
          id: crypto.randomUUID(),
          userId,
          displayName: displayName ?? 'Friend',
          preferredName: displayName ?? null,
          countryCode: onboarding.countryCode?.toUpperCase() ?? null,
          age: onboarding.age ?? null,
          gender: onboarding.gender ?? null,
          heightCm: onboarding.heightCm != null ? Math.round(onboarding.heightCm) : null,
          timezone: 'UTC',
          locale: onboarding.language ?? 'en',
          hijriOffsetDays: 0,
          createdAt: now,
          updatedAt: now,
        })
        .run();
    }
  }
  const prefsPatch: Partial<typeof userPreferences.$inferInsert> = { updatedAt: now };
  if (onboarding.units) prefsPatch.units = onboarding.units;
  if (onboarding.ramadanModeEnabled !== undefined) prefsPatch.ramadanModeEnabled = onboarding.ramadanModeEnabled;
  if (onboarding.hijriCalendarEnabled !== undefined) prefsPatch.hijriDateEnabled = onboarding.hijriCalendarEnabled;
  if (onboarding.language) prefsPatch.language = onboarding.language;
  if (onboarding.notificationPrefs) {
    const currentPrefs = await loadPreferences(db, userId);
    prefsPatch.notificationPrefs = {
      ...currentPrefs.notificationPrefs,
      ...Object.fromEntries(
        Object.entries(onboarding.notificationPrefs).filter((entry): entry is [string, boolean] => typeof entry[1] === 'boolean'),
      ),
    } as typeof currentPrefs.notificationPrefs;
  }
  if (Object.keys(prefsPatch).length > 1) {
    const updated = await db.update(userPreferences).set(prefsPatch).where(eq(userPreferences.userId, userId)).run();
    if (!updated.meta.changes) {
      await db.insert(userPreferences).values({ userId, ...defaultPreferencesRow(now), ...prefsPatch }).run();
    }
  }
  const currentGoals = await loadGoals(db, userId);
  const goalPatch: Partial<typeof userGoals.$inferInsert> = { updatedAt: now };
  if (onboarding.goal) goalPatch.objective = onboarding.goal;
  if (onboarding.secondaryGoals !== undefined) goalPatch.secondaryGoals = onboarding.secondaryGoals;
  if (onboarding.targetWeightKg !== undefined) goalPatch.targetWeightKg = onboarding.targetWeightKg;
  if (onboarding.weeklyWorkoutFrequency !== undefined) goalPatch.weeklyWorkoutTarget = onboarding.weeklyWorkoutFrequency;
  if (Object.keys(goalPatch).length > 1) {
    const updated = await db
      .update(userGoals)
      .set(goalPatch)
      .where(and(eq(userGoals.userId, userId), eq(userGoals.isActive, true)))
      .run();
    if (!updated.meta.changes) {
      await db
        .insert(userGoals)
        .values({
          id: crypto.randomUUID(),
          userId,
          objective: onboarding.goal ?? currentGoals.objective,
          secondaryGoals: onboarding.secondaryGoals ?? [],
          targetWeightKg: onboarding.targetWeightKg ?? currentGoals.targetWeightKg,
          weeklyWorkoutTarget: onboarding.weeklyWorkoutFrequency ?? currentGoals.weeklyWorkoutTarget,
          dailyCalorieTarget: currentGoals.dailyCalorieTarget,
          proteinTargetG: currentGoals.proteinTargetG,
          carbTargetG: currentGoals.carbTargetG,
          fatTargetG: currentGoals.fatTargetG,
          waterTargetMl: currentGoals.waterTargetMl,
          isDemoTargets: true,
          isActive: true,
          createdAt: now,
          updatedAt: now,
        })
        .run();
    }
  }
}

async function saveOnboardingState(
  db: ReturnType<typeof getDb>,
  userId: string,
  input: {
    currentStep: number;
    currentStepId?: string;
    completed: boolean;
    data: import('@sunnahfit/shared').OnboardingData;
    flowVersion?: number;
    completedAt?: number | null;
  },
  now: number,
) {
  const existing = await db
    .select()
    .from(onboardingProgress)
    .where(eq(onboardingProgress.userId, userId))
    .limit(1)
    .all();
  const currentStepId =
    input.currentStepId ??
    resolveOnboardingStepId(input.data, {
      stepNumber: input.currentStep,
      completedStepIds: input.data.completedStepIds,
      skippedStepIds: input.data.skippedStepIds,
    });
  const completedAt = input.completed
    ? input.completedAt ?? existing[0]?.completedAt ?? now
    : null;
  if (existing[0]) {
    await db
      .update(onboardingProgress)
      .set({
        currentStep: input.currentStep,
        currentStepId,
        completed: input.completed,
        data: input.data,
        flowVersion: input.flowVersion ?? existing[0].flowVersion ?? 3,
        completedAt,
        updatedAt: now,
        version: existing[0].version + 1,
      })
      .where(eq(onboardingProgress.userId, userId))
      .run();
  } else {
    await db
      .insert(onboardingProgress)
      .values({
        userId,
        currentStep: input.currentStep,
        currentStepId,
        completed: input.completed,
        data: input.data,
        flowVersion: input.flowVersion ?? 3,
        completedAt,
        version: 1,
        createdAt: now,
        updatedAt: now,
      })
      .run();
  }
  await reflectOnboardingData(db, userId, input.data as Record<string, unknown>, now);
  const rows = await db
    .select()
    .from(onboardingProgress)
    .where(eq(onboardingProgress.userId, userId))
    .limit(1)
    .all();
  const answers = await loadOnboardingAnswers(db, userId);
  return { ...rowToOnboarding(rows[0]), answers };
}

export const onboardingRoute = new Hono<AppEnv>();
onboardingRoute.use('*', requireAuth);

onboardingRoute.get('/', async (c) => {
  const db = getDb(c.env);
  const rows = await db
    .select()
    .from(onboardingProgress)
    .where(eq(onboardingProgress.userId, c.get('userId')))
    .limit(1)
    .all();
  const answers = await loadOnboardingAnswers(db, c.get('userId'));
  return ok(c, { ...rowToOnboarding(rows[0]), answers });
});

onboardingRoute.patch('/', async (c) => {
  const input = await parseJson(c, onboardingPatchSchema);
  const db = getDb(c.env);
  const userId = c.get('userId');
  const now = Date.now();
  const existing = await db
    .select()
    .from(onboardingProgress)
    .where(eq(onboardingProgress.userId, userId))
    .limit(1)
    .all();
  const currentData = (existing[0]?.data ?? {}) as import('@sunnahfit/shared').OnboardingData;
  const mergedData: import('@sunnahfit/shared').OnboardingData = {
    ...currentData,
    ...(input.data ?? {}),
    ...(input.stepData ?? {}),
  };
  if (input.stepId) {
    const stepDefinition = ONBOARDING_STEP_DEFINITIONS.find((step) => step.id === input.stepId);
    const stepNumber =
      input.stepNumber ??
      input.currentStep ??
      (stepDefinition ? ONBOARDING_STEP_DEFINITIONS.findIndex((step) => step.id === input.stepId) + 1 : 1);
    const skipped = input.skipped === true;
    const completedStepIds = new Set(mergedData.completedStepIds ?? []);
    const skippedStepIds = new Set(mergedData.skippedStepIds ?? []);
    if (skipped) {
      skippedStepIds.add(input.stepId);
      completedStepIds.delete(input.stepId);
    } else {
      completedStepIds.add(input.stepId);
      skippedStepIds.delete(input.stepId);
    }
    mergedData.completedStepIds = [...completedStepIds];
    mergedData.skippedStepIds = [...skippedStepIds];
    await saveStepAnswer(
      db,
      userId,
      {
        stepId: input.stepId,
        stepNumber,
        answer: input.stepData ?? {},
        completed: !skipped,
        skipped,
      },
      now,
    );
  }
  const currentStep = input.currentStep ?? input.stepNumber ?? existing[0]?.currentStep ?? 1;
  const currentStepId =
    input.currentStepId ??
    input.stepId ??
    existing[0]?.currentStepId ??
    resolveOnboardingStepId(mergedData, {
      stepNumber: currentStep,
      completedStepIds: mergedData.completedStepIds,
      skippedStepIds: mergedData.skippedStepIds,
    });
  const completed = input.completed ?? existing[0]?.completed ?? false;
  const completedAt = input.completedAt
    ? typeof input.completedAt === 'number'
      ? input.completedAt
      : new Date(input.completedAt).getTime()
    : undefined;
  const saved = await saveOnboardingState(
    db,
    userId,
    {
      currentStep,
      currentStepId,
      completed,
      data: mergedData,
      flowVersion: input.flowVersion,
      completedAt,
    },
    now,
  );
  return ok(c, saved);
});

onboardingRoute.put('/', async (c) => {
  const input = await parseJson(c, onboardingProgressSchema);
  const db = getDb(c.env);
  const userId = c.get('userId');
  const now = Date.now();
  const completedAt = input.completed
    ? typeof input.completedAt === 'number'
      ? input.completedAt
      : input.completedAt
        ? new Date(input.completedAt).getTime()
        : now
    : null;
  const saved = await saveOnboardingState(
    db,
    userId,
    {
      currentStep: input.currentStep,
      currentStepId: input.currentStepId,
      completed: input.completed,
      data: input.data,
      flowVersion: input.flowVersion,
      completedAt,
    },
    now,
  );
  return ok(c, saved);
});

onboardingRoute.post('/complete', async (c) => {
  const db = getDb(c.env);
  const userId = c.get('userId');
  const now = Date.now();
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    raw = {};
  }
  const parsed = onboardingCompleteSchema.safeParse(raw ?? {});
  if (!parsed.success) {
    throw new ApiError(
      422,
      'VALIDATION_ERROR',
      'Please check the highlighted fields.',
      parsed.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
    );
  }
  const input = parsed.data;
  const existing = await db
    .select()
    .from(onboardingProgress)
    .where(eq(onboardingProgress.userId, userId))
    .limit(1)
    .all();
  const mergedData: import('@sunnahfit/shared').OnboardingData = {
    ...((existing[0]?.data ?? {}) as import('@sunnahfit/shared').OnboardingData),
    ...(input.data ?? {}),
  };
  const currentStep = input.currentStep ?? existing[0]?.currentStep ?? 15;
  const currentStepId = input.currentStepId ?? 'summary';
  const saved = await saveOnboardingState(
    db,
    userId,
    {
      currentStep,
      currentStepId,
      completed: true,
      data: mergedData,
      completedAt: existing[0]?.completedAt ?? now,
    },
    now,
  );
  await applyOnboardingToPersonalization(db, userId, mergedData as Record<string, unknown>, now);
  return ok(c, saved);
});

export const goalsRoute = new Hono<AppEnv>();
goalsRoute.use('*', requireAuth);

goalsRoute.get('/', async (c) => ok(c, await loadGoals(getDb(c.env), c.get('userId'))));

goalsRoute.put('/', async (c) => {
  const input = await parseJson(c, goalsSchema);
  const db = getDb(c.env);
  const userId = c.get('userId');
  const now = Date.now();
  const existing = await db
    .select()
    .from(userGoals)
    .where(and(eq(userGoals.userId, userId), eq(userGoals.isActive, true)))
    .limit(1)
    .all();
  const values = {
    objective: input.objective,
    secondaryGoals: input.secondaryGoals ?? existing[0]?.secondaryGoals ?? [],
    targetWeightKg: input.targetWeightKg ?? null,
    weeklyWorkoutTarget: input.weeklyWorkoutTarget,
    dailyCalorieTarget: input.dailyCalorieTarget,
    proteinTargetG: input.proteinTargetG,
    carbTargetG: input.carbTargetG,
    fatTargetG: input.fatTargetG,
    waterTargetMl: input.waterTargetMl,
    isDemoTargets: input.isDemoTargets,
    isActive: true,
    updatedAt: now,
  };
  if (existing[0]) {
    await db.update(userGoals).set(values).where(eq(userGoals.id, existing[0].id)).run();
  } else {
    await db
      .insert(userGoals)
      .values({ id: crypto.randomUUID(), userId, ...values, createdAt: now })
      .run();
  }
  const rows = await db
    .select()
    .from(userGoals)
    .where(and(eq(userGoals.userId, userId), eq(userGoals.isActive, true)))
    .orderBy(desc(userGoals.updatedAt))
    .limit(1)
    .all();
  return ok(c, rowToGoals(rows[0]));
});

export const settingsRoute = new Hono<AppEnv>();
settingsRoute.use('*', requireAuth);

settingsRoute.get('/', async (c) => ok(c, await loadPreferences(getDb(c.env), c.get('userId'))));

settingsRoute.put('/', async (c) => {
  const input = await parseJson(c, preferencesPatchSchema);
  const db = getDb(c.env);
  const userId = c.get('userId');
  const now = Date.now();
  const current = await loadPreferences(db, userId);
  const merged = {
    ...current,
    ...input,
    notificationPrefs: { ...current.notificationPrefs, ...(input.notificationPrefs ?? {}) },
    privacyPrefs: { ...current.privacyPrefs, ...(input.privacyPrefs ?? {}) },
    dashboardLayout: input.dashboardLayout ?? current.dashboardLayout,
  };
  const row = {
    theme: merged.theme,
    units: merged.units,
    language: merged.language,
    weekStartsOn: merged.weekStartsOn,
    reducedMotion: merged.reducedMotion,
    hapticsEnabled: merged.hapticsEnabled,
    soundEnabled: merged.soundEnabled,
    notificationsEnabled: merged.notificationsEnabled,
    ramadanModeEnabled: merged.ramadanModeEnabled,
    hijriDateEnabled: merged.hijriDateEnabled,
    dashboardLayout: merged.dashboardLayout,
    notificationPrefs: merged.notificationPrefs,
    privacyPrefs: merged.privacyPrefs,
    updatedAt: now,
  };
  const existing = await db
    .select({ userId: userPreferences.userId })
    .from(userPreferences)
    .where(eq(userPreferences.userId, userId))
    .limit(1)
    .all();
  if (existing[0]) {
    await db.update(userPreferences).set(row).where(eq(userPreferences.userId, userId)).run();
  } else {
    await db.insert(userPreferences).values({ userId, ...defaultPreferencesRow(now), ...row }).run();
  }
  return ok(c, await loadPreferences(db, userId));
});
