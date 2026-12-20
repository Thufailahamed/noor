import { asc, desc, eq, inArray } from 'drizzle-orm';
import {
  accounts,
  activityLogs,
  bodyMeasurements,
  fastingLogs,
  hydrationLogs,
  mealItems,
  mealLogs,
  onboardingAnswers,
  onboardingProgress,
  profileAssets,
  sleepLogs,
  syncOperations,
  userConsents,
  userGoals,
  userPreferences,
  userProfiles,
  users,
  weightLogs,
  workoutSessions,
  workoutSets,
  type SunnahDatabase,
} from '@sunnahfit/database';
import {
  rowToGoals,
  rowToHydrationLog,
  rowToMealLog,
  rowToOnboarding,
  rowToPreferences,
  rowToProfile,
  rowToWeightLog,
} from '../mappers';
import {
  loadDailySchedule,
  loadFastingPreferencesView,
  loadFitnessPreferences,
  loadNotificationPreferences,
  loadNutritionPreferences,
  loadPersonalConstraints,
  loadPrayerPreferencesView,
  loadRamadanPreferencesView,
} from './personalization';

/** Personal data export for the authenticated account owner. Never includes tokens, hashes or secrets. */
export async function buildUserExport(db: SunnahDatabase, userId: string) {
  const [userRows, profileRows, preferencesRows, goalsRows, onboardingRows, answers] = await Promise.all([
    db.select().from(users).where(eq(users.id, userId)).limit(1).all(),
    db.select().from(userProfiles).where(eq(userProfiles.userId, userId)).limit(1).all(),
    db.select().from(userPreferences).where(eq(userPreferences.userId, userId)).limit(1).all(),
    db.select().from(userGoals).where(eq(userGoals.userId, userId)).all(),
    db.select().from(onboardingProgress).where(eq(onboardingProgress.userId, userId)).limit(1).all(),
    db
      .select()
      .from(onboardingAnswers)
      .where(eq(onboardingAnswers.userId, userId))
      .orderBy(asc(onboardingAnswers.stepNumber))
      .all(),
  ]);
  const user = userRows[0];
  if (!user) return null;
  const [meals, hydration, weights, body, activity, sleep, sessions, sets, fasting, consents, linkedAccounts, assets, syncOps] =
    await Promise.all([
      db.select().from(mealLogs).where(eq(mealLogs.userId, userId)).orderBy(desc(mealLogs.loggedAt)).all(),
      db.select().from(hydrationLogs).where(eq(hydrationLogs.userId, userId)).orderBy(desc(hydrationLogs.loggedAt)).all(),
      db.select().from(weightLogs).where(eq(weightLogs.userId, userId)).orderBy(asc(weightLogs.localDate)).all(),
      db.select().from(bodyMeasurements).where(eq(bodyMeasurements.userId, userId)).all(),
      db.select().from(activityLogs).where(eq(activityLogs.userId, userId)).all(),
      db.select().from(sleepLogs).where(eq(sleepLogs.userId, userId)).all(),
      db.select().from(workoutSessions).where(eq(workoutSessions.userId, userId)).orderBy(desc(workoutSessions.startedAt)).all(),
      db.select().from(workoutSets).all(),
      db.select().from(fastingLogs).where(eq(fastingLogs.userId, userId)).orderBy(desc(fastingLogs.localDate)).all(),
      db.select().from(userConsents).where(eq(userConsents.userId, userId)).all(),
      db.select().from(accounts).where(eq(accounts.userId, userId)).all(),
      db.select().from(profileAssets).where(eq(profileAssets.userId, userId)).all(),
      db.select().from(syncOperations).where(eq(syncOperations.userId, userId)).limit(50).all(),
    ]);
  const mealIds = meals.map((meal) => meal.id);
  const items = mealIds.length ? await db.select().from(mealItems).where(inArray(mealItems.mealLogId, mealIds)).all() : [];
  const itemsByMeal = new Map<string, typeof items>();
  for (const item of items) {
    const list = itemsByMeal.get(item.mealLogId) ?? [];
    list.push(item);
    itemsByMeal.set(item.mealLogId, list);
  }
  const sessionIds = new Set(sessions.map((session) => session.id));
  const [fitness, nutrition, prayer, fastingPrefs, ramadan, daily, notification, constraints] = await Promise.all([
    loadFitnessPreferences(db, userId),
    loadNutritionPreferences(db, userId),
    loadPrayerPreferencesView(db, userId),
    loadFastingPreferencesView(db, userId),
    loadRamadanPreferencesView(db, userId),
    loadDailySchedule(db, userId),
    loadNotificationPreferences(db, userId),
    loadPersonalConstraints(db, userId),
  ]);
  const profile = profileRows[0];
  return {
    exportedAt: new Date().toISOString(),
    format: 'sunnahfit.export.v2',
    account: {
      id: user.id,
      email: user.email,
      emailVerified: user.emailVerified,
      createdAt: new Date(user.createdAt).toISOString(),
      linkedProviders: linkedAccounts.map((account) => account.provider),
    },
    profile: profile ? rowToProfile(profile, user.email) : null,
    preferences: rowToPreferences(preferencesRows[0]),
    goals: rowToGoals(goalsRows.find((goal) => goal.isActive) ?? goalsRows[0]),
    onboarding: rowToOnboarding(onboardingRows[0]),
    onboardingAnswers: answers.map((answer) => ({
      stepId: answer.stepId,
      stepNumber: answer.stepNumber,
      answer: answer.answer,
      completed: answer.completed,
      skipped: answer.skipped,
      answeredAt: new Date(answer.answeredAt).toISOString(),
      version: answer.version,
    })),
    personalization: {
      fitness,
      ...nutrition,
      prayer,
      fasting: fastingPrefs,
      ramadan,
      dailySchedule: daily,
      notifications: notification,
      constraints,
    },
    meals: meals.map((meal) => rowToMealLog(meal, itemsByMeal.get(meal.id) ?? [])),
    hydration: hydration.map(rowToHydrationLog),
    weights: weights.map(rowToWeightLog),
    bodyMeasurements: body,
    activityLogs: activity,
    sleepLogs: sleep,
    workoutSessions: sessions.map((session) => ({
      ...session,
      startedAt: new Date(session.startedAt).toISOString(),
      completedAt: session.completedAt ? new Date(session.completedAt).toISOString() : null,
      sets: sets.filter((set) => sessionIds.has(set.sessionId) && set.sessionId === session.id),
    })),
    fastingLogs: fasting,
    consents: consents.map((consent) => ({
      consentType: consent.consentType,
      granted: consent.granted,
      version: consent.version,
      source: consent.source,
      grantedAt: consent.grantedAt ? new Date(consent.grantedAt).toISOString() : null,
      revokedAt: consent.revokedAt ? new Date(consent.revokedAt).toISOString() : null,
    })),
    profileAssets: assets
      .filter((asset) => asset.deletedAt == null)
      .map((asset) => ({
        id: asset.id,
        kind: asset.kind,
        contentType: asset.contentType,
        sizeBytes: asset.sizeBytes,
        createdAt: new Date(asset.createdAt).toISOString(),
      })),
    syncOperations: syncOps.map((operation) => ({
      clientOperationId: operation.clientOperationId,
      entity: operation.entity,
      status: operation.status,
      processedAt: operation.processedAt ? new Date(operation.processedAt).toISOString() : null,
      result: operation.result ?? null,
    })),
  };
}
