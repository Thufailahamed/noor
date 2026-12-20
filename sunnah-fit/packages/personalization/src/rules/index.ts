import {
  ALLERGY_OPTIONS,
  CUISINE_CATALOG,
  DEFAULT_DASHBOARD_LAYOUT,
  DEFAULT_NOTIFICATION_PREFS,
  GOAL_OPTIONS,
  PERSONAL_CONSTRAINT_OPTIONS,
  RAMADAN_FOCUS_OPTIONS,
  WORKOUT_CATALOG,
  WORKOUT_TIME_OPTIONS,
  cmToFeetInches,
  feetInchesToCm,
  kgToLb,
  lbToKg,
  roundTo,
  type DashboardCardSetting,
  type Equipment,
  type FitnessGoal,
  type Food,
  type MeasurementUnits,
  type OnboardingData,
  type OnboardingProgress,
  type RamadanWorkoutPeriod,
  type UserGoals,
  type UserPreferences,
  type UserProfile,
  type WeeklyDaySummary,
  type Workout,
  type WorkoutTimeOfDay,
} from '@sunnahfit/shared';
import type {
  CuisinePreferences,
  DailySchedule,
  DashboardConfiguration,
  DashboardSectionVisibility,
  DietaryRestrictions,
  EquipmentPreferences,
  FastingPreferences,
  FitnessGoalProfile,
  MissingProfileField,
  NotificationPreferences,
  NutritionPreferences,
  PersonalConstraints,
  PersonalMeasurements,
  PersonalizationContext,
  PersonalizationProfileInput,
  PrayerPreferences,
  RamadanConfiguration,
  RamadanPreferences,
  TrainingPreferences,
  UserPersonalProfile,
  WorkoutAvailability,
} from '../types';

function asStringArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function asNumberArray(value: unknown): number[] {
  return Array.isArray(value)
    ? value.filter((item): item is number => typeof item === 'number' && Number.isFinite(item))
    : [];
}

function asNumber(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/** Age bands are used to avoid unnecessary birth-date collection. */
export function ageBandFor(age?: number): string | undefined {
  if (age == null) return undefined;
  if (age < 18) return '13-17';
  if (age < 25) return '18-24';
  if (age < 35) return '25-34';
  if (age < 45) return '35-44';
  if (age < 55) return '45-54';
  if (age < 65) return '55-64';
  return '65+';
}

export function isMinorAge(age?: number): boolean {
  return age != null && age < 18;
}

const DEFAULT_NOTIFICATION_CATEGORIES = { ...DEFAULT_NOTIFICATION_PREFS };

function buildFromInput(input: PersonalizationProfileInput): UserPersonalProfile {
  const data = (input.onboarding?.data ?? {}) as Partial<OnboardingData>;
  const profile = input.profile ?? {};
  const appPrefs = input.appPreferences ?? {};
  const snapshot = input.preferencesSnapshot ?? {};
  const age = asNumber(data.age) ?? profile.age;
  const isMinor = isMinorAge(age);
  const constraintsItems = asStringArray(data.constraints) as PersonalConstraints['items'];
  const avoidWeightFocus =
    snapshot.constraints?.avoidWeightFocus ??
    (typeof data.avoidWeightFocus === 'boolean' ? data.avoidWeightFocus : constraintsItems.includes('avoid_weight_focus'));
  const avoidAutomatedTargets =
    snapshot.constraints?.avoidAutomatedTargets ?? constraintsItems.includes('avoid_automated_targets');
  const lowImpact =
    snapshot.constraints?.lowImpactPreferred ?? constraintsItems.includes('prefer_low_impact');
  const limitedMobility =
    snapshot.constraints?.limitedMobility ?? constraintsItems.includes('limited_mobility');
  const resolvedTimezone =
    profile.timezone ?? snapshot.dailySchedule?.timezone ?? snapshot.prayer?.timezone ?? 'UTC';
  const dietaryPreferences = (snapshot.nutrition?.dietaryPreferences ??
    data.dietaryPreferences ??
    ['halal']) as NutritionPreferences['dietaryPreferences'];
  const equipmentList = (snapshot.equipment?.available ?? data.equipment ?? []) as Equipment[];
  const secondaryGoals = (data.secondaryGoals ?? []) as FitnessGoal[];
  const fastingSchedule = (data.fastingSchedule ?? data.fastingPreferences ?? []) as FastingPreferences['schedule'];
  const ramadanEnabled =
    snapshot.ramadan?.enabled ??
    (typeof appPrefs.ramadanModeEnabled === 'boolean'
      ? appPrefs.ramadanModeEnabled
      : Boolean(
          data.ramadanModeEnabled ||
            data.goal === 'ramadan_fitness' ||
            data.fastingPreferences?.includes('ramadan'),
        ));
  const durationMinutes =
    snapshot.availability?.durationMinutes ??
    data.workoutDurationMinutes ??
    data.workoutDurationCustomMinutes ??
    30;
  const days = asNumberArray(snapshot.availability?.days ?? data.preferredWorkoutDays);
  const weeklyFrequency = snapshot.availability?.workoutsPerWeek ?? data.weeklyWorkoutFrequency ?? 4;
  const preferredDays =
    days.length > 0
      ? days.slice(0, 7)
      : defaultWorkoutDays(Math.min(7, Math.max(1, weeklyFrequency)));

  const fitnessGoal: FitnessGoalProfile = {
    primary: snapshot.fitnessGoal?.primary ?? data.goal,
    secondary: snapshot.fitnessGoal?.secondary ?? secondaryGoals,
    avoidWeightFocus: snapshot.fitnessGoal?.avoidWeightFocus ?? avoidWeightFocus,
    isMinor: snapshot.fitnessGoal?.isMinor ?? isMinor,
  };

  const training: TrainingPreferences = {
    experience: snapshot.training?.experience ?? data.experience,
    activityLevel: snapshot.training?.activityLevel ?? data.activityLevel,
    preferredTraining: snapshot.training?.preferredTraining ?? data.trainingPreferences ?? [],
    preferredLocation: snapshot.training?.preferredLocation ?? data.workoutLocation,
  };

  const equipment: EquipmentPreferences = {
    available: equipmentList,
    noEquipment: snapshot.equipment?.noEquipment ?? (equipmentList.length === 0 || equipmentList.includes('none')),
  };

  const respectsPrayer =
    snapshot.availability?.respectsPrayerWindows ?? Boolean(data.prayerIntegration);

  const availability: WorkoutAvailability = {
    days: preferredDays,
    workoutsPerWeek: Math.min(7, Math.max(1, weeklyFrequency)),
    durationMinutes: Math.min(240, Math.max(5, durationMinutes)),
    customDurationMinutes: snapshot.availability?.customDurationMinutes ?? data.workoutDurationCustomMinutes,
    timeOfDay: snapshot.availability?.timeOfDay ?? data.preferredWorkoutTime ?? 'flexible',
    flexible: snapshot.availability?.flexible ?? data.scheduleFlexible ?? true,
    respectsPrayerWindows: respectsPrayer,
    ramadanAdjusted: snapshot.availability?.ramadanAdjusted ?? false,
  };

  const nutrition: NutritionPreferences = {
    dietaryPreferences,
    foodBudget: snapshot.nutrition?.foodBudget ?? data.foodBudget,
    weeklyBudget: snapshot.nutrition?.weeklyBudget ?? data.weeklyFoodBudget,
    budgetCurrency: (snapshot.nutrition?.budgetCurrency ?? data.budgetCurrency ?? 'USD').toUpperCase(),
    budgetPeriod: snapshot.nutrition?.budgetPeriod ?? data.budgetPeriod ?? 'week',
    cookingPreferences: snapshot.nutrition?.cookingPreferences ?? data.cookingPreferences ?? [],
    mealsPerDay: snapshot.nutrition?.mealsPerDay,
  };

  const dietaryRestrictions: DietaryRestrictions = {
    allergies: snapshot.dietaryRestrictions?.allergies ?? data.allergies ?? [],
    otherAllergies: snapshot.dietaryRestrictions?.otherAllergies ?? data.otherAllergies,
    dislikedIngredients: snapshot.dietaryRestrictions?.dislikedIngredients ?? data.dislikedIngredients ?? [],
    hasProfessionalGuidance:
      snapshot.dietaryRestrictions?.hasProfessionalGuidance ??
      constraintsItems.includes('professional_dietary_guidance'),
    avoidAutomatedTargets:
      snapshot.dietaryRestrictions?.avoidAutomatedTargets ?? Boolean(avoidAutomatedTargets),
  };

  const cuisine: CuisinePreferences = {
    selected: snapshot.cuisine?.selected ?? data.cuisines ?? [],
    cookingPreferences: snapshot.cuisine?.cookingPreferences ?? data.cookingPreferences ?? [],
    foodBudget: snapshot.cuisine?.foodBudget ?? data.foodBudget,
  };

  const fasting: FastingPreferences = {
    enabled: snapshot.fasting?.enabled ?? (data.fastingEnabled ?? fastingSchedule.length > 0),
    ramadanModeEnabled:
      snapshot.fasting?.ramadanModeEnabled ?? (data.ramadanModeEnabled ?? Boolean(appPrefs.ramadanModeEnabled)),
    schedule: snapshot.fasting?.schedule ?? fastingSchedule,
    preferredFastingDays:
      snapshot.fasting?.preferredFastingDays ?? data.fastingPreferences ?? fastingSchedule.filter((item) => item !== 'none' && item !== 'prefer_not_to_say') as FastingPreferences['preferredFastingDays'],
    showNonFastingDays: snapshot.fasting?.showNonFastingDays ?? data.showNonFastingDays ?? true,
    suhoorReminders: snapshot.fasting?.suhoorReminders ?? data.showSuhoorReminder ?? true,
    iftarReminders: snapshot.fasting?.iftarReminders ?? data.showIftarReminder ?? true,
    skippedOrPreferNotToSay:
      snapshot.fasting?.skippedOrPreferNotToSay ?? fastingSchedule.includes('prefer_not_to_say'),
  };

  const ramadan: RamadanPreferences = {
    enabled: ramadanEnabled,
    focus: snapshot.ramadan?.focus ?? data.ramadanFocus ?? [],
    workoutPeriods: snapshot.ramadan?.workoutPeriods ?? data.ramadanWorkoutPeriods ?? [],
    nonFastingDays: snapshot.ramadan?.nonFastingDays ?? data.ramadanNonFastingDays ?? [],
    suhoorReminders: snapshot.ramadan?.suhoorReminders ?? data.showSuhoorReminder ?? true,
    iftarReminders: snapshot.ramadan?.iftarReminders ?? data.showIftarReminder ?? true,
    preserveRegularSettings: true,
    schedule: snapshot.ramadan?.schedule,
  };

  const prayerEnabled =
    snapshot.prayer?.enabled ??
    Boolean(
      data.prayerIntegration ||
        data.prayerVisibility ||
        data.prayerTimeDisplay ||
        data.prayerReminders,
    );
  const prayer: PrayerPreferences = {
    enabled: prayerEnabled,
    schedulingAware: snapshot.prayer?.schedulingAware ?? data.prayerIntegration ?? false,
    showOnDashboard: snapshot.prayer?.showOnDashboard ?? (data.prayerVisibility !== false && prayerEnabled),
    reminders: snapshot.prayer?.reminders ?? data.prayerReminders ?? false,
    timeDisplay: snapshot.prayer?.timeDisplay ?? data.prayerTimeDisplay ?? prayerEnabled,
    calculationMethod:
      snapshot.prayer?.calculationMethod ??
      (data.prayerCalculationMethod as PrayerPreferences['calculationMethod']) ??
      'muslim_world_league',
    asrMethod: snapshot.prayer?.asrMethod ?? data.asrMethod ?? 'standard',
    manualAdjustmentMinutes: snapshot.prayer?.manualAdjustmentMinutes ?? data.prayerManualAdjustmentMinutes ?? 0,
    cityMode: snapshot.prayer?.cityMode ?? data.prayerLocationMode ?? 'manual_city',
    cityName: snapshot.prayer?.cityName ?? data.prayerLocationName,
    timezone: snapshot.prayer?.timezone ?? profile.timezone ?? 'UTC',
    hijriOffsetDays: snapshot.prayer?.hijriOffsetDays ?? (profile as { hijriOffsetDays?: number }).hijriOffsetDays ?? 0,
    hijriCalendarEnabled:
      snapshot.prayer?.hijriCalendarEnabled ?? data.hijriCalendarEnabled ?? appPrefs.hijriDateEnabled ?? true,
  };

  const wakeTime = snapshot.dailySchedule?.wakeTime ?? data.sleepWakeTime ?? '05:30';
  const bedtime = snapshot.dailySchedule?.bedtime ?? data.sleepBedtime ?? '22:30';
  const dailySchedule: DailySchedule = {
    wakeTime,
    bedtime,
    workHoursStart: snapshot.dailySchedule?.workHoursStart ?? data.workHoursStart,
    workHoursEnd: snapshot.dailySchedule?.workHoursEnd ?? data.workHoursEnd,
    studyHoursStart: snapshot.dailySchedule?.studyHoursStart ?? data.studyHoursStart,
    studyHoursEnd: snapshot.dailySchedule?.studyHoursEnd ?? data.studyHoursEnd,
    mealTimes: snapshot.dailySchedule?.mealTimes ?? data.mealTimes ?? {},
    dailyStepGoal: snapshot.dailySchedule?.dailyStepGoal ?? data.dailyStepGoal,
    hydrationReminders:
      snapshot.dailySchedule?.hydrationReminders ?? data.hydrationReminderEnabled ?? true,
    workoutReminders: snapshot.dailySchedule?.workoutReminders ?? data.workoutReminderEnabled ?? true,
    timezone: snapshot.dailySchedule?.timezone ?? resolvedTimezone,
    spansMidnight: snapshot.dailySchedule?.spansMidnight ?? timesSpanMidnight(bedtime, wakeTime),
  };

  const notification: NotificationPreferences = {
    categories: {
      ...DEFAULT_NOTIFICATION_CATEGORIES,
      ...(snapshot.notification?.categories ?? data.notificationPrefs ?? {}),
    },
    permissionStatus:
      snapshot.notification?.permissionStatus ?? data.notificationPermissionStatus ?? 'undetermined',
    permissionAskedAt: snapshot.notification?.permissionAskedAt ?? data.notificationPermissionAskedAt,
    enabled: snapshot.notification?.enabled ?? (data.notificationPrefs ? true : false),
  };

  const constraints: PersonalConstraints = {
    items: snapshot.constraints?.items ?? constraintsItems,
    limitedMobility: snapshot.constraints?.limitedMobility ?? limitedMobility,
    lowImpactPreferred: snapshot.constraints?.lowImpactPreferred ?? lowImpact,
    avoidWeightFocus: snapshot.constraints?.avoidWeightFocus ?? avoidWeightFocus,
    avoidAutomatedTargets: snapshot.constraints?.avoidAutomatedTargets ?? Boolean(avoidAutomatedTargets),
    hasProfessionalGuidance:
      snapshot.constraints?.hasProfessionalGuidance ?? constraintsItems.includes('professional_dietary_guidance'),
    hasExerciseRestrictions:
      snapshot.constraints?.hasExerciseRestrictions ?? constraintsItems.includes('exercise_restrictions'),
  };

  const measurements: PersonalMeasurements = {
    heightCm: snapshot.measurements?.heightCm ?? data.heightCm ?? profile.heightCm,
    currentWeightKg: snapshot.measurements?.currentWeightKg ?? data.currentWeightKg,
    targetWeightKg: snapshot.measurements?.targetWeightKg ?? data.targetWeightKg,
    waistCm: snapshot.measurements?.waistCm,
    chestCm: snapshot.measurements?.chestCm,
    hipsCm: snapshot.measurements?.hipsCm,
    armsCm: snapshot.measurements?.armsCm,
    thighsCm: snapshot.measurements?.thighsCm,
    bodyFatPercent: snapshot.measurements?.bodyFatPercent,
  };

  return {
    userId: profile.userId,
    displayName: profile.displayName ?? 'Friend',
    preferredName: profile.preferredName ?? profile.displayName ?? data.name,
    email: profile.email,
    countryCode: profile.countryCode ?? data.countryCode,
    language: profile.locale ?? appPrefs.language ?? data.language ?? 'en',
    age,
    isMinor,
    gender: profile.gender ?? data.gender,
    timezone: resolvedTimezone,
    units: appPrefs.units ?? data.units ?? 'metric',
    onboardingCompleted: Boolean(input.onboarding?.completed),
    completedStepIds: input.onboarding?.completedStepIds ?? data.completedStepIds ?? [],
    skippedStepIds: input.onboarding?.skippedStepIds ?? data.skippedStepIds ?? [],
    fitnessGoal,
    measurements,
    training,
    equipment,
    availability,
    nutrition,
    dietaryRestrictions,
    cuisine,
    fasting,
    ramadan,
    prayer,
    dailySchedule,
    notification,
    constraints,
  };
}

/** Builds a deterministic, fully typed personalization context from stored profile data. */
export function buildPersonalizationContext(
  input: PersonalizationProfileInput,
  options: { localDate?: string; now?: Date } = {},
): PersonalizationContext {
  const profile = buildFromInput(input);
  const appPreferences = {
    theme: input.appPreferences?.theme ?? 'system',
    units: input.appPreferences?.units ?? profile.units,
    language: input.appPreferences?.language ?? profile.language,
    weekStartsOn: input.appPreferences?.weekStartsOn ?? 0,
    reducedMotion: input.appPreferences?.reducedMotion ?? false,
    hapticsEnabled: input.appPreferences?.hapticsEnabled ?? true,
    ramadanModeEnabled:
      input.appPreferences?.ramadanModeEnabled ?? profile.ramadan.enabled,
    hijriDateEnabled: input.appPreferences?.hijriDateEnabled ?? true,
    dashboardLayout: input.appPreferences?.dashboardLayout ?? DEFAULT_DASHBOARD_LAYOUT.map((card) => ({ ...card })),
  } satisfies PersonalizationContext['appPreferences'];
  const now = options.now ?? new Date();
  const goals = goalsWithFallback(input.goals);
  const localDate =
    options.localDate ??
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  return {
    profile: { ...profile, units: appPreferences.units },
    appPreferences,
    goals,
    localDate,
    now,
    timezone: profile.timezone || 'UTC',
  };
}

export function buildPersonalizationFromRecords(input: {
  profile?: UserProfile | null;
  appPreferences?: Partial<UserPreferences>;
  goals?: Partial<UserGoals>;
  onboarding?: Partial<OnboardingProgress> | null;
  now?: Date;
  localDate?: string;
}): PersonalizationContext {
  return buildPersonalizationContext(
    {
      profile: input.profile
        ? {
            userId: input.profile.userId,
            displayName: input.profile.displayName,
            preferredName: input.profile.preferredName,
            email: input.profile.email,
            countryCode: input.profile.countryCode,
            gender: input.profile.gender,
            age: input.profile.age,
            heightCm: input.profile.heightCm,
            timezone: input.profile.timezone,
            locale: input.profile.locale,
            hijriOffsetDays: input.profile.hijriOffsetDays,
          }
        : undefined,
      appPreferences: input.appPreferences,
      goals: input.goals,
      onboarding: input.onboarding
        ? {
            completed: input.onboarding.completed,
            data: (input.onboarding.data ?? {}) as Record<string, unknown>,
            completedStepIds: input.onboarding.data?.completedStepIds,
            skippedStepIds: input.onboarding.data?.skippedStepIds,
          }
        : undefined,
    },
    { now: input.now, localDate: input.localDate },
  );
}

export function goalsWithFallback(goals?: Partial<UserGoals>): UserGoals {
  return {
    objective: goals?.objective ?? 'general_wellness',
    targetWeightKg: goals?.targetWeightKg,
    weeklyWorkoutTarget: goals?.weeklyWorkoutTarget ?? 4,
    dailyCalorieTarget: goals?.dailyCalorieTarget ?? 2200,
    proteinTargetG: goals?.proteinTargetG ?? 150,
    carbTargetG: goals?.carbTargetG ?? 250,
    fatTargetG: goals?.fatTargetG ?? 67,
    waterTargetMl: goals?.waterTargetMl ?? 2500,
    isDemoTargets: goals?.isDemoTargets ?? true,
    updatedAt: goals?.updatedAt ?? new Date().toISOString(),
  };
}

export function defaultWorkoutDays(workoutsPerWeek: number): number[] {
  const preferred = [1, 3, 5, 0, 2, 4, 6];
  return preferred.slice(0, Math.min(7, Math.max(0, Math.round(workoutsPerWeek)))).sort((a, b) => a - b);
}

export function timesSpanMidnight(bedtime: string, wakeTime: string): boolean {
  const [bh, bm] = bedtime.split(':').map(Number);
  const [wh, wm] = wakeTime.split(':').map(Number);
  if ([bh, bm, wh, wm].some((value) => value == null || Number.isNaN(value))) return false;
  return (bh! * 60 + bm!) > (wh! * 60 + wm!);
}

export function getPreferredMeasurementUnits(context: PersonalizationContext): MeasurementUnits {
  return context.profile.units;
}

/** Canonical storage units are cm and kg. Display values are converted only at the edges. */
export function toCanonicalMeasurements(
  measurements: { heightCm?: number; heightFt?: number; heightIn?: number; weightKg?: number; weightLb?: number; targetWeightLb?: number; targetWeightKg?: number },
  units: MeasurementUnits,
): PersonalMeasurements {
  const heightCm =
    measurements.heightCm ??
    (measurements.heightFt != null || measurements.heightIn != null
      ? roundTo(feetInchesToCm(measurements.heightFt ?? 0, measurements.heightIn ?? 0), 1)
      : undefined);
  const currentWeightKg =
    measurements.weightKg ?? (measurements.weightLb != null ? roundTo(lbToKg(measurements.weightLb), 2) : undefined);
  const targetWeightKg =
    measurements.targetWeightKg ??
    (measurements.targetWeightLb != null ? roundTo(lbToKg(measurements.targetWeightLb), 2) : undefined);
  void units;
  return {
    heightCm: heightCm != null ? roundTo(heightCm, 1) : undefined,
    currentWeightKg: currentWeightKg != null ? roundTo(currentWeightKg, 2) : undefined,
    targetWeightKg: targetWeightKg != null ? roundTo(targetWeightKg, 2) : undefined,
  };
}

export function formatCanonicalMeasurements(measurements: PersonalMeasurements, units: MeasurementUnits) {
  const height =
    measurements.heightCm == null
      ? undefined
      : units === 'imperial'
        ? cmToFeetInches(measurements.heightCm)
        : roundTo(measurements.heightCm, 1);
  const weight =
    measurements.currentWeightKg == null
      ? undefined
      : units === 'imperial'
        ? roundTo(kgToLb(measurements.currentWeightKg), 1)
        : roundTo(measurements.currentWeightKg, 1);
  return {
    units,
    height,
    heightUnit: units === 'imperial' ? 'ft/in' : 'cm',
    weight,
    weightUnit: units === 'imperial' ? 'lb' : 'kg',
  };
}

const GOAL_WORKOUT_TAGS: Record<FitnessGoal, string[]> = {
  lose_fat: ['cardio', 'full_body', 'express', 'fat_loss'],
  build_muscle: ['strength', 'upper_body', 'lower_body', 'full_body'],
  maintain: ['full_body', 'mobility', 'home', 'recommended'],
  improve_strength: ['strength', 'upper_body', 'lower_body'],
  improve_endurance: ['cardio', 'express', 'full_body'],
  become_more_active: ['home', 'walking', 'cardio', 'recommended'],
  healthy_habits: ['mobility', 'home', 'recommended', 'beginner'],
  ramadan_fitness: ['ramadan', 'mobility', 'low_impact'],
  general_wellness: ['full_body', 'mobility', 'home', 'recommended'],
};

export function getAvailableWorkoutCategories(context: PersonalizationContext): string[] {
  const { profile } = context;
  const categories = new Set<string>();
  const prefs = profile.training.preferredTraining;
  const location = profile.training.preferredLocation;
  if (prefs.includes('strength') || profile.fitnessGoal.primary === 'build_muscle' || profile.fitnessGoal.primary === 'improve_strength') {
    categories.add('strength');
  }
  if (prefs.includes('cardio') || prefs.includes('running') || prefs.includes('walking')) categories.add('cardio');
  if (prefs.includes('mobility') || profile.constraints.lowImpactPreferred || profile.constraints.limitedMobility) {
    categories.add('mobility');
  }
  if (prefs.includes('home') || location === 'home' || profile.equipment.noEquipment) categories.add('home');
  if (prefs.includes('gym') || location === 'gym') categories.add('gym');
  if (prefs.includes('outdoor') || location === 'outdoors') categories.add('outdoors');
  for (const tag of GOAL_WORKOUT_TAGS[profile.fitnessGoal.primary ?? 'general_wellness'] ?? []) categories.add(tag);
  if (profile.fitnessGoal.isMinor) {
    categories.delete('fat_loss');
    categories.add('bodyweight');
    categories.add('mobility');
  }
  if (profile.constraints.avoidWeightFocus || profile.constraints.lowImpactPreferred || profile.constraints.limitedMobility) {
    categories.delete('fat_loss');
  }
  if (profile.ramadan.enabled) categories.add('ramadan');
  return [...categories];
}

export function getWorkoutAvailability(context: PersonalizationContext): WorkoutAvailability {
  const availability = context.profile.availability;
  const ramadan = context.profile.ramadan;
  const ramadanEnabled = context.profile.ramadan.enabled || context.appPreferences.ramadanModeEnabled;
  const ramadanWorkoutAllowed = !ramadan.workoutPeriods.includes('none');
  const adjustedDays = availability.days.length > 0 ? availability.days : defaultWorkoutDays(availability.workoutsPerWeek);
  const workoutsPerWeek =
    ramadanEnabled && ramadan.focus.includes('stay_active')
      ? Math.min(availability.workoutsPerWeek, 3)
      : availability.workoutsPerWeek;
  return {
    ...availability,
    days: adjustedDays.slice(0, Math.max(1, workoutsPerWeek)),
    workoutsPerWeek: Math.max(1, Math.min(7, workoutsPerWeek)),
    respectsPrayerWindows: availability.respectsPrayerWindows || context.profile.prayer.schedulingAware,
    ramadanAdjusted: ramadanEnabled,
    timeOfDay:
      ramadanEnabled && !ramadan.workoutPeriods.includes('flexible')
        ? ramadanWorkoutPeriodToTimeOfDay(ramadan.workoutPeriods[0])
        : availability.timeOfDay,
    flexible: ramadanEnabled && !ramadanWorkoutAllowed ? true : availability.flexible,
  };
}

function ramadanWorkoutPeriodToTimeOfDay(period?: RamadanWorkoutPeriod): WorkoutTimeOfDay {
  switch (period) {
    case 'before_suhoor':
      return 'early_morning';
    case 'after_fajr':
      return 'early_morning';
    case 'before_iftar':
      return 'afternoon';
    case 'after_iftar':
      return 'evening';
    case 'after_taraweeh':
      return 'after_isha';
    default:
      return 'flexible';
  }
}

export function equipmentSatisfies(required: Equipment[], available: Equipment[], noEquipment: boolean): boolean {
  if (required.length === 0) return true;
  if (available.includes('full_gym')) return true;
  const usable = noEquipment ? new Set<Equipment>(['none', 'mat']) : new Set(available);
  // Bodyweight requiring only 'none' or 'mat' is always accessible.
  if (required.every((item) => item === 'none' || item === 'mat')) return true;
  if (required.includes('none') && required.length === 1) return true;
  return required.every((item) => usable.has(item) || (item === 'mat' && usable.has('none')));
}

/** Deterministic workout filtering used by dashboard and onboarding previews. */
export function filterWorkouts(context: PersonalizationContext, workouts: Workout[] = WORKOUT_CATALOG): Workout[] {
  const availability = getWorkoutAvailability(context);
  const ramadanEnabled = context.profile.ramadan.enabled || context.appPreferences.ramadanModeEnabled;
  const preferredLocation = context.profile.training.preferredLocation;
  const lowImpact =
    context.profile.constraints.lowImpactPreferred ||
    context.profile.constraints.limitedMobility ||
    context.profile.fitnessGoal.isMinor;
  const filtered = workouts.filter((workout) => {
    if (workout.isRamadan && !availability.ramadanAdjusted) return false;
    if (lowImpact && workout.level === 'advanced') return false;
    if (lowImpact && !workout.tags.includes('low_impact') && !workout.tags.includes('mobility') && workout.level !== 'beginner') {
      return false;
    }
    if (!equipmentSatisfies(workout.equipment, context.profile.equipment.available, context.profile.equipment.noEquipment)) {
      return false;
    }
    if (preferredLocation && workout.location !== preferredLocation && context.profile.training.preferredTraining.length > 0) {
      const preferred = context.profile.training.preferredTraining;
      if (preferredLocation === 'home' && !preferred.includes('home') && !preferred.includes('mixed')) return false;
      if (preferredLocation === 'gym' && workout.location !== 'gym' && !preferred.includes('home')) return false;
      if (preferredLocation === 'outdoors' && workout.location !== 'outdoors' && !preferred.includes('home')) return false;
    }
    if (preferredLocation === 'home' && workout.location === 'gym') return false;
    return true;
  });
  return filtered.length > 0 ? filtered : workouts.filter((workout) => !workout.isRamadan || ramadanEnabled);
}

export function selectRecommendedWorkout(
  context: PersonalizationContext,
  workouts: Workout[] = WORKOUT_CATALOG,
): Workout | undefined {
  const candidates = filterWorkouts(context, workouts);
  if (candidates.length === 0) return undefined;
  const availability = getWorkoutAvailability(context);
  const ramadanEnabled = context.profile.ramadan.enabled || context.appPreferences.ramadanModeEnabled;
  if (ramadanEnabled && !availability.ramadanAdjusted) return candidates[0];
  if (ramadanEnabled && availability.ramadanAdjusted) {
    const ramadanWorkout = candidates.find((workout) => workout.isRamadan);
    if (ramadanWorkout) return ramadanWorkout;
  }
  const goalTags = GOAL_WORKOUT_TAGS[context.profile.fitnessGoal.primary ?? 'general_wellness'] ?? [];
  const scored = candidates
    .map((workout) => {
      let score = 0;
      for (const tag of goalTags) if (workout.tags.includes(tag)) score += 2;
      if (workout.level === context.profile.training.experience) score += 2;
      if (workout.tags.includes('recommended')) score += 1;
      if (!context.profile.constraints.lowImpactPreferred) score += workout.tags.includes('low_impact') ? 0 : 1;
      if (context.profile.constraints.lowImpactPreferred && (workout.tags.includes('low_impact') || workout.tags.includes('mobility'))) score += 4;
      if (workout.equipment.length <= 2) score += 1;
      if (context.profile.equipment.noEquipment && workout.equipment.every((item) => item === 'none' || item === 'mat')) score += 3;
      if (context.profile.fitnessGoal.isMinor && workout.level === 'beginner') score += 3;
      return { workout, score };
    })
    .sort((a, b) => b.score - a.score || a.workout.id.localeCompare(b.workout.id));
  const top = scored[0]?.workout;
  if (!top) return undefined;
  // Keep the curated starter workout for the default profile so existing Phase 2 journeys remain stable.
  if (
    (context.profile.fitnessGoal.primary ?? 'general_wellness') === 'general_wellness' &&
    context.profile.training.preferredTraining.length === 0 &&
    !context.profile.equipment.noEquipment &&
    candidates.some((workout) => workout.id === 'workout_full_body_foundation')
  ) {
    return candidates.find((workout) => workout.id === 'workout_full_body_foundation');
  }
  return top;
}

const MEAL_CATEGORY_PRIORITY = ['high_protein', 'suhoor', 'iftar', 'budget', 'vegetarian', 'vegan', 'low_carb'];

export function getPreferredMealCategories(context: PersonalizationContext): string[] {
  const { profile } = context;
  const categories: string[] = [];
  const add = (value: string) => {
    if (!categories.includes(value)) categories.push(value);
  };
  if (profile.nutrition.dietaryPreferences.includes('vegan')) add('vegan');
  if (profile.nutrition.dietaryPreferences.includes('vegetarian')) add('vegetarian');
  if (
    profile.nutrition.dietaryPreferences.includes('high_protein') ||
    profile.fitnessGoal.primary === 'build_muscle' ||
    profile.fitnessGoal.primary === 'improve_strength'
  ) {
    add('high_protein');
  }
  if (profile.nutrition.dietaryPreferences.includes('low_carb') || profile.fitnessGoal.primary === 'lose_fat') add('low_carb');
  if (profile.nutrition.foodBudget === 'budget') add('budget');
  if (profile.ramadan.enabled || profile.ramadan.focus.includes('meal_planning')) {
    add('suhoor');
    add('iftar');
  }
  if (profile.fitnessGoal.primary === 'healthy_habits' || profile.fitnessGoal.primary === 'become_more_active') add('breakfast');
  for (const value of MEAL_CATEGORY_PRIORITY) {
    if (categories.length >= 4) break;
    add(value);
  }
  return categories;
}

const CUISINE_TO_FOOD_CUISINES: Record<string, string[]> = Object.fromEntries(
  CUISINE_CATALOG.map((item) => [item.id, item.foodCuisines]),
);

export function getPreferredCuisineOrder(context: PersonalizationContext): string[] {
  const selected = context.profile.cuisine.selected;
  const ordered: string[] = [];
  const add = (value: string) => {
    if (!ordered.includes(value)) ordered.push(value);
  };
  for (const cuisine of selected) {
    const mapped = CUISINE_TO_FOOD_CUISINES[cuisine];
    if (mapped) for (const value of mapped) add(value);
    add(cuisine);
  }
  for (const fallback of ['South Asian', 'Middle Eastern', 'Mediterranean', 'Indonesian', 'Turkish', 'Western']) add(fallback);
  return ordered;
}

export function getRamadanConfiguration(context: PersonalizationContext): RamadanConfiguration {
  const enabled = context.profile.ramadan.enabled || context.appPreferences.ramadanModeEnabled;
  const ramadan = context.profile.ramadan;
  if (!enabled) {
    return {
      enabled: false,
      focus: [],
      workoutPeriods: [],
      nonFastingDays: [],
      suhoorReminders: false,
      iftarReminders: false,
      workoutsAllowed: true,
      adjustedWorkoutPeriods: [],
      preserveRegularSettings: true,
      message: 'Ramadan mode is off. Your regular fitness and nutrition preferences stay active.',
    };
  }
  const workoutsAllowed = !ramadan.workoutPeriods.includes('none');
  const workload = ramadan.focus.includes('maintain_strength')
    ? ['Light strength', 'Mobility', 'Short walks']
    : ramadan.focus.includes('stay_active')
      ? ['Walks', 'Mobility', 'Gentle bodyweight']
      : ramadan.focus.includes('maintain_fitness')
        ? ['Low-impact full body', 'Mobility', 'Short walks']
        : ['Mobility', 'Gentle movement'];
  return {
    enabled: true,
    focus: ramadan.focus,
    workoutPeriods: ramadan.workoutPeriods,
    nonFastingDays: ramadan.nonFastingDays,
    suhoorReminders: ramadan.suhoorReminders,
    iftarReminders: ramadan.iftarReminders,
    workoutsAllowed,
    adjustedWorkoutPeriods: workoutsAllowed ? ramadan.workoutPeriods.map(workoutPeriodLabel) : [],
    preserveRegularSettings: true,
    message: workoutsAllowed
      ? `Ramadan plan ready with ${workload.join(', ').toLowerCase()}. Non-fasting days are neutral.`
      : 'No scheduled workouts during Ramadan. You can change this preference at any time.',
  };
}

function workoutPeriodLabel(period: RamadanWorkoutPeriod): string {
  const labels: Record<RamadanWorkoutPeriod, string> = {
    before_suhoor: 'Before Suhoor',
    after_fajr: 'After Fajr',
    before_iftar: 'Before Iftar',
    after_iftar: 'After Iftar',
    after_taraweeh: 'After Taraweeh',
    flexible: 'Flexible',
    none: 'No scheduled workouts',
  };
  return labels[period];
}

export function getVisibleDashboardSections(context: PersonalizationContext): DashboardSectionVisibility {
  const layout = context.appPreferences.dashboardLayout;
  const isVisible = (id: DashboardCardSetting['id']) => layout.find((card) => card.id === id)?.visible !== false;
  const prayerEnabled = context.profile.prayer.enabled && context.profile.prayer.showOnDashboard;
  const avoidWeight = context.profile.constraints.avoidWeightFocus || context.profile.fitnessGoal.avoidWeightFocus;
  const avoidAutomatedTargets = context.profile.dietaryRestrictions.avoidAutomatedTargets || context.profile.constraints.avoidAutomatedTargets;
  const ramadan = context.profile.ramadan.enabled || context.appPreferences.ramadanModeEnabled;
  return {
    nutrition: isVisible('nutrition'),
    quickActions: isVisible('quickActions'),
    prayer: isVisible('prayer') && prayerEnabled,
    workout: isVisible('workout'),
    hydration: isVisible('hydration'),
    coach: isVisible('coach'),
    activity: isVisible('activity'),
    weekly: isVisible('weekly'),
    weightFocus: !avoidWeight && !avoidAutomatedTargets,
    ramadan,
  };
}

export function getDashboardConfiguration(context: PersonalizationContext): DashboardConfiguration {
  const visibleSections = getVisibleDashboardSections(context);
  const mealCategories = getPreferredMealCategories(context);
  const cuisineOrder = getPreferredCuisineOrder(context);
  const ramadanConfiguration = getRamadanConfiguration(context);
  const guidanceNotes: string[] = [];
  if (context.profile.isMinor) {
    guidanceNotes.push('Age-appropriate activity and general wellness guidance only. No adult calorie targets or restrictive plans.');
  }
  if (context.profile.constraints.avoidAutomatedTargets || context.profile.constraints.hasProfessionalGuidance) {
    guidanceNotes.push('Automated nutrition targets are hidden. Continue tracking what is useful for you.');
  }
  if (context.profile.constraints.avoidWeightFocus) {
    guidanceNotes.push('Weight-focused cards are hidden. The dashboard prioritizes movement and consistency.');
  }
  if (context.profile.constraints.limitedMobility) {
    guidanceNotes.push('Low-impact and mobility sessions are prioritized.');
  }
  const isDemoProfile = context.goals.isDemoTargets;
  const rawGreetingName = context.profile.preferredName?.trim() || context.profile.displayName.split(' ')[0] || '';
  const greetingName = rawGreetingName && rawGreetingName !== 'Friend' ? rawGreetingName : 'friend';
  return {
    greetingName,
    localDate: context.localDate,
    timezone: context.timezone,
    units: context.profile.units,
    goal: context.profile.fitnessGoal.primary,
    secondaryGoals: context.profile.fitnessGoal.secondary,
    isMinor: context.profile.isMinor,
    avoidWeightFocus: context.profile.constraints.avoidWeightFocus || context.profile.fitnessGoal.avoidWeightFocus,
    showDemoTargets: isDemoProfile,
    ramadanEnabled: ramadanConfiguration.enabled,
    ramadanConfiguration,
    visibleSections,
    preferredWorkoutCategories: getAvailableWorkoutCategories(context),
    preferredMealCategories: mealCategories,
    preferredCuisineOrder: cuisineOrder,
    workoutAvailability: getWorkoutAvailability(context),
    prayer: context.profile.prayer,
    notifications: context.profile.notification,
    emptyState: false,
    guidanceNotes,
  };
}

export function getMissingProfileInformation(context: PersonalizationContext): MissingProfileField[] {
  const { profile } = context;
  const missing: MissingProfileField[] = [];
  const add = (field: MissingProfileField['field'], label: string, section: MissingProfileField['section'], optional = true) => {
    missing.push({ field, label, section, optional });
  };
  if (!profile.preferredName && !profile.displayName) add('displayName', 'Preferred name', 'personal', false);
  if (!profile.countryCode) add('countryCode', 'Country', 'personal');
  if (!profile.age) add('age', 'Age band', 'personal');
  if (!profile.units) add('units', 'Measurement system', 'personal', false);
  if (!profile.fitnessGoal.primary) add('fitnessGoal', 'Primary fitness goal', 'fitness', false);
  if (!profile.training.experience) add('experience', 'Fitness experience', 'fitness');
  if (!profile.training.activityLevel) add('activityLevel', 'Activity level', 'fitness');
  if (profile.training.preferredTraining.length === 0) add('trainingPreferences', 'Preferred training', 'fitness');
  if (profile.availability.workoutsPerWeek <= 0) add('availability', 'Weekly availability', 'fitness');
  if (profile.nutrition.dietaryPreferences.length === 0) add('dietaryPreferences', 'Dietary preferences', 'nutrition');
  if (profile.cuisine.selected.length === 0) add('cuisines', 'Preferred cuisines', 'nutrition');
  if (profile.measurements.heightCm == null) add('heightCm', 'Height (optional)', 'fitness');
  if (profile.measurements.currentWeightKg == null && !profile.constraints.avoidWeightFocus) {
    add('currentWeightKg', 'Current weight (optional)', 'fitness');
  }
  if (profile.prayer.enabled && !profile.prayer.cityName) add('prayerCity', 'Prayer location city', 'islamic');
  if (profile.ramadan.enabled && profile.ramadan.focus.length === 0) add('ramadanFocus', 'Ramadan focus', 'islamic');
  if (profile.dailySchedule.workHoursStart && !profile.dailySchedule.workHoursEnd) {
    add('workHoursEnd', 'End of working hours', 'routine');
  }
  if (profile.notification.permissionStatus === 'undetermined') {
    add('notificationPermission', 'Notification preference', 'routine');
  }
  return missing;
}

export function getProfileCompletionPercent(context: PersonalizationContext): number {
  const required: Array<() => boolean> = [
    () => Boolean(context.profile.displayName || context.profile.preferredName),
    () => Boolean(context.profile.countryCode || context.profile.timezone !== 'UTC'),
    () => Boolean(context.profile.fitnessGoal.primary),
    () => Boolean(context.profile.training.experience && context.profile.training.activityLevel),
    () => context.profile.training.preferredTraining.length > 0,
    () => context.profile.availability.days.length > 0,
    () => context.profile.nutrition.dietaryPreferences.length > 0,
    () => context.profile.cuisine.selected.length > 0,
    () => context.profile.onboardingCompleted,
  ];
  const done = required.filter((check) => check()).length;
  return Math.round((done / required.length) * 100);
}

/** Deterministic food ordering/filtering. Allergen filtering is best-effort and never a guarantee. */
export function filterFoodsByPreferences(foods: Food[], context: PersonalizationContext): Food[] {
  const diet = context.profile.nutrition.dietaryPreferences;
  const disliked = context.profile.dietaryRestrictions.dislikedIngredients.map((item) => item.toLowerCase());
  const cuisineOrder = getPreferredCuisineOrder(context);
  const mealCategories = getPreferredMealCategories(context);
  const vegan = diet.includes('vegan');
  const vegetarian = vegan || diet.includes('vegetarian');
  const lowCarb = diet.includes('low_carb');
  const compatible = foods.filter((food) => {
    if (vegetarian && /chicken|beef|mutton|lamb|fish|salmon|kottu|shawarma/i.test(food.name)) return false;
    if (vegan && (!food.tags.includes('vegan') || /chicken|beef|mutton|lamb|fish|salmon|egg|yogurt|milk|paneer|cheese/i.test(food.name))) {
      return false;
    }
    if (lowCarb && food.tags.includes('high_carb')) return false;
    if (disliked.some((item) => food.name.toLowerCase().includes(item) || food.description?.toLowerCase().includes(item))) return false;
    return true;
  });
  return compatible
    .map((food) => {
      let score = 0;
      const cuisineIndex = cuisineOrder.indexOf(food.cuisine);
      if (cuisineIndex >= 0) score += Math.max(0, 10 - cuisineIndex);
      for (const tag of mealCategories) if (food.tags.includes(tag)) score += 2;
      if (context.profile.nutrition.foodBudget === 'budget' && food.tags.includes('budget')) score += 3;
      if (context.profile.nutrition.dietaryPreferences.includes('high_protein') && food.tags.includes('high_protein')) score += 3;
      return { food, score };
    })
    .sort((a, b) => b.score - a.score || a.food.name.localeCompare(b.food.name))
    .map((item) => item.food);
}

export const GOAL_LABELS: Record<FitnessGoal, string> = Object.fromEntries(
  GOAL_OPTIONS.map((option) => [option.value, option.label]),
) as Record<FitnessGoal, string>;

export { DEFAULT_NOTIFICATION_CATEGORIES, ALLERGY_OPTIONS, PERSONAL_CONSTRAINT_OPTIONS, RAMADAN_FOCUS_OPTIONS, WORKOUT_TIME_OPTIONS };
export type { WeeklyDaySummary };
