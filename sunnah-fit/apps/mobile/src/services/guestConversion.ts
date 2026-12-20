import { ApiClientError } from '@sunnahfit/api-client';
import type { OnboardingProgress, UserGoals, UserPreferences, UserProfile } from '@sunnahfit/shared';
import { kvGet, kvRemove, kvSet } from '@/database/localDb';
import { repository, guestScope, accountScope } from '@/repositories';
import { useAppStore } from '@/stores/useAppStore';
import { apiClient } from './api';
import { clearGuestId, getStoredGuestId } from './guestIdentity';
import { trackEvent } from './analytics';
import { adoptLocalAvatarUri } from './profilePhotoService';

export interface GuestSnapshot {
  profile: UserProfile;
  preferences: UserPreferences;
  onboarding: OnboardingProgress;
  goals: UserGoals;
}

export interface GuestConversionPreview {
  guestId: string;
  counts: {
    meals: number;
    hydration: number;
    weights: number;
    fastingLogs: number;
    workoutSessions: number;
  };
  total: number;
  transferable: string[];
  note: string;
}

export interface GuestConversionOutcome {
  status: 'converted' | 'already_processed' | 'confirmation_required' | 'queued' | 'failed' | 'nothing_to_transfer';
  message: string;
  migrated?: Record<string, number>;
  skippedDuplicates?: Record<string, number>;
  conflicts?: string[];
  transferredLocalRecords?: number;
}

const snapshotKey = (guestId: string) => `${guestScope(guestId)}:conversion_context`;

export async function saveGuestSnapshot(guestId: string, snapshot: GuestSnapshot): Promise<void> {
  await kvSet(snapshotKey(guestId), JSON.stringify(snapshot));
}

export async function loadGuestSnapshot(guestId: string): Promise<GuestSnapshot | null> {
  const raw = await kvGet(snapshotKey(guestId));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as GuestSnapshot;
  } catch {
    return null;
  }
}

export async function clearGuestSnapshot(guestId: string): Promise<void> {
  await kvRemove(snapshotKey(guestId));
}

export async function getGuestConversionPreview(guestId?: string): Promise<GuestConversionPreview | null> {
  const id = guestId ?? (await getStoredGuestId());
  if (!id) return null;
  const summary = await repository.getScopeSummary(guestScope(id));
  if (summary.total <= 0) return null;
  const transferable: string[] = [];
  if (summary.meals > 0) transferable.push(`${summary.meals} meal${summary.meals === 1 ? '' : 's'}`);
  if (summary.hydration > 0) transferable.push(`${summary.hydration} hydration entr${summary.hydration === 1 ? 'y' : 'ies'}`);
  if (summary.weights > 0) transferable.push(`${summary.weights} weight log${summary.weights === 1 ? '' : 's'}`);
  if (summary.fastingLogs > 0) transferable.push(`${summary.fastingLogs} fasting log${summary.fastingLogs === 1 ? '' : 's'}`);
  if (summary.workoutSessions > 0) {
    transferable.push(`${summary.workoutSessions} workout session${summary.workoutSessions === 1 ? '' : 's'}`);
  }
  return {
    guestId: id,
    counts: {
      meals: summary.meals,
      hydration: summary.hydration,
      weights: summary.weights,
      fastingLogs: summary.fastingLogs,
      workoutSessions: summary.workoutSessions,
    },
    total: summary.total,
    transferable,
    note: 'Guest data stays on this device until you confirm. Existing account records are never overwritten; original timestamps are preserved.',
  };
}

export async function buildGuestMigrationPayload(
  guestId: string,
  snapshot: GuestSnapshot | null,
  confirmMerge: boolean,
): Promise<Record<string, unknown>> {
  const records = await repository.getScopeRecords(guestScope(guestId));
  const summary = await repository.getScopeSummary(guestScope(guestId));
  return {
    guestId,
    clientOperationId: `guest-convert:${guestId}`,
    confirmMerge,
    summary: {
      meals: summary.meals,
      hydration: summary.hydration,
      weights: summary.weights,
      fastingLogs: summary.fastingLogs,
      workoutSessions: summary.workoutSessions,
    },
    profile: snapshot
      ? {
          displayName: snapshot.profile.displayName,
          preferredName: snapshot.profile.preferredName,
          countryCode: snapshot.profile.countryCode,
          age: snapshot.profile.age,
          gender: snapshot.profile.gender,
          heightCm: snapshot.profile.heightCm,
          timezone: snapshot.profile.timezone,
          locale: snapshot.profile.locale,
        }
      : undefined,
    preferences: snapshot
      ? {
          theme: snapshot.preferences.theme,
          units: snapshot.preferences.units,
          language: snapshot.preferences.language,
          weekStartsOn: snapshot.preferences.weekStartsOn,
          reducedMotion: snapshot.preferences.reducedMotion,
          hapticsEnabled: snapshot.preferences.hapticsEnabled,
          soundEnabled: snapshot.preferences.soundEnabled,
          notificationsEnabled: snapshot.preferences.notificationsEnabled,
          ramadanModeEnabled: snapshot.preferences.ramadanModeEnabled,
          hijriDateEnabled: snapshot.preferences.hijriDateEnabled,
          notificationPrefs: snapshot.preferences.notificationPrefs,
          privacyPrefs: snapshot.preferences.privacyPrefs,
        }
      : undefined,
    onboarding: snapshot
      ? {
          currentStep: snapshot.onboarding.currentStep,
          currentStepId: snapshot.onboarding.currentStepId,
          completed: snapshot.onboarding.completed,
          data: snapshot.onboarding.data,
          flowVersion: snapshot.onboarding.flowVersion ?? 3,
        }
      : undefined,
    records: {
      meals: records.meals.map((meal) => ({
        id: meal.id,
        localDate: meal.localDate,
        timezone: meal.timezone,
        mealType: meal.mealType,
        source: meal.source === 'recipe' || meal.source === 'plan' ? 'manual' : meal.source,
        loggedAt: meal.loggedAt,
        createdAt: meal.createdAt,
        updatedAt: meal.updatedAt,
        items: meal.items.map((item) => ({
          id: item.id,
          foodId: item.foodId,
          name: item.name,
          servingLabel: item.servingLabel,
          quantity: item.quantity,
          grams: item.grams,
          nutrition: item.nutrition,
          isEstimated: item.isEstimated,
          verificationStatus: item.verificationStatus,
          emoji: item.emoji,
        })),
      })),
      hydration: records.hydration.map((log) => ({
        id: log.id,
        amountMl: log.amountMl,
        localDate: log.localDate,
        timezone: log.timezone,
        loggedAt: log.loggedAt,
        source: log.source,
        createdAt: log.createdAt,
      })),
      weights: records.weights.map((log) => ({
        id: log.id,
        weightKg: log.weightKg,
        localDate: log.localDate,
        timezone: log.timezone,
        loggedAt: log.loggedAt,
        note: log.note,
        createdAt: log.createdAt,
      })),
      fastingLogs: records.fastingLogs.map((log) => ({
        id: log.id,
        localDate: log.localDate,
        timezone: log.timezone,
        fastingType: log.fastingType,
        status: log.status,
        suhoorLogged: log.suhoorLogged,
        iftarLogged: log.iftarLogged,
        note: log.note,
      })),
      workoutSessions: records.workoutSessions.map((session) => ({
        id: session.id,
        workoutId: session.workoutId,
        workoutTitle: session.workoutTitle,
        status: session.status,
        startedAt: session.startedAt,
        completedAt: session.completedAt,
        durationSeconds: session.durationSeconds,
        localDate: session.localDate,
        timezone: session.timezone,
        createdAt: session.createdAt,
        updatedAt: session.updatedAt,
        sets: session.sets.map((set) => ({
          id: set.id,
          exerciseId: set.exerciseId,
          exerciseName: set.exerciseName,
          setNumber: set.setNumber,
          reps: set.reps,
          weightKg: set.weightKg,
          completed: set.completed,
          completedAt: set.completedAt,
        })),
      })),
    },
  };
}

function applyGuestSnapshotToAccountStore(snapshot: GuestSnapshot, outcome: { profileUpdated?: boolean; preferencesUpdated?: boolean; onboardingUpdated?: boolean }) {
  const store = useAppStore.getState();
  if (outcome.onboardingUpdated) {
    const current = store.onboarding;
    const mergedData = { ...snapshot.onboarding.data, ...current.data };
    const completed = current.completed || snapshot.onboarding.completed;
    store.setOnboardingProgress({
      ...current,
      data: mergedData,
      completed,
      currentStep: completed ? 25 : snapshot.onboarding.currentStep,
      currentStepId: completed ? 'summary' : snapshot.onboarding.currentStepId ?? current.currentStepId,
      completedAt: completed ? current.completedAt ?? snapshot.onboarding.completedAt ?? new Date().toISOString() : undefined,
    });
    if (completed) store.applyAuthPatch({ machineStatus: 'onboarding_completed' });
  }
  if (outcome.profileUpdated) {
    if (!store.profile.preferredName || store.profile.displayName === 'Friend') {
      store.updateProfile({
        displayName: snapshot.profile.displayName,
        preferredName: snapshot.profile.preferredName,
        countryCode: snapshot.profile.countryCode,
        age: snapshot.profile.age,
        gender: snapshot.profile.gender,
        heightCm: snapshot.profile.heightCm,
        timezone: snapshot.profile.timezone,
      });
    }
  }
}

export async function completeGuestConversion(options: {
  guestId?: string;
  confirmMerge: boolean;
}): Promise<GuestConversionOutcome> {
  const auth = useAppStore.getState().auth;
  const guestId = options.guestId ?? (await getStoredGuestId());
  if (!guestId) {
    return { status: 'nothing_to_transfer', message: 'No guest data was found on this device.' };
  }
  if (auth.mode !== 'account' || !auth.userId) {
    return { status: 'failed', message: 'Sign in or create an account before converting guest data.' };
  }
  const summary = await repository.getScopeSummary(guestScope(guestId));
  if (summary.total === 0) {
    return { status: 'nothing_to_transfer', message: 'There is no guest data to transfer.' };
  }
  const snapshot = await loadGuestSnapshot(guestId);
  const payload = await buildGuestMigrationPayload(guestId, snapshot, options.confirmMerge);
  trackEvent('guest_conversion_started', {
    entry_point: 'account_auth',
    record_count_bucket: summary.total <= 2 ? '1-2' : summary.total <= 5 ? '3-5' : summary.total <= 10 ? '6-10' : '11-25',
  });
  const activeScope = accountScope(auth.userId);
  try {
    const result = await apiClient.sync.guestMigration(payload);
    const localTransfer = await repository.transferScope(guestScope(guestId), activeScope);
    if (snapshot) {
      applyGuestSnapshotToAccountStore(snapshot, {
        profileUpdated: result.profileUpdated,
        preferencesUpdated: result.preferencesUpdated,
        onboardingUpdated: result.onboardingUpdated,
      });
      if (result.profileUpdated && snapshot.profile.avatarLocalUri) {
        await adoptLocalAvatarUri(snapshot.profile.avatarLocalUri);
      }
    }
    await clearGuestSnapshot(guestId);
    await clearGuestId();
    trackEvent('guest_conversion_completed', {
      success: true,
      record_count_bucket: summary.total <= 2 ? '1-2' : summary.total <= 5 ? '3-5' : summary.total <= 10 ? '6-10' : '11-25',
    });
    return {
      status: result.alreadyProcessed ? 'already_processed' : 'converted',
      message: result.alreadyProcessed
        ? 'Your guest data was already transferred.'
        : 'Your guest data was transferred safely to your account.',
      migrated: result.migrated as unknown as Record<string, number>,
      skippedDuplicates: result.skippedDuplicates as unknown as Record<string, number>,
      conflicts: result.conflicts,
      transferredLocalRecords: localTransfer.transferred,
    };
  } catch (error) {
    if (error instanceof ApiClientError && error.code === 'CONFIRMATION_REQUIRED') {
      return {
        status: 'confirmation_required',
        message:
          'This account already has saved data. Confirm to merge your guest records without overwriting existing account records.',
      };
    }
    if (
      error instanceof ApiClientError &&
      (error.code === 'NETWORK_ERROR' || error.code === 'REQUEST_TIMEOUT')
    ) {
      // Queue for idempotent retry; guest records stay on device until server confirms.
      await repository.enqueueSync({
        entity: 'guest_migration',
        operation: 'create',
        payload: { guestId, payload },
      });
      return {
        status: 'queued',
        message: 'You are offline. Your guest data stays safely on this device and will transfer when you reconnect.',
      };
    }
    return {
      status: 'failed',
      message:
        error instanceof ApiClientError
          ? error.message
          : 'Guest data could not be transferred yet. Your guest records remain on this device.',
    };
  }
}

/** Retries a queued guest migration after connectivity returns. */
export async function retryQueuedGuestMigration(guestId: string, confirmMerge: boolean): Promise<GuestConversionOutcome> {
  return completeGuestConversion({ guestId, confirmMerge });
}

/** Finalizes local transfer after a queued guest migration succeeds on the server. */
export async function finalizeGuestMigrationAfterQueue(guestId: string): Promise<void> {
  const auth = useAppStore.getState().auth;
  if (auth.mode !== 'account' || !auth.userId) return;
  const snapshot = await loadGuestSnapshot(guestId);
  await repository.transferScope(guestScope(guestId), accountScope(auth.userId));
  if (snapshot) {
    applyGuestSnapshotToAccountStore(snapshot, {
      profileUpdated: true,
      onboardingUpdated: true,
    });
    if (snapshot.profile.avatarLocalUri) {
      await adoptLocalAvatarUri(snapshot.profile.avatarLocalUri);
    }
  }
  await clearGuestSnapshot(guestId);
  await clearGuestId();
}
