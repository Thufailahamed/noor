import {
  DEFAULT_DASHBOARD_LAYOUT,
  DEFAULT_NOTIFICATION_PREFS,
  DEFAULT_PRIVACY_PREFS,
  type DashboardCardSetting,
  type NotificationPreferences,
  type OnboardingData,
  type PrivacyPreferences,
  type UserPreferences,
} from '@sunnahfit/shared';

export const DEMO_USER_ID = '11111111-1111-4111-8111-111111111111';
export const DEMO_USER_EMAIL = 'demo@sunnahfit.example';
export const DEMO_USER_NAME = 'Thufail';

export const DEFAULT_PREFERENCES: Omit<UserPreferences, 'updatedAt'> = {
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
};

export function defaultDashboardLayout(): DashboardCardSetting[] {
  return DEFAULT_DASHBOARD_LAYOUT.map((card) => ({ ...card }));
}

export function defaultNotificationPrefs(): NotificationPreferences {
  return { ...DEFAULT_NOTIFICATION_PREFS };
}

export function defaultPrivacyPrefs(): PrivacyPreferences {
  return { ...DEFAULT_PRIVACY_PREFS };
}

export const DEFAULT_ONBOARDING_DATA: OnboardingData = {};

export const DEFAULT_GOALS = {
  objective: 'general_wellness',
  targetWeightKg: 74,
  weeklyWorkoutTarget: 4,
  dailyCalorieTarget: 2200,
  proteinTargetG: 150,
  carbTargetG: 250,
  fatTargetG: 67,
  waterTargetMl: 2500,
  isDemoTargets: true,
} as const;

export const DEFAULT_PRAYER_VISIBILITY = {
  fajr: true,
  dhuhr: true,
  asr: true,
  maghrib: true,
  isha: true,
};

export const DEFAULT_FASTING_PREFS = {
  ramadanModeEnabled: false,
  preferredFastingDays: ['ramadan', 'monday_thursday'],
  showNonFastingDays: true,
  showSuhoorReminder: true,
  showIftarReminder: true,
};

export function defaultPreferencesRow(now: number) {
  return {
    ...DEFAULT_PREFERENCES,
    dashboardLayout: defaultDashboardLayout(),
    notificationPrefs: defaultNotificationPrefs(),
    privacyPrefs: defaultPrivacyPrefs(),
    createdAt: now,
    updatedAt: now,
  };
}
