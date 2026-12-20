import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import { ramadanPreferences, userPreferences } from '@sunnahfit/database';
import {
  personalConstraintsSchema,
  fastingPreferencesSchema as personalFastingPreferencesSchema,
  notificationPreferencesSchema as personalNotificationPreferencesSchema,
  prayerPreferencesSchema as personalPrayerPreferencesSchema,
  personalProfileSectionPatchSchemas,
  ramadanPreferencesSchema as personalRamadanPreferencesSchema,
  dailyScheduleSchema,
} from '@sunnahfit/personalization';
import { preferencesPatchSchema } from '@sunnahfit/validation';
import { ApiError, ok, parseJson } from '../http';
import type { AppEnv } from '../env';
import { getDb, requireAuth } from '../auth';
import { defaultPreferencesRow } from '../defaults';
import { loadPreferences } from '../services/dashboard';
import {
  loadDailySchedule,
  loadFastingPreferencesView,
  loadFitnessPreferences,
  loadNotificationPreferences,
  loadNutritionPreferences,
  loadPersonalConstraints,
  loadPrayerPreferencesView,
  loadRamadanPreferencesView,
  loadPersonalizationContextForUser,
  saveDailySchedule,
  saveFastingPreferences,
  saveFitnessPreferences,
  saveNotificationPreferences,
  saveNutritionPreferences,
  savePersonalConstraints,
  savePrayerPreferences,
  saveRamadanPreferences,
} from '../services/personalization';
import { recordConsent } from '../services/accounts';

export const preferencesRoute = new Hono<AppEnv>();
preferencesRoute.use('*', requireAuth);

function requireNonEmpty(value: Record<string, unknown>, entity: string) {
  if (Object.keys(value).length === 0) {
    throw new ApiError(422, 'VALIDATION_ERROR', `At least one ${entity} field is required.`);
  }
}

preferencesRoute.get('/', async (c) => {
  const db = getDb(c.env);
  const userId = c.get('userId');
  const [preferences, context] = await Promise.all([
    loadPreferences(db, userId),
    loadPersonalizationContextForUser(db, userId),
  ]);
  return ok(c, {
    ...preferences,
    personalizationReady: Boolean(context),
  });
});

preferencesRoute.patch('/', async (c) => {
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
  const existingPrefs = await db
    .select()
    .from(userPreferences)
    .where(eq(userPreferences.userId, userId))
    .limit(1)
    .all();
  if (existingPrefs[0]) {
    await db
      .update(userPreferences)
      .set({ ...row, version: (existingPrefs[0].version ?? 1) + 1 })
      .where(eq(userPreferences.userId, userId))
      .run();
  } else {
    await db.insert(userPreferences).values({ userId, ...defaultPreferencesRow(now), ...row }).run();
  }
  if (input.ramadanModeEnabled != null) {
    const updated = await db
      .update(ramadanPreferences)
      .set({ enabled: input.ramadanModeEnabled, updatedAt: now })
      .where(eq(ramadanPreferences.userId, userId))
      .run();
    if (!Number(updated.meta.changes ?? 0)) {
      const date = new Date(now);
      await db
        .insert(ramadanPreferences)
        .values({
          userId,
          year: date.getUTCFullYear(),
          ramadanDay: 1,
          totalDays: 30,
          startDate: `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`,
          suhoorEndTime: '05:10',
          iftarTime: '18:12',
          timezone: 'UTC',
          enabled: input.ramadanModeEnabled,
          suhoorReminders: true,
          iftarReminders: true,
          createdAt: now,
          updatedAt: now,
        })
        .run();
    }
  }
  if (input.notificationPrefs) {
    const notification = await loadNotificationPreferences(db, userId);
    await saveNotificationPreferences(
      db,
      userId,
      {
        categories: { ...notification.categories, ...input.notificationPrefs },
        enabled: merged.notificationsEnabled || notification.enabled,
      },
      now,
    );
  }
  if (input.privacyPrefs) {
    const privacyVersion = '2026-12';
    const mappings: Array<[keyof typeof input.privacyPrefs, string]> = [
      ['aiProcessing', 'ai_processing'],
      ['analytics', 'analytics'],
      ['healthDataSync', 'cloud_sync'],
      ['allowProgressPhotoAnalysis', 'profile_photo_analysis'],
    ];
    for (const [key, consentType] of mappings) {
      const value = input.privacyPrefs[key];
      if (value !== undefined) {
        await recordConsent(db, userId, consentType, value, privacyVersion, 'settings', now);
      }
    }
  }
  return ok(c, await loadPreferences(db, userId));
});

preferencesRoute.get('/fitness', async (c) => {
  return ok(c, await loadFitnessPreferences(getDb(c.env), c.get('userId')));
});

preferencesRoute.patch('/fitness', async (c) => {
  const input = await parseJson(c, personalProfileSectionPatchSchemas.fitness);
  requireNonEmpty(input as Record<string, unknown>, 'fitness preference');
  const result = await saveFitnessPreferences(getDb(c.env), c.get('userId'), input);
  return ok(c, result);
});

preferencesRoute.get('/nutrition', async (c) => {
  return ok(c, await loadNutritionPreferences(getDb(c.env), c.get('userId')));
});

preferencesRoute.patch('/nutrition', async (c) => {
  const input = await parseJson(c, personalProfileSectionPatchSchemas.nutrition);
  requireNonEmpty(input as Record<string, unknown>, 'nutrition preference');
  const result = await saveNutritionPreferences(getDb(c.env), c.get('userId'), input);
  return ok(c, result);
});

preferencesRoute.get('/prayer', async (c) => {
  return ok(c, await loadPrayerPreferencesView(getDb(c.env), c.get('userId')));
});

preferencesRoute.patch('/prayer', async (c) => {
  const input = await parseJson(c, personalPrayerPreferencesSchema.partial());
  requireNonEmpty(input as Record<string, unknown>, 'prayer preference');
  const result = await savePrayerPreferences(getDb(c.env), c.get('userId'), input);
  return ok(c, result);
});

preferencesRoute.get('/fasting', async (c) => {
  return ok(c, await loadFastingPreferencesView(getDb(c.env), c.get('userId')));
});

preferencesRoute.patch('/fasting', async (c) => {
  const input = await parseJson(c, personalFastingPreferencesSchema.partial());
  requireNonEmpty(input as Record<string, unknown>, 'fasting preference');
  const result = await saveFastingPreferences(getDb(c.env), c.get('userId'), input);
  return ok(c, result);
});

preferencesRoute.get('/ramadan', async (c) => {
  return ok(c, await loadRamadanPreferencesView(getDb(c.env), c.get('userId')));
});

preferencesRoute.patch('/ramadan', async (c) => {
  const input = await parseJson(c, personalRamadanPreferencesSchema.partial());
  requireNonEmpty(input as Record<string, unknown>, 'Ramadan preference');
  const result = await saveRamadanPreferences(getDb(c.env), c.get('userId'), input);
  return ok(c, result);
});

preferencesRoute.get('/routine', async (c) => {
  return ok(c, await loadDailySchedule(getDb(c.env), c.get('userId')));
});

preferencesRoute.patch('/routine', async (c) => {
  const input = await parseJson(c, dailyScheduleSchema.partial());
  requireNonEmpty(input as Record<string, unknown>, 'routine preference');
  return ok(c, await saveDailySchedule(getDb(c.env), c.get('userId'), input));
});

preferencesRoute.get('/notifications', async (c) => {
  return ok(c, await loadNotificationPreferences(getDb(c.env), c.get('userId')));
});

preferencesRoute.patch('/notifications', async (c) => {
  const input = await parseJson(c, personalNotificationPreferencesSchema.partial());
  requireNonEmpty(input as Record<string, unknown>, 'notification preference');
  return ok(c, await saveNotificationPreferences(getDb(c.env), c.get('userId'), input));
});

preferencesRoute.get('/constraints', async (c) => {
  return ok(c, await loadPersonalConstraints(getDb(c.env), c.get('userId')));
});

preferencesRoute.patch('/constraints', async (c) => {
  const input = await parseJson(c, personalConstraintsSchema.partial());
  requireNonEmpty(input as Record<string, unknown>, 'personal constraint');
  return ok(c, await savePersonalConstraints(getDb(c.env), c.get('userId'), input));
});
