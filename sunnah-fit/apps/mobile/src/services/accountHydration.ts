import type {
  UserGoals,
  UserPreferences,
  UserProfile,
  OnboardingData,
  OnboardingProgress,
} from '@sunnahfit/shared';

type Json = Record<string, unknown>;

function record(value: unknown): Json {
  return value && typeof value === 'object' ? (value as Json) : {};
}

function stringArray(value: unknown): string[] | undefined {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : undefined;
}

function numberArray(value: unknown): number[] | undefined {
  return Array.isArray(value) ? value.filter((item): item is number => typeof item === 'number' && Number.isFinite(item)) : undefined;
}

function bool(value: unknown): boolean | undefined {
  return typeof value === 'boolean' ? value : undefined;
}

function str(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined;
}

function num(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}

/** Merges only known profile fields returned by the API into the cached local profile. */
export function mergeServerProfile(serverProfile: Partial<UserProfile> | null | undefined, local: UserProfile): UserProfile {
  if (!serverProfile) return local;
  return {
    ...local,
    id: serverProfile.id ?? local.id,
    userId: serverProfile.userId ?? local.userId,
    email: serverProfile.email ?? local.email,
    displayName: serverProfile.displayName ?? local.displayName,
    preferredName: serverProfile.preferredName ?? local.preferredName,
    avatarUrl: serverProfile.avatarUrl ?? local.avatarUrl,
    avatarColor: serverProfile.avatarColor ?? local.avatarColor,
    countryCode: serverProfile.countryCode ?? local.countryCode,
    gender: serverProfile.gender ?? local.gender,
    age: serverProfile.age ?? local.age,
    heightCm: serverProfile.heightCm ?? local.heightCm,
    timezone: serverProfile.timezone ?? local.timezone,
    locale: serverProfile.locale ?? local.locale,
    hijriOffsetDays: serverProfile.hijriOffsetDays ?? local.hijriOffsetDays,
    createdAt: serverProfile.createdAt ?? local.createdAt,
    updatedAt: serverProfile.updatedAt ?? local.updatedAt,
  };
}

export function mergeServerPreferences(
  server: Partial<UserPreferences> | null | undefined,
  local: UserPreferences,
): UserPreferences {
  if (!server) return local;
  return {
    ...local,
    ...server,
    dashboardLayout: server.dashboardLayout?.length ? server.dashboardLayout : local.dashboardLayout,
    notificationPrefs: { ...local.notificationPrefs, ...(server.notificationPrefs ?? {}) },
    privacyPrefs: { ...local.privacyPrefs, ...(server.privacyPrefs ?? {}) },
    updatedAt: server.updatedAt ?? local.updatedAt,
  };
}

export function mergeServerOnboardingProgress(
  server: (Partial<OnboardingProgress> & { answers?: unknown[] }) | null | undefined,
  local: OnboardingProgress,
): OnboardingProgress {
  if (!server) return local;
  return {
    currentStep: typeof server.currentStep === 'number' ? server.currentStep : local.currentStep,
    currentStepId: server.currentStepId ?? local.currentStepId,
    completed: typeof server.completed === 'boolean' ? server.completed : local.completed,
    data: { ...local.data, ...(server.data ?? {}) },
    flowVersion: server.flowVersion ?? local.flowVersion,
    updatedAt: server.updatedAt ?? local.updatedAt,
    completedAt: server.completedAt ?? local.completedAt,
  };
}

export function mergeServerGoals(server: Partial<UserGoals> | null | undefined, local: UserGoals): UserGoals {
  if (!server) return local;
  return { ...local, ...server, isDemoTargets: server.isDemoTargets ?? local.isDemoTargets, updatedAt: server.updatedAt ?? local.updatedAt };
}

/**
 * Converts normalized preference section responses back into onboarding data
 * so personalization remains identical after a fresh-device restore.
 */
export function personalizationSectionsToOnboardingData(sections: {
  fitness?: unknown;
  nutrition?: unknown;
  prayer?: unknown;
  fasting?: unknown;
  ramadan?: unknown;
  routine?: unknown;
  notifications?: unknown;
  constraints?: unknown;
}): Partial<OnboardingData> {
  const data: Partial<OnboardingData> = {};
  const fitness = record(sections.fitness);
  const goal = record(fitness.fitnessGoal);
  const training = record(fitness.training);
  const equipment = record(fitness.equipment);
  const availability = record(fitness.availability);
  const measurements = record(fitness.measurements);
  if (str(goal.primary)) data.goal = str(goal.primary) as OnboardingData['goal'];
  const secondary = stringArray(goal.secondary);
  if (secondary) data.secondaryGoals = secondary as OnboardingData['secondaryGoals'];
  if (bool(goal.avoidWeightFocus) !== undefined) data.avoidWeightFocus = bool(goal.avoidWeightFocus);
  if (str(training.experience)) data.experience = str(training.experience) as OnboardingData['experience'];
  if (str(training.activityLevel)) data.activityLevel = str(training.activityLevel) as OnboardingData['activityLevel'];
  const preferredTraining = stringArray(training.preferredTraining);
  if (preferredTraining) data.trainingPreferences = preferredTraining as OnboardingData['trainingPreferences'];
  if (str(training.preferredLocation)) data.workoutLocation = str(training.preferredLocation) as OnboardingData['workoutLocation'];
  const available = stringArray(equipment.available) ?? [];
  if (equipment.noEquipment === true && available.length === 0) data.equipment = ['none'];
  else if (available.length > 0) data.equipment = (available as OnboardingData['equipment']);
  const days = numberArray(availability.days);
  if (days) data.preferredWorkoutDays = days;
  if (num(availability.workoutsPerWeek) !== undefined) data.weeklyWorkoutFrequency = num(availability.workoutsPerWeek);
  if (num(availability.durationMinutes) !== undefined) data.workoutDurationMinutes = num(availability.durationMinutes);
  if (num(availability.customDurationMinutes) !== undefined) {
    data.workoutDurationCustomMinutes = num(availability.customDurationMinutes);
  }
  if (str(availability.timeOfDay)) data.preferredWorkoutTime = str(availability.timeOfDay) as OnboardingData['preferredWorkoutTime'];
  if (bool(availability.flexible) !== undefined) data.scheduleFlexible = bool(availability.flexible);
  if (bool(availability.respectsPrayerWindows) !== undefined) data.prayerIntegration = bool(availability.respectsPrayerWindows);
  if (num(measurements.heightCm) !== undefined) data.heightCm = num(measurements.heightCm);
  if (num(measurements.currentWeightKg) !== undefined) data.currentWeightKg = num(measurements.currentWeightKg);
  if (num(measurements.targetWeightKg) !== undefined) data.targetWeightKg = num(measurements.targetWeightKg);

  const nutritionView = record(sections.nutrition);
  const nutrition = record(nutritionView.nutrition);
  const restrictions = record(nutritionView.dietaryRestrictions);
  const cuisine = record(nutritionView.cuisine);
  const diet = stringArray(nutrition.dietaryPreferences);
  if (diet) data.dietaryPreferences = diet as OnboardingData['dietaryPreferences'];
  if (str(nutrition.foodBudget)) data.foodBudget = str(nutrition.foodBudget) as OnboardingData['foodBudget'];
  if (num(nutrition.weeklyBudget) !== undefined) data.weeklyFoodBudget = num(nutrition.weeklyBudget);
  if (str(nutrition.budgetCurrency)) data.budgetCurrency = str(nutrition.budgetCurrency);
  if (str(nutrition.budgetPeriod)) data.budgetPeriod = str(nutrition.budgetPeriod) as OnboardingData['budgetPeriod'];
  const cooking = stringArray(nutrition.cookingPreferences) ?? stringArray(cuisine.cookingPreferences);
  if (cooking) data.cookingPreferences = cooking as OnboardingData['cookingPreferences'];
  const allergies = stringArray(restrictions.allergies);
  if (allergies) data.allergies = allergies;
  if (str(restrictions.otherAllergies)) data.otherAllergies = str(restrictions.otherAllergies);
  const disliked = stringArray(restrictions.dislikedIngredients);
  if (disliked) data.dislikedIngredients = disliked;
  const cuisines = stringArray(cuisine.selected);
  if (cuisines) data.cuisines = cuisines;

  const prayer = record(sections.prayer);
  if (typeof prayer.enabled === 'boolean') {
    data.prayerIntegration = prayer.enabled && (bool(prayer.schedulingAware) ?? false);
    data.prayerVisibility = prayer.enabled && (bool(prayer.showOnDashboard) ?? false);
    data.prayerTimeDisplay = prayer.enabled && (bool(prayer.timeDisplay) ?? true);
    data.prayerReminders = bool(prayer.reminders);
  }
  if (str(prayer.calculationMethod)) data.prayerCalculationMethod = str(prayer.calculationMethod);
  if (str(prayer.asrMethod)) data.asrMethod = str(prayer.asrMethod) as OnboardingData['asrMethod'];
  if (str(prayer.cityName)) data.prayerLocationName = str(prayer.cityName);
  if (str(prayer.cityMode)) data.prayerLocationMode = str(prayer.cityMode) as OnboardingData['prayerLocationMode'];
  if (num(prayer.manualAdjustmentMinutes) !== undefined) {
    data.prayerManualAdjustmentMinutes = num(prayer.manualAdjustmentMinutes);
  }
  if (bool(prayer.hijriCalendarEnabled) !== undefined) data.hijriCalendarEnabled = bool(prayer.hijriCalendarEnabled);

  const fasting = record(sections.fasting);
  if (typeof fasting.enabled === 'boolean') data.fastingEnabled = fasting.enabled;
  const schedule = stringArray(fasting.schedule);
  if (schedule) data.fastingSchedule = schedule as OnboardingData['fastingSchedule'];
  const preferredFasting = stringArray(fasting.preferredFastingDays);
  if (preferredFasting) data.fastingPreferences = preferredFasting as OnboardingData['fastingPreferences'];
  if (bool(fasting.showNonFastingDays) !== undefined) data.showNonFastingDays = bool(fasting.showNonFastingDays);
  if (bool(fasting.suhoorReminders) !== undefined) data.showSuhoorReminder = bool(fasting.suhoorReminders);
  if (bool(fasting.iftarReminders) !== undefined) data.showIftarReminder = bool(fasting.iftarReminders);

  const ramadan = record(sections.ramadan);
  if (typeof ramadan.enabled === 'boolean') data.ramadanModeEnabled = ramadan.enabled;
  const focus = stringArray(ramadan.focus);
  if (focus) data.ramadanFocus = focus as OnboardingData['ramadanFocus'];
  const periods = stringArray(ramadan.workoutPeriods);
  if (periods) data.ramadanWorkoutPeriods = periods as OnboardingData['ramadanWorkoutPeriods'];
  const nonFasting = numberArray(ramadan.nonFastingDays);
  if (nonFasting) data.ramadanNonFastingDays = nonFasting;

  const routine = record(sections.routine);
  if (str(routine.wakeTime)) data.sleepWakeTime = str(routine.wakeTime);
  if (str(routine.bedtime)) data.sleepBedtime = str(routine.bedtime);
  if (str(routine.workHoursStart)) data.workHoursStart = str(routine.workHoursStart);
  if (str(routine.workHoursEnd)) data.workHoursEnd = str(routine.workHoursEnd);
  if (str(routine.studyHoursStart)) data.studyHoursStart = str(routine.studyHoursStart);
  if (str(routine.studyHoursEnd)) data.studyHoursEnd = str(routine.studyHoursEnd);
  const mealTimes = record(routine.mealTimes);
  if (Object.keys(mealTimes).length > 0) {
    data.mealTimes = {
      breakfast: str(mealTimes.breakfast),
      lunch: str(mealTimes.lunch),
      dinner: str(mealTimes.dinner),
    };
  }
  if (num(routine.dailyStepGoal) !== undefined) data.dailyStepGoal = num(routine.dailyStepGoal);
  if (bool(routine.hydrationReminders) !== undefined) data.hydrationReminderEnabled = bool(routine.hydrationReminders);
  if (bool(routine.workoutReminders) !== undefined) data.workoutReminderEnabled = bool(routine.workoutReminders);

  const notifications = record(sections.notifications);
  const categories = record(notifications.categories);
  if (Object.keys(categories).length > 0) {
    data.notificationPrefs = Object.fromEntries(
      Object.entries(categories).filter((entry): entry is [string, boolean] => typeof entry[1] === 'boolean'),
    );
  }
  if (str(notifications.permissionStatus)) {
    data.notificationPermissionStatus = str(notifications.permissionStatus) as OnboardingData['notificationPermissionStatus'];
  }
  if (str(notifications.permissionAskedAt)) data.notificationPermissionAskedAt = str(notifications.permissionAskedAt);

  const constraints = record(sections.constraints);
  const items = stringArray(constraints.items);
  if (items) data.constraints = items as OnboardingData['constraints'];
  if (bool(constraints.avoidWeightFocus) !== undefined) data.avoidWeightFocus = bool(constraints.avoidWeightFocus);

  return data;
}
