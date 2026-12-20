import type {
  ActivityLevel,
  CookingBudgetPeriod,
  CookingPreference,
  DietaryPreference,
  Equipment,
  FastingSchedulePreference,
  FastingType,
  FitnessExperience,
  FitnessGoal,
  FoodBudget,
  Gender,
  LanguageCode,
  MeasurementUnits,
  NotificationPermissionStatus,
  NotificationPreferences as SharedNotificationPreferences,
  PersonalConstraint,
  PrayerPreferences as SharedPrayerPreferences,
  RamadanFocus,
  RamadanWorkoutPeriod,
  TrainingPreference,
  UserGoals,
  UserPreferences,
  WorkoutLocation,
  WorkoutTimeOfDay,
} from '@sunnahfit/shared';

export interface FitnessGoalProfile {
  primary?: FitnessGoal;
  secondary: FitnessGoal[];
  avoidWeightFocus: boolean;
  isMinor: boolean;
}

export interface TrainingPreferences {
  experience?: FitnessExperience;
  activityLevel?: ActivityLevel;
  preferredTraining: TrainingPreference[];
  preferredLocation?: WorkoutLocation;
}

export interface EquipmentPreferences {
  available: Equipment[];
  noEquipment: boolean;
}

export interface WorkoutAvailability {
  /** Local weekday numbers, 0 = Sunday … 6 = Saturday. */
  days: number[];
  workoutsPerWeek: number;
  durationMinutes: number;
  customDurationMinutes?: number;
  timeOfDay: WorkoutTimeOfDay;
  flexible: boolean;
  respectsPrayerWindows: boolean;
  ramadanAdjusted: boolean;
}

export interface DietaryRestrictions {
  allergies: string[];
  otherAllergies?: string;
  dislikedIngredients: string[];
  hasProfessionalGuidance: boolean;
  avoidAutomatedTargets: boolean;
}

export interface NutritionPreferences {
  dietaryPreferences: DietaryPreference[];
  foodBudget?: FoodBudget;
  weeklyBudget?: number;
  budgetCurrency?: string;
  budgetPeriod?: CookingBudgetPeriod;
  cookingPreferences: CookingPreference[];
  mealsPerDay?: number;
}

export interface CuisinePreferences {
  selected: string[];
  cookingPreferences: CookingPreference[];
  foodBudget?: FoodBudget;
}

export interface FastingPreferences {
  enabled: boolean;
  ramadanModeEnabled: boolean;
  schedule: FastingSchedulePreference[];
  preferredFastingDays: FastingType[];
  showNonFastingDays: boolean;
  suhoorReminders: boolean;
  iftarReminders: boolean;
  /** Religious preferences are optional and never scored or penalised. */
  skippedOrPreferNotToSay: boolean;
}

export interface RamadanPreferences {
  enabled: boolean;
  focus: RamadanFocus[];
  workoutPeriods: RamadanWorkoutPeriod[];
  nonFastingDays: number[];
  suhoorReminders: boolean;
  iftarReminders: boolean;
  preserveRegularSettings: true;
  schedule?: {
    year: number;
    ramadanDay: number;
    totalDays: number;
    startDate: string;
    suhoorEndTime: string;
    iftarTime: string;
    timezone: string;
  };
}

export interface PrayerPreferences {
  enabled: boolean;
  schedulingAware: boolean;
  showOnDashboard: boolean;
  reminders: boolean;
  timeDisplay: boolean;
  calculationMethod: SharedPrayerPreferences['calculationMethod'];
  asrMethod: SharedPrayerPreferences['asrMethod'];
  manualAdjustmentMinutes: number;
  cityMode: 'manual_city' | 'device';
  cityName?: string;
  timezone: string;
  hijriOffsetDays: number;
  hijriCalendarEnabled: boolean;
}

export interface DailySchedule {
  wakeTime: string;
  bedtime: string;
  workHoursStart?: string;
  workHoursEnd?: string;
  studyHoursStart?: string;
  studyHoursEnd?: string;
  mealTimes: { breakfast?: string; lunch?: string; dinner?: string };
  dailyStepGoal?: number;
  hydrationReminders: boolean;
  workoutReminders: boolean;
  timezone: string;
  /** Supports night shifts and schedules spanning midnight. */
  spansMidnight: boolean;
}

export interface NotificationPreferences {
  categories: SharedNotificationPreferences;
  permissionStatus: NotificationPermissionStatus;
  permissionAskedAt?: string;
  enabled: boolean;
}

export interface PersonalConstraints {
  items: PersonalConstraint[];
  limitedMobility: boolean;
  lowImpactPreferred: boolean;
  avoidWeightFocus: boolean;
  avoidAutomatedTargets: boolean;
  hasProfessionalGuidance: boolean;
  hasExerciseRestrictions: boolean;
}

export interface PersonalMeasurements {
  heightCm?: number;
  currentWeightKg?: number;
  targetWeightKg?: number;
  waistCm?: number;
  chestCm?: number;
  hipsCm?: number;
  armsCm?: number;
  thighsCm?: number;
  bodyFatPercent?: number;
}

export interface UserPersonalProfile {
  userId?: string;
  displayName: string;
  preferredName?: string;
  email?: string;
  countryCode?: string;
  language: LanguageCode;
  age?: number;
  isMinor: boolean;
  gender?: Gender;
  timezone: string;
  units: MeasurementUnits;
  onboardingCompleted: boolean;
  completedStepIds: string[];
  skippedStepIds: string[];
  fitnessGoal: FitnessGoalProfile;
  measurements: PersonalMeasurements;
  training: TrainingPreferences;
  equipment: EquipmentPreferences;
  availability: WorkoutAvailability;
  nutrition: NutritionPreferences;
  dietaryRestrictions: DietaryRestrictions;
  cuisine: CuisinePreferences;
  fasting: FastingPreferences;
  ramadan: RamadanPreferences;
  prayer: PrayerPreferences;
  dailySchedule: DailySchedule;
  notification: NotificationPreferences;
  constraints: PersonalConstraints;
}

export interface PersonalizationContext {
  profile: UserPersonalProfile;
  appPreferences: Pick<UserPreferences, 'theme' | 'units' | 'language' | 'weekStartsOn' | 'reducedMotion' | 'hapticsEnabled' | 'ramadanModeEnabled' | 'hijriDateEnabled' | 'dashboardLayout'>;
  goals: UserGoals;
  localDate: string;
  now: Date;
  timezone: string;
}

export interface DashboardSectionVisibility {
  nutrition: boolean;
  quickActions: boolean;
  prayer: boolean;
  workout: boolean;
  hydration: boolean;
  coach: boolean;
  activity: boolean;
  weekly: boolean;
  weightFocus: boolean;
  ramadan: boolean;
}

export interface DashboardConfiguration {
  greetingName: string;
  localDate: string;
  timezone: string;
  units: MeasurementUnits;
  goal?: FitnessGoal;
  secondaryGoals: FitnessGoal[];
  isMinor: boolean;
  avoidWeightFocus: boolean;
  showDemoTargets: boolean;
  ramadanEnabled: boolean;
  ramadanConfiguration: RamadanConfiguration;
  visibleSections: DashboardSectionVisibility;
  preferredWorkoutCategories: string[];
  preferredMealCategories: string[];
  preferredCuisineOrder: string[];
  workoutAvailability: WorkoutAvailability;
  prayer: PrayerPreferences;
  notifications: NotificationPreferences;
  emptyState: boolean;
  guidanceNotes: string[];
}

export interface RamadanConfiguration {
  enabled: boolean;
  focus: RamadanFocus[];
  workoutPeriods: RamadanWorkoutPeriod[];
  nonFastingDays: number[];
  suhoorReminders: boolean;
  iftarReminders: boolean;
  workoutsAllowed: boolean;
  adjustedWorkoutPeriods: string[];
  preserveRegularSettings: true;
  message?: string;
}

export interface MissingProfileField {
  field: string;
  label: string;
  section: 'personal' | 'fitness' | 'nutrition' | 'islamic' | 'routine';
  optional: boolean;
}

export interface PersonalizationProfileInput {
  profile?: {
    userId?: string;
    displayName?: string;
    preferredName?: string;
    email?: string;
    countryCode?: string;
    gender?: Gender;
    age?: number;
    heightCm?: number;
    timezone?: string;
    locale?: LanguageCode;
    hijriOffsetDays?: number;
  };
  appPreferences?: Partial<Pick<UserPreferences, 'theme' | 'units' | 'language' | 'weekStartsOn' | 'reducedMotion' | 'hapticsEnabled' | 'ramadanModeEnabled' | 'hijriDateEnabled' | 'dashboardLayout'>>;
  goals?: Partial<UserGoals>;
  onboarding?: {
    completed?: boolean;
    data?: Record<string, unknown>;
    completedStepIds?: string[];
    skippedStepIds?: string[];
  };
  preferencesSnapshot?: Partial<{
    fitnessGoal: Partial<FitnessGoalProfile>;
    training: Partial<TrainingPreferences>;
    equipment: Partial<EquipmentPreferences>;
    availability: Partial<WorkoutAvailability>;
    nutrition: Partial<NutritionPreferences>;
    dietaryRestrictions: Partial<DietaryRestrictions>;
    cuisine: Partial<CuisinePreferences>;
    fasting: Partial<FastingPreferences>;
    ramadan: Partial<RamadanPreferences>;
    prayer: Partial<PrayerPreferences>;
    dailySchedule: Partial<DailySchedule>;
    notification: Partial<NotificationPreferences>;
    constraints: Partial<PersonalConstraints>;
    measurements: Partial<PersonalMeasurements>;
  }>;
}
