import type { AuthEntryMethod, AuthMachineStatus } from '@sunnahfit/shared';
import { createDefaultAuthState, type AppAuthState } from './persistence';

export interface AuthUserIdentity {
  id: string;
  email: string;
  displayName: string;
  preferredName?: string | null;
  emailVerified?: boolean;
}

export type AuthMachineEvent =
  | { type: 'INITIALIZE' }
  | { type: 'RESTORE_ACCOUNT'; user: AuthUserIdentity; isDemo: boolean; expiresAt?: string | null; onboardingCompleted?: boolean; offline?: boolean }
  | { type: 'RESTORE_GUEST'; guestId: string; displayName?: string }
  | { type: 'NO_SESSION' }
  | { type: 'SESSION_EXPIRED' }
  | { type: 'SESSION_INVALID' }
  | { type: 'AUTH_STARTED'; method: AuthEntryMethod }
  | { type: 'AUTH_FAILED'; message: string }
  | {
      type: 'SIGN_UP_PENDING_VERIFICATION';
      user: AuthUserIdentity;
      email: string;
      expiresAt?: string | null;
      isDemo?: boolean;
    }
  | {
      type: 'AUTHENTICATED';
      user: AuthUserIdentity;
      isDemo: boolean;
      expiresAt?: string | null;
      onboardingCompleted: boolean;
    }
  | { type: 'EMAIL_VERIFIED'; user?: AuthUserIdentity; onboardingCompleted?: boolean }
  | { type: 'VERIFICATION_FAILED'; message: string }
  | { type: 'CLEAR_ERROR' }
  | { type: 'ONBOARDING_COMPLETED' }
  | { type: 'ONBOARDING_INCOMPLETE' }
  | { type: 'REAUTHENTICATION_REQUIRED'; message?: string }
  | { type: 'ACCOUNT_DELETION_PENDING' }
  | { type: 'ACCOUNT_DELETED' }
  | { type: 'SIGNED_OUT' }
  | { type: 'RESTORE_OFFLINE'; user: AuthUserIdentity; isDemo: boolean; onboardingCompleted: boolean };

export function isSignedInStatus(status: AuthMachineStatus): boolean {
  return (
    status === 'authenticated' ||
    status === 'onboarding_incomplete' ||
    status === 'onboarding_completed' ||
    status === 'offline_authenticated'
  );
}

export function isOnboardableStatus(status: AuthMachineStatus): boolean {
  return (
    status === 'guest' ||
    status === 'authenticated' ||
    status === 'onboarding_incomplete' ||
    status === 'onboarding_completed' ||
    status === 'offline_authenticated'
  );
}

export function hasSessionMode(state: Pick<AppAuthState, 'mode' | 'userId'>): boolean {
  return state.mode != null && state.userId != null;
}

function fromUser(
  base: AppAuthState,
  user: AuthUserIdentity,
  options: { isDemo: boolean; mode: 'account' | 'demo'; expiresAt?: string | null },
): AppAuthState {
  return {
    ...base,
    status: 'signedIn',
    mode: options.mode,
    userId: user.id,
    email: user.email,
    displayName: user.displayName,
    preferredName: user.preferredName ?? user.displayName,
    emailVerified: user.emailVerified ?? options.isDemo,
    isDemo: options.isDemo,
    isGuest: false,
    guestId: null,
    pendingEmail: null,
    pendingVerificationExpiresAt: null,
    sessionExpiresAt: options.expiresAt ?? base.sessionExpiresAt,
    lastError: null,
  };
}

/**
 * Deterministic authentication state machine. Tokens themselves are never
 * stored in this state; only non-sensitive session descriptors are persisted.
 */
export function authMachineReducer(state: AppAuthState, event: AuthMachineEvent): AppAuthState {
  switch (event.type) {
    case 'INITIALIZE':
      return { ...state, machineStatus: 'initializing', lastError: null };
    case 'AUTH_STARTED':
      return { ...state, machineStatus: 'authenticating', lastError: null };
    case 'AUTH_FAILED':
      return { ...state, machineStatus: 'auth_error', lastError: event.message };
    case 'CLEAR_ERROR':
      return { ...state, lastError: null };
    case 'NO_SESSION':
      return {
        ...createDefaultAuthState(),
        machineStatus: 'unauthenticated',
      };
    case 'SESSION_EXPIRED':
      return {
        ...createDefaultAuthState(),
        machineStatus: 'session_expired',
        email: state.email,
        displayName: state.displayName,
        lastError: 'Your session expired. Please sign in again.',
      };
    case 'SESSION_INVALID':
      return {
        ...createDefaultAuthState(),
        machineStatus: 'unauthenticated',
        lastError: 'Your session is no longer valid. Please sign in again.',
      };
    case 'RESTORE_GUEST':
      return {
        ...createDefaultAuthState(),
        status: 'signedIn',
        machineStatus: 'guest',
        mode: 'guest',
        userId: event.guestId,
        displayName: event.displayName ?? 'Guest',
        preferredName: event.displayName ?? 'Guest',
        email: null,
        emailVerified: false,
        isDemo: false,
        isGuest: true,
        guestId: event.guestId,
      };
    case 'RESTORE_ACCOUNT': {
      const mode = event.isDemo ? 'demo' : 'account';
      const next = fromUser(state, event.user, {
        isDemo: event.isDemo,
        mode,
        expiresAt: event.expiresAt,
      });
      if (event.user.emailVerified === false && !event.isDemo) {
        return {
          ...next,
          machineStatus: 'pending_email_verification',
          pendingEmail: event.user.email,
        };
      }
      if (event.offline) {
        return { ...next, machineStatus: 'offline_authenticated' };
      }
      return {
        ...next,
        machineStatus: event.onboardingCompleted ? 'onboarding_completed' : 'onboarding_incomplete',
      };
    }
    case 'RESTORE_OFFLINE': {
      const next = fromUser(state, event.user, {
        isDemo: event.isDemo,
        mode: event.isDemo ? 'demo' : 'account',
      });
      return { ...next, machineStatus: 'offline_authenticated' };
    }
    case 'SIGN_UP_PENDING_VERIFICATION': {
      const next = fromUser(
        state,
        { ...event.user, emailVerified: false },
        { isDemo: event.isDemo === true, mode: event.isDemo ? 'demo' : 'account', expiresAt: event.expiresAt },
      );
      return {
        ...next,
        machineStatus: 'pending_email_verification',
        email: event.email,
        pendingEmail: event.email,
        pendingVerificationExpiresAt: event.expiresAt ?? null,
      };
    }
    case 'AUTHENTICATED': {
      const mode = event.isDemo ? 'demo' : 'account';
      const next = fromUser(state, event.user, {
        isDemo: event.isDemo,
        mode,
        expiresAt: event.expiresAt,
      });
      if (!event.isDemo && event.user.emailVerified === false) {
        return { ...next, machineStatus: 'pending_email_verification', pendingEmail: event.user.email };
      }
      return {
        ...next,
        machineStatus: event.onboardingCompleted ? 'onboarding_completed' : 'onboarding_incomplete',
      };
    }
    case 'EMAIL_VERIFIED': {
      const user = event.user
        ? {
            ...event.user,
            emailVerified: true,
          }
        : {
            id: state.userId ?? '',
            email: state.pendingEmail ?? state.email ?? '',
            displayName: state.displayName ?? 'Friend',
            preferredName: state.preferredName,
            emailVerified: true,
          };
      const completed = event.onboardingCompleted ?? state.machineStatus === 'onboarding_completed';
      return {
        ...fromUser(state, user, {
          isDemo: state.isDemo,
          mode: state.isDemo ? 'demo' : state.mode === 'demo' ? 'demo' : 'account',
        }),
        machineStatus: completed ? 'onboarding_completed' : 'onboarding_incomplete',
        pendingEmail: null,
        pendingVerificationExpiresAt: null,
      };
    }
    case 'VERIFICATION_FAILED':
      return { ...state, lastError: event.message };
    case 'ONBOARDING_COMPLETED':
      return hasSessionMode(state) || state.machineStatus === 'guest'
        ? { ...state, machineStatus: 'onboarding_completed' }
        : state;
    case 'ONBOARDING_INCOMPLETE':
      return hasSessionMode(state) || state.machineStatus === 'guest'
        ? { ...state, machineStatus: 'onboarding_incomplete' }
        : state;
    case 'REAUTHENTICATION_REQUIRED':
      return {
        ...state,
        machineStatus: 'reauthentication_required',
        lastError: event.message ?? 'Please sign in again to continue.',
      };
    case 'ACCOUNT_DELETION_PENDING':
      return { ...state, machineStatus: 'account_deletion_pending', lastError: null };
    case 'ACCOUNT_DELETED':
      return { ...createDefaultAuthState(), machineStatus: 'unauthenticated' };
    case 'SIGNED_OUT':
      return { ...createDefaultAuthState(), machineStatus: 'unauthenticated' };
    default:
      return state;
  }
}

export function reduceAuth(state: AppAuthState, event: AuthMachineEvent): AppAuthState {
  return authMachineReducer(state, event);
}

export interface AuthRouteState {
  hasSeenWelcome: boolean;
  onboardingCompleted: boolean;
  onboardingStep?: number | string;
}

export function resolveAuthRoute(auth: AppAuthState, route: AuthRouteState): string {
  const onboardingTarget = `/(onboarding)/step/${route.onboardingStep ?? 1}`;
  if (auth.machineStatus === 'initializing' || auth.machineStatus === 'authenticating') {
    return '/';
  }
  switch (auth.machineStatus) {
    case 'guest':
      return route.onboardingCompleted ? '/home' : onboardingTarget;
    case 'pending_email_verification':
      return '/(auth)/verify-email';
    case 'authenticated':
    case 'onboarding_incomplete':
      return route.onboardingCompleted ? '/home' : onboardingTarget;
    case 'onboarding_completed':
      return '/home';
    case 'offline_authenticated':
      return route.onboardingCompleted ? '/home' : onboardingTarget;
    case 'account_deletion_pending':
      return '/settings/account';
    case 'session_expired':
      return '/(auth)/sign-in';
    case 'reauthentication_required':
      return '/(auth)/sign-in';
    case 'auth_error':
      return '/(auth)/sign-in';
    case 'unauthenticated':
    default:
      return route.hasSeenWelcome ? '/(auth)/sign-in' : '/(auth)/welcome';
  }
}

export function createInitialAuthState(): AppAuthState {
  return createDefaultAuthState();
}
