import type {
  foodServings,
  foods,
  hydrationLogs,
  mealItems,
  mealLogs,
  onboardingProgress,
  userGoals,
  userPreferences,
  userProfiles,
  weightLogs,
  workoutExercises,
  workoutSessions,
  workoutSets,
  workouts,
  exercises,
} from '@sunnahfit/database';
import type {
  Equipment,
  Exercise,
  Food,
  HydrationLog,
  MealItem,
  MealLog,
  OnboardingProgress,
  UserGoals,
  UserPreferences,
  UserProfile,
  WeightLog,
  Workout,
  WorkoutExercise,
  WorkoutSession,
  WorkoutSetLog,
} from '@sunnahfit/shared';
import { DEFAULT_PREFERENCES, defaultDashboardLayout, defaultNotificationPrefs, defaultPrivacyPrefs } from './defaults';

type FoodRow = typeof foods.$inferSelect;
type FoodServingRow = typeof foodServings.$inferSelect;
type MealLogRow = typeof mealLogs.$inferSelect;
type MealItemRow = typeof mealItems.$inferSelect;
type HydrationRow = typeof hydrationLogs.$inferSelect;
type WeightRow = typeof weightLogs.$inferSelect;
type ExerciseRow = typeof exercises.$inferSelect;
type WorkoutRow = typeof workouts.$inferSelect;
type WorkoutExerciseRow = typeof workoutExercises.$inferSelect & { exerciseName?: string };
export type WorkoutExerciseRowLike = WorkoutExerciseRow;
type WorkoutSessionRow = typeof workoutSessions.$inferSelect;
type WorkoutSetRow = typeof workoutSets.$inferSelect;
type ProfileRow = typeof userProfiles.$inferSelect;
type PreferencesRow = typeof userPreferences.$inferSelect;
type OnboardingRow = typeof onboardingProgress.$inferSelect;
type GoalsRow = typeof userGoals.$inferSelect;

export function rowToFood(row: FoodRow, servingRows: FoodServingRow[]): Food {
  const servings = servingRows
    .slice()
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((serving) => ({
      id: serving.id,
      label: serving.label,
      grams: serving.grams,
      isDefault: serving.isDefault,
    }));
  return {
    id: row.id,
    name: row.name,
    description: row.description ?? undefined,
    category: row.category,
    cuisine: row.cuisine,
    halalStatus: row.halalStatus,
    verificationStatus: row.verificationStatus,
    servingLabel: row.servingLabel,
    servingGrams: row.servingGrams,
    per100g: {
      calories: row.caloriesPer100g,
      proteinG: row.proteinPer100g,
      carbsG: row.carbsPer100g,
      fatG: row.fatPer100g,
      ...(row.fiberPer100g != null ? { fiberG: row.fiberPer100g } : {}),
      ...(row.sugarPer100g != null ? { sugarG: row.sugarPer100g } : {}),
      ...(row.sodiumMgPer100g != null ? { sodiumMg: row.sodiumMgPer100g } : {}),
    },
    servings:
      servings.length > 0
        ? servings
        : [
            {
              id: `${row.id}_default`,
              label: row.servingLabel,
              grams: row.servingGrams,
              isDefault: true,
            },
          ],
    tags: row.tags ?? [],
    isCustom: false,
  };
}

export function rowToMealItem(row: MealItemRow): MealItem {
  return {
    id: row.id,
    mealLogId: row.mealLogId,
    foodId: row.foodId ?? undefined,
    name: row.nameSnapshot,
    servingLabel: row.servingLabel,
    quantity: row.quantity,
    grams: row.grams,
    nutrition: {
      calories: row.calories,
      proteinG: row.proteinG,
      carbsG: row.carbsG,
      fatG: row.fatG,
      ...(row.fiberG != null ? { fiberG: row.fiberG } : {}),
      ...(row.sugarG != null ? { sugarG: row.sugarG } : {}),
      ...(row.sodiumMg != null ? { sodiumMg: row.sodiumMg } : {}),
    },
    isEstimated: row.isEstimated,
    verificationStatus: row.verificationStatus,
    emoji: row.emoji ?? undefined,
  };
}

export function rowToMealLog(row: MealLogRow, items: MealItemRow[]): MealLog {
  return {
    id: row.id,
    userId: row.userId,
    localDate: row.localDate,
    timezone: row.timezone,
    mealType: row.mealType,
    loggedAt: new Date(row.loggedAt).toISOString(),
    source: row.source,
    items: items.map(rowToMealItem),
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

export function rowToHydrationLog(row: HydrationRow): HydrationLog {
  return {
    id: row.id,
    userId: row.userId,
    amountMl: row.amountMl,
    localDate: row.localDate,
    timezone: row.timezone,
    loggedAt: new Date(row.loggedAt).toISOString(),
    source: row.source,
    createdAt: new Date(row.createdAt).toISOString(),
  };
}

export function rowToWeightLog(row: WeightRow): WeightLog {
  return {
    id: row.id,
    userId: row.userId,
    weightKg: row.weightKg,
    localDate: row.localDate,
    timezone: row.timezone,
    loggedAt: new Date(row.loggedAt).toISOString(),
    note: row.note ?? undefined,
    createdAt: new Date(row.createdAt).toISOString(),
  };
}

export function rowToExercise(row: ExerciseRow): Exercise {
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    description: row.description,
    primaryMuscleGroup: row.primaryMuscleGroup,
    secondaryMuscleGroups: row.secondaryMuscleGroups ?? [],
    equipment: row.equipment as Equipment,
    difficulty: row.difficulty,
    instructions: row.instructions ?? [],
    tips: row.tips ?? [],
    mediaKey: row.mediaKey ?? undefined,
  };
}

export function rowToWorkout(row: WorkoutRow, exerciseRows: WorkoutExerciseRow[]): Workout {
  const mappedExercises: WorkoutExercise[] = exerciseRows
    .slice()
    .sort((a, b) => a.position - b.position)
    .map((item) => ({
      id: item.id,
      exerciseId: item.exerciseId,
      exerciseName: item.exerciseName ?? item.exerciseId,
      sets: item.sets,
      reps: item.reps,
      restSeconds: item.restSeconds,
      ...(item.targetWeightKg != null ? { targetWeightKg: item.targetWeightKg } : {}),
      ...(item.notes ? { notes: item.notes } : {}),
    }));
  return {
    id: row.id,
    programId: row.programId ?? undefined,
    slug: row.slug,
    title: row.title,
    description: row.description,
    level: row.level,
    location: row.location,
    estimatedMinutes: row.estimatedMinutes,
    equipment: (row.equipment ?? []) as Equipment[],
    tags: row.tags ?? [],
    coverKey: row.coverKey,
    isRamadan: row.isRamadan,
    exercises: mappedExercises,
  };
}

export function rowToWorkoutSet(row: WorkoutSetRow): WorkoutSetLog {
  return {
    id: row.id,
    sessionId: row.sessionId,
    workoutExerciseId: row.workoutExerciseId ?? undefined,
    exerciseId: row.exerciseId,
    exerciseName: row.exerciseNameSnapshot,
    setNumber: row.setNumber,
    reps: row.reps,
    weightKg: row.weightKg,
    completed: row.completed,
    completedAt: row.completedAt ? new Date(row.completedAt).toISOString() : undefined,
    isPr: row.isPr,
  };
}

export function rowToWorkoutSession(
  row: WorkoutSessionRow,
  sets: Array<WorkoutSetRow | WorkoutSetLog>,
  exercisesList: WorkoutExercise[] = [],
): WorkoutSession {
  return {
    id: row.id,
    userId: row.userId,
    workoutId: row.workoutId ?? undefined,
    workoutTitle: row.workoutTitleSnapshot,
    status: row.status,
    startedAt: new Date(row.startedAt).toISOString(),
    completedAt: row.completedAt ? new Date(row.completedAt).toISOString() : undefined,
    durationSeconds: row.durationSeconds,
    totalVolumeKg: row.totalVolumeKg,
    caloriesBurnedEstimated: row.caloriesBurnedEstimated,
    localDate: row.localDate,
    timezone: row.timezone,
    exercises: exercisesList,
    sets: sets.map((set) => ('exerciseNameSnapshot' in set ? rowToWorkoutSet(set) : set)),
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  } as WorkoutSession;
}

export function rowToProfile(row: ProfileRow, email: string): UserProfile {
  return {
    id: row.id,
    userId: row.userId,
    email,
    displayName: row.displayName,
    preferredName: row.preferredName ?? undefined,
    avatarUrl: row.avatarUrl ?? undefined,
    avatarColor: row.avatarColor ?? undefined,
    countryCode: row.countryCode ?? undefined,
    gender: row.gender ?? undefined,
    age: row.age ?? undefined,
    heightCm: row.heightCm ?? undefined,
    timezone: row.timezone,
    locale: row.locale as UserProfile['locale'],
    hijriOffsetDays: row.hijriOffsetDays,
    createdAt: new Date(row.createdAt).toISOString(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

export function rowToPreferences(row: PreferencesRow | undefined, now = Date.now()): UserPreferences {
  if (!row) {
    return {
      ...DEFAULT_PREFERENCES,
      dashboardLayout: defaultDashboardLayout(),
      notificationPrefs: defaultNotificationPrefs(),
      privacyPrefs: defaultPrivacyPrefs(),
      updatedAt: new Date(now).toISOString(),
    };
  }
  return {
    theme: row.theme,
    units: row.units,
    language: row.language as UserPreferences['language'],
    weekStartsOn: row.weekStartsOn as UserPreferences['weekStartsOn'],
    reducedMotion: row.reducedMotion,
    hapticsEnabled: row.hapticsEnabled,
    soundEnabled: row.soundEnabled,
    notificationsEnabled: row.notificationsEnabled,
    ramadanModeEnabled: row.ramadanModeEnabled,
    hijriDateEnabled: row.hijriDateEnabled,
    dashboardLayout: row.dashboardLayout ?? defaultDashboardLayout(),
    notificationPrefs: row.notificationPrefs ?? defaultNotificationPrefs(),
    privacyPrefs: row.privacyPrefs ?? defaultPrivacyPrefs(),
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}

export function rowToOnboarding(row: OnboardingRow | undefined): OnboardingProgress {
  if (!row) {
    return {
      currentStep: 1,
      completed: false,
      data: {},
      updatedAt: new Date().toISOString(),
    };
  }
  return {
    currentStep: row.currentStep,
    currentStepId: row.currentStepId ?? undefined,
    completed: row.completed,
    data: row.data ?? {},
    flowVersion: row.flowVersion,
    updatedAt: new Date(row.updatedAt).toISOString(),
    completedAt: row.completedAt ? new Date(row.completedAt).toISOString() : undefined,
  };
}

export function rowToGoals(row: GoalsRow | undefined): UserGoals {
  const now = new Date().toISOString();
  if (!row) {
    return {
      objective: 'general_wellness',
      targetWeightKg: 74,
      weeklyWorkoutTarget: 4,
      dailyCalorieTarget: 2200,
      proteinTargetG: 150,
      carbTargetG: 250,
      fatTargetG: 67,
      waterTargetMl: 2500,
      isDemoTargets: true,
      updatedAt: now,
    };
  }
  return {
    objective: row.objective as UserGoals['objective'],
    secondaryGoals: (row.secondaryGoals ?? []) as UserGoals['secondaryGoals'],
    targetWeightKg: row.targetWeightKg ?? undefined,
    weeklyWorkoutTarget: row.weeklyWorkoutTarget,
    dailyCalorieTarget: row.dailyCalorieTarget,
    proteinTargetG: row.proteinTargetG,
    carbTargetG: row.carbTargetG,
    fatTargetG: row.fatTargetG,
    waterTargetMl: row.waterTargetMl,
    isDemoTargets: row.isDemoTargets,
    updatedAt: new Date(row.updatedAt).toISOString(),
  };
}
