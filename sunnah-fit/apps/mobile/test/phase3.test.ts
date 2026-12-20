import { describe, expect, it } from 'vitest';
import type { SyncOperation } from '@sunnahfit/shared';
import {
  authMachineReducer,
  createInitialAuthState,
  isOnboardableStatus,
  isSignedInStatus,
  resolveAuthRoute,
  type AuthMachineEvent,
} from '../src/services/authMachine';
import {
  applyOnboardingCompletion,
  createDefaultPersistedState,
  sanitizePersistedState,
  serializePersistedState,
  deserializePersistedState,
} from '../src/services/persistence';
import {
  clearAnalyticsQueue,
  getAnalyticsQueue,
  sanitizeAnalyticsProperties,
  setAnalyticsConsentForTests,
  trackEvent,
  bucketCount,
  bucketDuration,
} from '../src/services/analytics';
import {
  mergeServerOnboardingProgress,
  mergeServerPreferences,
  mergeServerProfile,
  personalizationSectionsToOnboardingData,
} from '../src/services/accountHydration';
import { operationsForScope } from '../src/services/syncQueue';

function reduce(events: AuthMachineEvent[]) {
  return events.reduce((state, event) => authMachineReducer(state, event), createInitialAuthState());
}

describe('authentication state machine', () => {
  it('supports the complete authentication lifecycle without storing tokens', () => {
    let state = createInitialAuthState();
    expect(state.machineStatus).toBe('initializing');

    state = authMachineReducer(state, { type: 'AUTH_STARTED', method: 'password' });
    expect(state.machineStatus).toBe('authenticating');

    state = authMachineReducer(state, { type: 'AUTH_FAILED', message: 'Invalid credentials' });
    expect(state.machineStatus).toBe('auth_error');
    expect(state.lastError).toBe('Invalid credentials');

    state = authMachineReducer(state, {
      type: 'SIGN_UP_PENDING_VERIFICATION',
      user: { id: 'u1', email: 'aisha@example.com', displayName: 'Aisha', emailVerified: false },
      email: 'aisha@example.com',
      expiresAt: '2026-12-18T10:10:00.000Z',
    });
    expect(state.machineStatus).toBe('pending_email_verification');
    expect(state.emailVerified).toBe(false);

    state = authMachineReducer(state, { type: 'VERIFICATION_FAILED', message: 'Wrong code' });
    expect(state.lastError).toBe('Wrong code');
    expect(state.machineStatus).toBe('pending_email_verification');

    state = authMachineReducer(state, {
      type: 'EMAIL_VERIFIED',
      user: { id: 'u1', email: 'aisha@example.com', displayName: 'Aisha', emailVerified: true },
      onboardingCompleted: false,
    });
    expect(state.machineStatus).toBe('onboarding_incomplete');
    expect(state.emailVerified).toBe(true);

    state = authMachineReducer(state, { type: 'ONBOARDING_COMPLETED' });
    expect(state.machineStatus).toBe('onboarding_completed');

    state = authMachineReducer(state, { type: 'REAUTHENTICATION_REQUIRED' });
    expect(state.machineStatus).toBe('reauthentication_required');

    state = authMachineReducer(state, { type: 'SESSION_EXPIRED' });
    expect(state.machineStatus).toBe('session_expired');
    expect(state.userId).toBeNull();

    state = authMachineReducer(state, {
      type: 'RESTORE_ACCOUNT',
      user: { id: 'u1', email: 'aisha@example.com', displayName: 'Aisha', emailVerified: true },
      isDemo: false,
      onboardingCompleted: true,
    });
    expect(state.machineStatus).toBe('onboarding_completed');
    expect(JSON.stringify(state)).not.toMatch(/token|passwordHash/i);

    state = authMachineReducer(state, { type: 'ACCOUNT_DELETION_PENDING' });
    expect(state.machineStatus).toBe('account_deletion_pending');
    state = authMachineReducer(state, { type: 'ACCOUNT_DELETED' });
    expect(state.machineStatus).toBe('unauthenticated');
    expect(state.mode).toBeNull();

    state = authMachineReducer(state, { type: 'SIGNED_OUT' });
    expect(state.machineStatus).toBe('unauthenticated');
  });

  it('restores guest, offline and oauth sessions into safe states', () => {
    const guest = reduce([{ type: 'RESTORE_GUEST', guestId: 'guest_123', displayName: 'Guest Aisha' }]);
    expect(guest.machineStatus).toBe('guest');
    expect(guest.isGuest).toBe(true);
    expect(guest.guestId).toBe('guest_123');
    expect(guest.mode).toBe('guest');
    expect(isOnboardableStatus(guest.machineStatus)).toBe(true);

    const offline = reduce([
      {
        type: 'RESTORE_ACCOUNT',
        user: { id: 'u1', email: 'a@example.com', displayName: 'A', emailVerified: true },
        isDemo: false,
        onboardingCompleted: true,
        offline: true,
      },
    ]);
    expect(offline.machineStatus).toBe('offline_authenticated');
    expect(isSignedInStatus(offline.machineStatus)).toBe(true);

    const unverifiedOAuth = reduce([
      {
        type: 'AUTHENTICATED',
        user: { id: 'u2', email: 'b@example.com', displayName: 'B', emailVerified: false },
        isDemo: false,
        onboardingCompleted: false,
      },
    ]);
    expect(unverifiedOAuth.machineStatus).toBe('pending_email_verification');
    expect(unverifiedOAuth.pendingEmail).toBe('b@example.com');

    const demo = reduce([
      {
        type: 'AUTHENTICATED',
        user: { id: 'demo', email: 'demo@example.com', displayName: 'Demo', emailVerified: true },
        isDemo: true,
        onboardingCompleted: false,
      },
    ]);
    expect(demo.isDemo).toBe(true);
    expect(demo.mode).toBe('demo');
    expect(demo.machineStatus).toBe('onboarding_incomplete');
  });

  it('routes first-time, guest, returning, pending-verification and expired states safely', () => {
    const unauthenticated = reduce([{ type: 'NO_SESSION' }]);
    expect(resolveAuthRoute(unauthenticated, { hasSeenWelcome: false, onboardingCompleted: false })).toBe('/(auth)/welcome');
    expect(resolveAuthRoute(unauthenticated, { hasSeenWelcome: true, onboardingCompleted: false })).toBe('/(auth)/sign-in');

    const guestIncomplete = reduce([{ type: 'RESTORE_GUEST', guestId: 'guest_1' }]);
    expect(resolveAuthRoute(guestIncomplete, { hasSeenWelcome: true, onboardingCompleted: false, onboardingStep: 'goal' })).toBe('/(onboarding)/step/goal');
    expect(resolveAuthRoute(guestIncomplete, { hasSeenWelcome: true, onboardingCompleted: true })).toBe('/home');

    const pending = authMachineReducer(createInitialAuthState(), {
      type: 'SIGN_UP_PENDING_VERIFICATION',
      user: { id: 'u1', email: 'a@example.com', displayName: 'A' },
      email: 'a@example.com',
    });
    expect(resolveAuthRoute(pending, { hasSeenWelcome: true, onboardingCompleted: false })).toBe('/(auth)/verify-email');

    const expired = authMachineReducer(createInitialAuthState(), { type: 'SESSION_EXPIRED' });
    expect(resolveAuthRoute(expired, { hasSeenWelcome: true, onboardingCompleted: true })).toBe('/(auth)/sign-in');

    const completed = reduce([
      { type: 'RESTORE_GUEST', guestId: 'guest_1' },
      { type: 'ONBOARDING_COMPLETED' },
    ]);
    expect(resolveAuthRoute(completed, { hasSeenWelcome: true, onboardingCompleted: true })).toBe('/home');

    const initializing = createInitialAuthState();
    expect(resolveAuthRoute(initializing, { hasSeenWelcome: false, onboardingCompleted: false })).toBe('/');
  });
});

describe('phase 3 persisted auth and onboarding data', () => {
  it('sanitizes new auth descriptors and preserves guest/account isolation fields', () => {
    const sanitized = sanitizePersistedState({
      auth: {
        status: 'signedIn',
        machineStatus: 'onboarding_incomplete',
        mode: 'account',
        userId: 'user-1',
        email: 'a@example.com',
        displayName: 'Aisha',
        preferredName: 'Aisha',
        emailVerified: true,
        isDemo: false,
        isGuest: false,
        guestId: null,
        lastError: null,
        token: 'should-not-persist',
      },
      onboarding: {
        currentStep: 4,
        currentStepId: 'measurements',
        completed: false,
        data: { name: 'Aisha', goal: 'build_muscle', preferredWorkoutDays: [1, 3, 5] },
        flowVersion: 3,
      },
    });
    expect(sanitized.auth.machineStatus).toBe('onboarding_incomplete');
    expect(sanitized.auth.mode).toBe('account');
    expect(sanitized.auth.emailVerified).toBe(true);
    expect(JSON.stringify(sanitized.auth)).not.toContain('should-not-persist');
    expect(sanitized.onboarding.currentStepId).toBe('measurements');
    expect(sanitized.onboarding.flowVersion).toBe(3);
    expect(sanitized.onboarding.data.preferredWorkoutDays).toEqual([1, 3, 5]);

    const restored = deserializePersistedState(serializePersistedState(sanitized));
    expect(restored.auth.userId).toBe('user-1');
    expect(restored.onboarding.currentStepId).toBe('measurements');
    expect(createDefaultPersistedState().auth.machineStatus).toBe('initializing');
  });

  it('applies onboarding completion to new personalization fields', () => {
    const base = createDefaultPersistedState('2026-12-18T00:00:00.000Z');
    const withAnswers = {
      ...base,
      onboarding: {
        currentStepId: 'summary',
        currentStep: 15,
        completed: false,
        data: {
          preferredName: 'Aisha',
          countryCode: 'LK',
          age: 31,
          language: 'ar' as const,
          goal: 'ramadan_fitness' as const,
          secondaryGoals: ['healthy_habits' as const],
          units: 'imperial' as const,
          ramadanModeEnabled: true,
          hijriCalendarEnabled: false,
          notificationPrefs: { workoutReminders: false, weeklyReport: true },
        },
        updatedAt: '2026-12-18T01:00:00.000Z',
      },
    };
    const completed = applyOnboardingCompletion(withAnswers, '2026-12-18T02:00:00.000Z');
    expect(completed.profile.preferredName).toBe('Aisha');
    expect(completed.profile.countryCode).toBe('LK');
    expect(completed.profile.locale).toBe('ar');
    expect(completed.goals.objective).toBe('ramadan_fitness');
    expect(completed.goals.secondaryGoals).toEqual(['healthy_habits']);
    expect(completed.preferences.units).toBe('imperial');
    expect(completed.preferences.ramadanModeEnabled).toBe(true);
    expect(completed.preferences.hijriDateEnabled).toBe(false);
    expect(completed.preferences.notificationPrefs.workoutReminders).toBe(false);
    expect(completed.onboarding.currentStepId).toBe('summary');
    expect(completed.onboarding.completed).toBe(true);
  });

  it('hydrates server profile, preferences, onboarding and normalized sections safely', () => {
    const local = createDefaultPersistedState().profile;
    const mergedProfile = mergeServerProfile(
      {
        id: 'p1',
        userId: 'u1',
        email: 'a@example.com',
        displayName: 'Aisha',
        preferredName: 'Aisha',
        avatarUrl: '/api/v1/profile/avatar',
        countryCode: 'LK',
        timezone: 'Asia/Colombo',
        locale: 'en',
        hijriOffsetDays: 0,
        createdAt: '2026-01-01T00:00:00.000Z',
        updatedAt: '2026-01-02T00:00:00.000Z',
      },
      { ...local, avatarLocalUri: 'file:///local/avatar.jpg' },
    );
    expect(mergedProfile.preferredName).toBe('Aisha');
    expect(mergedProfile.avatarLocalUri).toBe('file:///local/avatar.jpg');

    const prefs = mergeServerPreferences(
      { theme: 'dark', units: 'imperial', ramadanModeEnabled: true },
      createDefaultPersistedState().preferences,
    );
    expect(prefs.theme).toBe('dark');
    expect(prefs.units).toBe('imperial');
    expect(prefs.ramadanModeEnabled).toBe(true);

    const onboarding = mergeServerOnboardingProgress(
      {
        currentStep: 5,
        currentStepId: 'fitness_experience',
        completed: false,
        data: { goal: 'build_muscle' },
      },
      createDefaultPersistedState().onboarding,
    );
    expect(onboarding.currentStepId).toBe('fitness_experience');
    expect(onboarding.data.goal).toBe('build_muscle');

    const mapped = personalizationSectionsToOnboardingData({
      fitness: {
        fitnessGoal: { primary: 'build_muscle', secondary: ['improve_strength'], avoidWeightFocus: false, isMinor: false },
        training: { experience: 'intermediate', activityLevel: 'moderate', preferredTraining: ['home'], preferredLocation: 'home' },
        equipment: { available: ['dumbbells', 'mat'], noEquipment: false },
        availability: { days: [1, 3, 5], workoutsPerWeek: 4, durationMinutes: 45, timeOfDay: 'after_isha', flexible: false, respectsPrayerWindows: true, ramadanAdjusted: false },
        measurements: { heightCm: 176, currentWeightKg: 78 },
      },
      nutrition: {
        nutrition: { dietaryPreferences: ['halal', 'high_protein'], foodBudget: 'budget', cookingPreferences: ['meal_prep'] },
        dietaryRestrictions: { allergies: ['Peanuts'], dislikedIngredients: ['Olives'], hasProfessionalGuidance: false, avoidAutomatedTargets: true },
        cuisine: { selected: ['Sri Lankan'], cookingPreferences: ['meal_prep'], foodBudget: 'budget' },
      },
      prayer: { enabled: true, schedulingAware: true, showOnDashboard: false, reminders: true, timeDisplay: true, calculationMethod: 'karachi', asrMethod: 'hanafi', manualAdjustmentMinutes: 0, cityMode: 'manual_city', cityName: 'Colombo', timezone: 'Asia/Colombo', hijriOffsetDays: 0, hijriCalendarEnabled: true },
      fasting: { enabled: true, ramadanModeEnabled: true, schedule: ['ramadan', 'monday_thursday'], preferredFastingDays: ['ramadan', 'monday_thursday'], showNonFastingDays: true, suhoorReminders: true, iftarReminders: false, skippedOrPreferNotToSay: false },
      ramadan: { enabled: true, focus: ['maintain_strength'], workoutPeriods: ['after_iftar'], nonFastingDays: [3], suhoorReminders: true, iftarReminders: true, preserveRegularSettings: true },
      routine: { wakeTime: '05:30', bedtime: '22:30', mealTimes: { breakfast: '07:30' }, dailyStepGoal: 8000, hydrationReminders: true, workoutReminders: false, timezone: 'Asia/Colombo', spansMidnight: false },
      notifications: { categories: { workoutReminders: true, mealReminders: false }, permissionStatus: 'granted', enabled: true },
      constraints: { items: ['avoid_automated_targets'], avoidAutomatedTargets: true },
    });
    expect(mapped.goal).toBe('build_muscle');
    expect(mapped.equipment).toEqual(['dumbbells', 'mat']);
    expect(mapped.preferredWorkoutDays).toEqual([1, 3, 5]);
    expect(mapped.preferredWorkoutTime).toBe('after_isha');
    expect(mapped.allergies).toEqual(['Peanuts']);
    expect(mapped.cuisines).toEqual(['Sri Lankan']);
    expect(mapped.prayerCalculationMethod).toBe('karachi');
    expect(mapped.asrMethod).toBe('hanafi');
    expect(mapped.ramadanModeEnabled).toBe(true);
    expect(mapped.ramadanFocus).toEqual(['maintain_strength']);
    expect(mapped.fastingSchedule).toEqual(['ramadan', 'monday_thursday']);
    expect(mapped.dailyStepGoal).toBe(8000);
    expect(mapped.notificationPermissionStatus).toBe('granted');
    expect(mapped.constraints).toEqual(['avoid_automated_targets']);
  });
});

describe('privacy-conscious analytics and sync scoping', () => {
  it('never queues events without consent and strips sensitive properties', () => {
    clearAnalyticsQueue();
    setAnalyticsConsentForTests(false);
    trackEvent('onboarding_step_viewed', { step_id: 'goal', step_number: 3 });
    expect(getAnalyticsQueue()).toHaveLength(0);

    setAnalyticsConsentForTests(true);
    trackEvent('onboarding_step_viewed', {
      step_id: 'goal',
      step_number: 3,
      email: 'aisha@example.com',
      fullName: 'Aisha Rahman',
      religious_preference: 'ramadan',
      weightKg: 78.4,
      allergies: ['Peanuts'],
      token: 'secret-token',
      method: 'email',
    });
    const events = getAnalyticsQueue();
    expect(events).toHaveLength(1);
    expect(events[0]!.properties).toEqual({ step_id: 'goal', step_number: 3, method: 'email' });
    const serialized = JSON.stringify(events);
    expect(serialized).not.toContain('Aisha');
    expect(serialized).not.toContain('Peanuts');
    expect(serialized).not.toContain('78.4');
    expect(sanitizeAnalyticsProperties({ surface: 'home', step_id: 'contact me at x@y.com' })).toEqual({ surface: 'home' });
    expect(bucketCount(0)).toBe('0');
    expect(bucketCount(7)).toBe('6-10');
    expect(bucketDuration(20)).toBe('<30s');
    expect(bucketDuration(4000)).toBe('15m+');
    setAnalyticsConsentForTests(null);
    clearAnalyticsQueue();
  });

  it('blocks queued operations from crossing account scopes', () => {
    const make = (id: string, scope?: string): SyncOperation => ({
      id,
      accountScope: scope,
      entity: 'preferences',
      operation: 'update',
      payload: {},
      createdAt: '2026-12-18T00:00:00.000Z',
      updatedAt: '2026-12-18T00:00:00.000Z',
      retryCount: 0,
      status: 'pending',
      conflictStrategy: 'last_write_wins',
    });
    const queue = [make('a', 'user:a'), make('b', 'user:b'), make('legacy')];
    expect(operationsForScope(queue, 'user:a').map((op) => op.id)).toEqual(['a', 'legacy']);
    expect(operationsForScope(queue, 'user:b').map((op) => op.id)).toEqual(['b', 'legacy']);
    expect(operationsForScope(queue, 'guest:g1').map((op) => op.id)).toEqual(['legacy']);
  });
});
