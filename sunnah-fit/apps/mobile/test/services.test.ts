import { describe, expect, it } from 'vitest';
import type { SyncOperation } from '@sunnahfit/shared';
import {
  createSyncOperation,
  flushSyncQueue,
  pendingOperations,
  resolveConflict,
  retryDelayMs,
  shouldRetry,
  type SyncQueueStore,
  type SyncTransport,
} from '../src/services/syncQueue';
import {
  annualSavingsPercent,
  createPreviewSubscriptionService,
} from '../src/services/subscriptionService';
import {
  buildScannerMealInput,
  buildScannerSampleResult,
  confidenceLabel,
  sampleMissingFoodItem,
} from '../src/services/scannerService';
import { buildDemoDataset } from '../src/mocks/fixtures';
import { computeDashboard } from '../src/features/dashboard/dashboardService';
import { createDefaultGoals, createDefaultPreferences, createDefaultProfile } from '../src/services/persistence';
import { generateLocalCoachReply } from '../src/services/coachService';

describe('sync queue', () => {
  it('creates uniquely identified pending operations with last-write-wins conflict strategy', () => {
    const a = createSyncOperation({ entity: 'meal_log', operation: 'create', payload: { id: 'm1' } }, new Date('2026-12-18T00:00:00.000Z'));
    const b = createSyncOperation({ entity: 'meal_log', operation: 'create', payload: { id: 'm2' } });
    expect(a.id).not.toBe(b.id);
    expect(a.status).toBe('pending');
    expect(a.retryCount).toBe(0);
    expect(a.conflictStrategy).toBe('last_write_wins');
    expect(a.createdAt).toBe('2026-12-18T00:00:00.000Z');
  });

  it('uses exponential backoff capped at 15 minutes', () => {
    expect(retryDelayMs(0)).toBe(1000);
    expect(retryDelayMs(1)).toBe(2000);
    expect(retryDelayMs(4)).toBe(16000);
    expect(retryDelayMs(20)).toBe(15 * 60_000);
  });

  it('deduplicates pending operations by id and stops retrying after max attempts', () => {
    const op = createSyncOperation({ entity: 'hydration_log', operation: 'create', payload: {} });
    expect(pendingOperations([op, op])).toHaveLength(1);
    expect(pendingOperations([{ ...op, status: 'synced' }])).toHaveLength(0);
    expect(shouldRetry(op, 5)).toBe(true);
    expect(shouldRetry({ ...op, retryCount: 5 }, 5)).toBe(false);
    expect(shouldRetry({ ...op, status: 'synced' }, 5)).toBe(false);
  });

  it('resolves conflicts by strategy and updatedAt timestamp', () => {
    const local = { id: '1', updatedAt: '2026-12-18T10:00:00.000Z', value: 'local' };
    const remote = { id: '1', updatedAt: '2026-12-18T09:00:00.000Z', value: 'remote' };
    expect(resolveConflict(local, remote).value).toBe('local');
    expect(resolveConflict(remote, local).value).toBe('local');
    expect(resolveConflict(local, remote, 'server_wins').value).toBe('remote');
    expect(resolveConflict(remote, local, 'client_wins').value).toBe('remote');
  });

  it('flushes pending operations idempotently and handles failures and offline mode', async () => {
    const ops: SyncOperation[] = [
      createSyncOperation({ entity: 'meal_log', operation: 'create', payload: { id: 'm1' } }),
      createSyncOperation({ entity: 'weight_log', operation: 'create', payload: { id: 'w1' } }),
    ];
    const store: SyncQueueStore = {
      async getSyncQueue() {
        return ops;
      },
      async markSyncResult(id, status, error) {
        const index = ops.findIndex((op) => op.id === id);
        if (index >= 0) ops[index] = { ...ops[index]!, status, error };
      },
    };
    const sent: string[] = [];
    const transport: SyncTransport = {
      async send(operation) {
        if (operation.entity === 'weight_log') throw new Error('offline');
        sent.push(operation.id);
      },
    };
    const offline = await flushSyncQueue(store, transport, { offline: true });
    expect(offline).toEqual({ attempted: 0, synced: 0, failed: 0, skipped: true });
    expect(sent).toHaveLength(0);

    const result = await flushSyncQueue(store, transport);
    expect(result).toEqual({ attempted: 2, synced: 1, failed: 1, skipped: false });
    expect(ops[0]!.status).toBe('synced');
    expect(ops[1]!.status).toBe('pending');
    expect(ops[1]!.error).toBe('offline');

    // A second flush must not resend already-synced operations.
    const second = await flushSyncQueue(store, transport);
    expect(second.attempted).toBe(1);
    expect(sent).toHaveLength(1);
  });
});

describe('subscription preview service', () => {
  it('returns plans and never fakes purchase or restore success', async () => {
    const service = createPreviewSubscriptionService({ devToolsEnabled: true, simulatedTier: 'annual' });
    const plans = await service.getPlans();
    expect(plans.map((plan) => plan.id)).toEqual(['free', 'monthly', 'annual', 'ramadan_pass']);
    const current = await service.getCurrent();
    expect(current.tier).toBe('annual');
    expect(current.isSimulated).toBe(true);
    const purchase = await service.purchase('annual');
    expect(purchase.status).toBe('unavailable');
    if (purchase.status === 'unavailable') expect(purchase.code).toBe('BILLING_NOT_CONFIGURED');
    const restore = await service.restore();
    expect(restore.status).toBe('unavailable');
  });

  it('ignores simulated tier when dev tools are disabled', async () => {
    const service = createPreviewSubscriptionService({ devToolsEnabled: false, simulatedTier: 'annual' });
    expect(await service.getEntitlementTier()).toBe('free');
    expect((await service.getCurrent()).tier).toBe('free');
  });

  it('calculates annual savings from monthly price', () => {
    expect(annualSavingsPercent(799, 3999)).toBe(58);
    expect(annualSavingsPercent(0, 3999)).toBe(0);
  });
});

describe('scanner and coach local services', () => {
  it('builds clearly marked sample scanner results with exact biryani + raita totals', () => {
    const sample = buildScannerSampleResult(1);
    expect(sample.isDemo).toBe(true);
    expect(sample.items).toHaveLength(2);
    expect(sample.totals.calories).toBe(690);
    expect(sample.totals.proteinG).toBe(43);
    expect(sample.note).toContain('Sample analysis');
    expect(confidenceLabel(0.9)).toBe('High (sample)');
    expect(confidenceLabel(0.7)).toBe('Medium (sample)');
    expect(confidenceLabel(0.4)).toBe('Low (sample)');
  });

  it('scales sample portions and builds a confirmable meal input', () => {
    const half = buildScannerSampleResult(0.5);
    expect(half.totals.calories).toBe(345);
    expect(half.items[0]?.grams).toBe(175);
    const meal = buildScannerMealInput(half.items, 'lunch', '2026-12-18');
    expect(meal.mealType).toBe('lunch');
    expect(meal.source).toBe('scanner');
    expect(meal.items).toHaveLength(2);
    expect(meal.items[0]?.verificationStatus).toBe('demonstration');
    expect(sampleMissingFoodItem('food_dates')?.name).toBe('Medjool dates');
    expect(sampleMissingFoodItem('missing')).toBeNull();
  });

  it('generates structured demonstration coach replies for all sample questions', () => {
    const dataset = buildDemoDataset(new Date(2026, 11, 18, 12, 0, 0));
    const goals = createDefaultGoals();
    const preferences = createDefaultPreferences();
    const profile = createDefaultProfile();
    const dashboard = computeDashboard({
      date: '2026-12-18',
      timezone: 'UTC',
      displayName: profile.displayName,
      hijriOffsetDays: 0,
      weekStartsOn: preferences.weekStartsOn,
      ramadanModeEnabled: preferences.ramadanModeEnabled,
      goals,
      meals: dataset.meals,
      hydrationLogs: dataset.hydration,
      weights: dataset.weights,
      activityLogs: dataset.activity,
      sleepLogs: dataset.sleep,
      workoutSessions: dataset.workoutSessions,
      unreadNotifications: 2,
      now: new Date(2026, 11, 18, 12, 0, 0),
      challengeProgress: dataset.challengeProgress,
    });
    const base = {
      dashboard,
      displayName: 'Thufail',
      workoutsCompletedThisWeek: 3,
      weeklyHydrationAverageMl: 2100,
      weeklyNutritionConsistencyPercent: 71,
    };
    expect(generateLocalCoachReply({ ...base, personalityId: 'maryam', message: 'What should I eat for Suhoor?' }).card?.kind).toBe('meal_recommendation');
    expect(generateLocalCoachReply({ ...base, personalityId: 'zayd', message: 'Create a 20-minute home workout' }).card?.kind).toBe('workout_recommendation');
    expect(generateLocalCoachReply({ ...base, personalityId: 'maryam', message: 'Review my nutrition today' }).card?.kind).toBe('nutrition_summary');
    expect(generateLocalCoachReply({ ...base, personalityId: 'amina', message: 'How is my weekly progress?' }).card?.kind).toBe('weekly_report');
    expect(generateLocalCoachReply({ ...base, personalityId: 'rayyan', message: 'Adjust my workout schedule' }).card?.kind).toBe('confirmation_request');
    const nutrition = generateLocalCoachReply({ ...base, personalityId: 'maryam', message: 'Review my nutrition today' }).card;
    if (nutrition?.kind === 'nutrition_summary') {
      expect(nutrition.caloriesConsumed).toBe(1340);
      expect(nutrition.proteinG).toBe(87);
    }
  });
});
