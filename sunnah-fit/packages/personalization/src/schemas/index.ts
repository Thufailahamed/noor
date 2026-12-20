import { z } from 'zod';

export const fitnessGoalSchema = z.enum([
  'lose_fat',
  'build_muscle',
  'maintain',
  'improve_strength',
  'improve_endurance',
  'become_more_active',
  'healthy_habits',
  'ramadan_fitness',
  'general_wellness',
]);
export const trainingPreferenceSchema = z.enum([
  'gym',
  'home',
  'outdoor',
  'walking',
  'running',
  'strength',
  'cardio',
  'mobility',
  'mixed',
]);
export const activityLevelSchema = z.enum(['sedentary', 'light', 'moderate', 'active', 'very_active']);
export const experienceSchema = z.enum(['beginner', 'intermediate', 'advanced']);
export const equipmentSchema = z.enum([
  'none',
  'mat',
  'dumbbells',
  'barbells',
  'resistance_bands',
  'kettlebell',
  'pull_up_bar',
  'bench',
  'treadmill',
  'exercise_bike',
  'cable_machine',
  'full_gym',
  'other',
]);
export const workoutLocationSchema = z.enum(['home', 'gym', 'outdoors']);
export const workoutTimeOfDaySchema = z.enum([
  'early_morning',
  'morning',
  'afternoon',
  'evening',
  'after_isha',
  'flexible',
]);
export const dietaryPreferenceSchema = z.enum([
  'halal',
  'vegetarian',
  'vegan',
  'pescatarian',
  'dairy_free',
  'gluten_free',
  'nut_free',
  'low_carb',
  'high_protein',
]);
export const foodBudgetSchema = z.enum(['budget', 'balanced', 'flexible']);
export const cookingPreferenceSchema = z.enum([
  'cook_at_home',
  'family_meals',
  'order_frequently',
  'restaurants',
  'meal_prep',
  'mixed',
]);
export const cookingBudgetPeriodSchema = z.enum(['week', 'month']);
export const personalConstraintSchema = z.enum([
  'limited_mobility',
  'exercise_restrictions',
  'professional_dietary_guidance',
  'avoid_automated_targets',
  'prefer_low_impact',
  'avoid_weight_focus',
]);
export const fastingSchedulePreferenceSchema = z.enum([
  'ramadan',
  'monday_thursday',
  'white_days',
  'shawwal',
  'arafah',
  'ashura',
  'makeup',
  'custom',
  'none',
  'prefer_not_to_say',
]);
export const fastingTypeSchema = z.enum([
  'ramadan',
  'monday_thursday',
  'white_days',
  'shawwal',
  'arafah',
  'ashura',
  'makeup',
  'custom',
]);
export const ramadanFocusSchema = z.enum([
  'maintain_fitness',
  'stay_active',
  'maintain_strength',
  'meal_planning',
  'hydration',
  'habits',
  'daily_schedule',
]);
export const ramadanWorkoutPeriodSchema = z.enum([
  'before_suhoor',
  'after_fajr',
  'before_iftar',
  'after_iftar',
  'after_taraweeh',
  'flexible',
  'none',
]);
export const notificationPermissionStatusSchema = z.enum([
  'undetermined',
  'granted',
  'denied',
  'previously_denied',
  'unavailable',
]);
export const prayerCalculationMethodSchema = z.enum([
  'muslim_world_league',
  'isna',
  'umm_al_qura',
  'karachi',
  'egypt',
]);
export const asrMethodSchema = z.enum(['standard', 'hanafi']);
export const languageCodeSchema = z.enum(['en', 'ar', 'id', 'ms', 'ur', 'ta', 'bn', 'tr', 'fr']);
export const unitsSchema = z.enum(['metric', 'imperial']);
export const timeStringSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm');
export const isoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD');

export const notificationCategoriesSchema = z.object({
  workoutReminders: z.boolean(),
  mealReminders: z.boolean(),
  hydrationReminders: z.boolean(),
  prayerReminders: z.boolean(),
  ramadanReminders: z.boolean(),
  weeklyReport: z.boolean(),
});

export const fitnessGoalProfileSchema = z.object({
  primary: fitnessGoalSchema.optional(),
  secondary: z.array(fitnessGoalSchema).max(8),
  avoidWeightFocus: z.boolean(),
  isMinor: z.boolean(),
});

export const trainingPreferencesSchema = z.object({
  experience: experienceSchema.optional(),
  activityLevel: activityLevelSchema.optional(),
  preferredTraining: z.array(trainingPreferenceSchema).max(9),
  preferredLocation: workoutLocationSchema.optional(),
});

export const equipmentPreferencesSchema = z.object({
  available: z.array(equipmentSchema).max(13),
  noEquipment: z.boolean(),
});

export const workoutAvailabilitySchema = z.object({
  days: z.array(z.number().int().min(0).max(6)).max(7),
  workoutsPerWeek: z.number().int().min(1).max(7),
  durationMinutes: z.number().int().min(10).max(180),
  customDurationMinutes: z.number().int().min(5).max(240).optional(),
  timeOfDay: workoutTimeOfDaySchema,
  flexible: z.boolean(),
  respectsPrayerWindows: z.boolean(),
  ramadanAdjusted: z.boolean(),
});

export const dietaryRestrictionsSchema = z.object({
  allergies: z.array(z.string().trim().min(1).max(40)).max(20),
  otherAllergies: z.string().trim().max(280).optional(),
  dislikedIngredients: z.array(z.string().trim().min(1).max(40)).max(30),
  hasProfessionalGuidance: z.boolean(),
  avoidAutomatedTargets: z.boolean(),
});

export const nutritionPreferencesSchema = z.object({
  dietaryPreferences: z.array(dietaryPreferenceSchema).max(10),
  foodBudget: foodBudgetSchema.optional(),
  weeklyBudget: z.number().min(0).max(10_000_000).optional(),
  budgetCurrency: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{3}$/, 'Use a three-letter currency code')
    .transform((value) => value.toUpperCase())
    .optional(),
  budgetPeriod: cookingBudgetPeriodSchema.optional(),
  cookingPreferences: z.array(cookingPreferenceSchema).max(6),
  mealsPerDay: z.number().int().min(2).max(8).optional(),
});

export const cuisinePreferencesSchema = z.object({
  selected: z.array(z.string().trim().min(1).max(40)).max(16),
  cookingPreferences: z.array(cookingPreferenceSchema).max(6),
  foodBudget: foodBudgetSchema.optional(),
});

export const fastingPreferencesSchema = z.object({
  enabled: z.boolean(),
  ramadanModeEnabled: z.boolean(),
  schedule: z.array(fastingSchedulePreferenceSchema).max(10),
  preferredFastingDays: z.array(fastingTypeSchema).max(8),
  showNonFastingDays: z.boolean(),
  suhoorReminders: z.boolean(),
  iftarReminders: z.boolean(),
  skippedOrPreferNotToSay: z.boolean(),
});

export const ramadanScheduleSchema = z.object({
  year: z.number().int().min(2020).max(2100),
  ramadanDay: z.number().int().min(1).max(30),
  totalDays: z.number().int().min(29).max(30),
  startDate: isoDateSchema,
  suhoorEndTime: timeStringSchema,
  iftarTime: timeStringSchema,
  timezone: z.string().trim().min(1).max(80),
});

export const ramadanPreferencesSchema = z.object({
  enabled: z.boolean(),
  focus: z.array(ramadanFocusSchema).max(7),
  workoutPeriods: z.array(ramadanWorkoutPeriodSchema).max(7),
  nonFastingDays: z.array(z.number().int().min(1).max(30)).max(30),
  suhoorReminders: z.boolean(),
  iftarReminders: z.boolean(),
  preserveRegularSettings: z.literal(true).default(true),
  schedule: ramadanScheduleSchema.optional(),
});

export const prayerPreferencesSchema = z.object({
  enabled: z.boolean(),
  schedulingAware: z.boolean(),
  showOnDashboard: z.boolean(),
  reminders: z.boolean(),
  timeDisplay: z.boolean(),
  calculationMethod: prayerCalculationMethodSchema,
  asrMethod: asrMethodSchema,
  manualAdjustmentMinutes: z.number().int().min(-60).max(60),
  cityMode: z.enum(['manual_city', 'device']),
  cityName: z.string().trim().min(1).max(80).optional(),
  timezone: z.string().trim().min(1).max(80),
  hijriOffsetDays: z.number().int().min(-3).max(3),
  hijriCalendarEnabled: z.boolean(),
});

export const dailyScheduleSchema = z.object({
  wakeTime: timeStringSchema,
  bedtime: timeStringSchema,
  workHoursStart: timeStringSchema.optional(),
  workHoursEnd: timeStringSchema.optional(),
  studyHoursStart: timeStringSchema.optional(),
  studyHoursEnd: timeStringSchema.optional(),
  mealTimes: z.object({
    breakfast: timeStringSchema.optional(),
    lunch: timeStringSchema.optional(),
    dinner: timeStringSchema.optional(),
  }),
  dailyStepGoal: z.number().int().min(0).max(100_000).optional(),
  hydrationReminders: z.boolean(),
  workoutReminders: z.boolean(),
  timezone: z.string().trim().min(1).max(80),
  spansMidnight: z.boolean(),
});

export const notificationPreferencesSchema = z.object({
  categories: notificationCategoriesSchema,
  permissionStatus: notificationPermissionStatusSchema,
  permissionAskedAt: z.string().datetime().optional(),
  enabled: z.boolean(),
});

export const personalConstraintsSchema = z.object({
  items: z.array(personalConstraintSchema).max(6),
  limitedMobility: z.boolean(),
  lowImpactPreferred: z.boolean(),
  avoidWeightFocus: z.boolean(),
  avoidAutomatedTargets: z.boolean(),
  hasProfessionalGuidance: z.boolean(),
  hasExerciseRestrictions: z.boolean(),
});

export const personalMeasurementsSchema = z.object({
  heightCm: z.number().min(100).max(250).optional(),
  currentWeightKg: z.number().min(25).max(400).optional(),
  targetWeightKg: z.number().min(25).max(400).optional(),
  waistCm: z.number().min(30).max(250).optional(),
  chestCm: z.number().min(40).max(250).optional(),
  hipsCm: z.number().min(40).max(250).optional(),
  armsCm: z.number().min(10).max(100).optional(),
  thighsCm: z.number().min(15).max(150).optional(),
  bodyFatPercent: z.number().min(2).max(75).optional(),
});

export const personalProfilePatchSchema = z.object({
  displayName: z.string().trim().min(1).max(80).optional(),
  preferredName: z.string().trim().min(1).max(60).optional(),
  countryCode: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{2}$/, 'Use a two-letter country code')
    .transform((value) => value.toUpperCase())
    .optional(),
  language: languageCodeSchema.optional(),
  age: z.number().int().min(13).max(110).optional(),
  gender: z.enum(['male', 'female', 'prefer_not_to_say']).optional(),
  timezone: z.string().trim().min(1).max(80).optional(),
  units: unitsSchema.optional(),
});

export const personalProfileSectionPatchSchemas = {
  fitness: z.object({
    fitnessGoal: fitnessGoalProfileSchema.partial().optional(),
    training: trainingPreferencesSchema.partial().optional(),
    equipment: equipmentPreferencesSchema.partial().optional(),
    availability: workoutAvailabilitySchema.partial().optional(),
    measurements: personalMeasurementsSchema.partial().optional(),
  }),
  nutrition: z.object({
    nutrition: nutritionPreferencesSchema.partial().optional(),
    dietaryRestrictions: dietaryRestrictionsSchema.partial().optional(),
    cuisine: cuisinePreferencesSchema.partial().optional(),
  }),
  prayer: prayerPreferencesSchema.partial(),
  fasting: fastingPreferencesSchema.partial(),
  ramadan: ramadanPreferencesSchema.partial(),
  routine: dailyScheduleSchema.partial(),
  notifications: notificationPreferencesSchema.partial(),
  constraints: personalConstraintsSchema.partial(),
  equipment: equipmentPreferencesSchema.partial(),
  availability: workoutAvailabilitySchema.partial(),
};
