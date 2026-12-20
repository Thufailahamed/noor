import { Hono } from 'hono';
import { and, desc, eq } from 'drizzle-orm';
import {
  exercises,
  fastingLogs,
  foods,
  hydrationLogs,
  mealItems,
  mealLogs,
  onboardingProgress,
  syncOperations,
  userPreferences,
  userProfiles,
  users,
  weightLogs,
  workoutSessions,
  workoutSets,
  workouts,
} from '@sunnahfit/database';
import { guestMigrationSchema } from '@sunnahfit/validation';
import type { OnboardingData } from '@sunnahfit/shared';
import { ApiError, ok, parseJson } from '../http';
import type { AppEnv } from '../env';
import { getDb, hashToken, recordSecurityEvent, requireAuth } from '../auth';
import { applyOnboardingToPersonalization } from '../services/personalization';
import { defaultPreferencesRow } from '../defaults';

export const syncRoute = new Hono<AppEnv>();
syncRoute.use('*', requireAuth);

function timestampMs(value: number | string | undefined, fallback: number): number {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

syncRoute.get('/status', async (c) => {
  const db = getDb(c.env);
  const userId = c.get('userId');
  const operations = await db
    .select()
    .from(syncOperations)
    .where(eq(syncOperations.userId, userId))
    .orderBy(desc(syncOperations.updatedAt))
    .limit(20)
    .all();
  const latest = operations.find((operation) => operation.status === 'processed');
  return ok(c, {
    serverTime: new Date().toISOString(),
    accountId: userId,
    pendingOperations: operations.filter((operation) => operation.status === 'pending').length,
    totalOperations: operations.length,
    lastSyncedAt: latest ? new Date(latest.processedAt ?? latest.updatedAt).toISOString() : null,
    guestMigrationSupported: true,
    offlineQueueClientManaged: true,
  });
});

syncRoute.post('/guest-migration', async (c) => {
  const input = await parseJson(c, guestMigrationSchema);
  const db = getDb(c.env);
  const userId = c.get('userId');
  const now = Date.now();
  const clientOperationId = input.clientOperationId ?? `guest:${input.guestId}`;

  const existingOperation = await db
    .select()
    .from(syncOperations)
    .where(and(eq(syncOperations.userId, userId), eq(syncOperations.clientOperationId, clientOperationId)))
    .limit(1)
    .all();
  if (existingOperation[0]?.status === 'processed') {
    return ok(c, { ...(existingOperation[0].result ?? {}), alreadyProcessed: true });
  }

  // Detect existing account records before requiring an explicit merge confirmation.
  const [existingMeals, existingHydration, existingWeights, existingFasting, existingSessions, onboardingRows, profileRows, prefsRows] =
    await Promise.all([
      db.select({ id: mealLogs.id }).from(mealLogs).where(eq(mealLogs.userId, userId)).limit(1).all(),
      db.select({ id: hydrationLogs.id }).from(hydrationLogs).where(eq(hydrationLogs.userId, userId)).limit(1).all(),
      db.select({ id: weightLogs.id }).from(weightLogs).where(eq(weightLogs.userId, userId)).limit(1).all(),
      db.select({ id: fastingLogs.id }).from(fastingLogs).where(eq(fastingLogs.userId, userId)).limit(1).all(),
      db.select({ id: workoutSessions.id }).from(workoutSessions).where(eq(workoutSessions.userId, userId)).limit(1).all(),
      db.select().from(onboardingProgress).where(eq(onboardingProgress.userId, userId)).limit(1).all(),
      db.select().from(userProfiles).where(eq(userProfiles.userId, userId)).limit(1).all(),
      db.select().from(userPreferences).where(eq(userPreferences.userId, userId)).limit(1).all(),
    ]);
  const hasExistingRecords = Boolean(
    existingMeals[0] || existingHydration[0] || existingWeights[0] || existingFasting[0] || existingSessions[0],
  );
  const existingAccountHasContent = hasExistingRecords || Boolean(onboardingRows[0]?.completed);
  if (existingAccountHasContent && input.confirmMerge !== true) {
    throw new ApiError(
      409,
      'CONFIRMATION_REQUIRED',
      'This account already has saved data. Confirm that you want to merge your guest data without overwriting existing records.',
      { existingRecords: true, guestSummary: input.summary ?? null },
    );
  }

  const conflicts: string[] = [];
  const migrated = {
    meals: 0,
    mealItems: 0,
    hydration: 0,
    weights: 0,
    fastingLogs: 0,
    workoutSessions: 0,
    workoutSets: 0,
  };
  const skippedDuplicates = {
    meals: 0,
    hydration: 0,
    weights: 0,
    fastingLogs: 0,
    workoutSessions: 0,
    workoutSets: 0,
  };

  // ── Profile / preferences merge — existing account values win on conflicts. ──
  const profileRow = profileRows[0];
  let profileUpdated = false;
  if (input.profile && profileRow) {
    const patch: Partial<typeof userProfiles.$inferInsert> = {};
    if (profileRow.displayName === 'Friend' && input.profile.displayName) {
      patch.displayName = input.profile.displayName;
      patch.preferredName = input.profile.preferredName ?? input.profile.displayName;
    } else if (input.profile.preferredName) {
      if (profileRow.preferredName && profileRow.preferredName !== input.profile.preferredName) conflicts.push('preferredName');
      else if (!profileRow.preferredName) patch.preferredName = input.profile.preferredName;
    } else if (input.profile.displayName && profileRow.displayName !== input.profile.displayName) {
      conflicts.push('displayName');
    }
    if (input.profile.countryCode) {
      if (!profileRow.countryCode) patch.countryCode = input.profile.countryCode;
      else if (profileRow.countryCode !== input.profile.countryCode) conflicts.push('countryCode');
    }
    if (input.profile.age != null) {
      if (profileRow.age == null) patch.age = input.profile.age;
      else if (profileRow.age !== input.profile.age) conflicts.push('age');
    }
    if (input.profile.gender) {
      if (!profileRow.gender) patch.gender = input.profile.gender;
      else if (profileRow.gender !== input.profile.gender) conflicts.push('gender');
    }
    if (input.profile.heightCm != null) {
      if (profileRow.heightCm == null) patch.heightCm = Math.round(input.profile.heightCm);
      else if (profileRow.heightCm !== Math.round(input.profile.heightCm)) conflicts.push('heightCm');
    }
    if (input.profile.timezone && profileRow.timezone === 'UTC' && input.profile.timezone !== 'UTC') {
      patch.timezone = input.profile.timezone;
    } else if (input.profile.timezone && profileRow.timezone !== input.profile.timezone) {
      conflicts.push('timezone');
    }
    if (Object.keys(patch).length > 0) {
      await db
        .update(userProfiles)
        .set({ ...patch, updatedAt: now, version: (profileRow.version ?? 1) + 1 })
        .where(eq(userProfiles.userId, userId))
        .run();
      profileUpdated = true;
      const name = patch.displayName ?? patch.preferredName;
      if (name) await db.update(users).set({ name, updatedAt: now }).where(eq(users.id, userId)).run();
    }
  }
  let preferencesUpdated = false;
  if (input.preferences) {
    const existingPrefs = prefsRows[0];
    const freshAccount = !onboardingRows[0]?.completed && !hasExistingRecords;
    if (freshAccount) {
      const base = existingPrefs ?? defaultPreferencesRow(now);
      if (existingPrefs) {
        await db
          .update(userPreferences)
          .set({
            theme: input.preferences.theme ?? base.theme,
            units: input.preferences.units ?? base.units,
            language: input.preferences.language ?? base.language,
            weekStartsOn: input.preferences.weekStartsOn ?? base.weekStartsOn,
            reducedMotion: input.preferences.reducedMotion ?? base.reducedMotion,
            hapticsEnabled: input.preferences.hapticsEnabled ?? base.hapticsEnabled,
            soundEnabled: input.preferences.soundEnabled ?? base.soundEnabled,
            notificationsEnabled: input.preferences.notificationsEnabled ?? base.notificationsEnabled,
            ramadanModeEnabled: input.preferences.ramadanModeEnabled ?? base.ramadanModeEnabled,
            hijriDateEnabled: input.preferences.hijriDateEnabled ?? base.hijriDateEnabled,
            dashboardLayout: input.preferences.dashboardLayout ?? base.dashboardLayout,
            notificationPrefs: { ...base.notificationPrefs, ...(input.preferences.notificationPrefs ?? {}) },
            privacyPrefs: { ...base.privacyPrefs, ...(input.preferences.privacyPrefs ?? {}) },
            updatedAt: now,
            version: (existingPrefs.version ?? 1) + 1,
          })
          .where(eq(userPreferences.userId, userId))
          .run();
      } else {
        await db
          .insert(userPreferences)
          .values({
            userId,
            theme: input.preferences.theme ?? base.theme,
            units: input.preferences.units ?? base.units,
            language: input.preferences.language ?? base.language,
            weekStartsOn: input.preferences.weekStartsOn ?? base.weekStartsOn,
            reducedMotion: input.preferences.reducedMotion ?? base.reducedMotion,
            hapticsEnabled: input.preferences.hapticsEnabled ?? base.hapticsEnabled,
            soundEnabled: input.preferences.soundEnabled ?? base.soundEnabled,
            notificationsEnabled: input.preferences.notificationsEnabled ?? base.notificationsEnabled,
            ramadanModeEnabled: input.preferences.ramadanModeEnabled ?? base.ramadanModeEnabled,
            hijriDateEnabled: input.preferences.hijriDateEnabled ?? base.hijriDateEnabled,
            dashboardLayout: input.preferences.dashboardLayout ?? base.dashboardLayout,
            notificationPrefs: { ...base.notificationPrefs, ...(input.preferences.notificationPrefs ?? {}) },
            privacyPrefs: { ...base.privacyPrefs, ...(input.preferences.privacyPrefs ?? {}) },
            createdAt: now,
            updatedAt: now,
          })
          .run();
      }
      preferencesUpdated = true;
    } else {
      // Existing account preferences are preserved; record conflict names only.
      for (const key of Object.keys(input.preferences)) {
        if (key === 'notificationPrefs' || key === 'privacyPrefs') continue;
        const incoming = (input.preferences as Record<string, unknown>)[key];
        const current = (existingPrefs as Record<string, unknown> | undefined)?.[key];
        if (incoming !== undefined && current !== undefined && JSON.stringify(incoming) !== JSON.stringify(current)) {
          conflicts.push(`preferences.${key}`);
        }
      }
    }
  }

  // ── Onboarding answers / progress ────────────────────────────────────────────
  let onboardingUpdated = false;
  const existingOnboarding = onboardingRows[0];
  if (input.onboarding?.data) {
    const incomingData = input.onboarding.data as OnboardingData;
    const currentData = (existingOnboarding?.data ?? {}) as OnboardingData;
    const mergedData: OnboardingData = { ...currentData };
    const freshAccount = !existingOnboarding?.completed && !hasExistingRecords;
    for (const [key, value] of Object.entries(incomingData)) {
      if (value === undefined) continue;
      const existingValue = (currentData as Record<string, unknown>)[key];
      if (existingValue === undefined || (freshAccount && existingValue == null)) {
        (mergedData as Record<string, unknown>)[key] = value;
      } else if (JSON.stringify(existingValue) !== JSON.stringify(value) && existingValue !== null) {
        // Account values win unless the account has not actually chosen anything yet.
        if (existingValue === '' || existingValue === 'Friend' || existingValue === 'general_wellness' && key === 'goal') {
          if (!(key === 'goal' && existingOnboarding?.completed)) {
            (mergedData as Record<string, unknown>)[key] = value;
          } else {
            conflicts.push(`onboarding.${key}`);
          }
        } else {
          conflicts.push(`onboarding.${key}`);
        }
      }
    }
    const guestCompleted = input.onboarding.completed === true;
    if (freshAccount && guestCompleted) {
      mergedData.completedStepIds = incomingData.completedStepIds ?? mergedData.completedStepIds;
      mergedData.skippedStepIds = incomingData.skippedStepIds ?? mergedData.skippedStepIds;
    }
    const completed = existingOnboarding?.completed || (freshAccount && guestCompleted);
    const completedAt = existingOnboarding?.completedAt ?? (completed ? now : null);
    if (existingOnboarding) {
      await db
        .update(onboardingProgress)
        .set({
          data: mergedData,
          completed,
          currentStep: freshAccount && input.onboarding.currentStep ? input.onboarding.currentStep : existingOnboarding.currentStep,
          currentStepId:
            freshAccount && input.onboarding.currentStepId
              ? input.onboarding.currentStepId
              : existingOnboarding.currentStepId,
          completedAt,
          updatedAt: now,
          version: (existingOnboarding.version ?? 1) + 1,
        })
        .where(eq(onboardingProgress.userId, userId))
        .run();
    } else {
      await db
        .insert(onboardingProgress)
        .values({
          userId,
          currentStep: input.onboarding.currentStep ?? 1,
          currentStepId: input.onboarding.currentStepId ?? 'welcome',
          completed,
          data: mergedData,
          flowVersion: input.onboarding.flowVersion ?? 3,
          completedAt,
          createdAt: now,
          updatedAt: now,
        })
        .run();
    }
    onboardingUpdated = true;
    if (completed) {
      await applyOnboardingToPersonalization(db, userId, mergedData as Record<string, unknown>, now);
    }
  }

  // ── Meal logs + items (ids preserved; duplicates skipped) ───────────────────
  const records = input.records;
  const foodIds = new Set((await db.select({ id: foods.id }).from(foods).all()).map((row) => row.id));
  for (const meal of records.meals ?? []) {
    const createdAt = timestampMs(meal.createdAt, now);
    const updatedAt = timestampMs(meal.updatedAt, createdAt);
    const inserted = await db
      .insert(mealLogs)
      .values({
        id: meal.id,
        userId,
        localDate: meal.localDate,
        timezone: meal.timezone ?? 'UTC',
        mealType: meal.mealType,
        loggedAt: timestampMs(meal.loggedAt, createdAt),
        source: meal.source ?? 'manual',
        createdAt,
        updatedAt,
      })
      .onConflictDoNothing()
      .run();
    if (Number(inserted.meta.changes ?? 0) > 0) {
      migrated.meals += 1;
      for (const item of meal.items) {
        const itemId = item.id ?? crypto.randomUUID();
        const itemInserted = await db
          .insert(mealItems)
          .values({
            id: itemId,
            mealLogId: meal.id,
            foodId: item.foodId && foodIds.has(item.foodId) ? item.foodId : null,
            nameSnapshot: item.name,
            servingLabel: item.servingLabel,
            quantity: item.quantity,
            grams: item.grams,
            calories: item.nutrition.calories,
            proteinG: item.nutrition.proteinG,
            carbsG: item.nutrition.carbsG,
            fatG: item.nutrition.fatG,
            fiberG: item.nutrition.fiberG ?? null,
            sugarG: item.nutrition.sugarG ?? null,
            sodiumMg: item.nutrition.sodiumMg ?? null,
            emoji: item.emoji ?? null,
            isEstimated: item.isEstimated ?? true,
            verificationStatus: item.verificationStatus ?? 'demonstration',
            createdAt,
            updatedAt,
          })
          .onConflictDoNothing()
          .run();
        if (Number(itemInserted.meta.changes ?? 0) > 0) migrated.mealItems += 1;
      }
    } else {
      skippedDuplicates.meals += 1;
    }
  }

  // ── Hydration ───────────────────────────────────────────────────────────────
  for (const log of records.hydration ?? []) {
    const createdAt = timestampMs(log.createdAt, now);
    const inserted = await db
      .insert(hydrationLogs)
      .values({
        id: log.id,
        userId,
        amountMl: log.amountMl,
        localDate: log.localDate,
        timezone: log.timezone ?? 'UTC',
        loggedAt: timestampMs(log.loggedAt, createdAt),
        source: log.source ?? 'quick_add',
        createdAt,
        updatedAt: timestampMs(log.updatedAt, createdAt),
      })
      .onConflictDoNothing()
      .run();
    if (Number(inserted.meta.changes ?? 0) > 0) migrated.hydration += 1;
    else skippedDuplicates.hydration += 1;
  }

  // ── Weight logs (unique per user/localDate: existing account values win) ────
  for (const log of records.weights ?? []) {
    const createdAt = timestampMs(log.createdAt, now);
    const inserted = await db
      .insert(weightLogs)
      .values({
        id: log.id,
        userId,
        weightKg: log.weightKg,
        localDate: log.localDate,
        timezone: log.timezone ?? 'UTC',
        loggedAt: timestampMs(log.loggedAt, createdAt),
        note: log.note ?? null,
        createdAt,
        updatedAt: timestampMs(log.updatedAt, createdAt),
      })
      .onConflictDoNothing()
      .run();
    if (Number(inserted.meta.changes ?? 0) > 0) migrated.weights += 1;
    else skippedDuplicates.weights += 1;
  }

  // ── Fasting logs ────────────────────────────────────────────────────────────
  for (const log of records.fastingLogs ?? []) {
    const createdAt = timestampMs(log.createdAt, now);
    const inserted = await db
      .insert(fastingLogs)
      .values({
        id: log.id,
        userId,
        localDate: log.localDate,
        timezone: log.timezone ?? 'UTC',
        fastingType: log.fastingType,
        status: log.status,
        suhoorLogged: log.suhoorLogged ?? false,
        iftarLogged: log.iftarLogged ?? false,
        note: log.note ?? null,
        createdAt,
        updatedAt: timestampMs(log.updatedAt, createdAt),
      })
      .onConflictDoNothing()
      .run();
    if (Number(inserted.meta.changes ?? 0) > 0) migrated.fastingLogs += 1;
    else skippedDuplicates.fastingLogs += 1;
  }

  // ── Workout sessions + sets ─────────────────────────────────────────────────
  const workoutIds = new Set((await db.select({ id: workouts.id }).from(workouts).all()).map((row) => row.id));
  const exerciseIds = new Set((await db.select({ id: exercises.id }).from(exercises).all()).map((row) => row.id));
  for (const session of records.workoutSessions ?? []) {
    const createdAt = timestampMs(session.createdAt, now);
    const startedAt = timestampMs(session.startedAt, createdAt);
    const totalVolumeKg = (session.sets ?? []).reduce(
      (total, set) => total + (set.completed ? set.reps * set.weightKg : 0),
      0,
    );
    const inserted = await db
      .insert(workoutSessions)
      .values({
        id: session.id,
        userId,
        workoutId: session.workoutId && workoutIds.has(session.workoutId) ? session.workoutId : null,
        workoutTitleSnapshot: session.workoutTitle,
        status: session.status,
        startedAt,
        completedAt: session.completedAt ? timestampMs(session.completedAt, startedAt) : null,
        durationSeconds: session.durationSeconds ?? 0,
        totalVolumeKg,
        caloriesBurnedEstimated: 0,
        localDate: session.localDate,
        timezone: session.timezone ?? 'UTC',
        createdAt,
        updatedAt: timestampMs(session.updatedAt, createdAt),
      })
      .onConflictDoNothing()
      .run();
    if (Number(inserted.meta.changes ?? 0) > 0) {
      migrated.workoutSessions += 1;
      for (const set of session.sets ?? []) {
        if (!exerciseIds.has(set.exerciseId)) continue;
        const setInserted = await db
          .insert(workoutSets)
          .values({
            id: set.id ?? crypto.randomUUID(),
            sessionId: session.id,
            exerciseId: set.exerciseId,
            exerciseNameSnapshot: set.exerciseName,
            setNumber: set.setNumber,
            reps: set.reps,
            weightKg: set.weightKg,
            completed: set.completed,
            completedAt: set.completedAt ? timestampMs(set.completedAt, startedAt) : null,
            createdAt,
            updatedAt: createdAt,
          })
          .onConflictDoNothing()
          .run();
        if (Number(setInserted.meta.changes ?? 0) > 0) migrated.workoutSets += 1;
      }
    } else {
      skippedDuplicates.workoutSessions += 1;
    }
  }

  const result = {
    migrated,
    skippedDuplicates,
    conflicts,
    profileUpdated,
    preferencesUpdated,
    onboardingUpdated,
    preservedTimestamps: true,
    alreadyProcessed: false,
    guestId: input.guestId,
  };
  await db
    .insert(syncOperations)
    .values({
      id: crypto.randomUUID(),
      userId,
      clientOperationId,
      entity: 'guest_migration',
      operation: 'create',
      payloadHash: await hashToken(JSON.stringify({ guestId: input.guestId, summary: input.summary ?? null })),
      status: 'processed',
      result,
      createdAt: now,
      processedAt: Date.now(),
      updatedAt: Date.now(),
    })
    .onConflictDoUpdate({
      target: [syncOperations.userId, syncOperations.clientOperationId],
      set: { status: 'processed', result, processedAt: Date.now(), updatedAt: Date.now() },
    })
    .run();
  await recordSecurityEvent(db, {
    userId,
    eventType: 'guest_migration_completed',
    metadata: {
      meals: migrated.meals,
      hydration: migrated.hydration,
      weights: migrated.weights,
      workoutSessions: migrated.workoutSessions,
      conflicts: conflicts.length,
    },
    requestId: c.get('requestId'),
  });
  return ok(c, result);
});
