import { ApiClientError } from '@sunnahfit/api-client';
import type { OnboardingProgress, SyncOperation, UserProfile } from '@sunnahfit/shared';
import { repository } from '@/repositories';
import { useAppStore } from '@/stores/useAppStore';
import { apiClient } from './api';
import { flushSyncQueue, operationsForScope, retryDelayMs, type SyncTransport } from './syncQueue';
import { getActiveAccountScope } from '@/database/localDb';
import { finalizeGuestMigrationAfterQueue } from './guestConversion';

export type PreferenceSection =
  | 'global'
  | 'fitness'
  | 'nutrition'
  | 'prayer'
  | 'fasting'
  | 'ramadan'
  | 'routine'
  | 'notifications'
  | 'constraints';

export interface PreferenceSyncPayload {
  section: PreferenceSection;
  data: Record<string, unknown>;
}

function isNetworkError(error: unknown): boolean {
  return (
    error instanceof ApiClientError &&
    (error.code === 'NETWORK_ERROR' || error.code === 'REQUEST_TIMEOUT')
  );
}

function canRemoteSync(): boolean {
  const auth = useAppStore.getState().auth;
  return auth.mode === 'account' && Boolean(auth.userId) && !auth.isDemo && !auth.isGuest;
}

export async function syncPreferencesSection(
  section: PreferenceSection,
  data: Record<string, unknown>,
): Promise<{ synced: boolean; queued: boolean }> {
  if (!canRemoteSync()) return { synced: false, queued: false };
  try {
    if (section === 'global') {
      await apiClient.preferences.update(data);
    } else {
      await apiClient.preferences[section].update(data as never);
    }
    return { synced: true, queued: false };
  } catch (error) {
    if (isNetworkError(error)) {
      await repository.enqueueSync({
        entity: 'preferences',
        operation: 'update',
        payload: { section, data } satisfies PreferenceSyncPayload,
      });
      return { synced: false, queued: true };
    }
    return { synced: false, queued: false };
  }
}

export async function syncProfileUpdate(patch: Partial<UserProfile>): Promise<{ synced: boolean; queued: boolean }> {
  if (!canRemoteSync()) return { synced: false, queued: false };
  const payload: Record<string, unknown> = {};
  for (const key of ['displayName', 'preferredName', 'countryCode', 'avatarColor', 'gender', 'age', 'heightCm', 'timezone', 'locale', 'hijriOffsetDays'] as const) {
    if (patch[key] !== undefined) payload[key] = patch[key];
  }
  if (Object.keys(payload).length === 0) return { synced: true, queued: false };
  try {
    await apiClient.profile.update(payload);
    return { synced: true, queued: false };
  } catch (error) {
    if (isNetworkError(error)) {
      await repository.enqueueSync({ entity: 'profile', operation: 'update', payload });
      return { synced: false, queued: true };
    }
    return { synced: false, queued: false };
  }
}

export interface OnboardingSyncInput {
  progress: OnboardingProgress;
  stepId?: string;
  stepData?: Record<string, unknown>;
  skipped?: boolean;
}

export async function syncOnboardingProgress(input: OnboardingSyncInput): Promise<{ synced: boolean; queued: boolean }> {
  if (!canRemoteSync()) return { synced: false, queued: false };
  const payload: Record<string, unknown> = {
    data: input.progress.data,
    currentStep: input.progress.currentStep,
    currentStepId: input.progress.currentStepId,
    completed: input.progress.completed,
    flowVersion: input.progress.flowVersion ?? 3,
  };
  if (input.stepId) {
    payload.stepId = input.stepId;
    payload.stepData = input.stepData ?? {};
    payload.skipped = input.skipped === true;
  }
  try {
    await apiClient.onboarding.patch(payload);
    return { synced: true, queued: false };
  } catch (error) {
    if (isNetworkError(error)) {
      await repository.enqueueSync({ entity: 'onboarding', operation: 'update', payload });
      return { synced: false, queued: true };
    }
    return { synced: false, queued: false };
  }
}

export async function syncOnboardingComplete(payload: {
  progress: OnboardingProgress;
  data?: Record<string, unknown>;
  currentStepId?: string;
  currentStep?: number;
}): Promise<{ synced: boolean; queued: boolean }> {
  if (!canRemoteSync()) return { synced: false, queued: false };
  const body = {
    data: payload.data ?? payload.progress.data,
    currentStep: payload.currentStep ?? payload.progress.currentStep,
    currentStepId: payload.currentStepId ?? payload.progress.currentStepId ?? 'summary',
  };
  try {
    await apiClient.onboarding.complete(body);
    return { synced: true, queued: false };
  } catch (error) {
    if (isNetworkError(error)) {
      await repository.enqueueSync({
        entity: 'onboarding',
        operation: 'update',
        payload: { __complete: true, ...body },
      });
      return { synced: false, queued: true };
    }
    return { synced: false, queued: false };
  }
}

function createTransport(): SyncTransport {
  return {
    async send(operation: SyncOperation) {
      if (operation.accountScope && operation.accountScope !== getActiveAccountScope()) {
        throw new Error('Cross-account sync operation blocked.');
      }
      switch (operation.entity) {
        case 'profile':
          await apiClient.profile.update(operation.payload as Record<string, unknown>);
          return;
        case 'preferences': {
          const payload = operation.payload as PreferenceSyncPayload;
          if (payload.section && payload.section !== 'global') {
            await apiClient.preferences[payload.section].update(payload.data as never);
          } else {
            await apiClient.preferences.update((payload.data ?? operation.payload) as Record<string, unknown> as never);
          }
          return;
        }
        case 'onboarding': {
          const payload = operation.payload as Record<string, unknown>;
          if (payload.__complete === true) {
            const { __complete: _complete, ...body } = payload;
            await apiClient.onboarding.complete(body);
          } else {
            await apiClient.onboarding.patch(payload);
          }
          return;
        }
        case 'meal_log': {
          if (operation.operation === 'delete') return;
          const meal = operation.payload as {
            localDate: string;
            timezone?: string;
            mealType: string;
            source?: string;
            loggedAt?: string;
            items?: Array<Record<string, unknown>>;
          };
          if (operation.operation === 'create' && meal.items?.length) {
            await apiClient.meals.create({
              localDate: meal.localDate,
              timezone: meal.timezone,
              mealType: meal.mealType,
              source: meal.source,
              loggedAt: meal.loggedAt,
              items: meal.items.map((item) => {
                const { id: _id, mealLogId: _mealLogId, ...rest } = item;
                return rest;
              }),
            });
          }
          return;
        }
        case 'hydration_log': {
          if (operation.operation === 'delete') return;
          const log = operation.payload as { amountMl: number; localDate: string; timezone?: string; source?: string };
          if (operation.operation === 'create') {
            await apiClient.hydration.create({
              amountMl: log.amountMl,
              localDate: log.localDate,
              timezone: log.timezone,
              source: log.source,
            });
          }
          return;
        }
        case 'weight_log': {
          if (operation.operation === 'delete') return;
          const log = operation.payload as { weightKg: number; localDate: string; timezone?: string; note?: string };
          await apiClient.weight.create({
            weightKg: log.weightKg,
            localDate: log.localDate,
            timezone: log.timezone,
            note: log.note,
          });
          return;
        }
        case 'guest_migration': {
          const payload = operation.payload as { guestId?: string; payload?: Record<string, unknown> };
          const body = (payload.payload ?? operation.payload) as Record<string, unknown>;
          await apiClient.sync.guestMigration(body);
          if (payload.guestId) await finalizeGuestMigrationAfterQueue(payload.guestId);
          return;
        }
        case 'workout_session':
          // Workout sessions created while offline remain local until the dedicated sync phase.
          return;
        default:
          return;
      }
    },
  };
}

export async function flushAccountSyncQueue(options: { offline?: boolean } = {}) {
  if (!canRemoteSync() || options.offline) {
    return { attempted: 0, synced: 0, failed: 0, skipped: true };
  }
  const activeScope = getActiveAccountScope();
  const guardedStore = {
    async getSyncQueue(): Promise<SyncOperation[]> {
      return operationsForScope(await repository.getSyncQueue(), activeScope).filter((operation) => {
        // Respect exponential backoff between retries.
        if (operation.status === 'pending' && operation.lastAttemptAt && operation.retryCount > 0) {
          const elapsed = Date.now() - new Date(operation.lastAttemptAt).getTime();
          return elapsed >= retryDelayMs(operation.retryCount - 1);
        }
        return true;
      });
    },
    async markSyncResult(id: string, status: SyncOperation['status'], error?: string) {
      await repository.markSyncResult(id, status, error);
    },
  };
  return flushSyncQueue(guardedStore, createTransport(), { offline: options.offline });
}

export async function getPendingSyncCount(): Promise<number> {
  const queue = await repository.getSyncQueue();
  return queue.filter((operation) => operation.status === 'pending' || operation.status === 'failed').length;
}
