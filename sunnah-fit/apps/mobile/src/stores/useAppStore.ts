import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import {
  DEFAULT_DASHBOARD_LAYOUT,
  type DashboardCardSetting,
  type MembershipTier,
  type NotificationPreferences,
  type OnboardingData,
  type OnboardingProgress,
  type PrivacyPreferences,
  type ThemePreference,
  type UserGoals,
  type UserPreferences,
  type UserProfile,
} from '@sunnahfit/shared';
import type { DashboardCardId } from '@sunnahfit/design-tokens';
import { sqliteStateStorage } from '@/database/localDb';
import { STORAGE_KEYS } from '@/constants';
import { mobileConfig } from '@/config';
import {
  applyOnboardingCompletion,
  createDefaultAuthState,
  createDefaultOnboarding,
  createDefaultPersistedState,
  createDefaultPreferences,
  createDefaultProfile,
  normalizeDashboardLayout,
  sanitizePersistedState,
  type AppAuthState,
  type DevFlags,
  type PersistedAppState,
} from '@/services/persistence';

export interface PreferencesPatch {
  theme?: ThemePreference;
  units?: UserPreferences['units'];
  language?: UserPreferences['language'];
  weekStartsOn?: 0 | 1 | 6;
  reducedMotion?: boolean;
  hapticsEnabled?: boolean;
  soundEnabled?: boolean;
  notificationsEnabled?: boolean;
  ramadanModeEnabled?: boolean;
  hijriDateEnabled?: boolean;
  dashboardLayout?: DashboardCardSetting[];
  notificationPrefs?: Partial<NotificationPreferences>;
  privacyPrefs?: Partial<PrivacyPreferences>;
}

interface AppStore extends PersistedAppState {
  hydrated: boolean;
  setHydrated: (value: boolean) => void;
  markWelcomeSeen: () => void;
  setAuthState: (auth: AppAuthState) => void;
  applyAuthPatch: (patch: Partial<AppAuthState>) => void;
  resetSessionData: () => void;
  signIn: (input: { userId: string; email: string; displayName: string; isDemo: boolean }) => void;
  signOut: () => void;
  updateProfile: (patch: Partial<UserProfile>) => void;
  updatePreferences: (patch: PreferencesPatch) => void;
  setTheme: (theme: ThemePreference) => void;
  setUnits: (units: UserPreferences['units']) => void;
  setRamadanMode: (enabled: boolean) => void;
  setDashboardLayout: (layout: DashboardCardSetting[]) => void;
  toggleDashboardCard: (id: DashboardCardId) => void;
  moveDashboardCard: (id: DashboardCardId, direction: 'up' | 'down') => void;
  resetDashboardLayout: () => void;
  setOnboardingProgress: (progress: OnboardingProgress) => void;
  updateOnboardingData: (patch: Partial<OnboardingData>) => void;
  goToOnboardingStep: (step: number, stepId?: string) => void;
  completeOnboarding: () => void;
  resetOnboarding: () => void;
  updateGoals: (patch: Partial<UserGoals>) => void;
  setSimulatedMembership: (tier: MembershipTier) => void;
  setDevFlag: <K extends keyof DevFlags>(key: K, value: DevFlags[K]) => void;
  resetDevFlags: () => void;
  resetLocalState: () => void;
}

const DEFAULTS = createDefaultPersistedState();

export const useAppStore = create<AppStore>()(
  persist(
    (set, get) => ({
      ...DEFAULTS,
      hydrated: false,
      setHydrated: (value) => set({ hydrated: value }),
      markWelcomeSeen: () => set({ hasSeenWelcome: true }),
      setAuthState: (auth) => set({ auth }),
      applyAuthPatch: (patch) => set((state) => ({ auth: { ...state.auth, ...patch } })),
      resetSessionData: () =>
        set({
          profile: createDefaultProfile(),
          preferences: createDefaultPreferences(),
          onboarding: createDefaultOnboarding(),
          goals: createDefaultPersistedState().goals,
          simulatedMembership: 'free',
          devFlags: { simulateEmptyStates: false, simulateNetworkErrors: false, simulateOffline: false },
        }),
      signIn: ({ userId, email, displayName, isDemo }) =>
        set((state) => ({
          auth: {
            ...state.auth,
            status: 'signedIn',
            machineStatus: isDemo ? 'onboarding_incomplete' : 'onboarding_incomplete',
            mode: isDemo ? 'demo' : 'account',
            userId,
            email,
            displayName,
            preferredName: displayName,
            emailVerified: isDemo,
            isDemo,
            isGuest: false,
            guestId: null,
            lastError: null,
          },
          profile: {
            ...state.profile,
            userId,
            email,
            displayName,
            updatedAt: new Date().toISOString(),
          },
        })),
      signOut: () =>
        set((state) => ({
          auth: { ...createDefaultAuthState(), machineStatus: 'unauthenticated' },
          profile: { ...state.profile, userId: 'local-demo-user', email: '', displayName: 'Friend' },
        })),
      updateProfile: (patch) =>
        set((state) => ({
          profile: {
            ...state.profile,
            ...patch,
            displayName: patch.displayName?.trim() ? patch.displayName.trim() : state.profile.displayName,
            updatedAt: new Date().toISOString(),
          },
        })),
      updatePreferences: (patch) =>
        set((state) => ({
          preferences: {
            ...state.preferences,
            ...patch,
            dashboardLayout: patch.dashboardLayout
              ? normalizeDashboardLayout(patch.dashboardLayout)
              : state.preferences.dashboardLayout,
            notificationPrefs: {
              ...state.preferences.notificationPrefs,
              ...(patch.notificationPrefs ?? {}),
            },
            privacyPrefs: { ...state.preferences.privacyPrefs, ...(patch.privacyPrefs ?? {}) },
            updatedAt: new Date().toISOString(),
          },
        })),
      setTheme: (theme) => get().updatePreferences({ theme }),
      setUnits: (units) => get().updatePreferences({ units }),
      setRamadanMode: (enabled) => get().updatePreferences({ ramadanModeEnabled: enabled }),
      setDashboardLayout: (layout) => get().updatePreferences({ dashboardLayout: normalizeDashboardLayout(layout) }),
      toggleDashboardCard: (id) =>
        set((state) => ({
          preferences: {
            ...state.preferences,
            dashboardLayout: state.preferences.dashboardLayout.map((card) =>
              card.id === id ? { ...card, visible: !card.visible } : card,
            ),
            updatedAt: new Date().toISOString(),
          },
        })),
      moveDashboardCard: (id, direction) =>
        set((state) => {
          const layout = [...state.preferences.dashboardLayout];
          const index = layout.findIndex((card) => card.id === id);
          const target = direction === 'up' ? index - 1 : index + 1;
          if (index < 0 || target < 0 || target >= layout.length) return state;
          const [item] = layout.splice(index, 1);
          if (!item) return state;
          layout.splice(target, 0, item);
          return {
            preferences: { ...state.preferences, dashboardLayout: layout, updatedAt: new Date().toISOString() },
          };
        }),
      resetDashboardLayout: () =>
        set((state) => ({
          preferences: {
            ...state.preferences,
            dashboardLayout: normalizeDashboardLayout(DEFAULT_DASHBOARD_LAYOUT),
            updatedAt: new Date().toISOString(),
          },
        })),
      setOnboardingProgress: (progress) => set({ onboarding: { ...progress, updatedAt: new Date().toISOString() } }),
      updateOnboardingData: (patch) =>
        set((state) => ({
          onboarding: {
            ...state.onboarding,
            data: { ...state.onboarding.data, ...patch },
            updatedAt: new Date().toISOString(),
          },
        })),
      goToOnboardingStep: (step, stepId) =>
        set((state) => ({
          onboarding: {
            ...state.onboarding,
            currentStep: Math.min(25, Math.max(1, step)),
            currentStepId: stepId ?? state.onboarding.currentStepId ?? 'welcome',
            flowVersion: 3,
            updatedAt: new Date().toISOString(),
          },
        })),
      completeOnboarding: () =>
        set((state) => {
          const completed = applyOnboardingCompletion(state);
          const signedIn = Boolean(completed.auth.userId) && completed.auth.mode != null;
          return {
            profile: completed.profile,
            goals: completed.goals,
            preferences: completed.preferences,
            onboarding: completed.onboarding,
            auth: signedIn
              ? { ...completed.auth, machineStatus: 'onboarding_completed' }
              : completed.auth,
          };
        }),
      resetOnboarding: () =>
        set((state) => ({
          onboarding: {
            ...createDefaultOnboarding(),
            data: { name: state.profile.displayName !== 'Friend' ? state.profile.displayName : undefined },
          },
        })),
      updateGoals: (patch) =>
        set((state) => ({
          goals: { ...state.goals, ...patch, isDemoTargets: true, updatedAt: new Date().toISOString() },
        })),
      setSimulatedMembership: (tier) => {
        if (!mobileConfig.devToolsEnabled) return;
        set({ simulatedMembership: tier });
      },
      setDevFlag: (key, value) => {
        if (!mobileConfig.devToolsEnabled) return;
        set((state) => ({ devFlags: { ...state.devFlags, [key]: value } }));
      },
      resetDevFlags: () =>
        set({ devFlags: { simulateEmptyStates: false, simulateNetworkErrors: false, simulateOffline: false } }),
      resetLocalState: () => set({ ...createDefaultPersistedState(), hydrated: true }),
    }),
    {
      name: STORAGE_KEYS.appStore,
      version: 1,
      storage: createJSONStorage(() => sqliteStateStorage),
      partialize: (state): PersistedAppState => ({
        auth: state.auth,
        hasSeenWelcome: state.hasSeenWelcome,
        profile: state.profile,
        preferences: state.preferences,
        onboarding: state.onboarding,
        goals: state.goals,
        simulatedMembership: state.simulatedMembership,
        devFlags: state.devFlags,
      }),
      merge: (persisted, current) => ({
        ...current,
        ...sanitizePersistedState(persisted),
      }),
      onRehydrateStorage: () => (state, error) => {
        if (!error && state) state.setHydrated(true);
        else useAppStore.setState({ hydrated: true });
      },
    },
  ),
);

export function createFreshStoreState(): PersistedAppState {
  return createDefaultPersistedState();
}

export { createDefaultPreferences, createDefaultProfile };
