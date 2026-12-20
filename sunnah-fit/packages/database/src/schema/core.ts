import { index, integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import type { DashboardCardSetting, FitnessGoal, NotificationPreferences, OnboardingData, PrivacyPreferences } from '@sunnahfit/shared';

const createdAt = () => integer('created_at', { mode: 'number' }).notNull();
const updatedAt = () => integer('updated_at', { mode: 'number' }).notNull();

export const users = sqliteTable(
  'users',
  {
    id: text('id').primaryKey(),
    email: text('email').notNull(),
    emailVerified: integer('email_verified', { mode: 'boolean' }).notNull().default(false),
    passwordHash: text('password_hash'),
    name: text('name').notNull(),
    status: text('status', { enum: ['active', 'suspended', 'pending_deletion'] }).notNull().default('active'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [uniqueIndex('users_email_unique').on(table.email), index('users_status_idx').on(table.status)],
);

export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    tokenHash: text('token_hash').notNull(),
    expiresAt: integer('expires_at', { mode: 'number' }).notNull(),
    isDemo: integer('is_demo', { mode: 'boolean' }).notNull().default(false),
    revokedAt: integer('revoked_at', { mode: 'number' }),
    deviceId: text('device_id'),
    deviceName: text('device_name'),
    deviceType: text('device_type', { enum: ['mobile', 'tablet', 'desktop', 'unknown'] }).default('unknown'),
    platform: text('platform', { enum: ['ios', 'android', 'web', 'unknown'] }).default('unknown'),
    lastActiveAt: integer('last_active_at', { mode: 'number' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('sessions_token_hash_unique').on(table.tokenHash),
    index('sessions_user_idx').on(table.userId),
    index('sessions_expires_idx').on(table.expiresAt),
  ],
);

export const accounts = sqliteTable(
  'accounts',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provider: text('provider').notNull(),
    providerAccountId: text('provider_account_id').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('accounts_provider_account_unique').on(table.provider, table.providerAccountId),
    index('accounts_user_idx').on(table.userId),
  ],
);

export const verifications = sqliteTable(
  'verifications',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    valueHash: text('value_hash').notNull(),
    purpose: text('purpose', {
      enum: ['email_verify', 'password_reset', 'data_export', 'reauth'],
    }).notNull(),
    expiresAt: integer('expires_at', { mode: 'number' }).notNull(),
    consumedAt: integer('consumed_at', { mode: 'number' }),
    attempts: integer('attempts').notNull().default(0),
    lastAttemptAt: integer('last_attempt_at', { mode: 'number' }),
    createdAt: createdAt(),
  },
  (table) => [
    index('verifications_identifier_idx').on(table.identifier),
    index('verifications_expires_idx').on(table.expiresAt),
    index('verifications_lookup_idx').on(table.identifier, table.purpose),
  ],
);

export const userProfiles = sqliteTable(
  'user_profiles',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    displayName: text('display_name').notNull(),
    preferredName: text('preferred_name'),
    avatarUrl: text('avatar_url'),
    avatarColor: text('avatar_color'),
    countryCode: text('country_code'),
    gender: text('gender', { enum: ['male', 'female', 'prefer_not_to_say'] }),
    age: integer('age'),
    heightCm: integer('height_cm'),
    timezone: text('timezone').notNull().default('UTC'),
    locale: text('locale').notNull().default('en'),
    hijriOffsetDays: integer('hijri_offset_days').notNull().default(0),
    version: integer('version').notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [uniqueIndex('user_profiles_user_unique').on(table.userId)],
);

export const userPreferences = sqliteTable('user_preferences', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  theme: text('theme', { enum: ['system', 'light', 'dark'] }).notNull().default('system'),
  units: text('units', { enum: ['metric', 'imperial'] }).notNull().default('metric'),
  language: text('language').notNull().default('en'),
  weekStartsOn: integer('week_starts_on').notNull().default(0),
  reducedMotion: integer('reduced_motion', { mode: 'boolean' }).notNull().default(false),
  hapticsEnabled: integer('haptics_enabled', { mode: 'boolean' }).notNull().default(true),
  soundEnabled: integer('sound_enabled', { mode: 'boolean' }).notNull().default(true),
  notificationsEnabled: integer('notifications_enabled', { mode: 'boolean' }).notNull().default(false),
  ramadanModeEnabled: integer('ramadan_mode_enabled', { mode: 'boolean' }).notNull().default(false),
  hijriDateEnabled: integer('hijri_date_enabled', { mode: 'boolean' }).notNull().default(true),
  dashboardLayout: text('dashboard_layout', { mode: 'json' }).$type<DashboardCardSetting[]>().notNull(),
  notificationPrefs: text('notification_prefs', { mode: 'json' }).$type<NotificationPreferences>().notNull(),
  privacyPrefs: text('privacy_prefs', { mode: 'json' }).$type<PrivacyPreferences>().notNull(),
  version: integer('version').notNull().default(1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const onboardingProgress = sqliteTable('onboarding_progress', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  currentStep: integer('current_step').notNull().default(1),
  currentStepId: text('current_step_id'),
  completed: integer('completed', { mode: 'boolean' }).notNull().default(false),
  data: text('data', { mode: 'json' }).$type<OnboardingData>().notNull(),
  flowVersion: integer('flow_version').notNull().default(3),
  version: integer('version').notNull().default(1),
  completedAt: integer('completed_at', { mode: 'number' }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const userGoals = sqliteTable(
  'user_goals',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    objective: text('objective').notNull(),
    secondaryGoals: text('secondary_goals', { mode: 'json' }).$type<FitnessGoal[]>(),
    targetWeightKg: real('target_weight_kg'),
    weeklyWorkoutTarget: integer('weekly_workout_target').notNull().default(4),
    dailyCalorieTarget: integer('daily_calorie_target').notNull().default(2200),
    proteinTargetG: integer('protein_target_g').notNull().default(150),
    carbTargetG: integer('carb_target_g').notNull().default(250),
    fatTargetG: integer('fat_target_g').notNull().default(67),
    waterTargetMl: integer('water_target_ml').notNull().default(2500),
    isDemoTargets: integer('is_demo_targets', { mode: 'boolean' }).notNull().default(true),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    version: integer('version').notNull().default(1),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index('user_goals_user_idx').on(table.userId, table.isActive)],
);

export const userConsents = sqliteTable(
  'user_consents',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    consentType: text('consent_type').notNull(),
    granted: integer('granted', { mode: 'boolean' }).notNull(),
    version: text('version').notNull(),
    source: text('source').notNull().default('app'),
    grantedAt: integer('granted_at', { mode: 'number' }),
    revokedAt: integer('revoked_at', { mode: 'number' }),
    createdAt: createdAt(),
  },
  (table) => [
    index('user_consents_user_idx').on(table.userId),
    index('user_consents_lookup_idx').on(table.userId, table.consentType, table.version),
  ],
);
