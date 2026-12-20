import { createApiClient, type SunnahApiClient } from '@sunnahfit/api-client';
import {
  addDays,
  type ActivityLog,
  type AiConversation,
  type CreateMealInput,
  type DashboardSummary,
  type FastingLog,
  type Food,
  type HydrationLog,
  type ISODate,
  type MealLog,
  type NotificationItem,
  type PersonalRecord,
  type SleepLog,
  type SyncOperation,
  type WeightLog,
  type Workout,
  type WorkoutSession,
} from '@sunnahfit/shared';
import { mobileConfig } from '@/config';
import type {
  AddCustomFoodInput,
  AddHydrationInput,
  AddWeightInput,
  DashboardContext,
  SunnahRepository,
  SyncOperationInput,
} from './types';

export class RepositoryUnavailableError extends Error {
  constructor(feature: string) {
    super(`${feature} is not available in the remote Phase 2 repository.`);
    this.name = 'RepositoryUnavailableError';
  }
}

function eachDate(start: ISODate, end: ISODate): ISODate[] {
  const dates: ISODate[] = [];
  let cursor = start;
  let guard = 0;
  while (cursor <= end && guard < 400) {
    dates.push(cursor);
    cursor = addDays(cursor, 1);
    guard += 1;
  }
  return dates;
}

/**
 * API-backed repository for future authenticated sync. Screens already depend
 * on SunnahRepository, so switching data sources requires no UI changes.
 */
export class RemoteRepository implements SunnahRepository {
  readonly source = 'remote' as const;
  private readonly api: SunnahApiClient;

  constructor(options: { api?: SunnahApiClient; getToken?: () => Promise<string | null> | string | null } = {}) {
    this.api =
      options.api ??
      createApiClient({
        baseUrl: mobileConfig.apiUrl,
        getToken: options.getToken,
      });
  }

  async init(): Promise<void> {}

  async resetDemoData(): Promise<void> {
    throw new RepositoryUnavailableError('Demo reset');
  }

  async clearAll(): Promise<void> {
    throw new RepositoryUnavailableError('Account deletion');
  }

  async getDashboard(localDate: ISODate, _context: DashboardContext): Promise<DashboardSummary> {
    return this.api.dashboard.get(localDate);
  }

  async getMeals(localDate: ISODate): Promise<MealLog[]> {
    return this.api.meals.list(localDate);
  }

  async getMealsInRange(start: ISODate, end: ISODate): Promise<MealLog[]> {
    const lists = await Promise.all(eachDate(start, end).map((date) => this.api.meals.list(date)));
    return lists.flat();
  }

  async addMeal(input: CreateMealInput): Promise<MealLog> {
    return this.api.meals.create(input);
  }

  async deleteMeal(id: string): Promise<void> {
    await this.api.meals.remove(id);
  }

  async removeMealItem(_mealId: string, _itemId: string): Promise<void> {
    throw new RepositoryUnavailableError('Removing a single meal item');
  }

  async updateMealItemQuantity(_mealId: string, _itemId: string, _quantity: number): Promise<MealLog | null> {
    throw new RepositoryUnavailableError('Updating a meal item quantity');
  }

  async getHydration(localDate: ISODate): Promise<HydrationLog[]> {
    return this.api.hydration.list(localDate);
  }

  async getHydrationInRange(start: ISODate, end: ISODate): Promise<HydrationLog[]> {
    const lists = await Promise.all(eachDate(start, end).map((date) => this.api.hydration.list(date)));
    return lists.flat();
  }

  async addHydration(input: AddHydrationInput): Promise<HydrationLog> {
    return this.api.hydration.create(input);
  }

  async deleteHydration(_id: string): Promise<void> {
    throw new RepositoryUnavailableError('Removing a hydration entry');
  }

  async getWeights(): Promise<WeightLog[]> {
    return this.api.weight.list(365);
  }

  async addWeight(input: AddWeightInput): Promise<WeightLog> {
    return this.api.weight.create(input);
  }

  async getActivityLogs(): Promise<ActivityLog[]> {
    return (await this.api.progress.overview('all')).activities;
  }

  async getSleepLogs(): Promise<SleepLog[]> {
    return [];
  }

  async getWorkoutSessions(): Promise<WorkoutSession[]> {
    return this.api.workoutSessions.list(50);
  }

  async saveWorkoutSession(session: WorkoutSession): Promise<void> {
    if (session.status === 'completed') {
      await this.api.workoutSessions.complete(session.id, {
        durationSeconds: session.durationSeconds,
        sets: session.sets,
      });
    } else {
      await this.api.workoutSessions.update(session.id, {
        status: session.status,
        durationSeconds: session.durationSeconds,
        sets: session.sets,
      });
    }
  }

  async getPersonalRecords(): Promise<PersonalRecord[]> {
    return (await this.api.progress.overview('all')).personalRecords;
  }

  async getFoods(): Promise<Food[]> {
    return this.api.foods.list({ limit: 100 });
  }

  async getFoodById(id: string): Promise<Food | null> {
    return this.api.foods.get(id);
  }

  async addCustomFood(_input: AddCustomFoodInput): Promise<Food> {
    throw new RepositoryUnavailableError('Custom food creation');
  }

  async getFavorites(): Promise<string[]> {
    throw new RepositoryUnavailableError('Favourites');
  }

  async toggleFavorite(_foodId: string): Promise<string[]> {
    throw new RepositoryUnavailableError('Favourites');
  }

  async getSavedWorkouts(): Promise<Workout[]> {
    return [];
  }

  async saveWorkout(_workout: Workout): Promise<void> {
    throw new RepositoryUnavailableError('Saved workouts');
  }

  async unsaveWorkout(_workoutId: string): Promise<void> {
    throw new RepositoryUnavailableError('Saved workouts');
  }

  async getNotifications(): Promise<NotificationItem[]> {
    return this.api.notifications.list();
  }

  async markNotificationsRead(ids?: string[]): Promise<number> {
    const result = await this.api.notifications.markRead(ids ? { ids } : { all: true });
    return result.updated;
  }

  async getCoachConversation(): Promise<AiConversation> {
    throw new RepositoryUnavailableError('Coach history');
  }

  async saveCoachConversation(_conversation: AiConversation): Promise<void> {}

  async getFastingLogs(): Promise<FastingLog[]> {
    return (await this.api.fasting.get()).logs;
  }

  async saveFastingLog(log: FastingLog): Promise<void> {
    await this.api.fasting.log({
      localDate: log.localDate,
      fastingType: log.fastingType,
      status: log.status,
      note: log.note,
    });
  }

  async getAchievementProgress(): Promise<Array<{ achievementId: string; progress: number; unlockedAt?: string }>> {
    const items = await this.api.achievements.list();
    return items.map((item) => ({
      achievementId: item.achievement.id,
      progress: item.progress.progress,
      unlockedAt: item.progress.unlockedAt,
    }));
  }

  async getChallengeProgress(): Promise<Record<string, number>> {
    return {};
  }

  async markChallengeComplete(_challengeId: string): Promise<Record<string, number>> {
    throw new RepositoryUnavailableError('Challenges');
  }

  async getSyncQueue(): Promise<SyncOperation[]> {
    return [];
  }

  async enqueueSync(_input: SyncOperationInput): Promise<SyncOperation> {
    throw new RepositoryUnavailableError('Offline sync queue');
  }

  async markSyncResult(_id: string, _status: SyncOperation['status'], _error?: string): Promise<void> {}

  async exportData(): Promise<Record<string, unknown>> {
    return this.api.users.export();
  }
}
