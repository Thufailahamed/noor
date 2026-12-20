import type {
  Equipment,
  FitnessGoal,
  OnboardingData,
  UserGoals,
  UserPreferences,
  UserProfile,
} from '@sunnahfit/shared';
import type { PersonalizationProfileInput, UserPersonalProfile } from '../types';
import { buildPersonalizationContext } from '../rules';

/** Canonical conversion from onboarding answers to the Phase 3 personal profile. */
export function onboardingDataToPersonalProfile(
  data: Partial<OnboardingData>,
  base?: Partial<PersonalizationProfileInput>,
): UserPersonalProfile {
  return buildPersonalizationContext({
    profile: base?.profile,
    appPreferences: base?.appPreferences,
    goals: base?.goals,
    onboarding: {
      completed: base?.onboarding?.completed ?? false,
      data: data as Record<string, unknown>,
    },
  }).profile;
}

export function onboardingDataToGoals(data: Partial<OnboardingData>, current?: Partial<UserGoals>): Partial<UserGoals> {
  const patch: Partial<UserGoals> = {};
  if (data.goal) patch.objective = data.goal;
  if (data.targetWeightKg != null) patch.targetWeightKg = data.targetWeightKg;
  if (data.weeklyWorkoutFrequency != null) patch.weeklyWorkoutTarget = data.weeklyWorkoutFrequency;
  return { ...patch, isDemoTargets: current?.isDemoTargets ?? true };
}

export function onboardingDataToProfilePatch(data: Partial<OnboardingData>): Partial<UserProfile> {
  const patch: Partial<UserProfile> = {};
  if (data.preferredName?.trim() || data.name?.trim()) {
    patch.displayName = (data.preferredName ?? data.name)!.trim();
    patch.preferredName = (data.preferredName ?? data.name)!.trim();
  }
  if (data.countryCode) patch.countryCode = data.countryCode.toUpperCase();
  if (data.age != null) patch.age = data.age;
  if (data.gender != null) patch.gender = data.gender;
  if (data.heightCm != null) patch.heightCm = data.heightCm;
  if (data.language != null) patch.locale = data.language;
  return patch;
}

export function onboardingDataToPreferencesPatch(data: Partial<OnboardingData>): Partial<UserPreferences> {
  const patch: Partial<UserPreferences> = {};
  if (data.units) patch.units = data.units;
  if (data.ramadanModeEnabled != null) patch.ramadanModeEnabled = data.ramadanModeEnabled;
  if (data.hijriCalendarEnabled != null) patch.hijriDateEnabled = data.hijriCalendarEnabled;
  return patch;
}

/**
 * Resolves guest-vs-account preference conflicts without silent overwrites.
 * Existing account values win unless the account value is missing; every
 * conflict is reported so the client can explain what was preserved.
 */
export function resolvePreferenceConflict<T>(
  accountValue: T | undefined,
  guestValue: T | undefined,
  field: string,
): { value: T | undefined; winner: 'account' | 'guest' | 'none'; conflict: boolean } {
  if (accountValue === undefined && guestValue === undefined) {
    return { value: undefined, winner: 'none', conflict: false };
  }
  if (accountValue === undefined) return { value: guestValue, winner: 'guest', conflict: false };
  if (guestValue === undefined) return { value: accountValue, winner: 'account', conflict: false };
  const conflict = JSON.stringify(accountValue) !== JSON.stringify(guestValue);
  if (conflict) {
    void field;
    return { value: accountValue, winner: 'account', conflict: true };
  }
  return { value: accountValue, winner: 'account', conflict: false };
}

/** Deterministic conversion helper used by guest conversion previews. */
export function summarizeGuestTransfer(data: {
  meals?: unknown[];
  hydration?: unknown[];
  weights?: unknown[];
  fastingLogs?: unknown[];
  workoutSessions?: unknown[];
}) {
  const counts = {
    meals: data.meals?.length ?? 0,
    hydration: data.hydration?.length ?? 0,
    weights: data.weights?.length ?? 0,
    fastingLogs: data.fastingLogs?.length ?? 0,
    workoutSessions: data.workoutSessions?.length ?? 0,
  };
  const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
  return { counts, total };
}

export function normalizeEquipmentList(values: Equipment[]): Equipment[] {
  const unique = [...new Set(values)];
  return unique.includes('none') ? ['none'] : unique;
}

export function hasWeightFocusedGoal(goal?: FitnessGoal): boolean {
  return goal === 'lose_fat' || goal === 'build_muscle';
}
