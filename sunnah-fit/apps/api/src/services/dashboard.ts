import { and, asc, desc, eq, gte, inArray, isNull, lte, sql } from 'drizzle-orm';
import {
  activityLogs,
  hydrationLogs,
  mealItems,
  mealLogs,
  notifications,
  ramadanPreferences,
  sleepLogs,
  userGoals,
  userPreferences,
  userProfiles,
  users,
  weightLogs,
  workoutExercises,
  workoutSessions,
  workoutSets,
  workouts,
  exercises,
  type SunnahDatabase,
} from '@sunnahfit/database';
import {
  addDays,
  average,
  getRecentDates,
  roundTo,
  summarizeWeek,
  toISODate,
  type ActivityLog,
  type DashboardSummary,
  type HydrationLog,
  type MealLog,
  type PrayerSchedule,
  type RamadanPreferences,
  type SleepLog,
  type UserGoals,
  type UserPreferences,
  type UserProfile,
  type WeightLog,
  type Workout,
  type WorkoutSession,
} from '@sunnahfit/shared';
import {
  computeDailyNutrition,
  getHydrationTotal,
  nutritionConsistencyPercent,
} from '@sunnahfit/nutrition';
import { calculateWorkoutStreak } from '@sunnahfit/fitness';
import {
  findNextPrayer,
  getRamadanOverview,
  getSamplePrayerSchedule,
  getSampleRamadanPreferences,
} from '@sunnahfit/islamic';
import { trainingPreferences } from '@sunnahfit/database';
import {
  selectRecommendedWorkout,
  type PersonalizationContext,
} from '@sunnahfit/personalization';
import { loadPersonalizationContextForUser } from './personalization';
import {
  rowToGoals,
  rowToHydrationLog,
  rowToMealLog,
  rowToPreferences,
  rowToProfile,
  rowToWeightLog,
  rowToWorkout,
  rowToWorkoutSession,
  type WorkoutExerciseRowLike,
} from '../mappers';
import type { CoachContext } from '@sunnahfit/ai';

export async function loadProfile(db: SunnahDatabase, userId: string): Promise<UserProfile | null> {
  const rows = await db
    .select({ profile: userProfiles, email: users.email })
    .from(userProfiles)
    .innerJoin(users, eq(users.id, userProfiles.userId))
    .where(eq(userProfiles.userId, userId))
    .limit(1)
    .all();
  const row = rows[0];
  return row ? rowToProfile(row.profile, row.email) : null;
}

export async function loadPreferences(db: SunnahDatabase, userId: string): Promise<UserPreferences> {
  const rows = await db.select().from(userPreferences).where(eq(userPreferences.userId, userId)).limit(1).all();
  return rowToPreferences(rows[0]);
}

export async function loadGoals(db: SunnahDatabase, userId: string): Promise<UserGoals> {
  const rows = await db
    .select()
    .from(userGoals)
    .where(and(eq(userGoals.userId, userId), eq(userGoals.isActive, true)))
    .orderBy(desc(userGoals.updatedAt))
    .limit(1)
    .all();
  return rowToGoals(rows[0]);
}

export async function loadMealsForDate(
  db: SunnahDatabase,
  userId: string,
  localDate: string,
): Promise<MealLog[]> {
  const logs = await db
    .select()
    .from(mealLogs)
    .where(and(eq(mealLogs.userId, userId), eq(mealLogs.localDate, localDate)))
    .orderBy(asc(mealLogs.loggedAt))
    .all();
  if (logs.length === 0) return [];
  const ids = logs.map((log) => log.id);
  const items = await db.select().from(mealItems).where(inArray(mealItems.mealLogId, ids)).orderBy(asc(mealItems.createdAt)).all();
  const grouped = new Map<string, typeof items>();
  for (const item of items) {
    const list = grouped.get(item.mealLogId) ?? [];
    list.push(item);
    grouped.set(item.mealLogId, list);
  }
  return logs.map((log) => rowToMealLog(log, grouped.get(log.id) ?? []));
}

export async function loadHydrationForDate(
  db: SunnahDatabase,
  userId: string,
  localDate: string,
): Promise<HydrationLog[]> {
  const rows = await db
    .select()
    .from(hydrationLogs)
    .where(and(eq(hydrationLogs.userId, userId), eq(hydrationLogs.localDate, localDate)))
    .orderBy(asc(hydrationLogs.loggedAt))
    .all();
  return rows.map(rowToHydrationLog);
}

export async function loadWorkoutExerciseRows(
  db: SunnahDatabase,
  workoutIds: string[],
): Promise<Map<string, WorkoutExerciseRowLike[]>> {
  const result = new Map<string, WorkoutExerciseRowLike[]>();
  if (workoutIds.length === 0) return result;
  const rows = await db
    .select({ item: workoutExercises, exerciseName: exercises.name })
    .from(workoutExercises)
    .leftJoin(exercises, eq(exercises.id, workoutExercises.exerciseId))
    .where(inArray(workoutExercises.workoutId, workoutIds))
    .orderBy(asc(workoutExercises.position))
    .all();
  for (const row of rows) {
    const list = result.get(row.item.workoutId) ?? [];
    list.push({ ...row.item, exerciseName: row.exerciseName ?? undefined });
    result.set(row.item.workoutId, list);
  }
  return result;
}

export async function loadAllWorkouts(db: SunnahDatabase): Promise<Workout[]> {
  const rows = await db.select().from(workouts).orderBy(asc(workouts.title)).all();
  const exerciseMap = await loadWorkoutExerciseRows(db, rows.map((row) => row.id));
  return rows.map((row) => rowToWorkout(row, exerciseMap.get(row.id) ?? []));
}

export async function loadWorkoutById(db: SunnahDatabase, workoutId: string): Promise<Workout | null> {
  const rows = await db.select().from(workouts).where(eq(workouts.id, workoutId)).limit(1).all();
  const row = rows[0];
  if (!row) return null;
  const exerciseMap = await loadWorkoutExerciseRows(db, [row.id]);
  return rowToWorkout(row, exerciseMap.get(row.id) ?? []);
}

export async function loadWorkoutSessions(
  db: SunnahDatabase,
  userId: string,
  limit = 50,
): Promise<WorkoutSession[]> {
  const sessions = await db
    .select()
    .from(workoutSessions)
    .where(eq(workoutSessions.userId, userId))
    .orderBy(desc(workoutSessions.startedAt))
    .limit(limit)
    .all();
  if (sessions.length === 0) return [];
  const sessionIds = sessions.map((session) => session.id);
  const setRows = await db
    .select()
    .from(workoutSets)
    .where(inArray(workoutSets.sessionId, sessionIds))
    .orderBy(asc(workoutSets.setNumber))
    .all();
  const setsBySession = new Map<string, typeof setRows>();
  for (const row of setRows) {
    const list = setsBySession.get(row.sessionId) ?? [];
    list.push(row);
    setsBySession.set(row.sessionId, list);
  }
  return sessions.map((session) => rowToWorkoutSession(session, setsBySession.get(session.id) ?? [], []));
}

export async function loadWeightLogs(db: SunnahDatabase, userId: string): Promise<WeightLog[]> {
  const rows = await db
    .select()
    .from(weightLogs)
    .where(eq(weightLogs.userId, userId))
    .orderBy(asc(weightLogs.localDate))
    .all();
  return rows.map(rowToWeightLog);
}

export async function loadRamadanPreferences(
  db: SunnahDatabase,
  userId: string,
  date: string,
  timezone: string,
): Promise<RamadanPreferences> {
  const rows = await db.select().from(ramadanPreferences).where(eq(ramadanPreferences.userId, userId)).limit(1).all();
  const row = rows[0];
  if (!row) return getSampleRamadanPreferences(date, timezone);
  return {
    year: row.year,
    ramadanDay: row.ramadanDay,
    totalDays: row.totalDays,
    startDate: row.startDate,
    suhoorEndTime: row.suhoorEndTime,
    iftarTime: row.iftarTime,
    timezone: row.timezone,
    isSample: true,
  };
}

export async function buildDashboard(
  db: SunnahDatabase,
  userId: string,
  localDate?: string,
): Promise<DashboardSummary> {
  const date = localDate ?? toISODate(new Date());
  const [profile, preferences, goals, meals, hydrationLogsForDay, weights, activityRows, sleepRows, unreadRows, workoutsList] =
    await Promise.all([
      loadProfile(db, userId),
      loadPreferences(db, userId),
      loadGoals(db, userId),
      loadMealsForDate(db, userId, date),
      loadHydrationForDate(db, userId, date),
      loadWeightLogs(db, userId),
      db.select().from(activityLogs).where(and(eq(activityLogs.userId, userId), eq(activityLogs.localDate, date))).limit(1).all(),
      db.select().from(sleepLogs).where(and(eq(sleepLogs.userId, userId), eq(sleepLogs.localDate, date))).limit(1).all(),
      db
        .select({ count: sql<number>`count(*)` })
        .from(notifications)
        .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)))
        .all(),
      loadAllWorkouts(db),
    ]);
  const timezone = profile?.timezone ?? 'UTC';
  const hydrationMl = getHydrationTotal(hydrationLogsForDay);
  const nutrition = computeDailyNutrition(meals, goals);
  const activityRow = activityRows[0];
  const activity: ActivityLog | undefined = activityRow
    ? {
        id: activityRow.id,
        userId: activityRow.userId,
        localDate: activityRow.localDate,
        timezone: activityRow.timezone,
        steps: activityRow.steps,
        activeMinutes: activityRow.activeMinutes,
        activeCalories: activityRow.activeCalories,
        distanceKm: activityRow.distanceKm,
        source: activityRow.source,
        createdAt: new Date(activityRow.createdAt).toISOString(),
      }
    : undefined;
  const sleepRow = sleepRows[0];
  const sleep: SleepLog | undefined = sleepRow
    ? {
        id: sleepRow.id,
        userId: sleepRow.userId,
        localDate: sleepRow.localDate,
        timezone: sleepRow.timezone,
        bedtime: sleepRow.bedtime,
        wakeTime: sleepRow.wakeTime,
        durationMinutes: sleepRow.durationMinutes,
        quality: Math.min(5, Math.max(1, sleepRow.quality)) as SleepLog['quality'],
        createdAt: new Date(sleepRow.createdAt).toISOString(),
      }
    : undefined;

  // Weekly overview from underlying records.
  const weekDates = getRecentDates(date, 7);
  const weekStart = weekDates[0]!;
  const weekEnd = weekDates[weekDates.length - 1]!;
  const [weekMeals, weekHydration, weekActivity, weekSessions] = await Promise.all([
    db
      .select()
      .from(mealLogs)
      .where(and(eq(mealLogs.userId, userId), gte(mealLogs.localDate, weekStart), lte(mealLogs.localDate, weekEnd)))
      .all(),
    db
      .select()
      .from(hydrationLogs)
      .where(and(eq(hydrationLogs.userId, userId), gte(hydrationLogs.localDate, weekStart), lte(hydrationLogs.localDate, weekEnd)))
      .all(),
    db
      .select()
      .from(activityLogs)
      .where(and(eq(activityLogs.userId, userId), gte(activityLogs.localDate, weekStart), lte(activityLogs.localDate, weekEnd)))
      .all(),
    db
      .select()
      .from(workoutSessions)
      .where(and(eq(workoutSessions.userId, userId), gte(workoutSessions.localDate, weekStart), lte(workoutSessions.localDate, weekEnd)))
      .all(),
  ]);
  const weekMealIds = weekMeals.map((meal) => meal.id);
  const weekMealItems =
    weekMealIds.length > 0
      ? await db.select().from(mealItems).where(inArray(mealItems.mealLogId, weekMealIds)).all()
      : [];
  const itemsByMeal = new Map<string, typeof weekMealItems>();
  for (const item of weekMealItems) {
    const list = itemsByMeal.get(item.mealLogId) ?? [];
    list.push(item);
    itemsByMeal.set(item.mealLogId, list);
  }
  const weekDayStats = weekDates.map((day) => {
    const dayMeals = weekMeals
      .filter((meal) => meal.localDate === day)
      .map((meal) => rowToMealLog(meal, itemsByMeal.get(meal.id) ?? []));
    const totals = computeDailyNutrition(dayMeals, goals).consumed;
    const dayHydration = weekHydration.filter((log) => log.localDate === day);
    const dayActivity = weekActivity.find((log) => log.localDate === day);
    const hasData = dayMeals.length > 0 || dayHydration.length > 0 || Boolean(dayActivity);
    const workoutMinutes = dayActivity?.activeMinutes ?? 0;
    return {
      date: day,
      calories: totals.calories,
      calorieTarget: goals.dailyCalorieTarget,
      proteinG: totals.proteinG,
      hydrationMl: getHydrationTotal(dayHydration.map(rowToHydrationLog)),
      workoutMinutes,
      hasData,
    };
  });
  const weekly = summarizeWeek(weekDayStats, date, preferences.weekStartsOn);

  // Today's recommended workout. Personalization rules are used once normalized
  // preferences exist; seeded legacy/demo accounts keep their starter recommendation.
  const hasPersonalization = Boolean(
    (
      await db
        .select({ userId: trainingPreferences.userId })
        .from(trainingPreferences)
        .where(eq(trainingPreferences.userId, userId))
        .limit(1)
        .all()
    )[0],
  );
  let personalization: PersonalizationContext | null = null;
  if (hasPersonalization) {
    personalization = await loadPersonalizationContextForUser(db, userId, { localDate: date });
  }
  const recommended = hasPersonalization
    ? selectRecommendedWorkout(personalization!, workoutsList)
    : (preferences.ramadanModeEnabled
        ? workoutsList.find((workout) => workout.id === 'workout_ramadan_mobility') ?? workoutsList.find((workout) => workout.isRamadan)
        : workoutsList.find((workout) => workout.id === 'workout_full_body_foundation') ??
          workoutsList.find((workout) => !workout.isRamadan && workout.level === 'beginner')) ??
      workoutsList.find((workout) => !workout.isRamadan) ??
      workoutsList[0];
  const completedToday = weekSessions.filter((session) => session.localDate === date && session.status === 'completed');
  const workoutCompleted = Boolean(
    recommended && completedToday.some((session) => session.workoutId === recommended.id || session.status === 'completed'),
  );

  // Streak from activity + completed workouts.
  const recentActivity = await db
    .select()
    .from(activityLogs)
    .where(and(eq(activityLogs.userId, userId), gte(activityLogs.localDate, addDays(date, -60))))
    .all();
  const completedSessionRows = await db
    .select()
    .from(workoutSessions)
    .where(and(eq(workoutSessions.userId, userId), eq(workoutSessions.status, 'completed')))
    .all();
  const activeDates = new Set<string>();
  for (const log of recentActivity) {
    if (log.activeMinutes >= 20) activeDates.add(log.localDate);
  }
  for (const session of completedSessionRows) activeDates.add(session.localDate);
  const streakDays = calculateWorkoutStreak([...activeDates], date);

  const sortedWeights = [...weights].sort((a, b) => a.localDate.localeCompare(b.localDate));
  const latestWeight = sortedWeights[sortedWeights.length - 1];
  const previousWeight = sortedWeights[sortedWeights.length - 2];
  const weightTrendKg =
    latestWeight && previousWeight ? roundTo(latestWeight.weightKg - previousWeight.weightKg, 1) : undefined;

  const schedule: PrayerSchedule = getSamplePrayerSchedule(date, timezone);
  const next = findNextPrayer(schedule, new Date());
  const nextPrayer = next?.prayer;

  const ramadanOverview = preferences.ramadanModeEnabled
    ? getRamadanOverview({
        now: new Date(),
        preferences: await loadRamadanPreferences(db, userId, date, timezone),
        hijriOffsetDays: profile?.hijriOffsetDays ?? 0,
        hydrationMl,
        hydrationTargetMl: goals.waterTargetMl,
        challengeCompleted: Math.min(4, 6),
        challengeTotal: 6,
      })
    : undefined;

  return {
    date,
    timezone,
    isToday: date === toISODate(new Date()),
    targets: goals,
    nutrition: nutrition.consumed,
    remainingCalories: nutrition.remainingCalories,
    activityCalories: activity?.activeCalories ?? 0,
    hydrationMl,
    hydrationTargetMl: goals.waterTargetMl,
    meals,
    weightKg: latestWeight?.weightKg,
    weightTrendKg,
    activity,
    sleep,
    nextPrayer,
    prayerSchedule: schedule,
    todayWorkout: recommended,
    workoutCompleted,
    weekly,
    streakDays,
    ramadanMode: preferences.ramadanModeEnabled,
    ramadanOverview,
    unreadNotifications: Number(unreadRows[0]?.count ?? 0),
    demoNotice: 'Demonstration data calculated from local seeded records. Targets are illustrative.',
  };
}

export async function buildCoachContext(
  db: SunnahDatabase,
  userId: string,
  localDate?: string,
): Promise<CoachContext> {
  const date = localDate ?? toISODate(new Date());
  const dashboard = await buildDashboard(db, userId, date);
  const weekStart = addDays(date, -6);
  const sessions = await db
    .select()
    .from(workoutSessions)
    .where(and(eq(workoutSessions.userId, userId), gte(workoutSessions.localDate, weekStart), lte(workoutSessions.localDate, date)))
    .all();
  const workoutsCompletedThisWeek = sessions.filter((session) => session.status === 'completed').length;
  const weeklyHydrationAverageMl = Math.round(average(dashboard.weekly.map((day) => day.hydrationMl)));
  const weeklyNutritionConsistencyPercent = nutritionConsistencyPercent(
    dashboard.weekly.map((day) => ({ calories: day.calories, hasData: day.hasData })),
    dashboard.targets.dailyCalorieTarget,
  );
  return {
    displayName: (await loadProfile(db, userId))?.displayName ?? 'friend',
    caloriesConsumed: dashboard.nutrition.calories,
    calorieTarget: dashboard.targets.dailyCalorieTarget,
    proteinG: dashboard.nutrition.proteinG,
    proteinTargetG: dashboard.targets.proteinTargetG,
    carbsG: dashboard.nutrition.carbsG,
    carbsTargetG: dashboard.targets.carbTargetG,
    fatG: dashboard.nutrition.fatG,
    fatTargetG: dashboard.targets.fatTargetG,
    hydrationMl: dashboard.hydrationMl,
    hydrationTargetMl: dashboard.hydrationTargetMl,
    workoutsCompletedThisWeek,
    workoutTarget: dashboard.targets.weeklyWorkoutTarget,
    weeklyHydrationAverageMl,
    weeklyNutritionConsistencyPercent,
    weightChangeKg: dashboard.weightTrendKg,
    nextPrayer: dashboard.nextPrayer ? `${dashboard.nextPrayer.label} ${dashboard.nextPrayer.time}` : undefined,
    ramadanMode: dashboard.ramadanMode,
  };
}

