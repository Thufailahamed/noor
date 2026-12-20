import type { OnboardingData } from '@sunnahfit/shared';
import type { TranslationKey } from '@sunnahfit/shared';

export type OnboardingStepKind =
  | 'welcome'
  | 'name'
  | 'age'
  | 'gender'
  | 'height'
  | 'weight'
  | 'goal'
  | 'targetWeight'
  | 'activity'
  | 'experience'
  | 'equipment'
  | 'location'
  | 'frequency'
  | 'duration'
  | 'diet'
  | 'allergies'
  | 'cuisine'
  | 'budget'
  | 'fasting'
  | 'prayer'
  | 'sleep'
  | 'notifications'
  | 'units'
  | 'preparing'
  | 'summary';

export interface OnboardingStepDef {
  step: number;
  kind: OnboardingStepKind;
  titleKey: TranslationKey;
  bodyKey: TranslationKey;
  optional: boolean;
}

export const ONBOARDING_STEPS: OnboardingStepDef[] = [
  { step: 1, kind: 'welcome', titleKey: 'onboarding.welcome.title', bodyKey: 'onboarding.welcome.body', optional: false },
  { step: 2, kind: 'name', titleKey: 'onboarding.name.title', bodyKey: 'onboarding.name.body', optional: true },
  { step: 3, kind: 'age', titleKey: 'onboarding.age.title', bodyKey: 'onboarding.age.body', optional: true },
  { step: 4, kind: 'gender', titleKey: 'onboarding.gender.title', bodyKey: 'onboarding.gender.body', optional: true },
  { step: 5, kind: 'height', titleKey: 'onboarding.height.title', bodyKey: 'onboarding.height.body', optional: true },
  { step: 6, kind: 'weight', titleKey: 'onboarding.weight.title', bodyKey: 'onboarding.weight.body', optional: true },
  { step: 7, kind: 'goal', titleKey: 'onboarding.goal.title', bodyKey: 'onboarding.goal.body', optional: false },
  { step: 8, kind: 'targetWeight', titleKey: 'onboarding.targetWeight.title', bodyKey: 'onboarding.targetWeight.body', optional: true },
  { step: 9, kind: 'activity', titleKey: 'onboarding.activity.title', bodyKey: 'onboarding.activity.body', optional: false },
  { step: 10, kind: 'experience', titleKey: 'onboarding.experience.title', bodyKey: 'onboarding.experience.body', optional: true },
  { step: 11, kind: 'equipment', titleKey: 'onboarding.equipment.title', bodyKey: 'onboarding.equipment.body', optional: true },
  { step: 12, kind: 'location', titleKey: 'onboarding.location.title', bodyKey: 'onboarding.location.body', optional: false },
  { step: 13, kind: 'frequency', titleKey: 'onboarding.frequency.title', bodyKey: 'onboarding.frequency.body', optional: true },
  { step: 14, kind: 'duration', titleKey: 'onboarding.duration.title', bodyKey: 'onboarding.duration.body', optional: true },
  { step: 15, kind: 'diet', titleKey: 'onboarding.diet.title', bodyKey: 'onboarding.diet.body', optional: true },
  { step: 16, kind: 'allergies', titleKey: 'onboarding.allergies.title', bodyKey: 'onboarding.allergies.body', optional: true },
  { step: 17, kind: 'cuisine', titleKey: 'onboarding.cuisine.title', bodyKey: 'onboarding.cuisine.body', optional: true },
  { step: 18, kind: 'budget', titleKey: 'onboarding.budget.title', bodyKey: 'onboarding.budget.body', optional: true },
  { step: 19, kind: 'fasting', titleKey: 'onboarding.fasting.title', bodyKey: 'onboarding.fasting.body', optional: true },
  { step: 20, kind: 'prayer', titleKey: 'onboarding.prayer.title', bodyKey: 'onboarding.prayer.body', optional: true },
  { step: 21, kind: 'sleep', titleKey: 'onboarding.sleep.title', bodyKey: 'onboarding.sleep.body', optional: true },
  { step: 22, kind: 'notifications', titleKey: 'onboarding.notifications.title', bodyKey: 'onboarding.notifications.body', optional: true },
  { step: 23, kind: 'units', titleKey: 'onboarding.units.title', bodyKey: 'onboarding.units.body', optional: true },
  { step: 24, kind: 'preparing', titleKey: 'onboarding.preparing.title', bodyKey: 'onboarding.preparing.body', optional: false },
  { step: 25, kind: 'summary', titleKey: 'onboarding.summary.title', bodyKey: 'onboarding.summary.body', optional: false },
];

export function getStepDefinition(step: number): OnboardingStepDef {
  return ONBOARDING_STEPS.find((item) => item.step === step) ?? ONBOARDING_STEPS[0]!;
}

/** Conditional branching: target weight is only relevant for fat loss or muscle building. */
export function shouldSkipStep(step: number, data: OnboardingData): boolean {
  if (step === 8) {
    return !data.goal || !['lose_fat', 'build_muscle'].includes(data.goal);
  }
  return false;
}

export function getNextStep(step: number, data: OnboardingData): number {
  let next = Math.min(25, step + 1);
  while (next < 25 && shouldSkipStep(next, data)) next += 1;
  return next;
}

export function getPreviousStep(step: number, data: OnboardingData): number {
  let previous = Math.max(1, step - 1);
  while (previous > 1 && shouldSkipStep(previous, data)) previous -= 1;
  return previous;
}

/** Essential steps must have an answer before Continue is enabled. */
export function isStepValid(step: number, data: OnboardingData): boolean {
  switch (step) {
    case 7:
      return Boolean(data.goal);
    case 9:
      return Boolean(data.activityLevel);
    case 12:
      return Boolean(data.workoutLocation);
    default:
      return true;
  }
}
