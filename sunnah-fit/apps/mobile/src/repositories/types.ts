import type {
  ActivityLog,
  AiConversation,
  CreateMealInput,
  DashboardSummary,
  FastingLog,
  Food,
  HydrationLog,
  ISODate,
  MealLog,
  NotificationItem,
  PersonalRecord,
  SleepLog,
  SyncOperation,
  UserGoals,
  WeightLog,
  Workout,
  WorkoutSession,
} from '@sunnahfit/shared';
import type { AchievementSeed } from '@/mocks/fixtures';
import type { PersonalizationContext } from '@sunnahfit/personalization';

export interface DashboardContext {
  displayName: string;
  timezone: string;
  hijriOffsetDays: number;
  weekStartsOn: 0 | 1 | 6;
  ramadanModeEnabled: boolean;
  goals: UserGoals;
  challengeProgress?: Record<string, number>;
  simulateEmptyStates?: boolean;
  personalization?: PersonalizationContext;
}

export interface AddHydrationInput {
  amountMl: number;
  localDate: ISODate;
  timezone?: string;
  loggedAt?: string;
  source?: HydrationLog['source'];
}

export interface AddWeightInput {
  weightKg: number;
  localDate: ISODate;
  timezone?: string;
  loggedAt?: string;
  note?: string;
}

export interface AddCustomFoodInput {
  name: string;
  servingLabel: string;
  servingGrams: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG?: number;
  category?: string;
  cuisine?: string;
}

export interface SyncOperationInput {
  entity: SyncOperation['entity'];
  operation: SyncOperation['operation'];
  payload: unknown;
}

/**
 * Data boundary used by the UI. Local SQLite, remote API and fixture sources
 * implement the same contract so screens never depend on storage details.
 */
export interface SunnahRepository {
  readonly source: 'local' | 'remote' | 'fixture';
  init(): Promise<void>;
  resetDemoData(): Promise<void>;
  clearAll(): Promise<void>;
  getDashboard(localDate: ISODate, context: DashboardContext): Promise<DashboardSummary>;
  getMeals(localDate: ISODate): Promise<MealLog[]>;
  getMealsInRange(start: ISODate, end: ISODate): Promise<MealLog[]>;
  addMeal(input: CreateMealInput): Promise<MealLog>;
  deleteMeal(id: string): Promise<void>;
  removeMealItem(mealId: string, itemId: string): Promise<void>;
  updateMealItemQuantity(mealId: string, itemId: string, quantity: number): Promise<MealLog | null>;
  getHydration(localDate: ISODate): Promise<HydrationLog[]>;
  getHydrationInRange(start: ISODate, end: ISODate): Promise<HydrationLog[]>;
  addHydration(input: AddHydrationInput): Promise<HydrationLog>;
  deleteHydration(id: string): Promise<void>;
  getWeights(): Promise<WeightLog[]>;
  addWeight(input: AddWeightInput): Promise<WeightLog>;
  getActivityLogs(): Promise<ActivityLog[]>;
  getSleepLogs(): Promise<SleepLog[]>;
  getWorkoutSessions(): Promise<WorkoutSession[]>;
  saveWorkoutSession(session: WorkoutSession): Promise<void>;
  getPersonalRecords(): Promise<PersonalRecord[]>;
  getFoods(): Promise<Food[]>;
  getFoodById(id: string): Promise<Food | null>;
  addCustomFood(input: AddCustomFoodInput): Promise<Food>;
  getFavorites(): Promise<string[]>;
  toggleFavorite(foodId: string): Promise<string[]>;
  getSavedWorkouts(): Promise<Workout[]>;
  saveWorkout(workout: Workout): Promise<void>;
  unsaveWorkout(workoutId: string): Promise<void>;
  getNotifications(): Promise<NotificationItem[]>;
  markNotificationsRead(ids?: string[]): Promise<number>;
  getCoachConversation(): Promise<AiConversation>;
  saveCoachConversation(conversation: AiConversation): Promise<void>;
  getFastingLogs(): Promise<FastingLog[]>;
  saveFastingLog(log: FastingLog): Promise<void>;
  getAchievementProgress(): Promise<AchievementSeed[]>;
  getChallengeProgress(): Promise<Record<string, number>>;
  markChallengeComplete(challengeId: string): Promise<Record<string, number>>;
  getSyncQueue(): Promise<SyncOperation[]>;
  enqueueSync(input: SyncOperationInput): Promise<SyncOperation>;
  markSyncResult(id: string, status: SyncOperation['status'], error?: string): Promise<void>;
  exportData(): Promise<Record<string, unknown>>;
}
