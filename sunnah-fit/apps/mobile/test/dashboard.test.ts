import { describe, expect, it } from 'vitest';
import { buildDemoDataset } from '../src/mocks/fixtures';
import { computeDashboard, weeklyNutritionConsistency } from '../src/features/dashboard/dashboardService';
import { createDefaultGoals, createDefaultPreferences, createDefaultProfile } from '../src/services/persistence';

const NOW = new Date(2026, 11, 18, 12, 0, 0);
const TODAY = '2026-12-18';

function inputs(overrides: Partial<Parameters<typeof computeDashboard>[0]> = {}) {
  const dataset = buildDemoDataset(NOW);
  const goals = createDefaultGoals();
  const preferences = createDefaultPreferences();
  const profile = createDefaultProfile();
  return {
    dataset,
    base: {
      date: TODAY,
      timezone: 'UTC',
      displayName: profile.displayName,
      hijriOffsetDays: 0,
      weekStartsOn: preferences.weekStartsOn,
      ramadanModeEnabled: preferences.ramadanModeEnabled,
      goals,
      meals: dataset.meals,
      hydrationLogs: dataset.hydration,
      weights: dataset.weights,
      activityLogs: dataset.activity,
      sleepLogs: dataset.sleep,
      workoutSessions: dataset.workoutSessions,
      unreadNotifications: 2,
      now: NOW,
      challengeProgress: dataset.challengeProgress,
      ...overrides,
    },
  };
}

describe('dashboard aggregation from underlying records', () => {
  it('matches the seeded dashboard example exactly', () => {
    const { base } = inputs();
    const dashboard = computeDashboard(base);
    expect(dashboard.targets.dailyCalorieTarget).toBe(2200);
    expect(dashboard.nutrition.calories).toBe(1340);
    expect(dashboard.remainingCalories).toBe(860);
    expect(dashboard.nutrition.proteinG).toBe(87);
    expect(dashboard.nutrition.carbsG).toBe(158);
    expect(dashboard.nutrition.fatG).toBe(42);
    expect(dashboard.hydrationMl).toBe(1250);
    expect(dashboard.hydrationTargetMl).toBe(2500);
    expect(dashboard.activityCalories).toBe(320);
    expect(dashboard.weightKg).toBe(78.4);
    expect(dashboard.weightTrendKg).toBe(-0.1);
    expect(dashboard.weekly).toHaveLength(7);
    expect(dashboard.todayWorkout?.id).toBe('workout_full_body_foundation');
    expect(dashboard.workoutCompleted).toBe(false);
    expect(dashboard.prayerSchedule?.isSample).toBe(true);
    expect(dashboard.nextPrayer).toBeTruthy();
    expect(dashboard.streakDays).toBeGreaterThanOrEqual(6);
    expect(dashboard.unreadNotifications).toBe(2);
    expect(dashboard.ramadanMode).toBe(false);
    expect(dashboard.ramadanOverview).toBeUndefined();
  });

  it('never adds activity calories to the dietary target', () => {
    const { base } = inputs();
    const dashboard = computeDashboard(base);
    expect(dashboard.remainingCalories).toBe(dashboard.targets.dailyCalorieTarget - dashboard.nutrition.calories);
    expect(dashboard.remainingCalories).not.toBe(dashboard.targets.dailyCalorieTarget - dashboard.nutrition.calories + dashboard.activityCalories);
  });

  it('returns consistent empty states with zero totals', () => {
    const { base } = inputs({
      meals: [],
      hydrationLogs: [],
      weights: [],
      activityLogs: [],
      sleepLogs: [],
      workoutSessions: [],
      unreadNotifications: 0,
    });
    const dashboard = computeDashboard(base);
    expect(dashboard.nutrition.calories).toBe(0);
    expect(dashboard.remainingCalories).toBe(2200);
    expect(dashboard.hydrationMl).toBe(0);
    expect(dashboard.weightKg).toBeUndefined();
    expect(dashboard.activity).toBeUndefined();
    expect(dashboard.weekly.every((day) => !day.hasData && !day.completed)).toBe(true);
    expect(dashboard.streakDays).toBe(0);
    expect(weeklyNutritionConsistency(dashboard.weekly, 2200)).toBe(0);
  });

  it('uses the Ramadan workout and overview when Ramadan mode is enabled', () => {
    const { base } = inputs({ ramadanModeEnabled: true });
    const dashboard = computeDashboard(base);
    expect(dashboard.ramadanMode).toBe(true);
    expect(dashboard.ramadanOverview).toBeDefined();
    expect(dashboard.ramadanOverview?.dayNumber).toBe(12);
    expect(dashboard.ramadanOverview?.isSample).toBe(true);
    expect(dashboard.ramadanOverview?.hydrationMl).toBe(1250);
    expect(dashboard.todayWorkout?.id).toBe('workout_ramadan_mobility');
    expect(dashboard.todayWorkout?.isRamadan).toBe(true);
  });

  it('derives weekly overview days from the same meal and hydration records', () => {
    const { base, dataset } = inputs();
    const dashboard = computeDashboard(base);
    const todaySummary = dashboard.weekly.find((day) => day.date === TODAY);
    expect(todaySummary?.calories).toBe(1340);
    expect(todaySummary?.proteinG).toBe(87);
    expect(todaySummary?.hydrationMl).toBe(1250);
    expect(todaySummary?.workoutMinutes).toBe(42);
    expect(todaySummary?.completed).toBe(true);
    // 7 days in the week; Dec 13–18 have seeded data (Dec 12 falls in the previous week).
    expect(dashboard.weekly.filter((day) => day.hasData).length).toBe(6);
    expect(dataset.meals.some((meal) => meal.localDate === TODAY)).toBe(true);
  });

  it('marks today’s workout complete only when a matching session was completed today', () => {
    const { base, dataset } = inputs();
    const session = dataset.workoutSessions[0]!;
    const completed = {
      ...session,
      workoutId: 'workout_full_body_foundation',
      status: 'completed' as const,
      localDate: TODAY,
    };
    const dashboard = computeDashboard({ ...base, workoutSessions: [...dataset.workoutSessions, completed] });
    expect(dashboard.workoutCompleted).toBe(true);
  });
});
