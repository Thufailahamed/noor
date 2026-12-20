import { z } from 'zod';
import {
  activityLevelSchema as personalizationActivityLevelSchema,
  cuisinePreferencesSchema as personalizationCuisinePreferencesSchema,
  dailyScheduleSchema as personalizationDailyScheduleSchema,
  dietaryPreferenceSchema as personalizationDietaryPreferenceSchema,
  dietaryRestrictionsSchema as personalizationDietaryRestrictionsSchema,
  equipmentPreferencesSchema as personalizationEquipmentPreferencesSchema,
  equipmentSchema as personalizationEquipmentSchema,
  experienceSchema as personalizationExperienceSchema,
  fastingPreferencesSchema as personalizationFastingPreferencesSchema,
  fastingSchedulePreferenceSchema,
  fastingTypeSchema as personalizationFastingTypeSchema,
  fitnessGoalProfileSchema as personalizationFitnessGoalProfileSchema,
  fitnessGoalSchema as personalizationFitnessGoalSchema,
  notificationPermissionStatusSchema,
  notificationPreferencesSchema as personalizationNotificationPreferencesSchema,
  nutritionPreferencesSchema as personalizationNutritionPreferencesSchema,
  personalConstraintsSchema as personalizationPersonalConstraintsSchema,
  personalMeasurementsSchema as personalizationPersonalMeasurementsSchema,
  prayerPreferencesSchema as personalizationPrayerPreferencesSchema,
  ramadanFocusSchema,
  ramadanPreferencesSchema as personalizationRamadanPreferencesSchema,
  ramadanWorkoutPeriodSchema,
  trainingPreferencesSchema as personalizationTrainingPreferencesSchema,
  trainingPreferenceSchema,
  unitsSchema,
  workoutAvailabilitySchema as personalizationWorkoutAvailabilitySchema,
  workoutLocationSchema,
  workoutTimeOfDaySchema,
  cookingPreferenceSchema,
  cookingBudgetPeriodSchema,
  personalConstraintSchema,
} from '@sunnahfit/personalization';

const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD')
  .refine((value) => {
    const [y, m, d] = value.split('-').map(Number);
    if (!y || !m || !d) return false;
    const date = new Date(Date.UTC(y, m - 1, d));
    return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
  }, 'Invalid calendar date');

const timeString = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:mm');
const id = z.string().trim().min(1).max(120);
const timestamp = z.union([z.number().int().nonnegative(), z.iso.datetime()]);

export const emailSchema = z.string().trim().toLowerCase().pipe(z.email().max(254));
export const passwordSchema = z
  .string()
  .min(8, 'Use at least 8 characters')
  .max(128, 'Password is too long');

export const paginationSchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
});

export const dateQuerySchema = z.object({
  localDate: isoDate.optional(),
});

// ── Auth ────────────────────────────────────────────────────────────────────

export const registerSchema = z.object({
  email: emailSchema,
  password: passwordSchema,
  displayName: z.string().trim().min(1, 'Enter your name').max(80),
  preferredName: z.string().trim().min(1).max(60).optional(),
  timezone: z.string().trim().min(1).max(80).optional(),
  locale: z.enum(['en', 'ar', 'id', 'ms', 'ur', 'ta', 'bn', 'tr', 'fr']).optional(),
  acceptTerms: z.boolean().optional(),
  acceptPrivacy: z.boolean().optional(),
  device: z
    .object({
      deviceIdentifier: z.string().trim().min(8).max(200).optional(),
      deviceName: z.string().trim().max(120).optional(),
      deviceType: z.enum(['mobile', 'tablet', 'desktop', 'unknown']).optional(),
      platform: z.enum(['ios', 'android', 'web', 'unknown']).optional(),
    })
    .optional(),
});

export const signUpSchema = registerSchema;

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
  device: registerSchema.shape.device,
});

export const forgotPasswordSchema = z.object({ email: emailSchema });

export const resetPasswordSchema = z
  .object({
    token: z.string().min(16).max(256).optional(),
    email: emailSchema.optional(),
    code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit reset code').optional(),
    password: passwordSchema,
  })
  .refine((value) => Boolean(value.token) || Boolean(value.email && value.code), {
    message: 'Provide a reset token or your email and 6-digit code.',
  });

export const verifyEmailSchema = z
  .object({
    token: z.string().min(16).max(256).optional(),
    email: emailSchema.optional(),
    code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit verification code').optional(),
  })
  .refine((value) => Boolean(value.token) || Boolean(value.email && value.code), {
    message: 'Provide a verification token or your email and 6-digit code.',
  });

export const resendVerificationSchema = z.object({ email: emailSchema });

export const refreshSessionSchema = z.object({
  device: registerSchema.shape.device,
});

export const oauthGoogleSchema = z
  .object({
    idToken: z.string().min(20).max(4096).optional(),
    code: z.string().min(8).max(2048).optional(),
    redirectUri: z.string().url().max(500).optional(),
    codeVerifier: z.string().min(20).max(256).optional(),
    nonce: z.string().max(256).optional(),
    device: registerSchema.shape.device,
  })
  .refine((value) => Boolean(value.idToken) || Boolean(value.code && value.redirectUri), {
    message: 'Provide a Google ID token or an authorization code.',
  });

export const oauthAppleSchema = z.object({
  identityToken: z.string().min(20).max(8192),
  nonce: z.string().max(256).optional(),
  fullName: z
    .object({
      givenName: z.string().trim().max(80).optional(),
      familyName: z.string().trim().max(80).optional(),
    })
    .optional(),
  email: emailSchema.optional(),
  device: registerSchema.shape.device,
});

export const linkIdentityBodySchema = z.object({
  idToken: z.string().min(20).max(4096).optional(),
  identityToken: z.string().min(20).max(8192).optional(),
  nonce: z.string().max(256).optional(),
  code: z.string().min(8).max(2048).optional(),
  redirectUri: z.string().url().max(500).optional(),
  codeVerifier: z.string().min(20).max(256).optional(),
  fullName: oauthAppleSchema.shape.fullName,
  email: emailSchema.optional(),
});

// ── Profile, preferences, onboarding, goals ────────────────────────────────

export const genderSchema = z.enum(['male', 'female', 'prefer_not_to_say']);
export const fitnessGoalSchema = personalizationFitnessGoalSchema;
export const activityLevelSchema = personalizationActivityLevelSchema;
export const experienceSchema = personalizationExperienceSchema;
export const equipmentSchema = personalizationEquipmentSchema;
export const locationSchema = workoutLocationSchema;
export const dietaryPreferenceSchema = personalizationDietaryPreferenceSchema;
export const fastingTypeSchema = personalizationFastingTypeSchema;
export const mealTypeSchema = z.enum(['breakfast', 'lunch', 'dinner', 'snack', 'suhoor', 'iftar']);
export const themeSchema = z.enum(['system', 'light', 'dark']);
export { unitsSchema };
export const languageSchema = z.enum(['en', 'ar', 'id', 'ms', 'ur', 'ta', 'bn', 'tr', 'fr']);

export const profileUpdateSchema = z
  .object({
    displayName: z.string().trim().min(1).max(80).optional(),
    preferredName: z.string().trim().min(1).max(60).optional(),
    countryCode: z
      .string()
      .trim()
      .regex(/^[A-Za-z]{2}$/, 'Use a two-letter country code')
      .transform((value) => value.toUpperCase())
      .optional(),
    avatarColor: z
      .string()
      .regex(/^#[0-9A-Fa-f]{6}$/)
      .optional(),
    gender: genderSchema.optional(),
    age: z.number().int().min(13).max(110).optional(),
    heightCm: z.number().min(100).max(250).optional(),
    timezone: z.string().trim().min(1).max(80).optional(),
    locale: languageSchema.optional(),
    hijriOffsetDays: z.number().int().min(-3).max(3).optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'At least one field is required');

export const onboardingDataSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  preferredName: z.string().trim().min(1).max(60).optional(),
  countryCode: z.string().trim().regex(/^[A-Za-z]{2}$/).optional(),
  language: languageSchema.optional(),
  age: z.number().int().min(13).max(110).optional(),
  ageBand: z.string().trim().max(20).optional(),
  gender: genderSchema.optional(),
  calculationPreference: z.enum(['standard', 'prefer_not_to_say']).optional(),
  heightCm: z.number().min(100).max(250).optional(),
  currentWeightKg: z.number().min(25).max(400).optional(),
  goal: fitnessGoalSchema.optional(),
  secondaryGoals: z.array(fitnessGoalSchema).max(8).optional(),
  targetWeightKg: z.number().min(25).max(400).optional(),
  activityLevel: activityLevelSchema.optional(),
  experience: experienceSchema.optional(),
  trainingPreferences: z.array(trainingPreferenceSchema).max(9).optional(),
  equipment: z.array(equipmentSchema).max(13).optional(),
  workoutLocation: locationSchema.optional(),
  preferredWorkoutDays: z.array(z.number().int().min(0).max(6)).max(7).optional(),
  weeklyWorkoutFrequency: z.number().int().min(1).max(7).optional(),
  workoutDurationMinutes: z.number().int().min(5).max(240).optional(),
  workoutDurationCustomMinutes: z.number().int().min(5).max(240).optional(),
  preferredWorkoutTime: workoutTimeOfDaySchema.optional(),
  scheduleFlexible: z.boolean().optional(),
  dietaryPreferences: z.array(dietaryPreferenceSchema).max(10).optional(),
  allergies: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
  otherAllergies: z.string().trim().max(280).optional(),
  dislikedIngredients: z.array(z.string().trim().min(1).max(40)).max(30).optional(),
  cuisines: z.array(z.string().trim().min(1).max(40)).max(16).optional(),
  foodBudget: z.enum(['budget', 'balanced', 'flexible']).optional(),
  weeklyFoodBudget: z.number().min(0).max(10_000_000).optional(),
  budgetCurrency: z.string().trim().regex(/^[A-Za-z]{3}$/).optional(),
  budgetPeriod: cookingBudgetPeriodSchema.optional(),
  cookingPreferences: z.array(cookingPreferenceSchema).max(6).optional(),
  fastingPreferences: z.array(fastingTypeSchema).max(8).optional(),
  fastingSchedule: z.array(fastingSchedulePreferenceSchema).max(10).optional(),
  fastingEnabled: z.boolean().optional(),
  showNonFastingDays: z.boolean().optional(),
  showSuhoorReminder: z.boolean().optional(),
  showIftarReminder: z.boolean().optional(),
  prayerIntegration: z.boolean().optional(),
  prayerVisibility: z.boolean().optional(),
  prayerTimeDisplay: z.boolean().optional(),
  prayerReminders: z.boolean().optional(),
  prayerCalculationMethod: z.string().trim().min(1).max(60).optional(),
  asrMethod: z.enum(['standard', 'hanafi']).optional(),
  prayerLocationName: z.string().trim().min(1).max(80).optional(),
  prayerLocationMode: z.enum(['manual_city', 'device']).optional(),
  prayerManualAdjustmentMinutes: z.number().int().min(-60).max(60).optional(),
  hijriCalendarEnabled: z.boolean().optional(),
  ramadanModeEnabled: z.boolean().optional(),
  voluntaryFastingEnabled: z.boolean().optional(),
  ramadanFocus: z.array(ramadanFocusSchema).max(7).optional(),
  ramadanWorkoutPeriods: z.array(ramadanWorkoutPeriodSchema).max(7).optional(),
  ramadanNonFastingDays: z.array(z.number().int().min(1).max(30)).max(30).optional(),
  constraints: z.array(personalConstraintSchema).max(6).optional(),
  avoidWeightFocus: z.boolean().optional(),
  wakeTime: timeString.optional(),
  bedtime: timeString.optional(),
  sleepBedtime: timeString.optional(),
  sleepWakeTime: timeString.optional(),
  workHoursStart: timeString.optional(),
  workHoursEnd: timeString.optional(),
  studyHoursStart: timeString.optional(),
  studyHoursEnd: timeString.optional(),
  mealTimes: z
    .object({
      breakfast: timeString.optional(),
      lunch: timeString.optional(),
      dinner: timeString.optional(),
    })
    .optional(),
  dailyStepGoal: z.number().int().min(0).max(100_000).optional(),
  hydrationReminderEnabled: z.boolean().optional(),
  workoutReminderEnabled: z.boolean().optional(),
  notificationPrefs: z.record(z.string(), z.boolean()).optional(),
  notificationPermissionStatus: notificationPermissionStatusSchema.optional(),
  notificationPermissionAskedAt: z.string().datetime().optional(),
  units: unitsSchema.optional(),
  onboardingFlowVersion: z.number().int().min(1).max(10).optional(),
  completedStepIds: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
  skippedStepIds: z.array(z.string().trim().min(1).max(60)).max(30).optional(),
});

export const onboardingProgressSchema = z.object({
  currentStep: z.number().int().min(1).max(25),
  currentStepId: z.string().trim().min(1).max(60).optional(),
  completed: z.boolean(),
  data: onboardingDataSchema,
  flowVersion: z.number().int().min(1).max(10).optional(),
  updatedAt: timestamp.optional(),
  completedAt: timestamp.optional(),
});

export const onboardingPatchSchema = z
  .object({
    currentStep: z.number().int().min(1).max(29).optional(),
    currentStepId: z.string().trim().min(1).max(60).optional(),
    completed: z.boolean().optional(),
    data: onboardingDataSchema.optional(),
    stepId: z.string().trim().min(1).max(60).optional(),
    stepNumber: z.number().int().min(1).max(29).optional(),
    stepData: onboardingDataSchema.optional(),
    skipped: z.boolean().optional(),
    flowVersion: z.number().int().min(1).max(10).optional(),
    updatedAt: timestamp.optional(),
    completedAt: timestamp.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'At least one onboarding field is required');

export const onboardingCompleteSchema = z.object({
  data: onboardingDataSchema.optional(),
  currentStep: z.number().int().min(1).max(29).optional(),
  currentStepId: z.string().trim().min(1).max(60).optional(),
});

export const dashboardCardSettingSchema = z.object({
  id: z.enum(['nutrition', 'quickActions', 'prayer', 'workout', 'hydration', 'coach', 'activity', 'weekly']),
  visible: z.boolean(),
});

export const notificationPreferencesSchema = z.object({
  workoutReminders: z.boolean(),
  mealReminders: z.boolean(),
  hydrationReminders: z.boolean(),
  prayerReminders: z.boolean(),
  ramadanReminders: z.boolean(),
  weeklyReport: z.boolean(),
});

export const privacyPreferencesSchema = z.object({
  aiProcessing: z.boolean(),
  analytics: z.boolean(),
  healthDataSync: z.boolean(),
  allowProgressPhotoAnalysis: z.boolean(),
});

export const preferencesSchema = z.object({
  theme: themeSchema,
  units: unitsSchema,
  language: languageSchema,
  weekStartsOn: z.union([z.literal(0), z.literal(1), z.literal(6)]),
  reducedMotion: z.boolean(),
  hapticsEnabled: z.boolean(),
  soundEnabled: z.boolean(),
  notificationsEnabled: z.boolean(),
  ramadanModeEnabled: z.boolean(),
  hijriDateEnabled: z.boolean(),
  dashboardLayout: z.array(dashboardCardSettingSchema).max(12),
  notificationPrefs: notificationPreferencesSchema,
  privacyPrefs: privacyPreferencesSchema,
});

export const preferencesPatchSchema = z
  .object({
    theme: themeSchema.optional(),
    units: unitsSchema.optional(),
    language: languageSchema.optional(),
    weekStartsOn: z.union([z.literal(0), z.literal(1), z.literal(6)]).optional(),
    reducedMotion: z.boolean().optional(),
    hapticsEnabled: z.boolean().optional(),
    soundEnabled: z.boolean().optional(),
    notificationsEnabled: z.boolean().optional(),
    ramadanModeEnabled: z.boolean().optional(),
    hijriDateEnabled: z.boolean().optional(),
    dashboardLayout: z.array(dashboardCardSettingSchema).max(12).optional(),
    notificationPrefs: notificationPreferencesSchema.partial().optional(),
    privacyPrefs: privacyPreferencesSchema.partial().optional(),
  })
  .refine((value) => Object.keys(value).length > 0, 'At least one preference is required');

export const goalsSchema = z.object({
  objective: fitnessGoalSchema,
  secondaryGoals: z.array(fitnessGoalSchema).max(8).optional(),
  targetWeightKg: z.number().min(25).max(400).optional(),
  weeklyWorkoutTarget: z.number().int().min(1).max(7),
  dailyCalorieTarget: z.number().int().min(1200).max(5000),
  proteinTargetG: z.number().int().min(20).max(400),
  carbTargetG: z.number().int().min(20).max(700),
  fatTargetG: z.number().int().min(20).max(250),
  waterTargetMl: z.number().int().min(500).max(8000),
  isDemoTargets: z.boolean(),
});

// ── Nutrition ───────────────────────────────────────────────────────────────

export const nutritionFactsSchema = z.object({
  calories: z.number().min(0).max(20000),
  proteinG: z.number().min(0).max(1000),
  carbsG: z.number().min(0).max(2000),
  fatG: z.number().min(0).max(1000),
  fiberG: z.number().min(0).max(500).optional(),
  sugarG: z.number().min(0).max(1000).optional(),
  sodiumMg: z.number().min(0).max(50000).optional(),
});

export const mealItemInputSchema = z.object({
  id: id.optional(),
  foodId: id.optional(),
  name: z.string().trim().min(1).max(120),
  servingLabel: z.string().trim().min(1).max(80),
  quantity: z.number().positive().max(50),
  grams: z.number().positive().max(5000),
  nutrition: nutritionFactsSchema,
  isEstimated: z.boolean().optional(),
  verificationStatus: z.enum(['verified', 'estimated', 'demonstration']).optional(),
  emoji: z.string().max(8).optional(),
});

export const createMealSchema = z.object({
  localDate: isoDate,
  timezone: z.string().trim().min(1).max(80).optional(),
  mealType: mealTypeSchema,
  source: z.enum(['manual', 'scanner', 'recipe', 'plan', 'demo']).optional(),
  loggedAt: timestamp.optional(),
  items: z.array(mealItemInputSchema).min(1).max(40),
});

export const foodQuerySchema = paginationSchema.extend({
  q: z.string().trim().max(80).optional(),
  category: z.string().trim().max(60).optional(),
  cuisine: z.string().trim().max(60).optional(),
});

export const customFoodSchema = z.object({
  name: z.string().trim().min(1).max(100),
  servingLabel: z.string().trim().min(1).max(60),
  servingGrams: z.number().positive().max(3000),
  perServing: nutritionFactsSchema,
  category: z.string().trim().min(1).max(60).optional(),
  cuisine: z.string().trim().min(1).max(60).optional(),
});

export const hydrationCreateSchema = z.object({
  amountMl: z.number().int().min(50).max(3000),
  localDate: isoDate,
  timezone: z.string().trim().min(1).max(80).optional(),
  loggedAt: timestamp.optional(),
  source: z.enum(['quick_add', 'custom', 'demo']).optional(),
});

export const weightCreateSchema = z.object({
  weightKg: z.number().min(25).max(400),
  localDate: isoDate,
  timezone: z.string().trim().min(1).max(80).optional(),
  loggedAt: timestamp.optional(),
  note: z.string().trim().max(280).optional(),
});

// ── Fitness ─────────────────────────────────────────────────────────────────

export const workoutSessionCreateSchema = z.object({
  workoutId: id,
  localDate: isoDate,
  timezone: z.string().trim().min(1).max(80).optional(),
  startedAt: timestamp.optional(),
});

export const workoutSetInputSchema = z.object({
  id: id.optional(),
  workoutExerciseId: id.optional(),
  exerciseId: id,
  exerciseName: z.string().trim().min(1).max(100),
  setNumber: z.number().int().min(1).max(20),
  reps: z.number().int().min(0).max(200),
  weightKg: z.number().min(0).max(500),
  completed: z.boolean(),
  completedAt: timestamp.optional(),
});

export const workoutSessionUpdateSchema = z.object({
  status: z.enum(['in_progress', 'completed', 'abandoned']).optional(),
  completedAt: timestamp.optional(),
  durationSeconds: z.number().int().min(0).max(86_400).optional(),
  sets: z.array(workoutSetInputSchema).max(200).optional(),
  notes: z.string().trim().max(500).optional(),
});

// ── Islamic ─────────────────────────────────────────────────────────────────

export const prayerPreferencesSchema = z.object({
  calculationMethod: z.enum(['muslim_world_league', 'isna', 'umm_al_qura', 'karachi', 'egypt']),
  asrMethod: z.enum(['standard', 'hanafi']),
  locationName: z.string().trim().min(1).max(80),
  latitude: z.number().min(-90).max(90).optional(),
  longitude: z.number().min(-180).max(180).optional(),
  timezone: z.string().trim().min(1).max(80),
  hijriOffsetDays: z.number().int().min(-3).max(3),
  prayerVisibility: z.object({
    fajr: z.boolean(),
    dhuhr: z.boolean(),
    asr: z.boolean(),
    maghrib: z.boolean(),
    isha: z.boolean(),
  }),
});

export const fastingPreferencesSchema = z.object({
  ramadanModeEnabled: z.boolean(),
  preferredFastingDays: z.array(fastingTypeSchema).max(8),
  showNonFastingDays: z.boolean(),
  showSuhoorReminder: z.boolean(),
  showIftarReminder: z.boolean(),
});

export const fastingLogSchema = z.object({
  localDate: isoDate,
  timezone: z.string().trim().min(1).max(80).optional(),
  fastingType: fastingTypeSchema,
  status: z.enum(['planned', 'fasted', 'not_fasted', 'excused']),
  suhoorLogged: z.boolean().optional(),
  iftarLogged: z.boolean().optional(),
  note: z.string().trim().max(280).optional(),
});

export const ramadanPreferencesSchema = z.object({
  year: z.number().int().min(2020).max(2100),
  ramadanDay: z.number().int().min(1).max(30),
  totalDays: z.number().int().min(29).max(30),
  startDate: isoDate,
  suhoorEndTime: timeString,
  iftarTime: timeString,
  timezone: z.string().trim().min(1).max(80),
});

export const guestMealSchema = createMealSchema.extend({
  id: z.string().trim().min(1).max(120),
  createdAt: timestamp.optional(),
  updatedAt: timestamp.optional(),
});

export const guestHydrationSchema = hydrationCreateSchema.extend({
  id: z.string().trim().min(1).max(120),
  createdAt: timestamp.optional(),
  updatedAt: timestamp.optional(),
});

export const guestWeightSchema = weightCreateSchema.extend({
  id: z.string().trim().min(1).max(120),
  createdAt: timestamp.optional(),
  updatedAt: timestamp.optional(),
});

export const guestFastingLogSchema = fastingLogSchema.extend({
  id: z.string().trim().min(1).max(120),
  createdAt: timestamp.optional(),
  updatedAt: timestamp.optional(),
});

export const guestWorkoutSetSchema = z.object({
  id: z.string().trim().min(1).max(120).optional(),
  exerciseId: z.string().trim().min(1).max(120),
  exerciseName: z.string().trim().min(1).max(120),
  setNumber: z.number().int().min(1).max(20),
  reps: z.number().int().min(0).max(200),
  weightKg: z.number().min(0).max(500),
  completed: z.boolean(),
  completedAt: timestamp.optional(),
});

export const guestWorkoutSessionSchema = z.object({
  id: z.string().trim().min(1).max(120),
  workoutId: z.string().trim().min(1).max(120).optional(),
  workoutTitle: z.string().trim().min(1).max(160),
  status: z.enum(['in_progress', 'completed', 'abandoned']),
  startedAt: timestamp,
  completedAt: timestamp.optional(),
  durationSeconds: z.number().int().min(0).max(86_400).optional(),
  localDate: isoDate,
  timezone: z.string().trim().min(1).max(80).optional(),
  sets: z.array(guestWorkoutSetSchema).max(300).optional(),
  createdAt: timestamp.optional(),
  updatedAt: timestamp.optional(),
});

export const guestMigrationSchema = z.object({
  guestId: z.string().trim().min(8).max(120),
  clientOperationId: z.string().trim().min(8).max(120).optional(),
  confirmMerge: z.boolean().optional(),
  profile: profileUpdateSchema.optional(),
  preferences: preferencesPatchSchema.optional(),
  onboarding: onboardingProgressSchema.partial().optional(),
  records: z.object({
    meals: z.array(guestMealSchema).max(1000).optional(),
    hydration: z.array(guestHydrationSchema).max(2000).optional(),
    weights: z.array(guestWeightSchema).max(2000).optional(),
    fastingLogs: z.array(guestFastingLogSchema).max(1000).optional(),
    workoutSessions: z.array(guestWorkoutSessionSchema).max(500).optional(),
  }),
  summary: z
    .object({
      meals: z.number().int().min(0).max(1000).optional(),
      hydration: z.number().int().min(0).max(2000).optional(),
      weights: z.number().int().min(0).max(2000).optional(),
      fastingLogs: z.number().int().min(0).max(1000).optional(),
      workoutSessions: z.number().int().min(0).max(500).optional(),
    })
    .optional(),
});

export const accountDeleteSchema = z.object({
  confirmation: z.literal('DELETE'),
  password: z.string().min(1).max(128).optional(),
  reason: z.string().trim().max(280).optional(),
});

export const consentSchema = z.object({
  consentType: z.enum([
    'terms',
    'privacy',
    'analytics',
    'ai_processing',
    'health_sync',
    'profile_photo_analysis',
    'cloud_sync',
  ]),
  granted: z.boolean(),
  version: z.string().trim().min(1).max(40),
});

export const accountExportRequestSchema = z.object({
  format: z.enum(['json']).default('json'),
}).optional();

// Phase 3 preference/section schemas shared by the API routes.
export const trainingPreferencesPatchSchema = personalizationTrainingPreferencesSchema.partial();
export const equipmentPreferencesSchema = personalizationEquipmentPreferencesSchema;
export const workoutAvailabilitySchema = personalizationWorkoutAvailabilitySchema;
export const fitnessGoalProfileSchema = personalizationFitnessGoalProfileSchema;
export const nutritionPreferencesSchema = personalizationNutritionPreferencesSchema;
export const dietaryRestrictionsSchema = personalizationDietaryRestrictionsSchema;
export const cuisinePreferencesSchema = personalizationCuisinePreferencesSchema;
export const personalFastingPreferencesSchema = personalizationFastingPreferencesSchema;
export const personalPrayerPreferencesSchema = personalizationPrayerPreferencesSchema;
export const personalRamadanPreferencesSchema = personalizationRamadanPreferencesSchema;
export const dailyScheduleSchema = personalizationDailyScheduleSchema;
export const personalNotificationPreferencesSchema = personalizationNotificationPreferencesSchema;
export const personalConstraintsSchema = personalizationPersonalConstraintsSchema;
export const personalMeasurementsSchema = personalizationPersonalMeasurementsSchema;

// ── AI & subscriptions ──────────────────────────────────────────────────────

export const coachMessageSchema = z.object({
  conversationId: id.optional(),
  personalityId: z.enum(['zayd', 'rayyan', 'amina', 'maryam']).default('maryam'),
  message: z.string().trim().min(1).max(2000),
});

export const aiFoodAnalysisSchema = z.object({
  mode: z.enum(['food', 'barcode', 'label', 'text']).default('food'),
  description: z.string().trim().max(500).optional(),
  hasImage: z.boolean().default(false),
});

export const subscriptionSelectSchema = z.object({
  planId: z.enum(['free', 'monthly', 'annual', 'ramadan_pass']),
});

export const notificationReadSchema = z.object({
  ids: z.array(id).max(100).optional(),
  all: z.boolean().optional(),
});

export const adminLoginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(128),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type ProfileUpdateInput = z.infer<typeof profileUpdateSchema>;
export type OnboardingProgressInput = z.infer<typeof onboardingProgressSchema>;
export type PreferencesInput = z.infer<typeof preferencesSchema>;
export type CreateMealInputSchema = z.infer<typeof createMealSchema>;
export type HydrationCreateInput = z.infer<typeof hydrationCreateSchema>;
export type WeightCreateInput = z.infer<typeof weightCreateSchema>;
export type WorkoutSessionCreateInput = z.infer<typeof workoutSessionCreateSchema>;
export type WorkoutSessionUpdateInput = z.infer<typeof workoutSessionUpdateSchema>;
export type FastingLogInput = z.infer<typeof fastingLogSchema>;
export type FastingPreferencesInput = z.infer<typeof fastingPreferencesSchema>;
export type PrayerPreferencesInput = z.infer<typeof prayerPreferencesSchema>;
export type RamadanPreferencesInput = z.infer<typeof ramadanPreferencesSchema>;
export type CoachMessageInput = z.infer<typeof coachMessageSchema>;
export type CustomFoodInput = z.infer<typeof customFoodSchema>;
export type GoalsInput = z.infer<typeof goalsSchema>;
export type GuestMigrationInput = z.infer<typeof guestMigrationSchema>;
export type OnboardingPatchInput = z.infer<typeof onboardingPatchSchema>;
export type OAuthGoogleInput = z.infer<typeof oauthGoogleSchema>;
export type OAuthAppleInput = z.infer<typeof oauthAppleSchema>;
export type AccountDeleteInput = z.infer<typeof accountDeleteSchema>;
export type ConsentInput = z.infer<typeof consentSchema>;
