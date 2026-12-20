import {
  DEFAULT_DASHBOARD_LAYOUT,
  DEFAULT_NOTIFICATION_PREFS,
  DEFAULT_PRIVACY_PREFS,
  DEMO_NUTRITION_TARGETS,
  SUPPORTED_LANGUAGES,
  type AuthMachineStatus,
  type DashboardCardSetting,
  type MembershipTier,
  type OnboardingProgress,
  type ThemePreference,
  type UserGoals,
  type UserPreferences,
  type UserProfile,
} from '@sunnahfit/shared';
import { DASHBOARD_CARDS, type DashboardCardId } from '@sunnahfit/design-tokens';

export type AuthMode = 'account' | 'guest' | 'demo' | null;

export interface AppAuthState {
  status: 'signedOut' | 'signedIn';
  machineStatus: AuthMachineStatus;
  mode: AuthMode;
  userId: string | null;
  email: string | null;
  displayName: string | null;
  preferredName: string | null;
  emailVerified: boolean;
  isDemo: boolean;
  isGuest: boolean;
  guestId: string | null;
  pendingEmail: string | null;
  pendingVerificationExpiresAt: string | null;
  sessionExpiresAt: string | null;
  lastError: string | null;
}

export function createDefaultAuthState(): AppAuthState {
  return {
    status: 'signedOut',
    machineStatus: 'initializing',
    mode: null,
    userId: null,
    email: null,
    displayName: null,
    preferredName: null,
    emailVerified: false,
    isDemo: false,
    isGuest: false,
    guestId: null,
    pendingEmail: null,
    pendingVerificationExpiresAt: null,
    sessionExpiresAt: null,
    lastError: null,
  };
}

const AUTH_MACHINE_STATUSES: AuthMachineStatus[] = [
  'initializing',
  'unauthenticated',
  'guest',
  'authenticating',
  'pending_email_verification',
  'authenticated',
  'onboarding_incomplete',
  'onboarding_completed',
  'session_expired',
  'reauthentication_required',
  'account_deletion_pending',
  'offline_authenticated',
  'auth_error',
];

export interface DevFlags {
  simulateEmptyStates: boolean;
  simulateNetworkErrors: boolean;
  simulateOffline: boolean;
}

export interface PersistedAppState {
  auth: AppAuthState;
  hasSeenWelcome: boolean;
  profile: UserProfile;
  preferences: UserPreferences;
  onboarding: OnboardingProgress;
  goals: UserGoals;
  simulatedMembership: MembershipTier;
  devFlags: DevFlags;
}

const DEFAULT_AVATAR_COLOR = '#007A50';

export function createDefaultGoals(now = new Date().toISOString()): UserGoals {
  return {
    objective: 'general_wellness',
    targetWeightKg: 74,
    weeklyWorkoutTarget: DEMO_NUTRITION_TARGETS.weeklyWorkoutTarget,
    dailyCalorieTarget: DEMO_NUTRITION_TARGETS.dailyCalorieTarget,
    proteinTargetG: DEMO_NUTRITION_TARGETS.proteinTargetG,
    carbTargetG: DEMO_NUTRITION_TARGETS.carbTargetG,
    fatTargetG: DEMO_NUTRITION_TARGETS.fatTargetG,
    waterTargetMl: DEMO_NUTRITION_TARGETS.waterTargetMl,
    isDemoTargets: true,
    updatedAt: now,
  };
}

export function createDefaultPreferences(now = new Date().toISOString()): UserPreferences {
  return {
    theme: 'system',
    units: 'metric',
    language: 'en',
    weekStartsOn: 0,
    reducedMotion: false,
    hapticsEnabled: true,
    soundEnabled: true,
    notificationsEnabled: false,
    ramadanModeEnabled: false,
    hijriDateEnabled: true,
    dashboardLayout: DEFAULT_DASHBOARD_LAYOUT.map((card) => ({ ...card })),
    notificationPrefs: { ...DEFAULT_NOTIFICATION_PREFS },
    privacyPrefs: { ...DEFAULT_PRIVACY_PREFS },
    updatedAt: now,
  };
}

export function createDefaultProfile(now = new Date().toISOString()): UserProfile {
  return {
    id: 'local-profile',
    userId: 'local-demo-user',
    email: '',
    displayName: 'Friend',
    avatarColor: DEFAULT_AVATAR_COLOR,
    timezone: 'UTC',
    locale: 'en',
    hijriOffsetDays: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export function createDefaultOnboarding(now = new Date().toISOString()): OnboardingProgress {
  return {
    currentStep: 1,
    currentStepId: 'welcome',
    completed: false,
    data: {},
    flowVersion: 3,
    updatedAt: now,
  };
}

export function createDefaultPersistedState(now = new Date().toISOString()): PersistedAppState {
  return {
    auth: createDefaultAuthState(),
    hasSeenWelcome: false,
    profile: createDefaultProfile(now),
    preferences: createDefaultPreferences(now),
    onboarding: createDefaultOnboarding(now),
    goals: createDefaultGoals(now),
    simulatedMembership: 'free',
    devFlags: { simulateEmptyStates: false, simulateNetworkErrors: false, simulateOffline: false },
  };
}

export function normalizeDashboardLayout(layout: unknown): DashboardCardSetting[] {
  const defaults = DEFAULT_DASHBOARD_LAYOUT.map((card) => ({ ...card }));
  if (!Array.isArray(layout)) return defaults;
  const validIds = new Set<string>(DASHBOARD_CARDS);
  const seen = new Set<string>();
  const normalized: DashboardCardSetting[] = [];
  for (const item of layout) {
    if (!item || typeof item !== 'object') continue;
    const candidate = item as { id?: unknown; visible?: unknown };
    if (typeof candidate.id !== 'string' || !validIds.has(candidate.id) || seen.has(candidate.id)) continue;
    seen.add(candidate.id);
    normalized.push({ id: candidate.id as DashboardCardId, visible: candidate.visible !== false });
  }
  for (const fallback of defaults) {
    if (!seen.has(fallback.id)) normalized.push(fallback);
  }
  return normalized;
}

function isTheme(value: unknown): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark';
}

function isMembership(value: unknown): value is MembershipTier {
  return value === 'free' || value === 'monthly' || value === 'annual' || value === 'ramadan_pass';
}

/**
 * Merges unknown persisted JSON with defaults. This makes theme, units,
 * onboarding progress and preferences resilient across app upgrades and
 * corrupted local state.
 */
export function sanitizePersistedState(raw: unknown, now = new Date().toISOString()): PersistedAppState {
  const defaults = createDefaultPersistedState(now);
  if (!raw || typeof raw !== 'object') return defaults;
  const input = raw as Partial<PersistedAppState> & Record<string, unknown>;
  const authInput = (input.auth ?? {}) as Partial<AppAuthState>;
  const profileInput = (input.profile ?? {}) as Partial<UserProfile>;
  const prefsInput = (input.preferences ?? {}) as Partial<UserPreferences>;
  const onboardingInput = (input.onboarding ?? {}) as Partial<OnboardingProgress>;
  const goalsInput = (input.goals ?? {}) as Partial<UserGoals>;
  const devInput = (input.devFlags ?? {}) as Partial<DevFlags>;
  const language = SUPPORTED_LANGUAGES.some((languageOption) => languageOption.code === prefsInput.language)
    ? (prefsInput.language as UserPreferences['language'])
    : defaults.preferences.language;
  const weekStartsOn =
    prefsInput.weekStartsOn === 1 || prefsInput.weekStartsOn === 6 ? prefsInput.weekStartsOn : 0;
  const currentStep =
    typeof onboardingInput.currentStep === 'number' && onboardingInput.currentStep >= 1 && onboardingInput.currentStep <= 25
      ? Math.round(onboardingInput.currentStep)
      : 1;
  const rawAuth = authInput as Partial<AppAuthState> & Record<string, unknown>;
  const legacySignedIn = authInput.status === 'signedIn';
  const machineStatus = AUTH_MACHINE_STATUSES.includes(rawAuth.machineStatus as AuthMachineStatus)
    ? (rawAuth.machineStatus as AuthMachineStatus)
    : legacySignedIn
      ? 'offline_authenticated'
      : 'initializing';
  const mode: AuthMode =
    rawAuth.mode === 'account' || rawAuth.mode === 'guest' || rawAuth.mode === 'demo'
      ? rawAuth.mode
      : rawAuth.isGuest
        ? 'guest'
        : rawAuth.isDemo
          ? 'demo'
          : legacySignedIn
            ? 'account'
            : null;
  const auth: AppAuthState = {
    status: legacySignedIn || mode ? 'signedIn' : 'signedOut',
    machineStatus,
    mode,
    userId: typeof authInput.userId === 'string' ? authInput.userId : null,
    email: typeof authInput.email === 'string' ? authInput.email : null,
    displayName: typeof authInput.displayName === 'string' ? authInput.displayName : null,
    preferredName: typeof rawAuth.preferredName === 'string' ? rawAuth.preferredName : null,
    emailVerified: rawAuth.emailVerified === true,
    isDemo: authInput.isDemo === true || mode === 'demo',
    isGuest: mode === 'guest',
    guestId: typeof rawAuth.guestId === 'string' ? rawAuth.guestId : null,
    pendingEmail: typeof rawAuth.pendingEmail === 'string' ? rawAuth.pendingEmail : null,
    pendingVerificationExpiresAt:
      typeof rawAuth.pendingVerificationExpiresAt === 'string' ? rawAuth.pendingVerificationExpiresAt : null,
    sessionExpiresAt: typeof rawAuth.sessionExpiresAt === 'string' ? rawAuth.sessionExpiresAt : null,
    lastError: typeof rawAuth.lastError === 'string' ? rawAuth.lastError : null,
  };
  return {
    auth,
    hasSeenWelcome: input.hasSeenWelcome === true,
    profile: {
      ...defaults.profile,
      ...profileInput,
      id: defaults.profile.id,
      userId: defaults.profile.userId,
      displayName: typeof profileInput.displayName === 'string' && profileInput.displayName.trim() ? profileInput.displayName : defaults.profile.displayName,
      preferredName: typeof profileInput.preferredName === 'string' ? profileInput.preferredName : undefined,
      countryCode: typeof profileInput.countryCode === 'string' ? profileInput.countryCode.toUpperCase() : undefined,
      avatarUrl: typeof profileInput.avatarUrl === 'string' ? profileInput.avatarUrl : undefined,
      avatarLocalUri: typeof profileInput.avatarLocalUri === 'string' ? profileInput.avatarLocalUri : undefined,
      email: typeof profileInput.email === 'string' ? profileInput.email : defaults.profile.email,
      avatarColor: typeof profileInput.avatarColor === 'string' ? profileInput.avatarColor : DEFAULT_AVATAR_COLOR,
      timezone: typeof profileInput.timezone === 'string' ? profileInput.timezone : 'UTC',
      locale: language,
      hijriOffsetDays: typeof profileInput.hijriOffsetDays === 'number' ? profileInput.hijriOffsetDays : 0,
    },
    preferences: {
      ...defaults.preferences,
      ...prefsInput,
      theme: isTheme(prefsInput.theme) ? prefsInput.theme : defaults.preferences.theme,
      units: prefsInput.units === 'imperial' ? 'imperial' : 'metric',
      language,
      weekStartsOn,
      ramadanModeEnabled: prefsInput.ramadanModeEnabled === true,
      hijriDateEnabled: prefsInput.hijriDateEnabled !== false,
      dashboardLayout: normalizeDashboardLayout(prefsInput.dashboardLayout),
      notificationPrefs: { ...defaults.preferences.notificationPrefs, ...(prefsInput.notificationPrefs ?? {}) },
      privacyPrefs: { ...defaults.preferences.privacyPrefs, ...(prefsInput.privacyPrefs ?? {}) },
    },
    onboarding: {
      currentStep,
      currentStepId:
        typeof onboardingInput.currentStepId === 'string' && onboardingInput.currentStepId
          ? onboardingInput.currentStepId
          : 'welcome',
      completed: onboardingInput.completed === true,
      data: onboardingInput.data && typeof onboardingInput.data === 'object' ? onboardingInput.data : {},
      flowVersion: typeof onboardingInput.flowVersion === 'number' ? onboardingInput.flowVersion : 3,
      updatedAt: typeof onboardingInput.updatedAt === 'string' ? onboardingInput.updatedAt : now,
      ...(typeof onboardingInput.completedAt === 'string' ? { completedAt: onboardingInput.completedAt } : {}),
    },
    goals: {
      ...defaults.goals,
      ...goalsInput,
      isDemoTargets: true,
      updatedAt: typeof goalsInput.updatedAt === 'string' ? goalsInput.updatedAt : now,
    },
    simulatedMembership: isMembership(input.simulatedMembership) ? input.simulatedMembership : 'free',
    devFlags: {
      simulateEmptyStates: devInput.simulateEmptyStates === true,
      simulateNetworkErrors: devInput.simulateNetworkErrors === true,
      simulateOffline: devInput.simulateOffline === true,
    },
  };
}

export function serializePersistedState(state: PersistedAppState): string {
  return JSON.stringify(state);
}

export function deserializePersistedState(serialized: string | null, now = new Date().toISOString()): PersistedAppState {
  if (!serialized) return createDefaultPersistedState(now);
  try {
    return sanitizePersistedState(JSON.parse(serialized), now);
  } catch {
    return createDefaultPersistedState(now);
  }
}

/** Pure helper for applying onboarding progress to goals and profile on completion. */
export function applyOnboardingCompletion(state: PersistedAppState, now = new Date().toISOString()): PersistedAppState {
  const data = state.onboarding.data;
  const nextGoals: UserGoals = {
    ...state.goals,
    objective: data.goal ?? state.goals.objective,
    targetWeightKg: data.targetWeightKg ?? state.goals.targetWeightKg,
    weeklyWorkoutTarget: data.weeklyWorkoutFrequency ?? state.goals.weeklyWorkoutTarget,
    isDemoTargets: true,
    updatedAt: now,
  };
  const nextProfile: UserProfile = {
    ...state.profile,
    displayName: data.preferredName?.trim() || data.name?.trim() || state.profile.displayName,
    preferredName: data.preferredName?.trim() || data.name?.trim() || state.profile.preferredName,
    countryCode: data.countryCode ?? state.profile.countryCode,
    age: data.age ?? state.profile.age,
    gender: data.gender ?? state.profile.gender,
    heightCm: data.heightCm ?? state.profile.heightCm,
    locale: data.language ?? state.profile.locale,
    updatedAt: now,
  };
  return {
    ...state,
    profile: nextProfile,
    goals: {
      ...nextGoals,
      secondaryGoals: data.secondaryGoals ?? state.goals.secondaryGoals,
    },
    preferences: {
      ...state.preferences,
      units: data.units ?? state.preferences.units,
      language: data.language ?? state.preferences.language,
      ramadanModeEnabled: data.ramadanModeEnabled ?? state.preferences.ramadanModeEnabled,
      hijriDateEnabled: data.hijriCalendarEnabled ?? state.preferences.hijriDateEnabled,
      notificationPrefs: {
        ...state.preferences.notificationPrefs,
        ...Object.fromEntries(
          Object.entries(data.notificationPrefs ?? {}).filter((entry): entry is [string, boolean] => typeof entry[1] === 'boolean'),
        ),
      },
      updatedAt: now,
    },
    onboarding: {
      ...state.onboarding,
      completed: true,
      currentStep: 25,
      currentStepId: 'summary',
      flowVersion: 3,
      completedAt: now,
      updatedAt: now,
    },
  };
}
