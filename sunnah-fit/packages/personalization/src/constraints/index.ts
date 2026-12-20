import type { PersonalConstraint } from '@sunnahfit/shared';
import type { PersonalizationContext, PersonalConstraints } from '../types';

export function buildPersonalConstraints(items: PersonalConstraint[]): PersonalConstraints {
  const set = new Set(items);
  return {
    items: [...set],
    limitedMobility: set.has('limited_mobility'),
    lowImpactPreferred: set.has('prefer_low_impact') || set.has('limited_mobility'),
    avoidWeightFocus: set.has('avoid_weight_focus'),
    avoidAutomatedTargets: set.has('avoid_automated_targets'),
    hasProfessionalGuidance: set.has('professional_dietary_guidance'),
    hasExerciseRestrictions: set.has('exercise_restrictions'),
  };
}

/**
 * Constraints are advisory planning preferences. They never diagnose, score
 * or prevent access to general tracking features.
 */
export function applyPersonalConstraints(context: PersonalizationContext) {
  const constraints = context.profile.constraints;
  const hiddenFeatures: string[] = [];
  if (constraints.avoidWeightFocus) hiddenFeatures.push('weight_focus', 'weight_targets', 'weight_trend');
  if (constraints.avoidAutomatedTargets || constraints.hasProfessionalGuidance) hiddenFeatures.push('automated_nutrition_targets');
  if (constraints.limitedMobility) hiddenFeatures.push('high_impact_exercise');
  if (constraints.hasExerciseRestrictions) hiddenFeatures.push('advanced_workouts');
  return {
    hiddenFeatures,
    prioritizeLowImpact: constraints.lowImpactPreferred || constraints.limitedMobility,
    showGeneralTracking: true,
    requiresProfessionalGuidance: constraints.hasProfessionalGuidance || constraints.hasExerciseRestrictions,
    note: 'Sunnah Fit does not diagnose conditions or create treatment plans. General tracking remains available.',
  };
}
