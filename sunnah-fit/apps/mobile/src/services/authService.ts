import { ApiClientError } from '@sunnahfit/api-client';
import type {
  OnboardingProgress,
  UserGoals,
  UserPreferences,
  UserProfile,
} from '@sunnahfit/shared';
import { DEMO_USER_EMAIL, DEMO_USER_ID, DEMO_USER_NAME, mobileConfig } from '@/config';
import { setActiveAccountScope } from '@/database/localDb';
import { accountScope, DEMO_SCOPE, guestScope, repository } from '@/repositories';
import { useAppStore } from '@/stores/useAppStore';
import { apiClient } from './api';
import {
  authMachineReducer,
  type AuthMachineEvent,
  type AuthUserIdentity,
} from './authMachine';
import {
  clearSessionToken,
  getSessionToken,
  saveSessionToken,
} from './authToken';
import { clearGuestId, getOrCreateGuestId, getStoredGuestId } from './guestIdentity';
import { createClientNonce, getDeviceInfo } from './deviceInfo';
import {
  mergeServerGoals,
  mergeServerOnboardingProgress,
  mergeServerPreferences,
  mergeServerProfile,
  personalizationSectionsToOnboardingData,
} from './accountHydration';
import {
  clearGuestSnapshot,
  getGuestConversionPreview,
  loadGuestSnapshot,
  saveGuestSnapshot,
  type GuestConversionPreview,
  type GuestSnapshot,
} from './guestConversion';
import { flushAccountSyncQueue, syncOnboardingProgress, syncProfileUpdate } from './syncService';
import { queryClient } from './queryClient';
import { startAppleAuthorization, startGoogleAuthorization } from './oauthService';
import { trackEvent } from './analytics';
import { clearLocalAvatarFile, hydrateAccountAvatarFromServer } from './profilePhotoService';
import type { AppAuthState } from './persistence';

export interface AuthResult {
  ok: boolean;
  message?: string;
  code?: string;
  cancelled?: boolean;
  devCode?: string;
  expiresAt?: string;
  requiresEmailVerification?: boolean;
  retryAfterSeconds?: number;
  user?: AuthUserIdentity;
}

export interface ProfileUpdateResult {
  ok: boolean;
  queued?: boolean;
  message?: string;
}

const inFlight = new Map<string, Promise<unknown>>();

function singleFlight<T>(key: string, task: () => Promise<T>): Promise<T> {
  const existing = inFlight.get(key) as Promise<T> | undefined;
  if (existing) return existing;
  const promise = task().finally(() => {
    inFlight.delete(key);
  });
  inFlight.set(key, promise);
  return promise;
}

function messageFor(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) {
    if (error.code === 'NETWORK_ERROR' || error.code === 'REQUEST_TIMEOUT') {
      return 'Unable to reach the Sunnah Fit service. Check your connection and try again.';
    }
    return error.message;
  }
  return fallback;
}

function errorCodeFor(error: unknown): string {
  return error instanceof ApiClientError ? error.code : 'UNKNOWN_ERROR';
}

function scopeForAuth(auth: Pick<AppAuthState, 'mode' | 'userId' | 'guestId' | 'isDemo'>): string {
  if (auth.mode === 'guest' && auth.guestId) return guestScope(auth.guestId);
  if (auth.isDemo || auth.mode === 'demo') return DEMO_SCOPE;
  if (auth.mode === 'account' && auth.userId) return accountScope(auth.userId);
  return 'guest:anonymous';
}

function applyAuthState(next: AppAuthState): AppAuthState {
  setActiveAccountScope(scopeForAuth(next));
  useAppStore.getState().setAuthState(next);
  return next;
}

function transition(event: AuthMachineEvent): AppAuthState {
  const current = useAppStore.getState().auth;
  return applyAuthState(authMachineReducer(current, event));
}

function resetSessionCaches(): void {
  useAppStore.getState().resetSessionData();
  queryClient.clear();
}

function toUserIdentity(user: {
  id: string;
  email: string;
  displayName: string;
  preferredName?: string;
  emailVerified?: boolean;
}): AuthUserIdentity {
  return {
    id: user.id,
    email: user.email,
    displayName: user.displayName,
    preferredName: user.preferredName ?? user.displayName,
    emailVerified: user.emailVerified,
  };
}

async function captureGuestSnapshotIfNeeded(): Promise<string | null> {
  const state = useAppStore.getState();
  if (state.auth.isGuest && state.auth.guestId) {
    const snapshot: GuestSnapshot = {
      profile: state.profile,
      preferences: state.preferences,
      onboarding: state.onboarding,
      goals: state.goals,
    };
    await saveGuestSnapshot(state.auth.guestId, snapshot);
    return state.auth.guestId;
  }
  const storedGuest = await getStoredGuestId();
  if (storedGuest) {
    const existing = await loadGuestSnapshot(storedGuest);
    if (!existing) {
      const summary = await repository.getScopeSummary(guestScope(storedGuest));
      if (summary.total > 0) {
        await saveGuestSnapshot(storedGuest, {
          profile: state.profile,
          preferences: state.preferences,
          onboarding: state.onboarding,
          goals: state.goals,
        });
      }
    }
    return storedGuest;
  }
  return null;
}

async function hydrateAccountFromApi(options: {
  user: AuthUserIdentity;
  isDemo: boolean;
  onboardingCompletedHint?: boolean;
}): Promise<AppAuthState> {
  const store = useAppStore.getState();
  const sameUser = store.auth.userId === options.user.id && store.auth.mode === (options.isDemo ? 'demo' : 'account');
  const usedOnboarding = store.onboarding;
  const [profileRes, onboardingRes, preferencesRes, goalsRes] = await Promise.allSettled([
    apiClient.profile.get(),
    apiClient.onboarding.get(),
    apiClient.preferences.get(),
    apiClient.goals.get(),
  ]);
  const serverProfile = profileRes.status === 'fulfilled' ? profileRes.value : null;
  const serverOnboarding = onboardingRes.status === 'fulfilled' ? onboardingRes.value : null;
  const serverPreferences = preferencesRes.status === 'fulfilled' ? preferencesRes.value : null;
  const serverGoals = goalsRes.status === 'fulfilled' ? goalsRes.value : null;

  const onboardingCompleted =
    serverOnboarding?.completed ?? options.onboardingCompletedHint ?? usedOnboarding.completed;
  const baseOnboarding: OnboardingProgress = sameUser
    ? usedOnboarding
    : {
        currentStep: 1,
        currentStepId: 'welcome',
        completed: false,
        data: {},
        flowVersion: 3,
        updatedAt: new Date().toISOString(),
      };
  let mergedOnboarding = mergeServerOnboardingProgress(serverOnboarding, baseOnboarding);
  if (!options.isDemo && onboardingCompleted) {
    // Pull normalized preference sections on completed accounts for fresh-device restore.
    const sectionsRes = await Promise.allSettled([
      apiClient.preferences.fitness.get(),
      apiClient.preferences.nutrition.get(),
      apiClient.preferences.prayer.get(),
      apiClient.preferences.fasting.get(),
      apiClient.preferences.ramadan.get(),
      apiClient.preferences.routine.get(),
      apiClient.preferences.notifications.get(),
      apiClient.preferences.constraints.get(),
    ]);
    const [fitness, nutrition, prayer, fasting, ramadan, routine, notifications, constraints] = sectionsRes;
    const sectionData = personalizationSectionsToOnboardingData({
      fitness: fitness.status === 'fulfilled' ? fitness.value : undefined,
      nutrition: nutrition.status === 'fulfilled' ? nutrition.value : undefined,
      prayer: prayer.status === 'fulfilled' ? prayer.value : undefined,
      fasting: fasting.status === 'fulfilled' ? fasting.value : undefined,
      ramadan: ramadan.status === 'fulfilled' ? ramadan.value : undefined,
      routine: routine.status === 'fulfilled' ? routine.value : undefined,
      notifications: notifications.status === 'fulfilled' ? notifications.value : undefined,
      constraints: constraints.status === 'fulfilled' ? constraints.value : undefined,
    });
    mergedOnboarding = {
      ...mergedOnboarding,
      data: { ...mergedOnboarding.data, ...sectionData },
    };
  }
  const currentProfile = useAppStore.getState().profile;
  const nextProfile = serverProfile
    ? mergeServerProfile(serverProfile, {
        ...currentProfile,
        avatarLocalUri: currentProfile.avatarLocalUri,
        preferredName: currentProfile.preferredName,
      })
    : {
        ...currentProfile,
        userId: options.user.id,
        email: options.user.email,
        displayName: options.user.displayName,
        preferredName: options.user.preferredName ?? currentProfile.preferredName,
      };
  const currentPrefs = useAppStore.getState().preferences;
  const nextPrefs: UserPreferences = serverPreferences
    ? mergeServerPreferences(serverPreferences, currentPrefs)
    : currentPrefs;
  const currentGoals = useAppStore.getState().goals;
  const nextGoals: UserGoals = serverGoals
    ? mergeServerGoals(serverGoals, currentGoals)
    : { ...currentGoals, objective: mergedOnboarding.data.goal ?? currentGoals.objective };
  useAppStore.setState({
    profile: nextProfile,
    preferences: nextPrefs,
    onboarding: mergedOnboarding,
    goals: nextGoals,
  });
  if (!options.isDemo && serverProfile?.avatarUrl) {
    await hydrateAccountAvatarFromServer();
  }
  const next = authMachineReducer(useAppStore.getState().auth, {
    type: options.isDemo ? 'RESTORE_ACCOUNT' : 'AUTHENTICATED',
    user: { ...options.user, emailVerified: options.isDemo ? true : options.user.emailVerified ?? true },
    isDemo: options.isDemo,
    onboardingCompleted: mergedOnboarding.completed || options.onboardingCompletedHint === true,
  } as AuthMachineEvent);
  return applyAuthState(next);
}

export interface AuthInitializationResult {
  status: AppAuthState['machineStatus'];
  restoredFromCache: boolean;
}

async function initializeAuthInternal(): Promise<AuthInitializationResult> {
  transition({ type: 'INITIALIZE' });
  const token = await getSessionToken();
  if (token) {
    try {
      const session = await apiClient.auth.session();
      const isDemo = session.isDemo;
      const user = toUserIdentity({
        id: session.user.id,
        email: session.user.email,
        displayName: session.user.displayName,
        preferredName: session.user.preferredName,
        emailVerified: session.user.emailVerified ?? true,
      });
      const previous = useAppStore.getState().auth;
      if (previous.userId && previous.userId !== user.id) {
        resetSessionCaches();
      }
      if (isDemo) {
        setActiveAccountScope(DEMO_SCOPE);
        await repository.init();
        const onboardingCompleted = session.onboardingCompleted ?? useAppStore.getState().onboarding.completed;
        useAppStore.getState().updateProfile({
          displayName: user.displayName,
          preferredName: user.preferredName ?? user.displayName,
          email: user.email,
        });
        const next = transition({
          type: 'RESTORE_ACCOUNT',
          user,
          isDemo: true,
          expiresAt: session.expiresAt,
          onboardingCompleted,
        });
        void flushAccountSyncQueue().catch(() => undefined);
        return { status: next.machineStatus, restoredFromCache: false };
      }
      setActiveAccountScope(accountScope(user.id));
      if (user.emailVerified === false) {
        const next = transition({
          type: 'RESTORE_ACCOUNT',
          user,
          isDemo: false,
          expiresAt: session.expiresAt,
          onboardingCompleted: session.onboardingCompleted ?? false,
        });
        return { status: next.machineStatus, restoredFromCache: false };
      }
      const next = await hydrateAccountFromApi({
        user,
        isDemo: false,
        onboardingCompletedHint: session.onboardingCompleted,
      });
      void flushAccountSyncQueue().catch(() => undefined);
      return { status: next.machineStatus, restoredFromCache: false };
    } catch (error) {
      if (
        error instanceof ApiClientError &&
        (error.code === 'NETWORK_ERROR' || error.code === 'REQUEST_TIMEOUT')
      ) {
        const cached = useAppStore.getState().auth;
        if (cached.userId && cached.mode && cached.mode !== 'guest') {
          setActiveAccountScope(scopeForAuth(cached));
          const onboardingCompleted = useAppStore.getState().onboarding.completed;
          const next = transition({
            type: 'RESTORE_ACCOUNT',
            user: {
              id: cached.userId,
              email: cached.email ?? '',
              displayName: cached.displayName ?? 'Friend',
              preferredName: cached.preferredName,
              emailVerified: cached.emailVerified,
            },
            isDemo: cached.isDemo,
            expiresAt: cached.sessionExpiresAt,
            onboardingCompleted,
            offline: true,
          });
          return { status: next.machineStatus, restoredFromCache: true };
        }
        if (cached.mode === 'guest' && cached.guestId) {
          const next = transition({
            type: 'RESTORE_GUEST',
            guestId: cached.guestId,
            displayName: cached.displayName ?? 'Guest',
          });
          return { status: next.machineStatus, restoredFromCache: true };
        }
        resetSessionCaches();
        const next = transition({ type: 'NO_SESSION' });
        return { status: next.machineStatus, restoredFromCache: false };
      }
      await clearSessionToken();
      resetSessionCaches();
      const next = transition({ type: 'SESSION_EXPIRED' });
      return { status: next.machineStatus, restoredFromCache: false };
    }
  }

  // No secure token. Restore a guest session if it still matches secure guest storage.
  const storedGuestId = await getStoredGuestId();
  const persisted = useAppStore.getState().auth;
  if (storedGuestId) {
    if (persisted.mode === 'guest' && persisted.guestId === storedGuestId) {
      setActiveAccountScope(guestScope(storedGuestId));
      const next = transition({
        type: 'RESTORE_GUEST',
        guestId: storedGuestId,
        displayName: persisted.displayName ?? 'Guest',
      });
      return { status: next.machineStatus, restoredFromCache: true };
    }
    const summary = await repository.getScopeSummary(guestScope(storedGuestId));
    if (summary.total > 0) {
      const snapshot = await loadGuestSnapshot(storedGuestId);
      if (snapshot) {
        useAppStore.setState({
          profile: snapshot.profile,
          preferences: snapshot.preferences,
          onboarding: snapshot.onboarding,
          goals: snapshot.goals,
        });
      }
      setActiveAccountScope(guestScope(storedGuestId));
      const next = transition({
        type: 'RESTORE_GUEST',
        guestId: storedGuestId,
        displayName: snapshot?.profile.displayName ?? 'Guest',
      });
      return { status: next.machineStatus, restoredFromCache: true };
    }
  }
  if (persisted.mode === 'demo' && persisted.isDemo && mobileConfig.demoMode && mobileConfig.devToolsEnabled) {
    setActiveAccountScope(DEMO_SCOPE);
    await repository.init();
    const next = transition({
      type: 'RESTORE_ACCOUNT',
      user: {
        id: persisted.userId ?? DEMO_USER_ID,
        email: persisted.email ?? DEMO_USER_EMAIL,
        displayName: persisted.displayName ?? DEMO_USER_NAME,
        preferredName: persisted.preferredName ?? DEMO_USER_NAME,
        emailVerified: true,
      },
      isDemo: true,
      expiresAt: persisted.sessionExpiresAt,
      onboardingCompleted: useAppStore.getState().onboarding.completed,
    });
    return { status: next.machineStatus, restoredFromCache: true };
  }
  if (persisted.mode === 'account') {
    resetSessionCaches();
  }
  setActiveAccountScope('guest:anonymous');
  const next = transition({ type: 'NO_SESSION' });
  return { status: next.machineStatus, restoredFromCache: false };
}

export function initializeAuth(): Promise<AuthInitializationResult> {
  return singleFlight('initializeAuth', initializeAuthInternal);
}

export function signUpWithEmail(input: {
  firstName: string;
  email: string;
  password: string;
  acceptedTerms: boolean;
  acceptedPrivacy: boolean;
}): Promise<AuthResult> {
  return singleFlight(`signUp:${input.email.toLowerCase()}`, async () => {
    const before = useAppStore.getState().auth;
    transition({ type: 'AUTH_STARTED', method: 'password' });
    trackEvent('registration_started', { method: 'password' });
    try {
      await captureGuestSnapshotIfNeeded();
      const device = await getDeviceInfo();
      const locale = useAppStore.getState().profile.locale;
      const session = await apiClient.auth.signUp({
        email: input.email.trim().toLowerCase(),
        password: input.password,
        displayName: input.firstName.trim(),
        preferredName: input.firstName.trim(),
        timezone: useAppStore.getState().profile.timezone,
        locale,
        acceptTerms: input.acceptedTerms,
        acceptPrivacy: input.acceptedPrivacy,
        device,
      });
      await saveSessionToken(session.token);
      const user = toUserIdentity(session.user);
      if (before.userId && before.userId !== user.id) resetSessionCaches();
      if (before.isGuest || useAppStore.getState().auth.isGuest) resetSessionCaches();
      setActiveAccountScope(accountScope(user.id));
      useAppStore.getState().updateProfile({
        displayName: user.displayName,
        preferredName: user.preferredName ?? user.displayName,
        email: user.email,
        userId: user.id,
      });
      const verification = session.emailVerification;
      if (session.requiresEmailVerification || verification?.required) {
        transition({
          type: 'SIGN_UP_PENDING_VERIFICATION',
          user: user,
          email: user.email,
          expiresAt: verification?.expiresAt,
          isDemo: session.isDemo,
        });
        useAppStore.getState().applyAuthPatch({ sessionExpiresAt: session.expiresAt });
        trackEvent('registration_completed', { method: 'password', success: true });
        return {
          ok: true,
          requiresEmailVerification: true,
          devCode: verification?.devCode,
          expiresAt: verification?.expiresAt,
          message: verification?.sent
            ? 'Check your email for a six-digit verification code.'
            : 'Email delivery is not configured yet. Use Resend or contact support.',
          user,
        };
      }
      await hydrateAccountFromApi({ user, isDemo: session.isDemo, onboardingCompletedHint: false });
      trackEvent('registration_completed', { method: 'password', success: true });
      return {
        ok: true,
        requiresEmailVerification: false,
        expiresAt: session.expiresAt,
        message: 'Account created.',
        user,
      };
    } catch (error) {
      const message = messageFor(error, 'Account creation failed. Please try again.');
      transition({ type: 'AUTH_FAILED', message });
      trackEvent('registration_completed', { method: 'password', success: false, error_code: errorCodeFor(error) });
      return { ok: false, message, code: errorCodeFor(error) };
    }
  });
}

async function finishEmailSignIn(session: {
  user: { id: string; email: string; displayName: string; preferredName?: string; emailVerified?: boolean };
  token: string;
  expiresAt: string;
  isDemo: boolean;
  requiresEmailVerification?: boolean;
}): Promise<AuthResult> {
  const before = useAppStore.getState().auth;
  await captureGuestSnapshotIfNeeded();
  await saveSessionToken(session.token);
  const isDemo = session.isDemo;
  const user = toUserIdentity(session.user);
  if (before.userId && before.userId !== user.id) resetSessionCaches();
  if (before.isGuest) {
    // Guest snapshot was persisted; account onboarding starts fresh.
    resetSessionCaches();
  }
  if (isDemo) {
    setActiveAccountScope(DEMO_SCOPE);
    await repository.init();
    useAppStore.getState().updateProfile({
      displayName: user.displayName,
      preferredName: user.preferredName ?? user.displayName,
      email: user.email,
      userId: user.id,
    });
    transition({
      type: 'AUTHENTICATED',
      user: { ...user, emailVerified: true },
      isDemo: true,
      expiresAt: session.expiresAt,
      onboardingCompleted: useAppStore.getState().onboarding.completed,
    });
    return { ok: true, expiresAt: session.expiresAt, user, message: 'Signed in.' };
  }
  setActiveAccountScope(accountScope(user.id));
  useAppStore.getState().updateProfile({
    displayName: user.displayName,
    preferredName: user.preferredName ?? user.displayName,
    email: user.email,
    userId: user.id,
  });
  if (session.requiresEmailVerification || session.user.emailVerified === false) {
    transition({
      type: 'AUTHENTICATED',
      user: { ...user, emailVerified: false },
      isDemo: false,
      expiresAt: session.expiresAt,
      onboardingCompleted: false,
    });
    useAppStore.getState().applyAuthPatch({ sessionExpiresAt: session.expiresAt });
    return {
      ok: true,
      requiresEmailVerification: true,
      expiresAt: session.expiresAt,
      user,
      message: 'Verify your email to continue.',
    };
  }
  await hydrateAccountFromApi({ user: { ...user, emailVerified: true }, isDemo: false });
  useAppStore.getState().applyAuthPatch({ sessionExpiresAt: session.expiresAt });
  void flushAccountSyncQueue().catch(() => undefined);
  return { ok: true, expiresAt: session.expiresAt, user, message: 'Signed in.' };
}

export function signInWithEmail(email: string, password: string): Promise<AuthResult> {
  return singleFlight(`signIn:${email.toLowerCase()}`, async () => {
    transition({ type: 'AUTH_STARTED', method: 'password' });
    try {
      const device = await getDeviceInfo();
      const session = await apiClient.auth.signIn({ email: email.trim().toLowerCase(), password, device });
      const result = await finishEmailSignIn(session);
      trackEvent('authentication_succeeded', { method: 'password', success: true });
      return result;
    } catch (error) {
      const message = messageFor(error, 'Sign in failed. Please try again.');
      const previous = useAppStore.getState().auth;
      const restored =
        previous.mode != null && previous.userId
          ? previous
          : authMachineReducer(previous, { type: 'AUTH_FAILED', message });
      applyAuthState({ ...restored, lastError: message });
      trackEvent('authentication_failed', { method: 'password', success: false, error_code: errorCodeFor(error) });
      return { ok: false, message, code: errorCodeFor(error) };
    }
  });
}

async function finishProviderSignIn(
  method: 'google' | 'apple',
  call: () => Promise<{
    user: { id: string; email: string; displayName: string; preferredName?: string; emailVerified?: boolean };
    token: string;
    expiresAt: string;
    isDemo: boolean;
    requiresEmailVerification?: boolean;
  }>,
  before: AppAuthState,
): Promise<AuthResult> {
  try {
    const device = await getDeviceInfo();
    void device;
    const session = await call();
    const result = await finishEmailSignIn(session);
    trackEvent('authentication_succeeded', { method, success: true });
    return result;
  } catch (error) {
    const message = messageFor(error, `${method === 'google' ? 'Google' : 'Apple'} sign-in failed. Please try again.`);
    const restored = authMachineReducer(before, { type: 'AUTH_FAILED', message });
    applyAuthState(restored);
    trackEvent('authentication_failed', { method, success: false, error_code: errorCodeFor(error) });
    return { ok: false, message, code: errorCodeFor(error) };
  }
}

export function signInWithGoogle(): Promise<AuthResult> {
  return singleFlight('oauth:google', async () => {
    const before = useAppStore.getState().auth;
    transition({ type: 'AUTH_STARTED', method: 'google' });
    const authorization = await startGoogleAuthorization();
    if (authorization.status === 'cancelled') {
      applyAuthState(before);
      return { ok: false, cancelled: true, message: 'Google sign-in was cancelled.' };
    }
    if (authorization.status === 'unavailable') {
      applyAuthState(authMachineReducer(before, { type: 'AUTH_FAILED', message: authorization.message }));
      return { ok: false, message: authorization.message, code: 'OAUTH_UNAVAILABLE' };
    }
    const device = await getDeviceInfo();
    return finishProviderSignIn(
      'google',
      () =>
        apiClient.auth.oauthGoogle({
          idToken: authorization.idToken,
          code: authorization.idToken ? undefined : authorization.code,
          redirectUri: authorization.idToken ? undefined : authorization.redirectUri,
          device,
        }),
      before,
    );
  });
}

export function signInWithApple(): Promise<AuthResult> {
  return singleFlight('oauth:apple', async () => {
    const before = useAppStore.getState().auth;
    transition({ type: 'AUTH_STARTED', method: 'apple' });
    const authorization = await startAppleAuthorization();
    if (authorization.status === 'cancelled') {
      applyAuthState(before);
      return { ok: false, cancelled: true, message: 'Apple sign-in was cancelled.' };
    }
    if (authorization.status === 'unavailable') {
      applyAuthState(authMachineReducer(before, { type: 'AUTH_FAILED', message: authorization.message }));
      return { ok: false, message: authorization.message, code: 'OAUTH_UNAVAILABLE' };
    }
    const device = await getDeviceInfo();
    return finishProviderSignIn(
      'apple',
      () =>
        apiClient.auth.oauthApple({
          identityToken: authorization.identityToken!,
          nonce: authorization.rawNonce,
          fullName: authorization.fullName,
          email: authorization.email,
          device,
        }),
      before,
    );
  });
}

export function continueAsGuest(): Promise<AuthResult> {
  return singleFlight('guest', async () => {
    try {
      const previous = useAppStore.getState().auth;
      const guestId = await getOrCreateGuestId();
      setActiveAccountScope(guestScope(guestId));
      const snapshot = await loadGuestSnapshot(guestId);
      if (snapshot) {
        useAppStore.setState({
          profile: snapshot.profile,
          preferences: snapshot.preferences,
          onboarding: snapshot.onboarding,
          goals: snapshot.goals,
        });
      } else if (previous.mode === 'account' || previous.mode === 'demo') {
        resetSessionCaches();
      }
      useAppStore.getState().markWelcomeSeen();
      useAppStore.getState().updateProfile({
        displayName: snapshot?.profile.displayName ?? 'Guest',
        preferredName: snapshot?.profile.preferredName ?? snapshot?.profile.displayName ?? 'Guest',
        userId: guestId,
        email: '',
      });
      const next = authMachineReducer(useAppStore.getState().auth, {
        type: 'RESTORE_GUEST',
        guestId,
        displayName: snapshot?.profile.preferredName ?? snapshot?.profile.displayName ?? 'Guest',
      });
      applyAuthState(next);
      trackEvent('guest_session_started', { entry_point: 'welcome' });
      return { ok: true, message: 'Continuing as guest. Your data stays on this device until you create an account.' };
    } catch (error) {
      return { ok: false, message: messageFor(error, 'Guest mode could not be started. Please try again.') };
    }
  });
}

export function signInDemo(): Promise<AuthResult> {
  return singleFlight('demo', async () => {
    if (!mobileConfig.demoMode || !mobileConfig.devToolsEnabled) {
      return { ok: false, message: 'Demo authentication is only available in development builds.' };
    }
    const before = useAppStore.getState().auth;
    if (before.mode === 'account') resetSessionCaches();
    setActiveAccountScope(DEMO_SCOPE);
    let userId = DEMO_USER_ID;
    let email = DEMO_USER_EMAIL;
    let displayName = useAppStore.getState().profile.displayName !== 'Friend' ? useAppStore.getState().profile.displayName : DEMO_USER_NAME;
    let expiresAt: string | undefined;
    try {
      const session = await apiClient.auth.demo(displayName);
      await saveSessionToken(session.token);
      userId = session.user.id;
      email = session.user.email;
      displayName = session.user.displayName;
      expiresAt = session.expiresAt;
    } catch {
      // Offline demo: local-only session, no token stored.
    }
    await repository.init();
    useAppStore.getState().markWelcomeSeen();
    useAppStore.getState().updateProfile({
      displayName,
      preferredName: displayName,
      email,
      userId,
    });
    if (!useAppStore.getState().onboarding.data.name) {
      useAppStore.getState().updateOnboardingData({ name: displayName });
    }
    transition({
      type: 'AUTHENTICATED',
      user: { id: userId, email, displayName, preferredName: displayName, emailVerified: true },
      isDemo: true,
      expiresAt,
      onboardingCompleted: useAppStore.getState().onboarding.completed,
    });
    trackEvent('authentication_succeeded', { method: 'demo', success: true });
    return { ok: true, expiresAt };
  });
}

export function verifyEmail(input: { email: string; code: string } | { token: string }): Promise<AuthResult> {
  return singleFlight('verifyEmail', async () => {
    try {
      const result = await apiClient.auth.verifyEmail(input);
      const current = useAppStore.getState().auth;
      const user = result.user
        ? toUserIdentity({ ...result.user, emailVerified: true })
        : {
            id: current.userId ?? '',
            email: current.pendingEmail ?? current.email ?? '',
            displayName: current.displayName ?? 'Friend',
            preferredName: current.preferredName,
            emailVerified: true,
          };
      const onboardingCompleted = useAppStore.getState().onboarding.completed;
      transition({ type: 'EMAIL_VERIFIED', user, onboardingCompleted });
      if (current.mode === 'account' && user.id) {
        setActiveAccountScope(accountScope(user.id));
        await hydrateAccountFromApi({ user, isDemo: false, onboardingCompletedHint: onboardingCompleted });
      }
      trackEvent('authentication_succeeded', { method: 'email_verification', success: true });
      return { ok: true, message: 'Email verified.', user, requiresEmailVerification: false };
    } catch (error) {
      const message = messageFor(error, 'Verification failed. Check the code and try again.');
      transition({ type: 'VERIFICATION_FAILED', message });
      return { ok: false, message, code: errorCodeFor(error) };
    }
  });
}

export function resendVerification(email: string): Promise<AuthResult> {
  return singleFlight(`resend:${email.toLowerCase()}`, async () => {
    try {
      const result = await apiClient.auth.resendVerification(email.trim().toLowerCase());
      if (result.expiresAt) useAppStore.getState().applyAuthPatch({ pendingVerificationExpiresAt: result.expiresAt });
      return {
        ok: true,
        message: result.message,
        devCode: result.devCode,
        expiresAt: result.expiresAt,
        retryAfterSeconds: result.retryAfterSeconds,
      };
    } catch (error) {
      return { ok: false, message: messageFor(error, 'Could not send a new code. Please try again.'), code: errorCodeFor(error) };
    }
  });
}

export function requestPasswordReset(email: string): Promise<AuthResult> {
  return singleFlight(`forgot:${email.toLowerCase()}`, async () => {
    try {
      const result = await apiClient.auth.forgotPassword(email.trim().toLowerCase());
      return {
        ok: true,
        message: result.message,
        devCode: result.devResetCode,
        expiresAt: result.expiresAt,
      };
    } catch (error) {
      return { ok: false, message: messageFor(error, 'Could not send reset instructions.'), code: errorCodeFor(error) };
    }
  });
}

export function resetPassword(
  input: { email: string; code: string; password: string } | { token: string; password: string },
): Promise<AuthResult> {
  return singleFlight('resetPassword', async () => {
    try {
      await apiClient.auth.resetPassword(input);
      return { ok: true, message: 'Your password was reset. Sign in with your new password.' };
    } catch (error) {
      return { ok: false, message: messageFor(error, 'Password reset failed.'), code: errorCodeFor(error) };
    }
  });
}

export function refreshSession(): Promise<AuthResult> {
  return singleFlight('refreshSession', async () => {
    try {
      const device = await getDeviceInfo();
      const session = await apiClient.auth.refresh(device);
      await saveSessionToken(session.token);
      useAppStore.getState().applyAuthPatch({ sessionExpiresAt: session.expiresAt, lastError: null });
      return { ok: true, expiresAt: session.expiresAt };
    } catch (error) {
      if (error instanceof ApiClientError && error.status === 401) {
        await clearSessionToken();
        resetSessionCaches();
        transition({ type: 'SESSION_EXPIRED' });
        return { ok: false, message: 'Your session expired. Please sign in again.', code: 'SESSION_EXPIRED' };
      }
      return { ok: false, message: messageFor(error, 'Could not refresh your session.'), code: errorCodeFor(error) };
    }
  });
}

export async function getCurrentUser(): Promise<AuthUserIdentity | null> {
  const current = useAppStore.getState().auth;
  if (current.mode === 'account' || current.mode === 'demo') {
    const token = await getSessionToken();
    if (token) {
      try {
        const session = await apiClient.auth.session();
        return toUserIdentity(session.user);
      } catch {
        // Fall back to cached identity for offline use.
      }
    }
  }
  if (!current.userId || !current.mode) return null;
  return {
    id: current.userId,
    email: current.email ?? '',
    displayName: current.displayName ?? 'Friend',
    preferredName: current.preferredName,
    emailVerified: current.emailVerified,
  };
}

export async function updateProfile(patch: Partial<UserProfile>): Promise<ProfileUpdateResult> {
  useAppStore.getState().updateProfile(patch);
  if (patch.preferredName && !patch.displayName) {
    useAppStore.getState().updateProfile({ displayName: patch.preferredName });
  }
  const sync = await syncProfileUpdate(patch);
  return { ok: true, queued: sync.queued };
}

export async function linkIdentity(provider: 'google' | 'apple'): Promise<AuthResult> {
  const current = useAppStore.getState().auth;
  if (current.mode !== 'account' && current.mode !== 'demo') {
    return { ok: false, message: 'Sign in first to connect another sign-in method.' };
  }
  if (current.isDemo) {
    return { ok: false, message: 'Demo accounts cannot link external identities.' };
  }
  if (provider === 'google') {
    const authorization = await startGoogleAuthorization();
    if (authorization.status === 'cancelled') return { ok: false, cancelled: true, message: 'Google linking was cancelled.' };
    if (authorization.status === 'unavailable') return { ok: false, message: authorization.message };
    try {
      await apiClient.auth.linkGoogle({
        idToken: authorization.idToken,
        code: authorization.idToken ? undefined : authorization.code,
        redirectUri: authorization.idToken ? undefined : authorization.redirectUri,
      });
      return { ok: true, message: 'Google account connected.' };
    } catch (error) {
      return { ok: false, message: messageFor(error, 'Could not connect Google.'), code: errorCodeFor(error) };
    }
  }
  const authorization = await startAppleAuthorization();
  if (authorization.status === 'cancelled') return { ok: false, cancelled: true, message: 'Apple linking was cancelled.' };
  if (authorization.status === 'unavailable') return { ok: false, message: authorization.message };
  try {
    await apiClient.auth.linkApple({
      identityToken: authorization.identityToken!,
      nonce: authorization.rawNonce,
    });
    return { ok: true, message: 'Apple account connected.' };
  } catch (error) {
    return { ok: false, message: messageFor(error, 'Could not connect Apple.'), code: errorCodeFor(error) };
  }
}

export async function getPendingGuestConversionPreview(): Promise<GuestConversionPreview | null> {
  return getGuestConversionPreview();
}

export type ConvertGuestAccountInput =
  | { method: 'signUp'; firstName: string; email: string; password: string; acceptedTerms: boolean; acceptedPrivacy: boolean }
  | { method: 'signIn'; email: string; password: string }
  | { method: 'google' }
  | { method: 'apple' };

export async function convertGuestAccount(input: ConvertGuestAccountInput): Promise<{
  result: AuthResult;
  guestPreview: GuestConversionPreview | null;
}> {
  let result: AuthResult;
  switch (input.method) {
    case 'signUp':
      result = await signUpWithEmail(input);
      break;
    case 'signIn':
      result = await signInWithEmail(input.email, input.password);
      break;
    case 'google':
      result = await signInWithGoogle();
      break;
    case 'apple':
      result = await signInWithApple();
      break;
  }
  if (!result.ok) return { result, guestPreview: null };
  const guestPreview = await getGuestConversionPreview();
  return { result, guestPreview };
}

export async function signOut(): Promise<void> {
  try {
    const token = await getSessionToken();
    if (token) await apiClient.auth.logout();
  } catch {
    // Local sign-out still succeeds offline.
  }
  const auth = useAppStore.getState().auth;
  await clearSessionToken();
  if (auth.isGuest && auth.guestId) {
    await repository.deleteScope(guestScope(auth.guestId));
    await clearGuestSnapshot(auth.guestId);
    await clearGuestId();
  }
  resetSessionCaches();
  setActiveAccountScope('guest:anonymous');
  transition({ type: 'SIGNED_OUT' });
}

export async function signOutAllDevices(): Promise<AuthResult> {
  try {
    const auth = useAppStore.getState().auth;
    if (auth.mode !== 'account' || auth.isDemo) {
      await signOut();
      return { ok: true, message: 'Signed out.' };
    }
    const result = await apiClient.account.signOutAll(false);
    await clearSessionToken();
    resetSessionCaches();
    setActiveAccountScope('guest:anonymous');
    transition({ type: 'SIGNED_OUT' });
    return { ok: true, message: `Signed out of ${result.revokedSessions} session${result.revokedSessions === 1 ? '' : 's'}.` };
  } catch (error) {
    return { ok: false, message: messageFor(error, 'Could not sign out of all devices.') };
  }
}

export async function deleteAccount(options: { password?: string; reason?: string } = {}): Promise<AuthResult> {
  const auth = useAppStore.getState().auth;
  if (auth.mode === 'guest') {
    try {
      const scope = auth.guestId ? guestScope(auth.guestId) : 'guest:anonymous';
      await repository.deleteScope(scope);
      if (auth.guestId) {
        await clearGuestSnapshot(auth.guestId);
        await clearGuestId();
      }
      resetSessionCaches();
      transition({ type: 'ACCOUNT_DELETED' });
      return { ok: true, message: 'Guest data was removed from this device.' };
    } catch (error) {
      return { ok: false, message: messageFor(error, 'Guest data could not be removed. Please try again.') };
    }
  }
  if (auth.mode === 'demo') {
    return { ok: false, message: 'Demo accounts are development-only. Reset demo data from Developer tools instead.' };
  }
  if (auth.mode !== 'account' || !auth.userId) {
    return { ok: false, message: 'Sign in to delete your account.' };
  }
  transition({ type: 'AUTH_STARTED', method: 'password' });
  try {
    await apiClient.account.delete({
      confirmation: 'DELETE',
      password: options.password,
      reason: options.reason,
    });
    const activeScope = accountScope(auth.userId);
    await repository.deleteScope(activeScope);
    clearLocalAvatarFile();
    await clearSessionToken();
    resetSessionCaches();
    setActiveAccountScope('guest:anonymous');
    transition({ type: 'ACCOUNT_DELETED' });
    return { ok: true, message: 'Your account and personal data were deleted.' };
  } catch (error) {
    const message = messageFor(error, 'Account deletion failed. Please try again.');
    if (error instanceof ApiClientError && error.code === 'REAUTHENTICATION_REQUIRED') {
      transition({ type: 'REAUTHENTICATION_REQUIRED', message });
      return { ok: false, message, code: error.code };
    }
    // Keep the signed-in session intact if deletion failed.
    applyAuthState({ ...useAppStore.getState().auth, machineStatus: auth.machineStatus, lastError: message });
    return { ok: false, message, code: errorCodeFor(error) };
  }
}

export async function syncOnboardingToApi(input?: {
  stepId?: string;
  stepData?: Record<string, unknown>;
  skipped?: boolean;
}): Promise<{ synced: boolean; queued: boolean }> {
  const state = useAppStore.getState();
  if (state.auth.mode !== 'account' || state.auth.isDemo || state.auth.isGuest) {
    return { synced: false, queued: false };
  }
  return syncOnboardingProgress({
    progress: state.onboarding,
    stepId: input?.stepId,
    stepData: input?.stepData,
    skipped: input?.skipped,
  });
}

export async function changePassword(currentPassword: string | undefined, newPassword: string): Promise<AuthResult> {
  try {
    const result = await apiClient.account.changePassword({ currentPassword, newPassword });
    return {
      ok: true,
      message: `Password updated. ${result.revokedOtherSessions} other session${result.revokedOtherSessions === 1 ? '' : 's'} signed out.`,
    };
  } catch (error) {
    return { ok: false, message: messageFor(error, 'Could not change password.'), code: errorCodeFor(error) };
  }
}

export async function changeEmail(email: string, password?: string): Promise<AuthResult> {
  try {
    const result = await apiClient.account.changeEmail({ email, password });
    const current = useAppStore.getState().auth;
    applyAuthState({
      ...current,
      email: result.email,
      emailVerified: false,
      pendingEmail: result.email,
      pendingVerificationExpiresAt: result.emailVerification?.expiresAt ?? null,
      machineStatus: 'pending_email_verification',
    });
    useAppStore.getState().updateProfile({ email: result.email });
    return {
      ok: true,
      message: 'Email updated. Verify your new email address.',
      devCode: result.emailVerification?.devCode,
      expiresAt: result.emailVerification?.expiresAt,
      requiresEmailVerification: true,
    };
  } catch (error) {
    return { ok: false, message: messageFor(error, 'Could not change email.'), code: errorCodeFor(error) };
  }
}

export { getDeviceInfo, createClientNonce };
