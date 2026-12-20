import { and, eq } from 'drizzle-orm';
import {
  cuisinePreferences,
  dailySchedules,
  dietaryPreferences,
  dietaryRestrictions,
  fastingPreferences,
  notificationPreferences,
  onboardingProgress,
  prayerPreferences,
  ramadanPreferences,
  trainingPreferences,
  userEquipment,
  userGoals,
  userMeasurements,
  userPreferences,
  userProfiles,
  type SunnahDatabase,
} from '@sunnahfit/database';
import { DEFAULT_NOTIFICATION_PREFS, type NotificationPreferences as SharedNotificationPrefs } from '@sunnahfit/shared';
import { DEFAULT_PRAYER_VISIBILITY } from '../defaults';
import {
  buildPersonalConstraints,
  buildPersonalizationContext,
  type CuisinePreferences,
  type DailySchedule,
  type DietaryRestrictions,
  type EquipmentPreferences,
  type FastingPreferences,
  type FitnessGoalProfile,
  type NotificationPreferences,
  type NutritionPreferences,
  type PersonalConstraints,
  type PersonalMeasurements,
  type PersonalizationContext,
  type PrayerPreferences,
  type RamadanPreferences,
  type TrainingPreferences,
  type WorkoutAvailability,
} from '@sunnahfit/personalization';


const DEFAULT_DAYS = [1, 3, 5];

export interface FitnessPreferencesView {
  fitnessGoal: FitnessGoalProfile;
  training: TrainingPreferences;
  equipment: EquipmentPreferences;
  availability: WorkoutAvailability;
  measurements: PersonalMeasurements;
}

export interface NutritionPreferencesView {
  nutrition: NutritionPreferences;
  dietaryRestrictions: DietaryRestrictions;
  cuisine: CuisinePreferences;
}

export interface RoutinePreferencesView {
  dailySchedule: DailySchedule;
}

export interface NotificationPreferencesView {
  notification: NotificationPreferences;
}

async function first<T>(rows: T[]): Promise<T | undefined> {
  return rows[0];
}

export async function loadFitnessPreferences(db: SunnahDatabase, userId: string): Promise<FitnessPreferencesView> {
  const [trainingRow, equipmentRow, measurementRow, goalsRow, profileRow] = await Promise.all([
    first(await db.select().from(trainingPreferences).where(eq(trainingPreferences.userId, userId)).limit(1).all()),
    first(await db.select().from(userEquipment).where(eq(userEquipment.userId, userId)).limit(1).all()),
    first(await db.select().from(userMeasurements).where(eq(userMeasurements.userId, userId)).limit(1).all()),
    first(await db.select().from(userGoals).where(and(eq(userGoals.userId, userId), eq(userGoals.isActive, true))).limit(1).all()),
    first(await db.select().from(userProfiles).where(eq(userProfiles.userId, userId)).limit(1).all()),
  ]);
  const equipment = (equipmentRow?.equipment ?? []) as EquipmentPreferences['available'];
  return {
    fitnessGoal: {
      primary: (goalsRow?.objective as FitnessGoalProfile['primary']) ?? undefined,
      secondary: (goalsRow?.secondaryGoals ?? []) as FitnessGoalProfile['secondary'],
      avoidWeightFocus: (trainingRow?.constraints ?? []).includes('avoid_weight_focus'),
      isMinor: (profileRow?.age ?? 99) < 18,
    },
    training: {
      experience: (trainingRow?.experience as TrainingPreferences['experience']) ?? undefined,
      activityLevel: (trainingRow?.activityLevel as TrainingPreferences['activityLevel']) ?? undefined,
      preferredTraining: (trainingRow?.preferredTraining ?? []) as TrainingPreferences['preferredTraining'],
      preferredLocation: (trainingRow?.preferredLocation as TrainingPreferences['preferredLocation']) ?? undefined,
    },
    equipment: {
      available: equipment,
      noEquipment: equipmentRow?.noEquipment ?? equipment.length === 0,
    },
    availability: {
      days: trainingRow?.preferredWorkoutDays ?? DEFAULT_DAYS,
      workoutsPerWeek: trainingRow?.weeklyWorkoutFrequency ?? 4,
      durationMinutes: trainingRow?.workoutDurationMinutes ?? 30,
      customDurationMinutes: trainingRow?.customDurationMinutes ?? undefined,
      timeOfDay: (trainingRow?.preferredWorkoutTime as WorkoutAvailability['timeOfDay']) ?? 'flexible',
      flexible: trainingRow?.scheduleFlexible ?? true,
      respectsPrayerWindows: false,
      ramadanAdjusted: false,
    },
    measurements: {
      heightCm: measurementRow?.heightCm ?? profileRow?.heightCm ?? undefined,
      currentWeightKg: measurementRow?.currentWeightKg ?? undefined,
      targetWeightKg: measurementRow?.targetWeightKg ?? goalsRow?.targetWeightKg ?? undefined,
      waistCm: measurementRow?.waistCm ?? undefined,
      chestCm: measurementRow?.chestCm ?? undefined,
      hipsCm: measurementRow?.hipsCm ?? undefined,
      armsCm: measurementRow?.armsCm ?? undefined,
      thighsCm: measurementRow?.thighsCm ?? undefined,
      bodyFatPercent: measurementRow?.bodyFatPercent ?? undefined,
    },
  };
}

export async function loadNutritionPreferences(db: SunnahDatabase, userId: string): Promise<NutritionPreferencesView> {
  const [dietRow, cuisineRow, restrictionRows] = await Promise.all([
    first(await db.select().from(dietaryPreferences).where(eq(dietaryPreferences.userId, userId)).limit(1).all()),
    first(await db.select().from(cuisinePreferences).where(eq(cuisinePreferences.userId, userId)).limit(1).all()),
    db.select().from(dietaryRestrictions).where(eq(dietaryRestrictions.userId, userId)).all(),
  ]);
  const restrictionValues = (type: string) =>
    restrictionRows.filter((row) => row.restrictionType === type).map((row) => row.value);
  const allergyRows = restrictionValues('allergy');
  const otherAllergies = restrictionRows.find((row) => row.restrictionType === 'allergy' && row.structuredNote)?.structuredNote ?? undefined;
  return {
    nutrition: {
      dietaryPreferences: (dietRow?.dietPreferences ?? ['halal']) as NutritionPreferences['dietaryPreferences'],
      foodBudget: (dietRow?.foodBudget as NutritionPreferences['foodBudget']) ?? undefined,
      weeklyBudget: dietRow?.weeklyBudget ?? undefined,
      budgetCurrency: dietRow?.budgetCurrency ?? undefined,
      budgetPeriod: (dietRow?.budgetPeriod as NutritionPreferences['budgetPeriod']) ?? undefined,
      cookingPreferences: (dietRow?.cookingPreferences ?? []) as NutritionPreferences['cookingPreferences'],
      mealsPerDay: dietRow?.mealsPerDay ?? undefined,
    },
    dietaryRestrictions: {
      allergies: allergyRows.filter((value) => value !== otherAllergies),
      otherAllergies,
      dislikedIngredients: (dietRow?.dislikedIngredients ?? []) as string[],
      hasProfessionalGuidance: restrictionRows.some(
        (row) => row.restrictionType === 'preference' && row.value === 'professional_dietary_guidance',
      ),
      avoidAutomatedTargets: restrictionRows.some(
        (row) => row.restrictionType === 'preference' && row.value === 'avoid_automated_targets',
      ),
    },
    cuisine: {
      selected: (cuisineRow?.cuisines ?? []) as string[],
      cookingPreferences: (dietRow?.cookingPreferences ?? []) as CuisinePreferences['cookingPreferences'],
      foodBudget: (dietRow?.foodBudget as CuisinePreferences['foodBudget']) ?? undefined,
    },
  };
}

export async function loadPrayerPreferencesView(db: SunnahDatabase, userId: string): Promise<PrayerPreferences> {
  const [row, profile] = await Promise.all([
    first(await db.select().from(prayerPreferences).where(eq(prayerPreferences.userId, userId)).limit(1).all()),
    first(await db.select().from(userProfiles).where(eq(userProfiles.userId, userId)).limit(1).all()),
  ]);
  return {
    enabled: row?.enabled ?? false,
    schedulingAware: row?.schedulingAware ?? false,
    showOnDashboard: row?.showOnDashboard ?? (row?.enabled ?? false),
    reminders: row?.remindersEnabled ?? false,
    timeDisplay: row?.timeDisplayEnabled ?? true,
    calculationMethod: (row?.calculationMethod as PrayerPreferences['calculationMethod']) ?? 'muslim_world_league',
    asrMethod: (row?.asrMethod as PrayerPreferences['asrMethod']) ?? 'standard',
    manualAdjustmentMinutes: row?.manualAdjustmentMinutes ?? 0,
    cityMode: (row?.cityMode as PrayerPreferences['cityMode']) ?? 'manual_city',
    cityName: row?.locationName && row.locationName !== 'Makkah (sample)' ? row.locationName : undefined,
    timezone: row?.timezone ?? profile?.timezone ?? 'UTC',
    hijriOffsetDays: row?.hijriOffsetDays ?? profile?.hijriOffsetDays ?? 0,
    hijriCalendarEnabled: row?.hijriCalendarEnabled ?? true,
  };
}

export async function loadFastingPreferencesView(db: SunnahDatabase, userId: string): Promise<FastingPreferences> {
  const row = await first(
    await db.select().from(fastingPreferences).where(eq(fastingPreferences.userId, userId)).limit(1).all(),
  );
  const schedule = (row?.schedule ?? []) as FastingPreferences['schedule'];
  const preferred = (row?.preferredFastingDays ?? []) as FastingPreferences['preferredFastingDays'];
  return {
    enabled: row?.enabled ?? false,
    ramadanModeEnabled: row?.ramadanModeEnabled ?? false,
    schedule,
    preferredFastingDays: preferred,
    showNonFastingDays: row?.showNonFastingDays ?? true,
    suhoorReminders: row?.showSuhoorReminder ?? true,
    iftarReminders: row?.showIftarReminder ?? true,
    skippedOrPreferNotToSay: schedule.includes('prefer_not_to_say'),
  };
}

export async function loadRamadanPreferencesView(
  db: SunnahDatabase,
  userId: string,
  timezone = 'UTC',
): Promise<RamadanPreferences> {
  const row = await first(
    await db.select().from(ramadanPreferences).where(eq(ramadanPreferences.userId, userId)).limit(1).all(),
  );
  return {
    enabled: row?.enabled ?? false,
    focus: (row?.focus ?? []) as RamadanPreferences['focus'],
    workoutPeriods: (row?.workoutPeriods ?? []) as RamadanPreferences['workoutPeriods'],
    nonFastingDays: (row?.nonFastingDays ?? []) as number[],
    suhoorReminders: row?.suhoorReminders ?? true,
    iftarReminders: row?.iftarReminders ?? true,
    preserveRegularSettings: true,
    schedule: row
      ? {
          year: row.year,
          ramadanDay: row.ramadanDay,
          totalDays: row.totalDays,
          startDate: row.startDate,
          suhoorEndTime: row.suhoorEndTime,
          iftarTime: row.iftarTime,
          timezone: row.timezone ?? timezone,
        }
      : undefined,
  };
}

export async function loadDailySchedule(db: SunnahDatabase, userId: string, timezone = 'UTC'): Promise<DailySchedule> {
  const row = await first(
    await db.select().from(dailySchedules).where(eq(dailySchedules.userId, userId)).limit(1).all(),
  );
  return {
    wakeTime: row?.wakeTime ?? '05:30',
    bedtime: row?.bedtime ?? '22:30',
    workHoursStart: row?.workHoursStart ?? undefined,
    workHoursEnd: row?.workHoursEnd ?? undefined,
    studyHoursStart: row?.studyHoursStart ?? undefined,
    studyHoursEnd: row?.studyHoursEnd ?? undefined,
    mealTimes: (row?.mealTimes ?? {}) as DailySchedule['mealTimes'],
    dailyStepGoal: row?.dailyStepGoal ?? undefined,
    hydrationReminders: row?.hydrationReminders ?? true,
    workoutReminders: row?.workoutReminders ?? true,
    timezone: row?.timezone ?? timezone,
    spansMidnight: row?.spansMidnight ?? false,
  };
}

export async function loadNotificationPreferences(db: SunnahDatabase, userId: string): Promise<NotificationPreferences> {
  const row = await first(
    await db.select().from(notificationPreferences).where(eq(notificationPreferences.userId, userId)).limit(1).all(),
  );
  return {
    categories: {
      ...DEFAULT_NOTIFICATION_PREFS,
      ...((row?.categories ?? {}) as Partial<SharedNotificationPrefs>),
    } as SharedNotificationPrefs,
    permissionStatus: (row?.permissionStatus as NotificationPreferences['permissionStatus']) ?? 'undetermined',
    permissionAskedAt: row?.permissionAskedAt ? new Date(row.permissionAskedAt).toISOString() : undefined,
    enabled: row?.enabled ?? false,
  };
}

export async function loadPersonalConstraints(db: SunnahDatabase, userId: string): Promise<PersonalConstraints> {
  const row = await first(
    await db.select().from(trainingPreferences).where(eq(trainingPreferences.userId, userId)).limit(1).all(),
  );
  return buildPersonalConstraints((row?.constraints ?? []) as PersonalConstraints['items']);
}

export async function loadPersonalizationContextForUser(
  db: SunnahDatabase,
  userId: string,
  options: { localDate?: string; now?: Date } = {},
): Promise<PersonalizationContext | null> {
  const [profileRow, prefsRow, goalsRow, onboardingRow] = await Promise.all([
    first(await db.select().from(userProfiles).where(eq(userProfiles.userId, userId)).limit(1).all()),
    first(await db.select().from(userPreferences).where(eq(userPreferences.userId, userId)).limit(1).all()),
    first(await db.select().from(userGoals).where(and(eq(userGoals.userId, userId), eq(userGoals.isActive, true))).limit(1).all()),
    first(await db.select().from(onboardingProgress).where(eq(onboardingProgress.userId, userId)).limit(1).all()),
  ]);
  if (!profileRow && !onboardingRow) return null;
  const [fitness, nutrition, prayer, fasting, ramadan, daily, notification, constraints] = await Promise.all([
    loadFitnessPreferences(db, userId),
    loadNutritionPreferences(db, userId),
    loadPrayerPreferencesView(db, userId),
    loadFastingPreferencesView(db, userId),
    loadRamadanPreferencesView(db, userId, profileRow?.timezone ?? 'UTC'),
    loadDailySchedule(db, userId, profileRow?.timezone ?? 'UTC'),
    loadNotificationPreferences(db, userId),
    loadPersonalConstraints(db, userId),
  ]);
  return buildPersonalizationContext(
    {
      profile: profileRow
        ? {
            userId,
            displayName: profileRow.displayName,
            preferredName: profileRow.preferredName ?? undefined,
            countryCode: profileRow.countryCode ?? undefined,
            gender: profileRow.gender ?? undefined,
            age: profileRow.age ?? undefined,
            heightCm: profileRow.heightCm ?? undefined,
            timezone: profileRow.timezone,
            locale: profileRow.locale as PersonalizationContext['profile']['language'],
            hijriOffsetDays: profileRow.hijriOffsetDays,
          }
        : undefined,
      appPreferences: {
        theme: (prefsRow?.theme as PersonalizationContext['appPreferences']['theme']) ?? 'system',
        units: (prefsRow?.units as PersonalizationContext['appPreferences']['units']) ?? 'metric',
        language: (prefsRow?.language as PersonalizationContext['appPreferences']['language']) ?? 'en',
        weekStartsOn: (prefsRow?.weekStartsOn as 0 | 1 | 6) ?? 0,
        reducedMotion: prefsRow?.reducedMotion ?? false,
        hapticsEnabled: prefsRow?.hapticsEnabled ?? true,
        ramadanModeEnabled: prefsRow?.ramadanModeEnabled ?? ramadan.enabled,
        hijriDateEnabled: prefsRow?.hijriDateEnabled ?? true,
        dashboardLayout: prefsRow?.dashboardLayout ?? undefined,
      },
      goals: goalsRow
        ? {
            objective: goalsRow.objective as PersonalizationContext['goals']['objective'],
            targetWeightKg: goalsRow.targetWeightKg ?? undefined,
            weeklyWorkoutTarget: goalsRow.weeklyWorkoutTarget,
            dailyCalorieTarget: goalsRow.dailyCalorieTarget,
            proteinTargetG: goalsRow.proteinTargetG,
            carbTargetG: goalsRow.carbTargetG,
            fatTargetG: goalsRow.fatTargetG,
            waterTargetMl: goalsRow.waterTargetMl,
            isDemoTargets: goalsRow.isDemoTargets,
            updatedAt: new Date(goalsRow.updatedAt).toISOString(),
          }
        : undefined,
      onboarding: {
        completed: onboardingRow?.completed ?? false,
        data: (onboardingRow?.data ?? {}) as Record<string, unknown>,
      },
      preferencesSnapshot: {
        fitnessGoal: fitness.fitnessGoal,
        training: fitness.training,
        equipment: fitness.equipment,
        availability: fitness.availability,
        measurements: fitness.measurements,
        nutrition: nutrition.nutrition,
        dietaryRestrictions: nutrition.dietaryRestrictions,
        cuisine: nutrition.cuisine,
        prayer,
        fasting,
        ramadan,
        dailySchedule: daily,
        notification,
        constraints,
      },
    },
    options,
  );
}

function normalizeEquipment(equipment: EquipmentPreferences['available']): EquipmentPreferences {
  const unique = [...new Set(equipment)];
  const noEquipment = unique.includes('none') || unique.length === 0;
  return {
    available: noEquipment ? (unique.includes('none') ? ['none'] : []) : unique.filter((item) => item !== 'none'),
    noEquipment,
  };
}

export async function saveFitnessPreferences(
  db: SunnahDatabase,
  userId: string,
  patch: {
    fitnessGoal?: Partial<FitnessGoalProfile>;
    training?: Partial<TrainingPreferences>;
    equipment?: Partial<EquipmentPreferences>;
    availability?: Partial<WorkoutAvailability>;
    measurements?: Partial<PersonalMeasurements>;
  },
  now = Date.now(),
): Promise<FitnessPreferencesView> {
  const current = await loadFitnessPreferences(db, userId);
  const training = { ...current.training, ...(patch.training ?? {}) };
  const equipment = normalizeEquipment(patch.equipment?.available ?? current.equipment.available);
  const availability = { ...current.availability, ...(patch.availability ?? {}) };
  const measurements = { ...current.measurements, ...(patch.measurements ?? {}) };
  const constraints = await loadPersonalConstraints(db, userId);
  const mergedConstraints = patch.fitnessGoal?.avoidWeightFocus != null
    ? buildPersonalConstraints(
        patch.fitnessGoal.avoidWeightFocus
          ? [...constraints.items, 'avoid_weight_focus']
          : constraints.items.filter((item) => item !== 'avoid_weight_focus'),
      )
    : constraints;

  const existingTraining = await first(
    await db.select().from(trainingPreferences).where(eq(trainingPreferences.userId, userId)).limit(1).all(),
  );
  const trainingRow = {
    experience: training.experience ?? null,
    activityLevel: training.activityLevel ?? null,
    preferredTraining: training.preferredTraining,
    preferredLocation: training.preferredLocation ?? null,
    weeklyWorkoutFrequency: availability.workoutsPerWeek,
    workoutDurationMinutes: availability.durationMinutes,
    customDurationMinutes: availability.customDurationMinutes ?? null,
    preferredWorkoutDays: availability.days,
    preferredWorkoutTime: availability.timeOfDay,
    scheduleFlexible: availability.flexible,
    constraints: mergedConstraints.items,
  };
  if (existingTraining) {
    await db
      .update(trainingPreferences)
      .set({ ...trainingRow, version: (existingTraining.version ?? 1) + 1, updatedAt: now })
      .where(eq(trainingPreferences.userId, userId))
      .run();
  } else {
    await db
      .insert(trainingPreferences)
      .values({ userId, ...trainingRow, createdAt: now, updatedAt: now })
      .run();
  }
  await db
    .insert(userEquipment)
    .values({ userId, equipment: equipment.available, noEquipment: equipment.noEquipment, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({
      target: userEquipment.userId,
      set: { equipment: equipment.available, noEquipment: equipment.noEquipment, updatedAt: now },
    })
    .run();
  const existingMeasurement = await first(
    await db.select().from(userMeasurements).where(eq(userMeasurements.userId, userId)).limit(1).all(),
  );
  const measurementRow = {
    heightCm: measurements.heightCm ?? null,
    currentWeightKg: measurements.currentWeightKg ?? null,
    targetWeightKg: measurements.targetWeightKg ?? null,
    waistCm: measurements.waistCm ?? null,
    chestCm: measurements.chestCm ?? null,
    hipsCm: measurements.hipsCm ?? null,
    armsCm: measurements.armsCm ?? null,
    thighsCm: measurements.thighsCm ?? null,
    bodyFatPercent: measurements.bodyFatPercent ?? null,
    measuredAt: now,
  };
  if (existingMeasurement) {
    await db
      .update(userMeasurements)
      .set({ ...measurementRow, version: (existingMeasurement.version ?? 1) + 1, updatedAt: now })
      .where(eq(userMeasurements.userId, userId))
      .run();
  } else {
    await db.insert(userMeasurements).values({ userId, ...measurementRow, createdAt: now, updatedAt: now }).run();
  }
  if (measurements.heightCm != null) {
    await db
      .update(userProfiles)
      .set({ heightCm: Math.round(measurements.heightCm), updatedAt: now })
      .where(eq(userProfiles.userId, userId))
      .run();
  }
  const goalObjective = patch.fitnessGoal?.primary ?? current.fitnessGoal.primary;
  const secondaryGoals = patch.fitnessGoal?.secondary ?? current.fitnessGoal.secondary;
  if (goalObjective) {
    const existingGoal = await first(
      await db.select().from(userGoals).where(and(eq(userGoals.userId, userId), eq(userGoals.isActive, true))).limit(1).all(),
    );
    const goalSet = {
      objective: goalObjective,
      secondaryGoals,
      targetWeightKg: measurements.targetWeightKg ?? null,
      weeklyWorkoutTarget: availability.workoutsPerWeek,
      updatedAt: now,
    };
    if (existingGoal) {
      await db
        .update(userGoals)
        .set({ ...goalSet, version: (existingGoal.version ?? 1) + 1 })
        .where(eq(userGoals.id, existingGoal.id))
        .run();
    } else {
      await db
        .insert(userGoals)
        .values({
          id: crypto.randomUUID(),
          userId,
          objective: goalObjective,
          secondaryGoals,
          targetWeightKg: measurements.targetWeightKg ?? null,
          weeklyWorkoutTarget: availability.workoutsPerWeek,
          dailyCalorieTarget: 2200,
          proteinTargetG: 150,
          carbTargetG: 250,
          fatTargetG: 67,
          waterTargetMl: 2500,
          isDemoTargets: true,
          isActive: true,
          createdAt: now,
          updatedAt: now,
        })
        .run();
    }
  }
  return loadFitnessPreferences(db, userId);
}

export async function saveNutritionPreferences(
  db: SunnahDatabase,
  userId: string,
  patch: {
    nutrition?: Partial<NutritionPreferences>;
    dietaryRestrictions?: Partial<DietaryRestrictions>;
    cuisine?: Partial<CuisinePreferences>;
  },
  now = Date.now(),
): Promise<NutritionPreferencesView> {
  const current = await loadNutritionPreferences(db, userId);
  const nutrition: NutritionPreferences = {
    ...current.nutrition,
    ...(patch.nutrition ?? {}),
    cookingPreferences: patch.cuisine?.cookingPreferences ?? patch.nutrition?.cookingPreferences ?? current.nutrition.cookingPreferences,
    foodBudget: patch.cuisine?.foodBudget ?? patch.nutrition?.foodBudget ?? current.nutrition.foodBudget,
  };
  const restrictions: DietaryRestrictions = { ...current.dietaryRestrictions, ...(patch.dietaryRestrictions ?? {}) };
  const cuisine: CuisinePreferences = {
    selected: patch.cuisine?.selected ?? current.cuisine.selected,
    cookingPreferences: nutrition.cookingPreferences,
    foodBudget: nutrition.foodBudget,
  };
  const existingDiet = await first(
    await db.select().from(dietaryPreferences).where(eq(dietaryPreferences.userId, userId)).limit(1).all(),
  );
  const dietRow = {
    dietPreferences: nutrition.dietaryPreferences.length > 0 ? nutrition.dietaryPreferences : ['halal'],
    dislikedIngredients: restrictions.dislikedIngredients,
    cookingPreferences: nutrition.cookingPreferences,
    foodBudget: nutrition.foodBudget ?? null,
    weeklyBudget: nutrition.weeklyBudget ?? null,
    budgetCurrency: nutrition.budgetCurrency ?? null,
    budgetPeriod: nutrition.budgetPeriod ?? null,
    mealsPerDay: nutrition.mealsPerDay ?? null,
  };
  if (existingDiet) {
    await db
      .update(dietaryPreferences)
      .set({ ...dietRow, version: (existingDiet.version ?? 1) + 1, updatedAt: now })
      .where(eq(dietaryPreferences.userId, userId))
      .run();
  } else {
    await db.insert(dietaryPreferences).values({ userId, ...dietRow, createdAt: now, updatedAt: now }).run();
  }
  await db.delete(dietaryRestrictions).where(eq(dietaryRestrictions.userId, userId)).run();
  const insertRestriction = async (restrictionType: 'allergy' | 'preference', value: string, note?: string) => {
    await db
      .insert(dietaryRestrictions)
      .values({
        id: crypto.randomUUID(),
        userId,
        restrictionType,
        value,
        structuredNote: note ?? null,
        createdAt: now,
        updatedAt: now,
      })
      .run();
  };
  for (const allergy of restrictions.allergies) await insertRestriction('allergy', allergy);
  if (restrictions.otherAllergies?.trim()) {
    await insertRestriction('allergy', `Other: ${restrictions.otherAllergies.trim().slice(0, 80)}`, restrictions.otherAllergies.trim());
  }
  if (restrictions.hasProfessionalGuidance) await insertRestriction('preference', 'professional_dietary_guidance');
  if (restrictions.avoidAutomatedTargets) await insertRestriction('preference', 'avoid_automated_targets');
  await db
    .insert(cuisinePreferences)
    .values({ userId, cuisines: cuisine.selected, createdAt: now, updatedAt: now })
    .onConflictDoUpdate({ target: cuisinePreferences.userId, set: { cuisines: cuisine.selected, updatedAt: now } })
    .run();
  return loadNutritionPreferences(db, userId);
}

export async function savePrayerPreferences(
  db: SunnahDatabase,
  userId: string,
  patch: Partial<PrayerPreferences>,
  now = Date.now(),
): Promise<PrayerPreferences> {
  const current = await loadPrayerPreferencesView(db, userId);
  const merged: PrayerPreferences = { ...current, ...patch };
  const existing = await first(
    await db.select().from(prayerPreferences).where(eq(prayerPreferences.userId, userId)).limit(1).all(),
  );
  const row = {
    calculationMethod: merged.calculationMethod,
    asrMethod: merged.asrMethod,
    locationName: merged.cityName ?? 'Makkah (sample)',
    timezone: merged.timezone,
    hijriOffsetDays: merged.hijriOffsetDays,
    prayerVisibility: existing?.prayerVisibility ?? DEFAULT_PRAYER_VISIBILITY,
    enabled: merged.enabled,
    schedulingAware: merged.schedulingAware,
    showOnDashboard: merged.showOnDashboard,
    remindersEnabled: merged.reminders,
    timeDisplayEnabled: merged.timeDisplay,
    manualAdjustmentMinutes: merged.manualAdjustmentMinutes,
    cityMode: merged.cityMode,
    hijriCalendarEnabled: merged.hijriCalendarEnabled,
  };
  if (existing) {
    await db
      .update(prayerPreferences)
      .set({ ...row, version: (existing.version ?? 1) + 1, updatedAt: now })
      .where(eq(prayerPreferences.userId, userId))
      .run();
  } else {
    await db.insert(prayerPreferences).values({ userId, ...row, createdAt: now, updatedAt: now }).run();
  }
  if (merged.hijriOffsetDays !== current.hijriOffsetDays) {
    await db.update(userProfiles).set({ hijriOffsetDays: merged.hijriOffsetDays, updatedAt: now }).where(eq(userProfiles.userId, userId)).run();
  }
  return loadPrayerPreferencesView(db, userId);
}

export async function saveFastingPreferences(
  db: SunnahDatabase,
  userId: string,
  patch: Partial<FastingPreferences>,
  now = Date.now(),
): Promise<FastingPreferences> {
  const current = await loadFastingPreferencesView(db, userId);
  const merged: FastingPreferences = { ...current, ...patch };
  const preferred = patch.preferredFastingDays ?? (merged.schedule.filter((item) => item !== 'none' && item !== 'prefer_not_to_say') as FastingPreferences['preferredFastingDays']);
  const existing = await first(
    await db.select().from(fastingPreferences).where(eq(fastingPreferences.userId, userId)).limit(1).all(),
  );
  const row = {
    ramadanModeEnabled: merged.ramadanModeEnabled,
    preferredFastingDays: preferred,
    showNonFastingDays: merged.showNonFastingDays,
    showSuhoorReminder: merged.suhoorReminders,
    showIftarReminder: merged.iftarReminders,
    enabled: merged.enabled,
    schedule: merged.schedule,
  };
  if (existing) {
    await db
      .update(fastingPreferences)
      .set({ ...row, version: (existing.version ?? 1) + 1, updatedAt: now })
      .where(eq(fastingPreferences.userId, userId))
      .run();
  } else {
    await db.insert(fastingPreferences).values({ userId, ...row, createdAt: now, updatedAt: now }).run();
  }
  if (patch.ramadanModeEnabled != null) {
    await db
      .update(userPreferences)
      .set({ ramadanModeEnabled: patch.ramadanModeEnabled, updatedAt: now })
      .where(eq(userPreferences.userId, userId))
      .run();
  }
  return loadFastingPreferencesView(db, userId);
}

export async function saveRamadanPreferences(
  db: SunnahDatabase,
  userId: string,
  patch: Partial<RamadanPreferences>,
  now = Date.now(),
): Promise<RamadanPreferences> {
  const current = await loadRamadanPreferencesView(db, userId);
  const merged: RamadanPreferences = { ...current, ...patch, preserveRegularSettings: true };
  const existing = await first(
    await db.select().from(ramadanPreferences).where(eq(ramadanPreferences.userId, userId)).limit(1).all(),
  );
  const date = new Date(now);
  const startDate = merged.schedule?.startDate ?? existing?.startDate ?? `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
  const row = {
    year: merged.schedule?.year ?? existing?.year ?? date.getUTCFullYear(),
    ramadanDay: merged.schedule?.ramadanDay ?? existing?.ramadanDay ?? 1,
    totalDays: merged.schedule?.totalDays ?? existing?.totalDays ?? 30,
    startDate,
    suhoorEndTime: merged.schedule?.suhoorEndTime ?? existing?.suhoorEndTime ?? '05:10',
    iftarTime: merged.schedule?.iftarTime ?? existing?.iftarTime ?? '18:12',
    timezone: merged.schedule?.timezone ?? existing?.timezone ?? 'UTC',
    enabled: merged.enabled,
    focus: merged.focus,
    workoutPeriods: merged.workoutPeriods,
    nonFastingDays: merged.nonFastingDays,
    suhoorReminders: merged.suhoorReminders,
    iftarReminders: merged.iftarReminders,
  };
  if (existing) {
    await db
      .update(ramadanPreferences)
      .set({ ...row, version: (existing.version ?? 1) + 1, updatedAt: now })
      .where(eq(ramadanPreferences.userId, userId))
      .run();
  } else {
    await db.insert(ramadanPreferences).values({ userId, ...row, createdAt: now, updatedAt: now }).run();
  }
  if (patch.enabled != null) {
    await db
      .update(userPreferences)
      .set({ ramadanModeEnabled: patch.enabled, updatedAt: now })
      .where(eq(userPreferences.userId, userId))
      .run();
  }
  return loadRamadanPreferencesView(db, userId);
}

export async function saveDailySchedule(
  db: SunnahDatabase,
  userId: string,
  patch: Partial<DailySchedule>,
  now = Date.now(),
): Promise<DailySchedule> {
  const current = await loadDailySchedule(db, userId);
  const merged: DailySchedule = {
    ...current,
    ...patch,
    mealTimes: { ...current.mealTimes, ...(patch.mealTimes ?? {}) },
  };
  const existing = await first(
    await db.select().from(dailySchedules).where(eq(dailySchedules.userId, userId)).limit(1).all(),
  );
  const row = {
    wakeTime: merged.wakeTime,
    bedtime: merged.bedtime,
    workHoursStart: merged.workHoursStart ?? null,
    workHoursEnd: merged.workHoursEnd ?? null,
    studyHoursStart: merged.studyHoursStart ?? null,
    studyHoursEnd: merged.studyHoursEnd ?? null,
    mealTimes: merged.mealTimes,
    dailyStepGoal: merged.dailyStepGoal ?? null,
    hydrationReminders: merged.hydrationReminders,
    workoutReminders: merged.workoutReminders,
    timezone: merged.timezone,
    spansMidnight: merged.spansMidnight,
  };
  if (existing) {
    await db
      .update(dailySchedules)
      .set({ ...row, version: (existing.version ?? 1) + 1, updatedAt: now })
      .where(eq(dailySchedules.userId, userId))
      .run();
  } else {
    await db.insert(dailySchedules).values({ userId, ...row, createdAt: now, updatedAt: now }).run();
  }
  return loadDailySchedule(db, userId);
}

export async function saveNotificationPreferences(
  db: SunnahDatabase,
  userId: string,
  patch: Partial<NotificationPreferences>,
  now = Date.now(),
): Promise<NotificationPreferences> {
  const current = await loadNotificationPreferences(db, userId);
  const merged: NotificationPreferences = {
    ...current,
    ...patch,
    categories: { ...current.categories, ...(patch.categories ?? {}) },
  };
  const existing = await first(
    await db.select().from(notificationPreferences).where(eq(notificationPreferences.userId, userId)).limit(1).all(),
  );
  const row = {
    categories: merged.categories,
    permissionStatus: merged.permissionStatus,
    permissionAskedAt: merged.permissionAskedAt ? new Date(merged.permissionAskedAt).getTime() : existing?.permissionAskedAt ?? null,
    enabled: merged.enabled,
  };
  if (existing) {
    await db
      .update(notificationPreferences)
      .set({ ...row, version: (existing.version ?? 1) + 1, updatedAt: now })
      .where(eq(notificationPreferences.userId, userId))
      .run();
  } else {
    await db.insert(notificationPreferences).values({ userId, ...row, createdAt: now, updatedAt: now }).run();
  }
  return loadNotificationPreferences(db, userId);
}

export async function savePersonalConstraints(
  db: SunnahDatabase,
  userId: string,
  patch: Partial<PersonalConstraints>,
  now = Date.now(),
): Promise<PersonalConstraints> {
  const current = await loadPersonalConstraints(db, userId);
  let items = patch.items ?? current.items;
  const setItem = (item: PersonalConstraints['items'][number], enabled: boolean) => {
    items = enabled ? [...new Set([...items, item])] : items.filter((value) => value !== item);
  };
  if (patch.limitedMobility != null) setItem('limited_mobility', patch.limitedMobility);
  if (patch.lowImpactPreferred != null) setItem('prefer_low_impact', patch.lowImpactPreferred);
  if (patch.avoidWeightFocus != null) setItem('avoid_weight_focus', patch.avoidWeightFocus);
  if (patch.avoidAutomatedTargets != null) setItem('avoid_automated_targets', patch.avoidAutomatedTargets);
  if (patch.hasProfessionalGuidance != null) setItem('professional_dietary_guidance', patch.hasProfessionalGuidance);
  if (patch.hasExerciseRestrictions != null) setItem('exercise_restrictions', patch.hasExerciseRestrictions);
  const merged = buildPersonalConstraints(items);
  const existing = await first(
    await db.select().from(trainingPreferences).where(eq(trainingPreferences.userId, userId)).limit(1).all(),
  );
  if (existing) {
    await db
      .update(trainingPreferences)
      .set({ constraints: merged.items, updatedAt: now })
      .where(eq(trainingPreferences.userId, userId))
      .run();
  } else {
    await db
      .insert(trainingPreferences)
      .values({ userId, constraints: merged.items, createdAt: now, updatedAt: now })
      .run();
  }
  return merged;
}

export async function applyOnboardingToPersonalization(
  db: SunnahDatabase,
  userId: string,
  data: Record<string, unknown>,
  now = Date.now(),
): Promise<{ context: PersonalizationContext | null }> {
  const context = buildPersonalizationContext({
    onboarding: { completed: true, data },
  });
  const profile = context.profile;
  await saveFitnessPreferences(
    db,
    userId,
    {
      fitnessGoal: {
        primary: profile.fitnessGoal.primary ?? undefined,
        secondary: profile.fitnessGoal.secondary,
        avoidWeightFocus: profile.fitnessGoal.avoidWeightFocus,
        isMinor: profile.fitnessGoal.isMinor,
      },
      training: profile.training,
      equipment: profile.equipment,
      availability: profile.availability,
      measurements: profile.measurements,
    },
    now,
  );
  await saveNutritionPreferences(
    db,
    userId,
    {
      nutrition: profile.nutrition,
      dietaryRestrictions: profile.dietaryRestrictions,
      cuisine: profile.cuisine,
    },
    now,
  );
  await savePrayerPreferences(db, userId, profile.prayer, now);
  await saveFastingPreferences(db, userId, profile.fasting, now);
  await saveRamadanPreferences(db, userId, profile.ramadan, now);
  await saveDailySchedule(db, userId, profile.dailySchedule, now);
  await saveNotificationPreferences(db, userId, profile.notification, now);
  await savePersonalConstraints(db, userId, profile.constraints, now);
  return { context };
}
