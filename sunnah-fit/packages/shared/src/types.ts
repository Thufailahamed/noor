/**
 * Shared domain contracts used by mobile, API, admin and website.
 * These are transport-safe types: no Cloudflare or React Native imports.
 */

export type ISODate = string;
export type ISODateTime = string;

export type ThemePreference = 'system' | 'light' | 'dark';
export type MeasurementUnits = 'metric' | 'imperial';
export type LanguageCode = 'en' | 'ar' | 'id' | 'ms' | 'ur' | 'ta' | 'bn' | 'tr' | 'fr';
export type TextDirection = 'ltr' | 'rtl';

export type Gender = 'male' | 'female' | 'prefer_not_to_say';
export type FitnessGoal =
  | 'lose_fat'
  | 'build_muscle'
  | 'maintain'
  | 'improve_strength'
  | 'improve_endurance'
  | 'become_more_active'
  | 'healthy_habits'
  | 'ramadan_fitness'
  | 'general_wellness';
export type ActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
export type FitnessExperience = 'beginner' | 'intermediate' | 'advanced';
export type Equipment =
  | 'none'
  | 'mat'
  | 'dumbbells'
  | 'barbells'
  | 'resistance_bands'
  | 'kettlebell'
  | 'pull_up_bar'
  | 'bench'
  | 'treadmill'
  | 'exercise_bike'
  | 'cable_machine'
  | 'full_gym'
  | 'other';
export type WorkoutLocation = 'home' | 'gym' | 'outdoors';
export type TrainingPreference =
  | 'gym'
  | 'home'
  | 'outdoor'
  | 'walking'
  | 'running'
  | 'strength'
  | 'cardio'
  | 'mobility'
  | 'mixed';
export type WorkoutTimeOfDay =
  | 'early_morning'
  | 'morning'
  | 'afternoon'
  | 'evening'
  | 'after_isha'
  | 'flexible';
export type RamadanFocus =
  | 'maintain_fitness'
  | 'stay_active'
  | 'maintain_strength'
  | 'meal_planning'
  | 'hydration'
  | 'habits'
  | 'daily_schedule';
export type RamadanWorkoutPeriod =
  | 'before_suhoor'
  | 'after_fajr'
  | 'before_iftar'
  | 'after_iftar'
  | 'after_taraweeh'
  | 'flexible'
  | 'none';
export type CookingPreference =
  | 'cook_at_home'
  | 'family_meals'
  | 'order_frequently'
  | 'restaurants'
  | 'meal_prep'
  | 'mixed';
export type PersonalConstraint =
  | 'limited_mobility'
  | 'exercise_restrictions'
  | 'professional_dietary_guidance'
  | 'avoid_automated_targets'
  | 'prefer_low_impact'
  | 'avoid_weight_focus';
export type FastingSchedulePreference = FastingType | 'none' | 'prefer_not_to_say';
export type NotificationPermissionStatus =
  | 'undetermined'
  | 'granted'
  | 'denied'
  | 'previously_denied'
  | 'unavailable';
export type CookingBudgetPeriod = 'week' | 'month';
export type DietaryPreference =
  | 'halal'
  | 'vegetarian'
  | 'vegan'
  | 'pescatarian'
  | 'dairy_free'
  | 'gluten_free'
  | 'nut_free'
  | 'low_carb'
  | 'high_protein';
export type FoodBudget = 'budget' | 'balanced' | 'flexible';
export type FastingType =
  | 'ramadan'
  | 'monday_thursday'
  | 'white_days'
  | 'shawwal'
  | 'arafah'
  | 'ashura'
  | 'makeup'
  | 'custom';
export type FastingStatus = 'planned' | 'fasted' | 'not_fasted' | 'excused';
export type MealType = 'breakfast' | 'lunch' | 'dinner' | 'snack' | 'suhoor' | 'iftar';
export type MembershipTier = 'free' | 'monthly' | 'annual' | 'ramadan_pass';
export type SubscriptionStatus = 'active' | 'trialing' | 'canceled' | 'expired' | 'past_due';
export type EntitlementFeature =
  | 'ai_food_analysis'
  | 'personalized_meal_plans'
  | 'adaptive_workouts'
  | 'advanced_ai_coaching'
  | 'advanced_ramadan_programs'
  | 'detailed_analytics'
  | 'grocery_planning';

export type VerificationStatus = 'verified' | 'estimated' | 'demonstration';
export type HalalStatus = 'halal' | 'vegetarian' | 'vegan' | 'contains_pork' | 'unknown';

export interface NutritionFacts {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG?: number;
  sugarG?: number;
  sodiumMg?: number;
}

export interface Macros {
  proteinG: number;
  carbsG: number;
  fatG: number;
}

export interface UserProfile {
  id: string;
  userId: string;
  email: string;
  displayName: string;
  preferredName?: string;
  avatarUrl?: string;
  avatarLocalUri?: string;
  avatarColor?: string;
  countryCode?: string;
  gender?: Gender;
  age?: number;
  heightCm?: number;
  timezone: string;
  locale: LanguageCode;
  hijriOffsetDays: number;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface DashboardCardSetting {
  id:
    | 'nutrition'
    | 'quickActions'
    | 'prayer'
    | 'workout'
    | 'hydration'
    | 'coach'
    | 'activity'
    | 'weekly';
  visible: boolean;
}

export interface NotificationPreferences {
  workoutReminders: boolean;
  mealReminders: boolean;
  hydrationReminders: boolean;
  prayerReminders: boolean;
  ramadanReminders: boolean;
  weeklyReport: boolean;
}

export interface PrivacyPreferences {
  aiProcessing: boolean;
  analytics: boolean;
  healthDataSync: boolean;
  allowProgressPhotoAnalysis: boolean;
}

export interface UserPreferences {
  theme: ThemePreference;
  units: MeasurementUnits;
  language: LanguageCode;
  weekStartsOn: 0 | 1 | 6;
  reducedMotion: boolean;
  hapticsEnabled: boolean;
  soundEnabled: boolean;
  notificationsEnabled: boolean;
  ramadanModeEnabled: boolean;
  hijriDateEnabled: boolean;
  dashboardLayout: DashboardCardSetting[];
  notificationPrefs: NotificationPreferences;
  privacyPrefs: PrivacyPreferences;
  updatedAt: ISODateTime;
}

export interface OnboardingData {
  name?: string;
  preferredName?: string;
  countryCode?: string;
  language?: LanguageCode;
  age?: number;
  ageBand?: string;
  gender?: Gender;
  calculationPreference?: 'standard' | 'prefer_not_to_say';
  heightCm?: number;
  currentWeightKg?: number;
  goal?: FitnessGoal;
  secondaryGoals?: FitnessGoal[];
  targetWeightKg?: number;
  activityLevel?: ActivityLevel;
  experience?: FitnessExperience;
  trainingPreferences?: TrainingPreference[];
  equipment?: Equipment[];
  workoutLocation?: WorkoutLocation;
  preferredWorkoutDays?: number[];
  weeklyWorkoutFrequency?: number;
  workoutDurationMinutes?: number;
  workoutDurationCustomMinutes?: number;
  preferredWorkoutTime?: WorkoutTimeOfDay;
  scheduleFlexible?: boolean;
  dietaryPreferences?: DietaryPreference[];
  allergies?: string[];
  otherAllergies?: string;
  dislikedIngredients?: string[];
  cuisines?: string[];
  foodBudget?: FoodBudget;
  weeklyFoodBudget?: number;
  budgetCurrency?: string;
  budgetPeriod?: CookingBudgetPeriod;
  cookingPreferences?: CookingPreference[];
  fastingPreferences?: FastingType[];
  fastingSchedule?: FastingSchedulePreference[];
  fastingEnabled?: boolean;
  showNonFastingDays?: boolean;
  showSuhoorReminder?: boolean;
  showIftarReminder?: boolean;
  prayerIntegration?: boolean;
  prayerVisibility?: boolean;
  prayerTimeDisplay?: boolean;
  prayerReminders?: boolean;
  prayerCalculationMethod?: string;
  asrMethod?: 'standard' | 'hanafi';
  prayerLocationName?: string;
  prayerLocationMode?: 'manual_city' | 'device';
  prayerManualAdjustmentMinutes?: number;
  hijriCalendarEnabled?: boolean;
  ramadanModeEnabled?: boolean;
  voluntaryFastingEnabled?: boolean;
  ramadanFocus?: RamadanFocus[];
  ramadanWorkoutPeriods?: RamadanWorkoutPeriod[];
  ramadanNonFastingDays?: number[];
  constraints?: PersonalConstraint[];
  avoidWeightFocus?: boolean;
  wakeTime?: string;
  bedtime?: string;
  sleepBedtime?: string;
  sleepWakeTime?: string;
  workHoursStart?: string;
  workHoursEnd?: string;
  studyHoursStart?: string;
  studyHoursEnd?: string;
  mealTimes?: { breakfast?: string; lunch?: string; dinner?: string };
  dailyStepGoal?: number;
  hydrationReminderEnabled?: boolean;
  workoutReminderEnabled?: boolean;
  notificationPrefs?: Partial<NotificationPreferences>;
  notificationPermissionStatus?: NotificationPermissionStatus;
  notificationPermissionAskedAt?: string;
  units?: MeasurementUnits;
  onboardingFlowVersion?: number;
  completedStepIds?: string[];
  skippedStepIds?: string[];
}

export interface OnboardingProgress {
  currentStep: number;
  currentStepId?: string;
  completed: boolean;
  data: OnboardingData;
  flowVersion?: number;
  updatedAt: ISODateTime;
  completedAt?: ISODateTime;
}

export interface UserGoals {
  objective: FitnessGoal;
  secondaryGoals?: FitnessGoal[];
  targetWeightKg?: number;
  weeklyWorkoutTarget: number;
  dailyCalorieTarget: number;
  proteinTargetG: number;
  carbTargetG: number;
  fatTargetG: number;
  waterTargetMl: number;
  /** True while targets are illustrative Phase 1 values, not a personalised prescription. */
  isDemoTargets: boolean;
  updatedAt: ISODateTime;
}

export interface FoodServing {
  id: string;
  label: string;
  grams: number;
  isDefault: boolean;
}

export interface Food {
  id: string;
  name: string;
  description?: string;
  category: string;
  cuisine: string;
  halalStatus: HalalStatus;
  verificationStatus: VerificationStatus;
  servingLabel: string;
  servingGrams: number;
  per100g: NutritionFacts;
  servings: FoodServing[];
  tags: string[];
  isCustom?: boolean;
}

export interface MealItem {
  id: string;
  mealLogId?: string;
  foodId?: string;
  name: string;
  servingLabel: string;
  quantity: number;
  grams: number;
  nutrition: NutritionFacts;
  isEstimated: boolean;
  verificationStatus: VerificationStatus;
  emoji?: string;
}

export interface MealLog {
  id: string;
  userId: string;
  localDate: ISODate;
  timezone: string;
  mealType: MealType;
  loggedAt: ISODateTime;
  source: 'manual' | 'scanner' | 'recipe' | 'plan' | 'demo';
  items: MealItem[];
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface CreateMealInput {
  localDate: ISODate;
  timezone?: string;
  mealType: MealType;
  source?: MealLog['source'];
  loggedAt?: ISODateTime;
  items: Array<{
    id?: string;
    foodId?: string;
    name: string;
    servingLabel: string;
    quantity: number;
    grams: number;
    nutrition: NutritionFacts;
    isEstimated?: boolean;
    verificationStatus?: VerificationStatus;
    emoji?: string;
  }>;
}

export interface HydrationLog {
  id: string;
  userId: string;
  amountMl: number;
  localDate: ISODate;
  timezone: string;
  loggedAt: ISODateTime;
  source: 'quick_add' | 'custom' | 'demo';
  createdAt: ISODateTime;
}

export interface WeightLog {
  id: string;
  userId: string;
  weightKg: number;
  localDate: ISODate;
  timezone: string;
  loggedAt: ISODateTime;
  note?: string;
  createdAt: ISODateTime;
}

export interface BodyMeasurement {
  id: string;
  userId: string;
  localDate: ISODate;
  waistCm?: number;
  chestCm?: number;
  hipsCm?: number;
  armsCm?: number;
  thighsCm?: number;
  bodyFatPercent?: number;
  createdAt: ISODateTime;
}

export interface ActivityLog {
  id: string;
  userId: string;
  localDate: ISODate;
  timezone: string;
  steps: number;
  activeMinutes: number;
  activeCalories: number;
  distanceKm: number;
  source: 'demo' | 'device' | 'manual';
  createdAt: ISODateTime;
}

export interface SleepLog {
  id: string;
  userId: string;
  localDate: ISODate;
  timezone: string;
  bedtime: string;
  wakeTime: string;
  durationMinutes: number;
  quality: 1 | 2 | 3 | 4 | 5;
  createdAt: ISODateTime;
}

export interface MuscleGroup {
  id: string;
  slug: string;
  name: string;
  bodyRegion: 'upper' | 'lower' | 'core' | 'full_body' | 'mobility';
}

export interface Exercise {
  id: string;
  slug: string;
  name: string;
  description: string;
  primaryMuscleGroup: string;
  secondaryMuscleGroups: string[];
  equipment: Equipment;
  difficulty: FitnessExperience;
  instructions: string[];
  tips: string[];
  mediaKey?: string;
}

export interface WorkoutExercise {
  id: string;
  exerciseId: string;
  exerciseName: string;
  sets: number;
  reps: string;
  restSeconds: number;
  targetWeightKg?: number;
  notes?: string;
}

export interface Workout {
  id: string;
  programId?: string;
  slug: string;
  title: string;
  description: string;
  level: FitnessExperience;
  location: WorkoutLocation;
  estimatedMinutes: number;
  equipment: Equipment[];
  tags: string[];
  coverKey: string;
  isRamadan: boolean;
  exercises: WorkoutExercise[];
}

export interface WorkoutProgram {
  id: string;
  slug: string;
  title: string;
  description: string;
  goal: FitnessGoal;
  level: FitnessExperience;
  location: WorkoutLocation;
  durationWeeks: number;
  sessionsPerWeek: number;
  isRamadan: boolean;
  coverKey: string;
  workoutIds: string[];
}

export interface WorkoutSetLog {
  id: string;
  sessionId: string;
  workoutExerciseId?: string;
  exerciseId: string;
  exerciseName: string;
  setNumber: number;
  reps: number;
  weightKg: number;
  completed: boolean;
  completedAt?: ISODateTime;
  isPr?: boolean;
}

export interface WorkoutSession {
  id: string;
  userId: string;
  workoutId?: string;
  workoutTitle: string;
  status: 'in_progress' | 'completed' | 'abandoned';
  startedAt: ISODateTime;
  completedAt?: ISODateTime;
  durationSeconds: number;
  totalVolumeKg: number;
  caloriesBurnedEstimated: number;
  localDate: ISODate;
  timezone: string;
  exercises: WorkoutExercise[];
  sets: WorkoutSetLog[];
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface PersonalRecord {
  id: string;
  userId: string;
  exerciseId: string;
  exerciseName: string;
  recordType: 'max_weight' | 'max_reps' | 'max_volume';
  value: number;
  unit: 'kg' | 'reps' | 'kg_volume';
  achievedAt: ISODateTime;
  sessionId?: string;
}

export type PrayerName = 'fajr' | 'dhuhr' | 'asr' | 'maghrib' | 'isha';

export interface PrayerTime {
  name: PrayerName;
  label: string;
  /** Local 24-hour time, HH:mm. */
  time: string;
  minutes: number;
}

export interface PrayerSchedule {
  date: ISODate;
  timezone: string;
  times: PrayerTime[];
  isSample: true;
  sourceNote: string;
}

export interface PrayerPreferences {
  calculationMethod: 'muslim_world_league' | 'isna' | 'umm_al_qura' | 'karachi' | 'egypt';
  asrMethod: 'standard' | 'hanafi';
  locationName: string;
  latitude?: number;
  longitude?: number;
  timezone: string;
  hijriOffsetDays: number;
  prayerVisibility: {
    fajr: boolean;
    dhuhr: boolean;
    asr: boolean;
    maghrib: boolean;
    isha: boolean;
  };
}

export interface FastingPreferences {
  ramadanModeEnabled: boolean;
  preferredFastingDays: FastingType[];
  showNonFastingDays: boolean;
  showSuhoorReminder: boolean;
  showIftarReminder: boolean;
}

export interface FastingLog {
  id: string;
  userId: string;
  localDate: ISODate;
  timezone: string;
  fastingType: FastingType;
  status: FastingStatus;
  suhoorLogged: boolean;
  iftarLogged: boolean;
  note?: string;
}

export interface RamadanPreferences {
  year: number;
  ramadanDay: number;
  totalDays: number;
  startDate: ISODate;
  suhoorEndTime: string;
  iftarTime: string;
  timezone: string;
  isSample: true;
}

export interface RamadanOverview {
  preferences: RamadanPreferences;
  hijriDate: string;
  dayNumber: number;
  totalDays: number;
  fastingProgress: number;
  nextEvent: 'suhoor' | 'iftar';
  nextEventTime: string;
  remainingMinutes: number;
  eatingWindow: string;
  hydrationMl: number;
  hydrationTargetMl: number;
  challengeCompleted: number;
  challengeTotal: number;
  isSample: true;
}

export type CoachPersonalityId = 'zayd' | 'rayyan' | 'amina' | 'maryam';

export interface CoachPersonality {
  id: CoachPersonalityId;
  name: string;
  tagline: string;
  description: string;
  accent: string;
  avatarKey: string;
  greeting: string;
}

export type AiCard =
  | {
      kind: 'meal_recommendation';
      title: string;
      summary: string;
      items: Array<{ name: string; portion: string; calories: number; proteinG: number }>;
      totalCalories: number;
      actionLabel?: string;
      actionHref?: string;
    }
  | {
      kind: 'workout_recommendation';
      title: string;
      summary: string;
      durationMinutes: number;
      level: string;
      exercises: Array<{ name: string; prescription: string }>;
      actionLabel?: string;
      actionHref?: string;
    }
  | {
      kind: 'nutrition_summary';
      title: string;
      caloriesConsumed: number;
      calorieTarget: number;
      proteinG: number;
      proteinTargetG: number;
      carbsG: number;
      carbsTargetG: number;
      fatG: number;
      fatTargetG: number;
      note: string;
    }
  | {
      kind: 'weekly_report';
      title: string;
      workoutsCompleted: number;
      workoutsTarget: number;
      hydrationAverageMl: number;
      nutritionConsistencyPercent: number;
      weightChangeKg: number;
      highlights: string[];
    }
  | {
      kind: 'suggested_schedule';
      title: string;
      days: Array<{ day: string; focus: string; durationMinutes: number }>;
    }
  | {
      kind: 'shopping_list';
      title: string;
      sections: Array<{ heading: string; items: string[] }>;
    }
  | {
      kind: 'confirmation_request';
      title: string;
      message: string;
      confirmLabel: string;
      dismissLabel: string;
      action: 'log_suhoor_demo' | 'apply_schedule_preview';
    };

export interface AiMessage {
  id: string;
  conversationId: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  card?: AiCard;
  createdAt: ISODateTime;
  isDemo: boolean;
}

export interface AiConversation {
  id: string;
  userId: string;
  title: string;
  personalityId: CoachPersonalityId;
  messages: AiMessage[];
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
}

export interface SubscriptionPlan {
  id: MembershipTier;
  name: string;
  description: string;
  priceCents: number;
  currency: string;
  interval: 'none' | 'month' | 'year' | 'one_time';
  badge?: string;
  features: string[];
  isDemoPrice: true;
}

export interface SubscriptionState {
  tier: MembershipTier;
  status: SubscriptionStatus;
  provider: 'demo' | 'app_store' | 'play_store' | 'stripe' | 'none';
  currentPeriodEnd?: ISODateTime;
  autoRenew: boolean;
  isSimulated: boolean;
}

export interface Achievement {
  id: string;
  slug: string;
  title: string;
  description: string;
  category: 'fitness' | 'nutrition' | 'hydration' | 'consistency' | 'ramadan' | 'records';
  icon: string;
  threshold: number;
}

export interface UserAchievement {
  achievementId: string;
  unlockedAt?: ISODateTime;
  progress: number;
  target: number;
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  category: 'workout' | 'nutrition' | 'hydration' | 'prayer' | 'ramadan' | 'system';
  createdAt: ISODateTime;
  readAt?: ISODateTime;
  isSample: boolean;
}

export interface WeeklyDaySummary {
  date: ISODate;
  dayLabel: string;
  dayNumber: number;
  calories: number;
  calorieTarget: number;
  proteinG: number;
  hydrationMl: number;
  workoutMinutes: number;
  completed: boolean;
  isToday: boolean;
  hasData: boolean;
}

export interface DashboardSummary {
  date: ISODate;
  timezone: string;
  isToday: boolean;
  targets: UserGoals;
  nutrition: NutritionFacts;
  remainingCalories: number;
  activityCalories: number;
  hydrationMl: number;
  hydrationTargetMl: number;
  meals: MealLog[];
  weightKg?: number;
  weightTrendKg?: number;
  activity?: ActivityLog;
  sleep?: SleepLog;
  nextPrayer?: PrayerTime;
  prayerSchedule?: PrayerSchedule;
  todayWorkout?: Workout;
  workoutCompleted: boolean;
  weekly: WeeklyDaySummary[];
  streakDays: number;
  ramadanMode: boolean;
  ramadanOverview?: RamadanOverview;
  unreadNotifications: number;
  demoNotice?: string;
}

export interface SyncOperation {
  id: string;
  /** Local account scope that owns this operation. Operations never cross accounts. */
  accountScope?: string;
  entity:
    | 'meal_log'
    | 'hydration_log'
    | 'weight_log'
    | 'workout_session'
    | 'profile'
    | 'preferences'
    | 'onboarding'
    | 'guest_migration';
  operation: 'create' | 'update' | 'delete';
  payload: unknown;
  createdAt: ISODateTime;
  updatedAt: ISODateTime;
  retryCount: number;
  lastAttemptAt?: ISODateTime;
  status: 'pending' | 'syncing' | 'synced' | 'failed';
  conflictStrategy: 'last_write_wins' | 'server_wins' | 'client_wins';
  error?: string;
  idempotencyKey?: string;
  version?: number;
}

export type AuthMachineStatus =
  | 'initializing'
  | 'unauthenticated'
  | 'guest'
  | 'authenticating'
  | 'pending_email_verification'
  | 'authenticated'
  | 'onboarding_incomplete'
  | 'onboarding_completed'
  | 'session_expired'
  | 'reauthentication_required'
  | 'account_deletion_pending'
  | 'offline_authenticated'
  | 'auth_error';

export type AuthEntryMethod = 'password' | 'google' | 'apple' | 'guest' | 'demo';

export interface AuthSessionUser {
  id: string;
  email: string;
  displayName: string;
  emailVerified?: boolean;
  preferredName?: string;
}


export interface ApiSuccess<T> {
  success: true;
  data: T;
  meta?: {
    requestId?: string;
    page?: number;
    limit?: number;
    total?: number;
    nextOffset?: number | null;
  };
}

export interface ApiFailure {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
    requestId?: string;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiFailure;
