import { describe, expect, it } from 'vitest';
import {
  applyOnboardingCompletion,
  createDefaultPersistedState,
  deserializePersistedState,
  normalizeDashboardLayout,
  sanitizePersistedState,
  serializePersistedState,
} from '../src/services/persistence';
import { createSerialQueue } from '../src/utils/serialQueue';
import {
  canUseDemoTools,
  isDevToolsAvailable,
  isPremiumTier,
  resolveUiTier,
} from '../src/services/devTools';

describe('local persistence', () => {
  it('creates defaults with system theme, metric units and demo targets', () => {
    const state = createDefaultPersistedState('2026-12-18T00:00:00.000Z');
    expect(state.preferences.theme).toBe('system');
    expect(state.preferences.units).toBe('metric');
    expect(state.goals.dailyCalorieTarget).toBe(2200);
    expect(state.goals.isDemoTargets).toBe(true);
    expect(state.onboarding.completed).toBe(false);
    expect(state.preferences.dashboardLayout).toHaveLength(8);
    expect(state.devFlags.simulateOffline).toBe(false);
  });

  it('persists and restores theme and unit preferences across restarts', () => {
    const initial = createDefaultPersistedState('2026-12-18T00:00:00.000Z');
    const changed = {
      ...initial,
      preferences: {
        ...initial.preferences,
        theme: 'dark' as const,
        units: 'imperial' as const,
        ramadanModeEnabled: true,
      },
    };
    const serialized = serializePersistedState(changed);
    const restored = deserializePersistedState(serialized);
    expect(restored.preferences.theme).toBe('dark');
    expect(restored.preferences.units).toBe('imperial');
    expect(restored.preferences.ramadanModeEnabled).toBe(true);
  });

  it('restores onboarding progress and answers across restarts', () => {
    const initial = createDefaultPersistedState();
    const inProgress = {
      ...initial,
      onboarding: {
        currentStep: 12,
        completed: false,
        data: { name: 'Thufail', age: 29, goal: 'lose_fat' as const, equipment: ['none', 'mat'] as Array<'none' | 'mat'> },
        updatedAt: '2026-12-18T01:00:00.000Z',
      },
    };
    const restored = deserializePersistedState(serializePersistedState(inProgress));
    expect(restored.onboarding.currentStep).toBe(12);
    expect(restored.onboarding.data.name).toBe('Thufail');
    expect(restored.onboarding.data.goal).toBe('lose_fat');
    expect(restored.onboarding.data.equipment).toEqual(['none', 'mat']);
  });

  it('sanitizes corrupted or invalid persisted values without losing valid fields', () => {
    const sanitized = sanitizePersistedState({
      preferences: { theme: 'neon', units: 'stones', language: 'xx', ramadanModeEnabled: true },
      onboarding: { currentStep: 999, completed: 'yes', data: 'broken' },
      simulatedMembership: 'ultra',
    });
    expect(sanitized.preferences.theme).toBe('system');
    expect(sanitized.preferences.units).toBe('metric');
    expect(sanitized.preferences.language).toBe('en');
    expect(sanitized.preferences.ramadanModeEnabled).toBe(true);
    expect(sanitized.onboarding.currentStep).toBe(1);
    expect(sanitized.onboarding.completed).toBe(false);
    expect(sanitized.onboarding.data).toEqual({});
    expect(sanitized.simulatedMembership).toBe('free');
    expect(deserializePersistedState('not json').preferences.theme).toBe('system');
    expect(deserializePersistedState(null).onboarding.currentStep).toBe(1);
  });

  it('normalizes dashboard layout: deduplicates, preserves order and appends missing cards', () => {
    const layout = normalizeDashboardLayout([
      { id: 'weekly', visible: true },
      { id: 'nutrition', visible: false },
      { id: 'weekly', visible: false },
      { id: 'not-a-card', visible: true },
    ]);
    expect(layout[0]).toEqual({ id: 'weekly', visible: true });
    expect(layout[1]).toEqual({ id: 'nutrition', visible: false });
    expect(layout).toHaveLength(8);
    expect(layout.filter((card) => card.id === 'weekly')).toHaveLength(1);
    expect(layout.some((card) => card.id === 'quickActions')).toBe(true);
    expect(normalizeDashboardLayout(null)).toHaveLength(8);
  });

  it('applies onboarding completion to goals, profile and units', () => {
    const initial = createDefaultPersistedState('2026-12-18T00:00:00.000Z');
    const withAnswers = {
      ...initial,
      onboarding: {
        currentStep: 25,
        completed: false,
        data: {
          name: 'Aisha',
          age: 31,
          gender: 'female' as const,
          heightCm: 165,
          goal: 'build_muscle' as const,
          targetWeightKg: 62,
          weeklyWorkoutFrequency: 5,
          units: 'imperial' as const,
        },
        updatedAt: '2026-12-18T01:00:00.000Z',
      },
    };
    const completed = applyOnboardingCompletion(withAnswers, '2026-12-18T02:00:00.000Z');
    expect(completed.onboarding.completed).toBe(true);
    expect(completed.onboarding.currentStep).toBe(25);
    expect(completed.onboarding.completedAt).toBe('2026-12-18T02:00:00.000Z');
    expect(completed.profile.displayName).toBe('Aisha');
    expect(completed.profile.age).toBe(31);
    expect(completed.goals.objective).toBe('build_muscle');
    expect(completed.goals.targetWeightKg).toBe(62);
    expect(completed.goals.weeklyWorkoutTarget).toBe(5);
    expect(completed.preferences.units).toBe('imperial');
    expect(completed.goals.isDemoTargets).toBe(true);
  });

  it('serializes async persistence writes so an earlier write cannot overwrite a later one', async () => {
    const enqueue = createSerialQueue();
    const order: string[] = [];
    const delay = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

    const first = enqueue(async () => {
      await delay(25);
      order.push('first');
      return 'first';
    });
    const second = enqueue(async () => {
      order.push('second');
      return 'second';
    });

    expect(await Promise.all([first, second])).toEqual(['first', 'second']);
    expect(order).toEqual(['first', 'second']);

    const failing = enqueue(async () => {
      throw new Error('disk full');
    });
    const afterFailure = enqueue(async () => {
      order.push('after-failure');
      return 'recovered';
    });

    await expect(failing).rejects.toThrow('disk full');
    expect(await afterFailure).toBe('recovered');
    expect(order).toEqual(['first', 'second', 'after-failure']);
  });
});

describe('development and production isolation', () => {
  it('only exposes dev tools in dev builds when the flag is not false', () => {
    expect(isDevToolsAvailable(true, undefined)).toBe(true);
    expect(isDevToolsAvailable(true, 'true')).toBe(true);
    expect(isDevToolsAvailable(true, 'false')).toBe(false);
    expect(isDevToolsAvailable(false, 'true')).toBe(false);
    expect(isDevToolsAvailable(false, undefined)).toBe(false);
  });

  it('never applies a locally simulated tier outside dev tools', () => {
    expect(resolveUiTier('free', 'annual', true)).toBe('annual');
    expect(resolveUiTier('free', 'annual', false)).toBe('free');
    expect(resolveUiTier('monthly', 'free', true)).toBe('free');
    expect(isPremiumTier('free')).toBe(false);
    expect(isPremiumTier('ramadan_pass')).toBe(true);
  });

  it('never allows demo auth tools in production', () => {
    expect(canUseDemoTools('local', true)).toBe(true);
    expect(canUseDemoTools('production', true)).toBe(false);
    expect(canUseDemoTools('production', false)).toBe(false);
  });
});
