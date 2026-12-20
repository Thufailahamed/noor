import type { Equipment, OnboardingData } from '@sunnahfit/shared';
import {
  activityLevelSchema,
  dietaryPreferenceSchema,
  equipmentSchema,
  experienceSchema,
  fastingSchedulePreferenceSchema,
  fitnessGoalSchema,
  foodBudgetSchema,
  personalConstraintSchema,
  ramadanFocusSchema,
  ramadanWorkoutPeriodSchema,
  trainingPreferenceSchema,
  unitsSchema,
  workoutTimeOfDaySchema,
} from '../schemas';

export type OnboardingStepId =
  | 'welcome'
  | 'personal_info'
  | 'goal'
  | 'measurements'
  | 'fitness_experience'
  | 'equipment'
  | 'workout_availability'
  | 'dietary_preferences'
  | 'cuisine_preferences'
  | 'islamic_lifestyle'
  | 'ramadan_personalization'
  | 'personal_constraints'
  | 'daily_routine'
  | 'notifications'
  | 'summary';

export type OnboardingInputType =
  | 'intro'
  | 'profile_form'
  | 'card_select'
  | 'measurement_rulers'
  | 'multi_select_cards'
  | 'equipment_grid'
  | 'schedule_selector'
  | 'diet_selector'
  | 'cuisine_gallery'
  | 'preference_toggles'
  | 'ramadan_selector'
  | 'constraint_selector'
  | 'routine_picker'
  | 'notification_selector'
  | 'summary';

export type OnboardingPersistenceTarget =
  | 'onboarding_progress'
  | 'user_profiles'
  | 'user_goals'
  | 'user_measurements'
  | 'training_preferences'
  | 'dietary_preferences'
  | 'dietary_restrictions'
  | 'cuisine_preferences'
  | 'prayer_preferences'
  | 'fasting_preferences'
  | 'ramadan_preferences'
  | 'daily_schedules'
  | 'notification_preferences';

export type OnboardingVisibilityRule =
  | 'always'
  | 'ramadan_or_fasting_enabled'
  | 'optional_only'
  | 'feature_selected';

export interface OnboardingStepDefinition {
  id: OnboardingStepId;
  title: string;
  description: string;
  inputType: OnboardingInputType;
  required: boolean;
  optional: boolean;
  visibilityRule: OnboardingVisibilityRule;
  visibility: (answers: Partial<OnboardingData>) => boolean;
  validation: (answers: Partial<OnboardingData>) => string[];
  persistenceTarget: OnboardingPersistenceTarget;
  nextStepRules: string;
  analyticsId: string;
  estimatedSeconds: number;
  section: 'welcome' | 'about' | 'fitness' | 'nutrition' | 'islamic' | 'routine' | 'summary';
}

const always = () => true;

function isValidTime(value: unknown): boolean {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function ageIsValid(age: unknown): boolean {
  return age == null || (typeof age === 'number' && Number.isFinite(age) && age >= 13 && age <= 110);
}

export const ONBOARDING_FLOW_VERSION = 3;

export const ONBOARDING_STEP_DEFINITIONS: OnboardingStepDefinition[] = [
  {
    id: 'welcome',
    title: "Let's build your personal fitness journey.",
    description:
      'Tell us a little about yourself so we can personalize your workouts, nutrition and daily routine.',
    inputType: 'intro',
    required: false,
    optional: false,
    visibilityRule: 'always',
    visibility: always,
    validation: () => [],
    persistenceTarget: 'onboarding_progress',
    nextStepRules: 'Always next to personal information.',
    analyticsId: 'onboarding_step_welcome',
    estimatedSeconds: 15,
    section: 'welcome',
  },
  {
    id: 'personal_info',
    title: 'A little about you',
    description: 'Your preferred name, age band, country, language and measurement system.',
    inputType: 'profile_form',
    required: true,
    optional: false,
    visibilityRule: 'always',
    visibility: always,
    validation: (answers) => {
      const errors: string[] = [];
      if (!answers.name?.trim() && !answers.preferredName?.trim()) errors.push('Enter your preferred name.');
      if (!ageIsValid(answers.age)) errors.push('Age must be between 13 and 110.');
      if (answers.countryCode != null && !/^[A-Za-z]{2}$/.test(answers.countryCode)) {
        errors.push('Use a two-letter country code.');
      }
      if (answers.units != null && !unitsSchema.safeParse(answers.units).success) {
        errors.push('Choose metric or imperial units.');
      }
      return errors;
    },
    persistenceTarget: 'user_profiles',
    nextStepRules: 'Always next to primary fitness goal.',
    analyticsId: 'onboarding_step_personal_info',
    estimatedSeconds: 40,
    section: 'about',
  },
  {
    id: 'goal',
    title: 'What would you like to achieve?',
    description: 'Choose one primary goal and any secondary goals. We use these to shape recommendations.',
    inputType: 'card_select',
    required: true,
    optional: false,
    visibilityRule: 'always',
    visibility: always,
    validation: (answers) => {
      if (!answers.goal) return ['Choose a primary fitness goal.'];
      if (!fitnessGoalSchema.safeParse(answers.goal).success) return ['Choose a supported fitness goal.'];
      if (answers.secondaryGoals?.some((goal) => !fitnessGoalSchema.safeParse(goal).success)) {
        return ['Choose supported secondary goals.'];
      }
      return [];
    },
    persistenceTarget: 'user_goals',
    nextStepRules: 'Target weight inside measurements appears only for weight/muscle goals and never when weight focus is disabled.',
    analyticsId: 'onboarding_step_goal',
    estimatedSeconds: 30,
    section: 'fitness',
  },
  {
    id: 'measurements',
    title: 'Your starting point',
    description: 'Height, current weight and an optional target weight stored in canonical metric units.',
    inputType: 'measurement_rulers',
    required: false,
    optional: true,
    visibilityRule: 'always',
    visibility: always,
    validation: (answers) => {
      const errors: string[] = [];
      if (answers.heightCm != null && (answers.heightCm < 100 || answers.heightCm > 250)) {
        errors.push('Height should be between 100 and 250 cm.');
      }
      if (answers.currentWeightKg != null && (answers.currentWeightKg < 25 || answers.currentWeightKg > 400)) {
        errors.push('Weight should be between 25 and 400 kg.');
      }
      if (answers.targetWeightKg != null) {
        if (answers.targetWeightKg < 25 || answers.targetWeightKg > 400) {
          errors.push('Target weight should be between 25 and 400 kg.');
        } else if (answers.age != null && answers.age < 18) {
          errors.push('Target weight goals are not available for under-18 profiles.');
        } else if (
          answers.currentWeightKg != null &&
          (answers.targetWeightKg < answers.currentWeightKg * 0.7 ||
            answers.targetWeightKg > answers.currentWeightKg * 1.5)
        ) {
          errors.push('Choose a gentle target within 30% of your current weight. Extreme targets are not supported.');
        }
      }
      return errors;
    },
    persistenceTarget: 'user_measurements',
    nextStepRules: 'Always next to fitness experience.',
    analyticsId: 'onboarding_step_measurements',
    estimatedSeconds: 40,
    section: 'fitness',
  },
  {
    id: 'fitness_experience',
    title: 'Your fitness background',
    description: 'Experience, current activity and the kinds of training you enjoy.',
    inputType: 'multi_select_cards',
    required: false,
    optional: true,
    visibilityRule: 'always',
    visibility: always,
    validation: (answers) => {
      const errors: string[] = [];
      if (answers.experience != null && !experienceSchema.safeParse(answers.experience).success) {
        errors.push('Choose a valid experience level.');
      }
      if (answers.activityLevel != null && !activityLevelSchema.safeParse(answers.activityLevel).success) {
        errors.push('Choose a valid activity level.');
      }
      if (answers.trainingPreferences?.some((item) => !trainingPreferenceSchema.safeParse(item).success)) {
        errors.push('Choose supported training preferences.');
      }
      return errors;
    },
    persistenceTarget: 'training_preferences',
    nextStepRules: 'Always next to available equipment.',
    analyticsId: 'onboarding_step_fitness_experience',
    estimatedSeconds: 35,
    section: 'fitness',
  },
  {
    id: 'equipment',
    title: 'What can you train with?',
    description: 'Select everything you can access. No equipment is a valid choice.',
    inputType: 'equipment_grid',
    required: false,
    optional: true,
    visibilityRule: 'always',
    visibility: always,
    validation: (answers) => {
      if (answers.equipment?.some((item) => !equipmentSchema.safeParse(item).success)) {
        return ['Choose supported equipment options.'];
      }
      if (answers.equipment?.includes('none') && answers.equipment.length > 1) {
        return ['No equipment cannot be combined with other equipment.'];
      }
      return [];
    },
    persistenceTarget: 'training_preferences',
    nextStepRules: 'Always next to weekly workout availability.',
    analyticsId: 'onboarding_step_equipment',
    estimatedSeconds: 25,
    section: 'fitness',
  },
  {
    id: 'workout_availability',
    title: 'When can you train?',
    description: 'Preferred days, sessions per week, session length and time of day.',
    inputType: 'schedule_selector',
    required: false,
    optional: true,
    visibilityRule: 'always',
    visibility: always,
    validation: (answers) => {
      const errors: string[] = [];
      if (answers.preferredWorkoutDays?.some((day) => !Number.isInteger(day) || day < 0 || day > 6)) {
        errors.push('Workout days must be valid weekdays.');
      }
      if (
        answers.weeklyWorkoutFrequency != null &&
        (!Number.isInteger(answers.weeklyWorkoutFrequency) ||
          answers.weeklyWorkoutFrequency < 1 ||
          answers.weeklyWorkoutFrequency > 7)
      ) {
        errors.push('Choose between 1 and 7 workouts per week.');
      }
      if (
        answers.workoutDurationMinutes != null &&
        (answers.workoutDurationMinutes < 5 || answers.workoutDurationMinutes > 240)
      ) {
        errors.push('Session length should be between 5 and 240 minutes.');
      }
      if (answers.preferredWorkoutTime != null && !workoutTimeOfDaySchema.safeParse(answers.preferredWorkoutTime).success) {
        errors.push('Choose a valid preferred training time.');
      }
      return errors;
    },
    persistenceTarget: 'training_preferences',
    nextStepRules: 'Always next to dietary preferences.',
    analyticsId: 'onboarding_step_workout_availability',
    estimatedSeconds: 30,
    section: 'fitness',
  },
  {
    id: 'dietary_preferences',
    title: 'What kind of meals do you enjoy?',
    description: 'Dietary preferences, allergies and ingredients you would rather avoid.',
    inputType: 'diet_selector',
    required: false,
    optional: true,
    visibilityRule: 'always',
    visibility: always,
    validation: (answers) => {
      const errors: string[] = [];
      if (
        answers.dietaryPreferences?.some((item) => !dietaryPreferenceSchema.safeParse(item).success)
      ) {
        errors.push('Choose supported dietary preferences.');
      }
      if (answers.foodBudget != null && !foodBudgetSchema.safeParse(answers.foodBudget).success) {
        errors.push('Choose a valid food budget preference.');
      }
      return errors;
    },
    persistenceTarget: 'dietary_preferences',
    nextStepRules: 'Always next to cuisine personalization.',
    analyticsId: 'onboarding_step_dietary_preferences',
    estimatedSeconds: 35,
    section: 'nutrition',
  },
  {
    id: 'cuisine_preferences',
    title: 'Flavours that feel like home',
    description: 'Choose cuisines you enjoy, how you prepare meals and an optional food budget.',
    inputType: 'cuisine_gallery',
    required: false,
    optional: true,
    visibilityRule: 'always',
    visibility: always,
    validation: (answers) => {
      const errors: string[] = [];
      if (answers.cuisines?.some((cuisine) => typeof cuisine !== 'string' || !cuisine.trim())) {
        errors.push('Choose valid cuisines.');
      }
      if (answers.weeklyFoodBudget != null && (answers.weeklyFoodBudget < 0 || answers.weeklyFoodBudget > 10_000_000)) {
        errors.push('Enter a valid budget amount.');
      }
      return errors;
    },
    persistenceTarget: 'cuisine_preferences',
    nextStepRules: 'Always next to optional Islamic lifestyle preferences.',
    analyticsId: 'onboarding_step_cuisine_preferences',
    estimatedSeconds: 40,
    section: 'nutrition',
  },
  {
    id: 'islamic_lifestyle',
    title: 'Would you like us to plan around your routine?',
    description: 'Optional prayer-aware scheduling, reminders, Hijri calendar and fasting support. You can skip everything.',
    inputType: 'preference_toggles',
    required: false,
    optional: true,
    visibilityRule: 'always',
    visibility: always,
    validation: (answers) => {
      if (answers.fastingSchedule?.some((item) => !fastingSchedulePreferenceSchema.safeParse(item).success)) {
        return ['Choose valid fasting preferences.'];
      }
      return [];
    },
    persistenceTarget: 'prayer_preferences',
    nextStepRules: 'Ramadan personalization appears only when Ramadan mode, Ramadan goal or Ramadan fasting is selected.',
    analyticsId: 'onboarding_step_islamic_lifestyle',
    estimatedSeconds: 40,
    section: 'islamic',
  },
  {
    id: 'ramadan_personalization',
    title: 'Your Ramadan focus',
    description: 'Choose what matters to you during Ramadan and when movement fits your day.',
    inputType: 'ramadan_selector',
    required: false,
    optional: true,
    visibilityRule: 'ramadan_or_fasting_enabled',
    visibility: (answers) =>
      Boolean(
        answers.ramadanModeEnabled ||
          answers.fastingEnabled ||
          answers.goal === 'ramadan_fitness' ||
          answers.fastingSchedule?.includes('ramadan') ||
          answers.fastingPreferences?.includes('ramadan'),
      ),
    validation: (answers) => {
      const errors: string[] = [];
      if (answers.ramadanFocus?.some((item) => !ramadanFocusSchema.safeParse(item).success)) {
        errors.push('Choose a valid Ramadan focus.');
      }
      if (answers.ramadanWorkoutPeriods?.some((item) => !ramadanWorkoutPeriodSchema.safeParse(item).success)) {
        errors.push('Choose valid workout periods.');
      }
      return errors;
    },
    persistenceTarget: 'ramadan_preferences',
    nextStepRules: 'Non-fasting days are optional and never require an explanation. Regular settings are preserved when Ramadan mode is off.',
    analyticsId: 'onboarding_step_ramadan_personalization',
    estimatedSeconds: 35,
    section: 'islamic',
  },
  {
    id: 'personal_constraints',
    title: 'Anything we should work around?',
    description: 'Optional private preferences for mobility, low-impact movement, professional guidance or avoiding weight focus.',
    inputType: 'constraint_selector',
    required: false,
    optional: true,
    visibilityRule: 'optional_only',
    visibility: always,
    validation: (answers) => {
      if (answers.constraints?.some((item) => !personalConstraintSchema.safeParse(item).success)) {
        return ['Choose supported personal preferences.'];
      }
      return [];
    },
    persistenceTarget: 'training_preferences',
    nextStepRules: 'Planning preferences change feature emphasis only. Nothing here is used for medical diagnosis.',
    analyticsId: 'onboarding_step_personal_constraints',
    estimatedSeconds: 20,
    section: 'routine',
  },
  {
    id: 'daily_routine',
    title: 'Your daily rhythm',
    description: 'Wake and sleep times, work or study hours, meal windows and gentle reminders. Night shifts are welcome.',
    inputType: 'routine_picker',
    required: false,
    optional: true,
    visibilityRule: 'optional_only',
    visibility: always,
    validation: (answers) => {
      const times = [
        answers.sleepWakeTime,
        answers.sleepBedtime,
        answers.workHoursStart,
        answers.workHoursEnd,
        answers.studyHoursStart,
        answers.studyHoursEnd,
        answers.mealTimes?.breakfast,
        answers.mealTimes?.lunch,
        answers.mealTimes?.dinner,
      ];
      if (times.some((value) => value != null && !isValidTime(value))) {
        return ['Use HH:mm for routine times.'];
      }
      if (answers.dailyStepGoal != null && (!Number.isInteger(answers.dailyStepGoal) || answers.dailyStepGoal < 0 || answers.dailyStepGoal > 100000)) {
        return ['Enter a valid daily step preference.'];
      }
      return [];
    },
    persistenceTarget: 'daily_schedules',
    nextStepRules: 'Always next to notification preferences.',
    analyticsId: 'onboarding_step_daily_routine',
    estimatedSeconds: 35,
    section: 'routine',
  },
  {
    id: 'notifications',
    title: 'Helpful reminders, only if you want them',
    description: 'Choose reminder categories. Operating system permission is requested separately after you opt in.',
    inputType: 'notification_selector',
    required: false,
    optional: true,
    visibilityRule: 'optional_only',
    visibility: always,
    validation: () => [],
    persistenceTarget: 'notification_preferences',
    nextStepRules: 'Always next to the personalized summary.',
    analyticsId: 'onboarding_step_notifications',
    estimatedSeconds: 20,
    section: 'routine',
  },
  {
    id: 'summary',
    title: 'Your personalized starting point',
    description: 'Review your goals, schedule, equipment, cuisines and optional faith preferences. Edit anything before starting.',
    inputType: 'summary',
    required: true,
    optional: false,
    visibilityRule: 'always',
    visibility: always,
    validation: (answers) => ONBOARDING_STEP_DEFINITIONS.filter((step) => step.id !== 'summary' && step.visibility(answers)).flatMap((step) => step.required ? step.validation(answers) : []),
    persistenceTarget: 'onboarding_progress',
    nextStepRules: 'Terminal step. Completing persists profile, preferences and marks onboarding complete.',
    analyticsId: 'onboarding_step_summary',
    estimatedSeconds: 20,
    section: 'summary',
  },
];

export function getRelevantOnboardingSteps(answers: Partial<OnboardingData>): OnboardingStepDefinition[] {
  return ONBOARDING_STEP_DEFINITIONS.filter((step) => step.visibility(answers));
}

export function getOnboardingStepDefinition(stepId: OnboardingStepId): OnboardingStepDefinition {
  const found = ONBOARDING_STEP_DEFINITIONS.find((step) => step.id === stepId);
  if (!found) throw new Error(`Unknown onboarding step: ${stepId}`);
  return found;
}

export function validateOnboardingStep(stepId: OnboardingStepId, answers: Partial<OnboardingData>) {
  const errors = getOnboardingStepDefinition(stepId).validation(answers);
  return { valid: errors.length === 0, errors };
}

export function getOnboardingFlowSummary(
  answers: Partial<OnboardingData>,
  currentStepId?: string,
  completedStepIds: string[] = [],
  skippedStepIds: string[] = [],
) {
  const steps = getRelevantOnboardingSteps(answers);
  const resolvedCurrent =
    steps.find((step) => step.id === currentStepId) ??
    steps.find((step) => !completedStepIds.includes(step.id) && !skippedStepIds.includes(step.id)) ??
    steps[steps.length - 1]!;
  const currentIndex = steps.findIndex((step) => step.id === resolvedCurrent.id);
  const completedCount = steps.filter((step) => completedStepIds.includes(step.id) || skippedStepIds.includes(step.id)).length;
  const estimatedSeconds = steps.reduce((total, step) => total + step.estimatedSeconds, 0);
  return {
    steps,
    currentStep: resolvedCurrent,
    currentIndex,
    currentStepNumber: currentIndex + 1,
    totalSteps: steps.length,
    completedCount,
    progress: steps.length > 0 ? Math.min(1, Math.max(0, completedCount / steps.length)) : 0,
    estimatedMinutes: Math.max(1, Math.round(estimatedSeconds / 60)),
    estimatedSeconds,
    remainingMinutes: Math.max(
      1,
      Math.round(
        steps.slice(currentIndex).reduce((total, step) => total + step.estimatedSeconds, 0) / 60,
      ),
    ),
  };
}

export function getNextOnboardingStep(
  currentStepId: string,
  answers: Partial<OnboardingData>,
): OnboardingStepDefinition | null {
  const steps = getRelevantOnboardingSteps(answers);
  const index = steps.findIndex((step) => step.id === currentStepId);
  if (index < 0) return steps[0] ?? null;
  return steps[index + 1] ?? null;
}

export function getPreviousOnboardingStep(
  currentStepId: string,
  answers: Partial<OnboardingData>,
): OnboardingStepDefinition | null {
  const steps = getRelevantOnboardingSteps(answers);
  const index = steps.findIndex((step) => step.id === currentStepId);
  if (index <= 0) return null;
  return steps[index - 1] ?? null;
}

/** Resolves a persisted step id against the current conditional flow. */
export function resolveOnboardingStepId(
  answers: Partial<OnboardingData>,
  options: { stepId?: string; stepNumber?: number; completedStepIds?: string[]; skippedStepIds?: string[] } = {},
): OnboardingStepId {
  const steps = getRelevantOnboardingSteps(answers);
  if (options.stepId && steps.some((step) => step.id === options.stepId)) {
    return options.stepId as OnboardingStepId;
  }
  // A previously visible step can become hidden when earlier answers change.
  // Resume at the nearest still-visible step after (or before) it instead of restarting.
  if (options.stepId) {
    const fullIndex = ONBOARDING_STEP_DEFINITIONS.findIndex((step) => step.id === options.stepId);
    if (fullIndex >= 0) {
      const after = ONBOARDING_STEP_DEFINITIONS.slice(fullIndex + 1).find((step) =>
        steps.some((visible) => visible.id === step.id),
      );
      if (after) return after.id;
      const before = [...ONBOARDING_STEP_DEFINITIONS.slice(0, fullIndex)]
        .reverse()
        .find((step) => steps.some((visible) => visible.id === step.id));
      if (before) return before.id;
    }
  }
  if (options.stepNumber != null && options.stepNumber >= 1) {
    const byNumber = steps[Math.min(steps.length, Math.round(options.stepNumber)) - 1];
    if (byNumber) return byNumber.id;
  }
  const next = steps.find(
    (step) => !options.completedStepIds?.includes(step.id) && !options.skippedStepIds?.includes(step.id),
  );
  return (next ?? steps[steps.length - 1] ?? steps[0]!).id;
}

/** Selecting "no equipment" clears incompatible equipment choices. */
export function normalizeEquipmentSelection(current: Equipment[], option: Equipment): Equipment[] {
  const selected = new Set(current);
  if (selected.has(option)) {
    selected.delete(option);
    return [...selected];
  }
  if (option === 'none') return ['none'];
  selected.delete('none');
  selected.add(option);
  return [...selected];
}

export type OnboardingAnalyticsAction =
  | 'step_viewed'
  | 'step_completed'
  | 'step_skipped'
  | 'resumed';

/**
 * Generic analytics payloads use stable identifiers only — never answers or health values.
 */
export function getOnboardingAnalyticsEvent(stepId: OnboardingStepId, action: OnboardingAnalyticsAction) {
  const step = getOnboardingStepDefinition(stepId);
  const eventName =
    action === 'step_viewed'
      ? 'onboarding_step_viewed'
      : action === 'step_completed'
        ? 'onboarding_step_completed'
        : action === 'step_skipped'
          ? 'onboarding_step_skipped'
          : 'onboarding_resumed';
  return {
    name: eventName,
    properties: {
      step_id: step.id,
      step_number: ONBOARDING_STEP_DEFINITIONS.findIndex((item) => item.id === step.id) + 1,
    },
  };
}
