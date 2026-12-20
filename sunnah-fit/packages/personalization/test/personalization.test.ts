import { describe, expect, it } from 'vitest';
import { FOOD_CATALOG, WORKOUT_CATALOG, WORKOUT_PROGRAM_CATALOG } from '@sunnahfit/shared';
import {
  buildPersonalizationContext,
  filterFoodsByPreferences,
  filterWorkouts,
  getDashboardConfiguration,
  getMissingProfileInformation,
  getOnboardingFlowSummary,
  getPreferredCuisineOrder,
  getPreferredMealCategories,
  getProfileCompletionPercent,
  getRamadanConfiguration,
  getRelevantOnboardingSteps,
  getVisibleDashboardSections,
  getWorkoutAvailability,
  normalizeEquipmentSelection,
  resolveOnboardingStepId,
  selectRecommendedWorkout,
  summarizeGuestTransfer,
  toCanonicalMeasurements,
  validateOnboardingStep,
} from '../src';

const baseInput = (data: Record<string, unknown>, preferencesSnapshot = {}) =>
  buildPersonalizationContext(
    {
      profile: { displayName: 'Thufail', timezone: 'Asia/Colombo', locale: 'en' },
      appPreferences: { units: 'metric', language: 'en' },
      onboarding: { completed: true, data },
      preferencesSnapshot,
    },
    { now: new Date('2026-12-18T08:00:00.000Z'), localDate: '2026-12-18' },
  );

describe('personalized onboarding flow', () => {
  it('shows an adaptive flow of 14–15 screens and hides Ramadan step when not selected', () => {
    const base = getRelevantOnboardingSteps({ name: 'Thufail' });
    expect(base.length).toBe(14);
    expect(base.map((step) => step.id)).not.toContain('ramadan_personalization');
    const ramadan = getRelevantOnboardingSteps({
      name: 'Thufail',
      ramadanModeEnabled: true,
    });
    expect(ramadan.map((step) => step.id)).toContain('ramadan_personalization');
    expect(ramadan.length).toBe(15);
  });

  it('recalculates remaining flow when answers change', () => {
    const flow = getOnboardingFlowSummary({ goal: 'general_wellness' }, 'goal');
    expect(flow.totalSteps).toBe(14);
    expect(flow.currentStep.id).toBe('goal');
    expect(flow.currentStepNumber).toBe(3);
    expect(flow.estimatedMinutes).toBeGreaterThanOrEqual(4);
    const withRamadan = getOnboardingFlowSummary(
      { goal: 'ramadan_fitness', ramadanModeEnabled: true },
      'islamic_lifestyle',
    );
    expect(withRamadan.totalSteps).toBe(15);
    const next = withRamadan.steps[withRamadan.currentIndex + 1]?.id;
    expect(next).toBe('ramadan_personalization');
  });

  it('resumes safely to a visible step after earlier answers change', () => {
    expect(
      resolveOnboardingStepId({ name: 'Aisha' }, { stepId: 'ramadan_personalization' }),
    ).toBe('personal_constraints');
    expect(
      resolveOnboardingStepId(
        { name: 'Aisha', ramadanModeEnabled: true },
        { stepId: 'ramadan_personalization' },
      ),
    ).toBe('ramadan_personalization');
    expect(resolveOnboardingStepId({}, { stepNumber: 2 })).toBe('personal_info');
    expect(
      resolveOnboardingStepId(
        {},
        { completedStepIds: ['welcome', 'personal_info'], skippedStepIds: [] },
      ),
    ).toBe('goal');
  });

  it('validates required and optional fields and skips optional answers', () => {
    expect(validateOnboardingStep('personal_info', {}).valid).toBe(false);
    expect(validateOnboardingStep('personal_info', { name: 'Aisha', age: 29 }).valid).toBe(true);
    expect(validateOnboardingStep('personal_info', { name: 'Aisha', age: 12 }).valid).toBe(false);
    expect(validateOnboardingStep('goal', {}).valid).toBe(false);
    expect(validateOnboardingStep('goal', { goal: 'improve_strength' }).valid).toBe(true);
    expect(validateOnboardingStep('measurements', {}).valid).toBe(true);
    expect(validateOnboardingStep('notifications', {}).valid).toBe(true);
    expect(validateOnboardingStep('summary', { name: 'Aisha', age: 29 }).valid).toBe(false);
    expect(validateOnboardingStep('summary', { name: 'Aisha', age: 29, goal: 'maintain' }).valid).toBe(true);
  });

  it('resolves conflicting equipment selection', () => {
    expect(normalizeEquipmentSelection(['dumbbells'], 'none')).toEqual(['none']);
    expect(normalizeEquipmentSelection(['none'], 'mat')).toEqual(['mat']);
    expect(normalizeEquipmentSelection(['none'], 'dumbbells')).toEqual(['dumbbells']);
    expect(normalizeEquipmentSelection(['dumbbells', 'mat'], 'barbells')).toEqual([
      'dumbbells',
      'mat',
      'barbells',
    ]);
    expect(normalizeEquipmentSelection(['mat'], 'mat')).toEqual([]);
  });
});

describe('personalization rules', () => {
  it('filters home workouts to available equipment', () => {
    const context = baseInput({
      goal: 'general_wellness',
      workoutLocation: 'home',
      trainingPreferences: ['home'],
      equipment: ['none'],
      experience: 'beginner',
    });
    const workouts = filterWorkouts(context, WORKOUT_CATALOG);
    expect(workouts.length).toBeGreaterThan(0);
    for (const workout of workouts) {
      expect(workout.location).not.toBe('gym');
      expect(workout.equipment.every((item) => item === 'none' || item === 'mat')).toBe(true);
    }
    const recommended = selectRecommendedWorkout(context, WORKOUT_CATALOG);
    expect(recommended).toBeDefined();
    expect(recommended?.location).toBe('home');
  });

  it('prioritizes cuisines and meal categories selected by the user', () => {
    const context = baseInput({
      goal: 'build_muscle',
      cuisines: ['Sri Lankan', 'Pakistani'],
      dietaryPreferences: ['halal', 'high_protein'],
      foodBudget: 'budget',
      trainingPreferences: ['home'],
      equipment: ['none'],
    });
    const cuisines = getPreferredCuisineOrder(context);
    expect(cuisines.slice(0, 2)).toEqual(['South Asian', 'Sri Lankan']);
    const categories = getPreferredMealCategories(context);
    expect(categories).toContain('high_protein');
    expect(categories).toContain('budget');
    const foods = filterFoodsByPreferences(FOOD_CATALOG, context);
    expect(foods[0]?.cuisine).toBeDefined();
    expect(foods.slice(0, 5).some((food) => food.cuisine === 'South Asian')).toBe(true);
  });

  it('hides the prayer card and weight focus when disabled', () => {
    const context = baseInput({
      goal: 'healthy_habits',
      prayerIntegration: false,
      prayerVisibility: false,
      constraints: ['avoid_weight_focus'],
    });
    const sections = getVisibleDashboardSections(context);
    expect(sections.prayer).toBe(false);
    expect(sections.weightFocus).toBe(false);
    expect(sections.workout).toBe(true);
    const config = getDashboardConfiguration(context);
    expect(config.visibleSections.prayer).toBe(false);
    expect(config.avoidWeightFocus).toBe(true);
    expect(config.guidanceNotes.join(' ')).toContain('Weight-focused cards are hidden');
  });

  it('enables Ramadan configuration only when selected and preserves regular preferences when disabled', () => {
    const regular = baseInput({ goal: 'maintain' });
    expect(getRamadanConfiguration(regular).enabled).toBe(false);
    expect(getRamadanConfiguration(regular).preserveRegularSettings).toBe(true);
    const ramadan = baseInput({
      goal: 'ramadan_fitness',
      ramadanModeEnabled: true,
      ramadanFocus: ['maintain_fitness', 'hydration'],
      ramadanWorkoutPeriods: ['after_iftar'],
      ramadanNonFastingDays: [3, 17],
      preferredWorkoutDays: [1, 3, 5],
      weeklyWorkoutFrequency: 5,
      workoutDurationMinutes: 30,
    });
    const config = getRamadanConfiguration(ramadan);
    expect(config.enabled).toBe(true);
    expect(config.workoutPeriods).toEqual(['after_iftar']);
    expect(config.nonFastingDays).toEqual([3, 17]);
    expect(config.workoutsAllowed).toBe(true);
    const availability = getWorkoutAvailability(ramadan);
    expect(availability.ramadanAdjusted).toBe(true);
    expect(availability.timeOfDay).toBe('evening');
    expect(availability.workoutsPerWeek).toBe(5);
    const recommended = selectRecommendedWorkout(ramadan);
    expect(recommended?.isRamadan).toBe(true);
    expect(WORKOUT_PROGRAM_CATALOG.some((program) => program.isRamadan)).toBe(true);
  });

  it('does not schedule workouts when Ramadan period is none', () => {
    const context = baseInput({
      ramadanModeEnabled: true,
      ramadanWorkoutPeriods: ['none'],
      ramadanFocus: ['stay_active'],
      weeklyWorkoutFrequency: 4,
      preferredWorkoutDays: [1, 2, 3, 4],
    });
    const config = getRamadanConfiguration(context);
    expect(config.workoutsAllowed).toBe(false);
    expect(config.adjustedWorkoutPeriods).toEqual([]);
  });

  it('applies minor and professional constraint guardrails without blocking tracking', () => {
    const context = baseInput({
      age: 15,
      goal: 'lose_fat',
      constraints: ['professional_dietary_guidance', 'avoid_automated_targets', 'prefer_low_impact'],
    });
    const config = getDashboardConfiguration(context);
    expect(config.isMinor).toBe(true);
    expect(config.guidanceNotes.join(' ')).toContain('Age-appropriate');
    expect(config.guidanceNotes.join(' ')).toContain('Automated nutrition targets are hidden');
    expect(config.avoidWeightFocus).toBe(false);
    const workout = selectRecommendedWorkout(context);
    expect(workout?.level).not.toBe('advanced');
  });

  it('converts imperial display values to canonical metric values without losing precision', () => {
    const canonical = toCanonicalMeasurements(
      { heightFt: 5, heightIn: 9, weightLb: 172.4, targetWeightLb: 160 },
      'imperial',
    );
    expect(canonical.heightCm).toBeCloseTo(175.3, 1);
    expect(canonical.currentWeightKg).toBeCloseTo(78.2, 1);
    expect(canonical.targetWeightKg).toBeCloseTo(72.6, 1);
  });

  it('reports missing profile fields and completion percentage', () => {
    const empty = buildPersonalizationContext({
      profile: { displayName: 'Friend' },
      onboarding: { completed: false, data: {} },
    });
    const missing = getMissingProfileInformation(empty);
    expect(missing.some((item) => item.field === 'fitnessGoal')).toBe(true);
    expect(getProfileCompletionPercent(empty)).toBeLessThan(100);
    const complete = baseInput({
      name: 'Thufail',
      countryCode: 'LK',
      goal: 'maintain',
      experience: 'beginner',
      activityLevel: 'moderate',
      trainingPreferences: ['home'],
      preferredWorkoutDays: [1, 3, 5],
      dietaryPreferences: ['halal'],
      cuisines: ['Sri Lankan'],
    });
    expect(getProfileCompletionPercent(complete)).toBe(100);
  });

  it('provides empty-profile fallbacks and guest transfer summaries', () => {
    const empty = buildPersonalizationContext({});
    const config = getDashboardConfiguration(empty);
    expect(config.greetingName).toBe('friend');
    expect(config.units).toBe('metric');
    expect(config.visibleSections.nutrition).toBe(true);
    expect(summarizeGuestTransfer({ meals: [1, 2], hydration: [1], weights: [] })).toEqual({
      counts: { meals: 2, hydration: 1, weights: 0, fastingLogs: 0, workoutSessions: 0 },
      total: 3,
    });
  });
});
