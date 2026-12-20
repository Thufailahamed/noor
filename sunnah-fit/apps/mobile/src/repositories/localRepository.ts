import {
  FOOD_CATALOG,
  roundTo,
  uuid,
  type ActivityLog,
  type AiConversation,
  type CreateMealInput,
  type DashboardSummary,
  type FastingLog,
  type Food,
  type HydrationLog,
  type ISODate,
  type MealItem,
  type MealLog,
  type NotificationItem,
  type PersonalRecord,
  type SleepLog,
  type SyncOperation,
  type WeightLog,
  type Workout,
  type WorkoutSession,
} from '@sunnahfit/shared';
import { computeDashboard } from '@/features/dashboard/dashboardService';
import { buildDemoDataset, type AchievementSeed } from '@/mocks/fixtures';
import { DEMO_USER_ID } from '@/config';
import {
  dbGetAll,
  dbGetFirst,
  dbRun,
  getActiveAccountScope,
  getLocalDb,
  kvGet,
  kvSet,
} from '@/database/localDb';
import type {
  AddCustomFoodInput,
  AddHydrationInput,
  AddWeightInput,
  DashboardContext,
  SunnahRepository,
  SyncOperationInput,
} from './types';

const SCOPED_TABLES = [
  'meals',
  'hydration_logs',
  'weight_logs',
  'activity_logs',
  'sleep_logs',
  'workout_sessions',
  'fasting_logs',
  'notifications',
  'custom_foods',
  'saved_workouts',
  'favorites',
  'sync_queue',
] as const;

export const DEMO_SCOPE = 'demo';
export function guestScope(guestId: string): string {
  return `guest:${guestId}`;
}
export function accountScope(userId: string): string {
  return `user:${userId}`;
}

function activeUserId(): string {
  const scope = getActiveAccountScope();
  if (scope.startsWith('user:')) return scope.slice(5);
  if (scope.startsWith('guest:')) return scope.slice(6);
  return DEMO_USER_ID;
}

function scopedKvKey(key: string): string {
  return `${getActiveAccountScope()}:${key}`;
}

async function scopedKvGet(key: string): Promise<string | null> {
  return kvGet(scopedKvKey(key));
}

async function scopedKvSet(key: string, value: string): Promise<void> {
  await kvSet(scopedKvKey(key), value);
}

async function insertPayload(
  table: string,
  id: string,
  payload: unknown,
  extra?: { localDate?: string; createdAt?: string },
  scope = getActiveAccountScope(),
) {
  if (extra?.localDate !== undefined && table !== 'notifications' && table !== 'favorites') {
    await dbRun(`INSERT OR REPLACE INTO ${table} (id, scope, local_date, payload) VALUES (?, ?, ?, ?)`, [
      id,
      scope,
      extra.localDate,
      JSON.stringify(payload),
    ]);
    return;
  }
  if (table === 'notifications') {
    await dbRun('INSERT OR REPLACE INTO notifications (id, scope, created_at, payload) VALUES (?, ?, ?, ?)', [
      id,
      scope,
      extra?.createdAt ?? new Date().toISOString(),
      JSON.stringify(payload),
    ]);
    return;
  }
  if (table === 'custom_foods' || table === 'saved_workouts') {
    await dbRun(`INSERT OR REPLACE INTO ${table} (id, scope, payload) VALUES (?, ?, ?)`, [
      id,
      scope,
      JSON.stringify(payload),
    ]);
  }
}

function parseRows<T>(rows: Array<{ payload: string }>): T[] {
  return rows.flatMap((row) => {
    try {
      return [JSON.parse(row.payload) as T];
    } catch {
      return [];
    }
  });
}

export class LocalRepository implements SunnahRepository {
  readonly source: 'local' | 'fixture' = 'local';
  private readonly now: () => Date;

  constructor(options: { now?: () => Date } = {}) {
    this.now = options.now ?? (() => new Date());
  }

  private nowIso(): string {
    return this.now().toISOString();
  }

  async init(): Promise<void> {
    await getLocalDb();
    if (getActiveAccountScope() === DEMO_SCOPE) {
      const seeded = await kvGet(scopedKvKey('demo_seeded_v1')) ?? await kvGet('demo_seeded_v1');
      if (!seeded) await this.seedDemo();
    }
  }

  private async seedDemo(scope = getActiveAccountScope()): Promise<void> {
    const dataset = buildDemoDataset(this.now());
    await getLocalDb();
    for (const table of SCOPED_TABLES) {
      await dbRun(`DELETE FROM ${table} WHERE scope = ?`, [scope]);
    }
    for (const meal of dataset.meals) {
      await insertPayload('meals', meal.id, meal, { localDate: meal.localDate }, scope);
    }
    for (const log of dataset.hydration) {
      await insertPayload('hydration_logs', log.id, log, { localDate: log.localDate }, scope);
    }
    for (const log of dataset.weights) {
      await insertPayload('weight_logs', log.id, log, { localDate: log.localDate }, scope);
    }
    for (const log of dataset.activity) {
      await insertPayload('activity_logs', log.id, log, { localDate: log.localDate }, scope);
    }
    for (const log of dataset.sleep) {
      await insertPayload('sleep_logs', log.id, log, { localDate: log.localDate }, scope);
    }
    for (const session of dataset.workoutSessions) {
      await insertPayload('workout_sessions', session.id, session, { localDate: session.localDate }, scope);
    }
    for (const log of dataset.fastingLogs) {
      await insertPayload('fasting_logs', log.id, log, { localDate: log.localDate }, scope);
    }
    for (const item of dataset.notifications) {
      await insertPayload('notifications', item.id, item, { createdAt: item.createdAt }, scope);
    }
    for (const foodId of dataset.favorites) {
      await dbRun('INSERT OR REPLACE INTO favorites (scope, food_id, created_at) VALUES (?, ?, ?)', [
        scope,
        foodId,
        this.nowIso(),
      ]);
    }
    await kvSet(`${scope}:coach_conversation`, JSON.stringify(dataset.coachConversation));
    await kvSet(`${scope}:achievements`, JSON.stringify(dataset.achievements));
    await kvSet(`${scope}:challenge_progress`, JSON.stringify(dataset.challengeProgress));
    await kvSet(`${scope}:demo_seeded_v1`, this.nowIso());
  }

  async resetDemoData(): Promise<void> {
    await this.seedDemo();
  }

  /** Deletes only the active account scope. Other accounts on the device remain isolated. */
  async clearAll(): Promise<void> {
    await this.deleteScope(getActiveAccountScope());
  }

  async deleteScope(scope: string): Promise<void> {
    await getLocalDb();
    for (const table of SCOPED_TABLES) {
      await dbRun(`DELETE FROM ${table} WHERE scope = ?`, [scope]);
    }
    await dbRun('DELETE FROM kv_store WHERE key LIKE ?', [`${scope}:%`]);
    if (scope === DEMO_SCOPE) {
      await dbRun('DELETE FROM kv_store WHERE key IN (?, ?, ?, ?, ?)', [
        'coach_conversation',
        'achievements',
        'challenge_progress',
        'demo_seeded_v1',
        'guest_conversion',
      ]);
    }
  }

  async getDashboard(localDate: ISODate, context: DashboardContext): Promise<DashboardSummary> {
    if (context.simulateEmptyStates) {
      return computeDashboard({
        date: localDate,
        timezone: context.timezone,
        displayName: context.displayName,
        hijriOffsetDays: context.hijriOffsetDays,
        weekStartsOn: context.weekStartsOn,
        ramadanModeEnabled: context.ramadanModeEnabled,
        goals: context.goals,
        meals: [],
        hydrationLogs: [],
        weights: [],
        activityLogs: [],
        sleepLogs: [],
        workoutSessions: [],
        unreadNotifications: 0,
        challengeProgress: context.challengeProgress,
        personalization: context.personalization,
        now: this.now(),
      });
    }
    const [meals, hydrationLogs, weights, activityLogs, sleepLogs, workoutSessions, notifications, challengeProgress] =
      await Promise.all([
        this.getMealsInRange('0000-01-01', '9999-12-31'),
        this.getHydrationInRange('0000-01-01', '9999-12-31'),
        this.getWeights(),
        this.getActivityLogs(),
        this.getSleepLogs(),
        this.getWorkoutSessions(),
        this.getNotifications(),
        context.challengeProgress ? Promise.resolve(context.challengeProgress) : this.getChallengeProgress(),
      ]);
    return computeDashboard({
      date: localDate,
      timezone: context.timezone,
      displayName: context.displayName,
      hijriOffsetDays: context.hijriOffsetDays,
      weekStartsOn: context.weekStartsOn,
      ramadanModeEnabled: context.ramadanModeEnabled,
      goals: context.goals,
      meals,
      hydrationLogs,
      weights,
      activityLogs,
      sleepLogs,
      workoutSessions,
      unreadNotifications: notifications.filter((item) => !item.readAt).length,
      challengeProgress,
      personalization: context.personalization,
      now: this.now(),
    });
  }

  async getMeals(localDate: ISODate): Promise<MealLog[]> {
    const rows = await dbGetAll<{ payload: string }>(
      'SELECT payload FROM meals WHERE scope = ? AND local_date = ?',
      [getActiveAccountScope(), localDate],
    );
    return parseRows<MealLog>(rows).sort((a, b) => a.loggedAt.localeCompare(b.loggedAt));
  }

  async getMealsInRange(start: ISODate, end: ISODate): Promise<MealLog[]> {
    const rows = await dbGetAll<{ payload: string }>(
      'SELECT payload FROM meals WHERE scope = ? AND local_date >= ? AND local_date <= ?',
      [getActiveAccountScope(), start, end],
    );
    return parseRows<MealLog>(rows).sort((a, b) => a.loggedAt.localeCompare(b.loggedAt));
  }

  async addMeal(input: CreateMealInput): Promise<MealLog> {
    const nowIso = this.nowIso();
    const id = uuid();
    const loggedAt = input.loggedAt ?? nowIso;
    const items: MealItem[] = input.items.map((item) => ({
      id: item.id ?? uuid(),
      mealLogId: id,
      foodId: item.foodId,
      name: item.name,
      servingLabel: item.servingLabel,
      quantity: item.quantity,
      grams: item.grams,
      nutrition: item.nutrition,
      isEstimated: item.isEstimated ?? true,
      verificationStatus: item.verificationStatus ?? 'demonstration',
      emoji: item.emoji,
    }));
    const meal: MealLog = {
      id,
      userId: activeUserId(),
      localDate: input.localDate,
      timezone: input.timezone ?? 'UTC',
      mealType: input.mealType,
      loggedAt,
      source: input.source ?? 'manual',
      items,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    await insertPayload('meals', meal.id, meal, { localDate: meal.localDate });
    await this.enqueueSync({ entity: 'meal_log', operation: 'create', payload: meal });
    return meal;
  }

  async deleteMeal(id: string): Promise<void> {
    await dbRun('DELETE FROM meals WHERE id = ? AND scope = ?', [id, getActiveAccountScope()]);
    await this.enqueueSync({ entity: 'meal_log', operation: 'delete', payload: { id } });
  }

  async removeMealItem(mealId: string, itemId: string): Promise<void> {
    const row = await dbGetFirst<{ payload: string }>('SELECT payload FROM meals WHERE id = ? AND scope = ?', [
      mealId,
      getActiveAccountScope(),
    ]);
    if (!row) return;
    let meal: MealLog;
    try {
      meal = JSON.parse(row.payload) as MealLog;
    } catch {
      return;
    }
    const remaining = meal.items.filter((item) => item.id !== itemId);
    if (remaining.length === 0) {
      await this.deleteMeal(mealId);
      return;
    }
    const updated: MealLog = { ...meal, items: remaining, updatedAt: this.nowIso() };
    await insertPayload('meals', updated.id, updated, { localDate: updated.localDate });
    await this.enqueueSync({ entity: 'meal_log', operation: 'update', payload: updated });
  }

  async updateMealItemQuantity(mealId: string, itemId: string, quantity: number): Promise<MealLog | null> {
    const row = await dbGetFirst<{ payload: string }>('SELECT payload FROM meals WHERE id = ? AND scope = ?', [
      mealId,
      getActiveAccountScope(),
    ]);
    if (!row) return null;
    let meal: MealLog;
    try {
      meal = JSON.parse(row.payload) as MealLog;
    } catch {
      return null;
    }
    const safeQuantity = Math.min(10, Math.max(0.5, Math.round(quantity * 2) / 2));
    let changed = false;
    const items = meal.items.map((item) => {
      if (item.id !== itemId) return item;
      changed = true;
      const oldQuantity = item.quantity > 0 ? item.quantity : 1;
      const ratio = safeQuantity / oldQuantity;
      const baseLabel = item.servingLabel.replace(/\s*×\s*[\d.]+$/, '');
      return {
        ...item,
        quantity: safeQuantity,
        servingLabel: `${baseLabel}${safeQuantity !== 1 ? ` × ${safeQuantity}` : ''}`,
        grams: Math.round(item.grams * ratio),
        nutrition: {
          calories: Math.round(item.nutrition.calories * ratio),
          proteinG: Math.round(item.nutrition.proteinG * ratio * 10) / 10,
          carbsG: Math.round(item.nutrition.carbsG * ratio * 10) / 10,
          fatG: Math.round(item.nutrition.fatG * ratio * 10) / 10,
          fiberG: item.nutrition.fiberG != null ? Math.round(item.nutrition.fiberG * ratio * 10) / 10 : undefined,
          sugarG: item.nutrition.sugarG != null ? Math.round(item.nutrition.sugarG * ratio * 10) / 10 : undefined,
          sodiumMg: item.nutrition.sodiumMg != null ? Math.round(item.nutrition.sodiumMg * ratio) : undefined,
        },
      };
    });
    if (!changed) return meal;
    const updated: MealLog = { ...meal, items, updatedAt: this.nowIso() };
    await insertPayload('meals', updated.id, updated, { localDate: updated.localDate });
    await this.enqueueSync({ entity: 'meal_log', operation: 'update', payload: updated });
    return updated;
  }

  async getHydration(localDate: ISODate): Promise<HydrationLog[]> {
    const rows = await dbGetAll<{ payload: string }>(
      'SELECT payload FROM hydration_logs WHERE scope = ? AND local_date = ?',
      [getActiveAccountScope(), localDate],
    );
    return parseRows<HydrationLog>(rows).sort((a, b) => a.loggedAt.localeCompare(b.loggedAt));
  }

  async getHydrationInRange(start: ISODate, end: ISODate): Promise<HydrationLog[]> {
    const rows = await dbGetAll<{ payload: string }>(
      'SELECT payload FROM hydration_logs WHERE scope = ? AND local_date >= ? AND local_date <= ?',
      [getActiveAccountScope(), start, end],
    );
    return parseRows<HydrationLog>(rows).sort((a, b) => a.loggedAt.localeCompare(b.loggedAt));
  }

  async addHydration(input: AddHydrationInput): Promise<HydrationLog> {
    const nowIso = this.nowIso();
    const log: HydrationLog = {
      id: uuid(),
      userId: activeUserId(),
      amountMl: input.amountMl,
      localDate: input.localDate,
      timezone: input.timezone ?? 'UTC',
      loggedAt: input.loggedAt ?? nowIso,
      source: input.source ?? 'quick_add',
      createdAt: nowIso,
    };
    await insertPayload('hydration_logs', log.id, log, { localDate: log.localDate });
    await this.enqueueSync({ entity: 'hydration_log', operation: 'create', payload: log });
    return log;
  }

  async deleteHydration(id: string): Promise<void> {
    await dbRun('DELETE FROM hydration_logs WHERE id = ? AND scope = ?', [id, getActiveAccountScope()]);
    await this.enqueueSync({ entity: 'hydration_log', operation: 'delete', payload: { id } });
  }

  async getWeights(): Promise<WeightLog[]> {
    const rows = await dbGetAll<{ payload: string }>(
      'SELECT payload FROM weight_logs WHERE scope = ? ORDER BY local_date ASC',
      [getActiveAccountScope()],
    );
    return parseRows<WeightLog>(rows).sort((a, b) => a.localDate.localeCompare(b.localDate));
  }

  async addWeight(input: AddWeightInput): Promise<WeightLog> {
    const nowIso = this.nowIso();
    const existing = await dbGetFirst<{ payload: string }>(
      'SELECT payload FROM weight_logs WHERE scope = ? AND local_date = ?',
      [getActiveAccountScope(), input.localDate],
    );
    let previous: WeightLog | null = null;
    if (existing) {
      try {
        previous = JSON.parse(existing.payload) as WeightLog;
      } catch {
        previous = null;
      }
    }
    const log: WeightLog = {
      id: previous?.id ?? uuid(),
      userId: activeUserId(),
      weightKg: input.weightKg,
      localDate: input.localDate,
      timezone: input.timezone ?? 'UTC',
      loggedAt: input.loggedAt ?? nowIso,
      note: input.note,
      createdAt: previous?.createdAt ?? nowIso,
    };
    await dbRun(
      'INSERT INTO weight_logs (id, scope, local_date, payload) VALUES (?, ?, ?, ?) ON CONFLICT(scope, local_date) DO UPDATE SET payload = excluded.payload',
      [log.id, getActiveAccountScope(), log.localDate, JSON.stringify(log)],
    );
    await this.enqueueSync({ entity: 'weight_log', operation: 'create', payload: log });
    return log;
  }

  async getActivityLogs(): Promise<ActivityLog[]> {
    const rows = await dbGetAll<{ payload: string }>(
      'SELECT payload FROM activity_logs WHERE scope = ? ORDER BY local_date ASC',
      [getActiveAccountScope()],
    );
    return parseRows<ActivityLog>(rows);
  }

  async getSleepLogs(): Promise<SleepLog[]> {
    const rows = await dbGetAll<{ payload: string }>(
      'SELECT payload FROM sleep_logs WHERE scope = ? ORDER BY local_date ASC',
      [getActiveAccountScope()],
    );
    return parseRows<SleepLog>(rows);
  }

  async getWorkoutSessions(): Promise<WorkoutSession[]> {
    const rows = await dbGetAll<{ payload: string }>(
      'SELECT payload FROM workout_sessions WHERE scope = ?',
      [getActiveAccountScope()],
    );
    return parseRows<WorkoutSession>(rows).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  }

  async saveWorkoutSession(session: WorkoutSession): Promise<void> {
    await insertPayload('workout_sessions', session.id, session, { localDate: session.localDate });
    await this.enqueueSync({ entity: 'workout_session', operation: 'update', payload: session });
  }

  async getPersonalRecords(): Promise<PersonalRecord[]> {
    const sessions = await this.getWorkoutSessions();
    const userId = activeUserId();
    const bestWeight = new Map<string, PersonalRecord>();
    const bestReps = new Map<string, PersonalRecord>();
    for (const session of sessions) {
      if (session.status !== 'completed') continue;
      for (const set of session.sets) {
        if (!set.completed) continue;
        if (set.weightKg > 0) {
          const current = bestWeight.get(set.exerciseId);
          if (!current || set.weightKg > current.value) {
            bestWeight.set(set.exerciseId, {
              id: `pr_weight_${set.exerciseId}`,
              userId,
              exerciseId: set.exerciseId,
              exerciseName: set.exerciseName,
              recordType: 'max_weight',
              value: set.weightKg,
              unit: 'kg',
              achievedAt: set.completedAt ?? session.completedAt ?? session.updatedAt,
              sessionId: session.id,
            });
          }
        }
        if (set.reps > 0) {
          const current = bestReps.get(set.exerciseId);
          if (!current || set.reps > current.value) {
            bestReps.set(set.exerciseId, {
              id: `pr_reps_${set.exerciseId}`,
              userId,
              exerciseId: set.exerciseId,
              exerciseName: set.exerciseName,
              recordType: 'max_reps',
              value: set.reps,
              unit: 'reps',
              achievedAt: set.completedAt ?? session.completedAt ?? session.updatedAt,
              sessionId: session.id,
            });
          }
        }
      }
    }
    return [...bestWeight.values(), ...bestReps.values()].sort((a, b) =>
      b.achievedAt.localeCompare(a.achievedAt),
    );
  }

  async getFoods(): Promise<Food[]> {
    const rows = await dbGetAll<{ payload: string }>(
      'SELECT payload FROM custom_foods WHERE scope = ?',
      [getActiveAccountScope()],
    );
    const custom = parseRows<Food>(rows);
    return [...custom, ...FOOD_CATALOG];
  }

  async getFoodById(id: string): Promise<Food | null> {
    const row = await dbGetFirst<{ payload: string }>(
      'SELECT payload FROM custom_foods WHERE id = ? AND scope = ?',
      [id, getActiveAccountScope()],
    );
    if (row) {
      try {
        return JSON.parse(row.payload) as Food;
      } catch {
        return null;
      }
    }
    return FOOD_CATALOG.find((food) => food.id === id) ?? null;
  }

  async addCustomFood(input: AddCustomFoodInput): Promise<Food> {
    const id = `custom_${uuid()}`;
    const factor = 100 / input.servingGrams;
    const food: Food = {
      id,
      name: input.name,
      category: input.category ?? 'Custom',
      cuisine: input.cuisine ?? 'Custom',
      halalStatus: 'halal',
      verificationStatus: 'estimated',
      servingLabel: input.servingLabel,
      servingGrams: input.servingGrams,
      per100g: {
        calories: roundTo(input.calories * factor, 4),
        proteinG: roundTo(input.proteinG * factor, 4),
        carbsG: roundTo(input.carbsG * factor, 4),
        fatG: roundTo(input.fatG * factor, 4),
        ...(input.fiberG != null ? { fiberG: roundTo(input.fiberG * factor, 4) } : {}),
      },
      servings: [{ id: `${id}_srv_1`, label: input.servingLabel, grams: input.servingGrams, isDefault: true }],
      tags: ['custom'],
      isCustom: true,
    };
    await insertPayload('custom_foods', id, food);
    return food;
  }

  async getFavorites(): Promise<string[]> {
    const rows = await dbGetAll<{ food_id: string }>(
      'SELECT food_id FROM favorites WHERE scope = ? ORDER BY created_at DESC',
      [getActiveAccountScope()],
    );
    return rows.map((row) => row.food_id);
  }

  async toggleFavorite(foodId: string): Promise<string[]> {
    const scope = getActiveAccountScope();
    const existing = await dbGetFirst<{ food_id: string }>(
      'SELECT food_id FROM favorites WHERE scope = ? AND food_id = ?',
      [scope, foodId],
    );
    if (existing) {
      await dbRun('DELETE FROM favorites WHERE scope = ? AND food_id = ?', [scope, foodId]);
    } else {
      await dbRun('INSERT OR REPLACE INTO favorites (scope, food_id, created_at) VALUES (?, ?, ?)', [
        scope,
        foodId,
        this.nowIso(),
      ]);
    }
    return this.getFavorites();
  }

  async getSavedWorkouts(): Promise<Workout[]> {
    const rows = await dbGetAll<{ payload: string }>(
      'SELECT payload FROM saved_workouts WHERE scope = ?',
      [getActiveAccountScope()],
    );
    return parseRows<Workout>(rows);
  }

  async saveWorkout(workout: Workout): Promise<void> {
    await insertPayload('saved_workouts', workout.id, workout);
  }

  async unsaveWorkout(workoutId: string): Promise<void> {
    await dbRun('DELETE FROM saved_workouts WHERE id = ? AND scope = ?', [workoutId, getActiveAccountScope()]);
  }

  async getNotifications(): Promise<NotificationItem[]> {
    const rows = await dbGetAll<{ payload: string }>(
      'SELECT payload FROM notifications WHERE scope = ? ORDER BY created_at DESC',
      [getActiveAccountScope()],
    );
    return parseRows<NotificationItem>(rows).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async markNotificationsRead(ids?: string[]): Promise<number> {
    const all = await this.getNotifications();
    const nowIso = this.nowIso();
    let updated = 0;
    for (const item of all) {
      if (item.readAt) continue;
      if (ids && !ids.includes(item.id)) continue;
      const next: NotificationItem = { ...item, readAt: nowIso };
      await insertPayload('notifications', next.id, next, { createdAt: next.createdAt });
      updated += 1;
    }
    return updated;
  }

  async getCoachConversation(): Promise<AiConversation> {
    const nowIso = this.nowIso();
    const raw = await scopedKvGet('coach_conversation');
    if (raw) {
      try {
        return JSON.parse(raw) as AiConversation;
      } catch {
        // fall through to default
      }
    }
    if (getActiveAccountScope() === DEMO_SCOPE) return buildDemoDataset(this.now()).coachConversation;
    return {
      id: 'local_conversation',
      userId: activeUserId(),
      title: 'Coach',
      personalityId: 'maryam',
      messages: [],
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  }

  async saveCoachConversation(conversation: AiConversation): Promise<void> {
    await scopedKvSet('coach_conversation', JSON.stringify(conversation));
  }

  async getFastingLogs(): Promise<FastingLog[]> {
    const rows = await dbGetAll<{ payload: string }>(
      'SELECT payload FROM fasting_logs WHERE scope = ?',
      [getActiveAccountScope()],
    );
    return parseRows<FastingLog>(rows).sort((a, b) => b.localDate.localeCompare(a.localDate));
  }

  async saveFastingLog(log: FastingLog): Promise<void> {
    const existingLogs = await this.getFastingLogs();
    const existing = existingLogs.find(
      (item) => item.localDate === log.localDate && item.fastingType === log.fastingType,
    );
    const record: FastingLog = { ...log, id: existing?.id ?? log.id };
    await insertPayload('fasting_logs', record.id, record, { localDate: record.localDate });
  }

  async getAchievementProgress(): Promise<AchievementSeed[]> {
    const raw = await scopedKvGet('achievements');
    if (raw) {
      try {
        return JSON.parse(raw) as AchievementSeed[];
      } catch {
        return [];
      }
    }
    return getActiveAccountScope() === DEMO_SCOPE ? buildDemoDataset(this.now()).achievements : [];
  }

  async getChallengeProgress(): Promise<Record<string, number>> {
    const raw = await scopedKvGet('challenge_progress');
    if (raw) {
      try {
        return JSON.parse(raw) as Record<string, number>;
      } catch {
        return {};
      }
    }
    return getActiveAccountScope() === DEMO_SCOPE ? buildDemoDataset(this.now()).challengeProgress : {};
  }

  async markChallengeComplete(challengeId: string): Promise<Record<string, number>> {
    const current = await this.getChallengeProgress();
    const next = { ...current, [challengeId]: Math.max(1, (current[challengeId] ?? 0) + 1) };
    await scopedKvSet('challenge_progress', JSON.stringify(next));
    return next;
  }

  async getSyncQueue(): Promise<SyncOperation[]> {
    const rows = await dbGetAll<{ payload: string }>(
      'SELECT payload FROM sync_queue WHERE scope = ? ORDER BY created_at ASC',
      [getActiveAccountScope()],
    );
    return parseRows<SyncOperation>(rows).filter((operation) => !operation.accountScope || operation.accountScope === getActiveAccountScope());
  }

  async enqueueSync(input: SyncOperationInput): Promise<SyncOperation> {
    const nowIso = this.nowIso();
    const scope = getActiveAccountScope();
    const operation: SyncOperation = {
      id: uuid(),
      accountScope: scope,
      entity: input.entity,
      operation: input.operation,
      payload: input.payload,
      createdAt: nowIso,
      updatedAt: nowIso,
      retryCount: 0,
      status: 'pending',
      conflictStrategy: 'last_write_wins',
      idempotencyKey: `${scope}:${uuid()}`,
    };
    await dbRun(
      'INSERT OR REPLACE INTO sync_queue (id, scope, status, created_at, payload) VALUES (?, ?, ?, ?, ?)',
      [operation.id, scope, operation.status, operation.createdAt, JSON.stringify(operation)],
    );
    return operation;
  }

  async markSyncResult(id: string, status: SyncOperation['status'], error?: string): Promise<void> {
    const scope = getActiveAccountScope();
    const row = await dbGetFirst<{ payload: string }>(
      'SELECT payload FROM sync_queue WHERE id = ? AND scope = ?',
      [id, scope],
    );
    if (!row) return;
    let operation: SyncOperation;
    try {
      operation = JSON.parse(row.payload) as SyncOperation;
    } catch {
      return;
    }
    const nowIso = this.nowIso();
    const next: SyncOperation = {
      ...operation,
      status,
      error,
      lastAttemptAt: nowIso,
      updatedAt: nowIso,
      retryCount: status === 'pending' || status === 'failed' ? operation.retryCount + 1 : operation.retryCount,
    };
    await dbRun('UPDATE sync_queue SET status = ?, payload = ? WHERE id = ? AND scope = ?', [
      status,
      JSON.stringify(next),
      id,
      scope,
    ]);
  }

  async getScopeSummary(scope: string): Promise<{
    meals: number;
    hydration: number;
    weights: number;
    fastingLogs: number;
    workoutSessions: number;
    total: number;
  }> {
    const tables = ['meals', 'hydration_logs', 'weight_logs', 'fasting_logs', 'workout_sessions'] as const;
    const counts = await Promise.all(
      tables.map(async (table) => {
        const row = await dbGetFirst<{ count: number }>(
          `SELECT COUNT(*) as count FROM ${table} WHERE scope = ?`,
          [scope],
        );
        return row?.count ?? 0;
      }),
    );
    const [meals, hydration, weights, fastingLogs, workoutSessions] = counts as [
      number,
      number,
      number,
      number,
      number,
    ];
    return {
      meals,
      hydration,
      weights,
      fastingLogs,
      workoutSessions,
      total: meals + hydration + weights + fastingLogs + workoutSessions,
    };
  }

  async getScopeRecords(scope: string): Promise<{
    meals: MealLog[];
    hydration: HydrationLog[];
    weights: WeightLog[];
    fastingLogs: FastingLog[];
    workoutSessions: WorkoutSession[];
  }> {
    const [mealRows, hydrationRows, weightRows, fastingRows, sessionRows] = await Promise.all([
      dbGetAll<{ payload: string }>('SELECT payload FROM meals WHERE scope = ?', [scope]),
      dbGetAll<{ payload: string }>('SELECT payload FROM hydration_logs WHERE scope = ?', [scope]),
      dbGetAll<{ payload: string }>('SELECT payload FROM weight_logs WHERE scope = ?', [scope]),
      dbGetAll<{ payload: string }>('SELECT payload FROM fasting_logs WHERE scope = ?', [scope]),
      dbGetAll<{ payload: string }>('SELECT payload FROM workout_sessions WHERE scope = ?', [scope]),
    ]);
    return {
      meals: parseRows<MealLog>(mealRows).sort((a, b) => a.loggedAt.localeCompare(b.loggedAt)),
      hydration: parseRows<HydrationLog>(hydrationRows).sort((a, b) => a.loggedAt.localeCompare(b.loggedAt)),
      weights: parseRows<WeightLog>(weightRows).sort((a, b) => a.localDate.localeCompare(b.localDate)),
      fastingLogs: parseRows<FastingLog>(fastingRows),
      workoutSessions: parseRows<WorkoutSession>(sessionRows),
    };
  }

  /**
   * Copies eligible guest records into an account scope using INSERT OR IGNORE
   * so existing account records are never overwritten. Call only after server
   * migration confirmation, then delete the redundant guest scope.
   */
  async transferScope(fromScope: string, toScope: string): Promise<{ transferred: number; skipped: number }> {
    await getLocalDb();
    let transferred = 0;
    let skipped = 0;
    const simpleDateTables = ['meals', 'hydration_logs', 'weight_logs', 'activity_logs', 'sleep_logs', 'workout_sessions', 'fasting_logs'];
    for (const table of simpleDateTables) {
      const sourceRows = await dbGetAll<{ id: string; local_date: string; payload: string }>(
        `SELECT id, local_date, payload FROM ${table} WHERE scope = ?`,
        [fromScope],
      );
      for (const row of sourceRows) {
        const targetExisting = await dbGetFirst<{ id: string }>(
          `SELECT id FROM ${table} WHERE id = ? AND scope = ?`,
          [row.id, toScope],
        );
        if (targetExisting) {
          skipped += 1;
          continue;
        }
        if (table === 'weight_logs') {
          const dateConflict = await dbGetFirst<{ id: string }>(
            'SELECT id FROM weight_logs WHERE scope = ? AND local_date = ?',
            [toScope, row.local_date],
          );
          if (dateConflict) {
            skipped += 1;
            continue;
          }
        }
        await dbRun(`INSERT OR IGNORE INTO ${table} (id, scope, local_date, payload) VALUES (?, ?, ?, ?)`, [
          row.id,
          toScope,
          row.local_date,
          row.payload,
        ]);
        transferred += 1;
      }
    }
    for (const table of ['custom_foods', 'saved_workouts']) {
      const rows = await dbGetAll<{ id: string; payload: string }>(
        `SELECT id, payload FROM ${table} WHERE scope = ?`,
        [fromScope],
      );
      for (const row of rows) {
        const inserted = await dbRun(
          `INSERT OR IGNORE INTO ${table} (id, scope, payload) VALUES (?, ?, ?)`,
          [row.id, toScope, row.payload],
        );
        void inserted;
        transferred += 1;
      }
    }
    const favoriteRows = await dbGetAll<{ food_id: string; created_at: string }>(
      'SELECT food_id, created_at FROM favorites WHERE scope = ?',
      [fromScope],
    );
    for (const row of favoriteRows) {
      await dbRun('INSERT OR IGNORE INTO favorites (scope, food_id, created_at) VALUES (?, ?, ?)', [
        toScope,
        row.food_id,
        row.created_at,
      ]);
    }
    // Preserve original timestamps and remove redundant guest records only after copy.
    await this.deleteScope(fromScope);
    return { transferred, skipped };
  }

  async exportData(): Promise<Record<string, unknown>> {
    const [meals, hydration, weights, activity, sleep, sessions, fasting, records, notifications, queue] =
      await Promise.all([
        this.getMealsInRange('0000-01-01', '9999-12-31'),
        this.getHydrationInRange('0000-01-01', '9999-12-31'),
        this.getWeights(),
        this.getActivityLogs(),
        this.getSleepLogs(),
        this.getWorkoutSessions(),
        this.getFastingLogs(),
        this.getPersonalRecords(),
        this.getNotifications(),
        this.getSyncQueue(),
      ]);
    return {
      exportedAt: this.nowIso(),
      format: 'sunnahfit.local.export.v1',
      scope: getActiveAccountScope(),
      meals,
      hydration,
      weights,
      activity,
      sleep,
      workoutSessions: sessions,
      fastingLogs: fasting,
      personalRecords: records,
      notifications,
      pendingSyncOperations: queue,
    };
  }
}

/** Development fixture source: same repository contract, freshly seeded on each init. */
export class FixtureRepository extends LocalRepository {
  override readonly source = 'fixture' as const;
}
