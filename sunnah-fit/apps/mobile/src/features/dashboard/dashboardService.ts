import {
  WORKOUT_CATALOG,
  getRecentDates,
  getWeekDates,
  roundTo,
  summarizeWeek,
  toISODate,
  type ActivityLog,
  type DashboardSummary,
  type HydrationLog,
  type MealLog,
  type RamadanPreferences,
  type SleepLog,
  type UserGoals,
  type WeightLog,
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
import {
  getDashboardConfiguration,
  selectRecommendedWorkout,
  type PersonalizationContext,
} from '@sunnahfit/personalization';

export interface DashboardInputs {
  date: string;
  timezone: string;
  displayName: string;
  hijriOffsetDays: number;
  weekStartsOn: 0 | 1 | 6;
  ramadanModeEnabled: boolean;
  goals: UserGoals;
  meals: MealLog[];
  hydrationLogs: HydrationLog[];
  weights: WeightLog[];
  activityLogs: ActivityLog[];
  sleepLogs: SleepLog[];
  workoutSessions: WorkoutSession[];
  unreadNotifications: number;
  now?: Date;
  ramadanPreferences?: RamadanPreferences;
  challengeProgress?: Record<string, number>;
  personalization?: PersonalizationContext;
}

const RAMADAN_CHALLENGE_KEYS = [
  'ramadan_gentle_movement',
  'ramadan_hydration',
  'ramadan_suhoor',
  'daily_move',
  'weekly_workouts',
  'weekly_logging',
];

/**
 * Pure dashboard aggregation. Every value is derived from underlying records
 * so the dashboard, nutrition and progress screens always agree.
 */
export function computeDashboard(input: DashboardInputs): DashboardSummary {
  const now = input.now ?? new Date();
  const { date, goals } = input;
  const mealsForDate = input.meals.filter((meal) => meal.localDate === date);
  const hydrationForDate = input.hydrationLogs.filter((log) => log.localDate === date);
  const hydrationMl = getHydrationTotal(hydrationForDate);
  const nutrition = computeDailyNutrition(mealsForDate, goals);
  const sortedWeights = [...input.weights].sort((a, b) => a.localDate.localeCompare(b.localDate));
  const latestWeight = sortedWeights[sortedWeights.length - 1];
  const previousWeight = sortedWeights[sortedWeights.length - 2];
  const activity = input.activityLogs.find((log) => log.localDate === date);
  const sleep = input.sleepLogs.find((log) => log.localDate === date);

  const weekDates = getWeekDates(date, input.weekStartsOn);
  const weekStats = weekDates.map((day) => {
    const dayMeals = input.meals.filter((meal) => meal.localDate === day);
    const dayHydration = input.hydrationLogs.filter((log) => log.localDate === day);
    const dayActivity = input.activityLogs.find((log) => log.localDate === day);
    const totals = computeDailyNutrition(dayMeals, goals).consumed;
    const hasData = dayMeals.length > 0 || dayHydration.length > 0 || Boolean(dayActivity);
    return {
      date: day,
      calories: totals.calories,
      calorieTarget: goals.dailyCalorieTarget,
      proteinG: totals.proteinG,
      hydrationMl: getHydrationTotal(dayHydration),
      workoutMinutes: dayActivity?.activeMinutes ?? 0,
      hasData,
    };
  });
  const weekly = summarizeWeek(weekStats, date, input.weekStartsOn);

  const personalizationConfig = input.personalization ? getDashboardConfiguration(input.personalization) : null;
  const ramadanActive = personalizationConfig
    ? personalizationConfig.ramadanEnabled
    : input.ramadanModeEnabled;
  const legacyWorkout = input.ramadanModeEnabled
    ? WORKOUT_CATALOG.find((workout) => workout.id === 'workout_ramadan_mobility')
    : WORKOUT_CATALOG.find((workout) => workout.id === 'workout_full_body_foundation') ??
      WORKOUT_CATALOG.find((workout) => !workout.isRamadan);
  const todayWorkout = input.personalization
    ? selectRecommendedWorkout(input.personalization) ?? legacyWorkout
    : legacyWorkout;
  const completedSessions = input.workoutSessions.filter((session) => session.status === 'completed');
  const workoutCompleted = completedSessions.some(
    (session) => session.localDate === date && (!todayWorkout || session.workoutId === todayWorkout.id),
  );

  const activeDates = new Set<string>();
  for (const log of input.activityLogs) {
    if (log.activeMinutes >= 20) activeDates.add(log.localDate);
  }
  for (const session of completedSessions) activeDates.add(session.localDate);
  const streakDays = calculateWorkoutStreak([...activeDates], date);

  const schedule = getSamplePrayerSchedule(date, input.timezone);
  const prayerVisible = personalizationConfig ? personalizationConfig.visibleSections.prayer : true;
  const nextPrayer = prayerVisible ? findNextPrayer(schedule, now)?.prayer : undefined;

  const ramadanPreferences =
    input.ramadanPreferences ?? getSampleRamadanPreferences(date, input.timezone);
  const challengeCompleted = RAMADAN_CHALLENGE_KEYS.filter(
    (key) => (input.challengeProgress?.[key] ?? 0) > 0,
  ).length;
  const ramadanOverview = ramadanActive
    ? getRamadanOverview({
        now,
        preferences: ramadanPreferences,
        hijriOffsetDays: input.hijriOffsetDays,
        hydrationMl,
        hydrationTargetMl: goals.waterTargetMl,
        challengeCompleted,
        challengeTotal: RAMADAN_CHALLENGE_KEYS.length,
      })
    : undefined;

  return {
    date,
    timezone: input.timezone,
    isToday: date === toISODate(now),
    targets: goals,
    nutrition: nutrition.consumed,
    remainingCalories: nutrition.remainingCalories,
    activityCalories: activity?.activeCalories ?? 0,
    hydrationMl,
    hydrationTargetMl: goals.waterTargetMl,
    meals: mealsForDate,
    weightKg: personalizationConfig && !personalizationConfig.visibleSections.weightFocus ? undefined : latestWeight?.weightKg,
    weightTrendKg:
      latestWeight && previousWeight
        ? roundTo(latestWeight.weightKg - previousWeight.weightKg, 1)
        : undefined,
    activity,
    sleep,
    nextPrayer,
    prayerSchedule: prayerVisible ? schedule : undefined,
    todayWorkout,
    workoutCompleted,
    weekly,
    streakDays,
    ramadanMode: ramadanActive,
    ramadanOverview,
    unreadNotifications: input.unreadNotifications,
    demoNotice: 'Demonstration data calculated from your local records. Targets are illustrative.',
  };
}

export function weeklyNutritionConsistency(weekly: DashboardSummary['weekly'], targetCalories: number): number {
  return nutritionConsistencyPercent(
    weekly.map((day) => ({ calories: day.calories, hasData: day.hasData })),
    targetCalories,
  );
}

export function rangeDates(endDate: string, count: number): string[] {
  return getRecentDates(endDate, count);
}

export { weekStartEnd };
function weekStartEnd(dates: string[]): { start: string; end: string } {
  return { start: dates[0] ?? '', end: dates[dates.length - 1] ?? '' };
}
