import { index, integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import type { NotificationPreferences as NotificationCategoryPreferences } from '@sunnahfit/shared';
import { users } from './core';

const createdAt = () => integer('created_at', { mode: 'number' }).notNull();
const updatedAt = () => integer('updated_at', { mode: 'number' }).notNull();

export const onboardingAnswers = sqliteTable(
  'onboarding_answers',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    stepId: text('step_id').notNull(),
    stepNumber: integer('step_number').notNull().default(1),
    answer: text('answer', { mode: 'json' }).$type<unknown>().notNull(),
    completed: integer('completed', { mode: 'boolean' }).notNull().default(false),
    skipped: integer('skipped', { mode: 'boolean' }).notNull().default(false),
    version: integer('version').notNull().default(1),
    answeredAt: integer('answered_at', { mode: 'number' }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('onboarding_answers_user_step_unique').on(table.userId, table.stepId),
    index('onboarding_answers_user_idx').on(table.userId),
  ],
);

export const userMeasurements = sqliteTable('user_measurements', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  heightCm: real('height_cm'),
  currentWeightKg: real('current_weight_kg'),
  targetWeightKg: real('target_weight_kg'),
  waistCm: real('waist_cm'),
  chestCm: real('chest_cm'),
  hipsCm: real('hips_cm'),
  armsCm: real('arms_cm'),
  thighsCm: real('thighs_cm'),
  bodyFatPercent: real('body_fat_percent'),
  sourceUnits: text('source_units').notNull().default('metric'),
  measuredAt: integer('measured_at', { mode: 'number' }),
  version: integer('version').notNull().default(1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const trainingPreferences = sqliteTable('training_preferences', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  experience: text('experience'),
  activityLevel: text('activity_level'),
  preferredTraining: text('preferred_training', { mode: 'json' }).$type<string[]>(),
  preferredLocation: text('preferred_location'),
  weeklyWorkoutFrequency: integer('weekly_workout_frequency'),
  workoutDurationMinutes: integer('workout_duration_minutes'),
  customDurationMinutes: integer('custom_duration_minutes'),
  preferredWorkoutDays: text('preferred_workout_days', { mode: 'json' }).$type<number[]>(),
  preferredWorkoutTime: text('preferred_workout_time'),
  scheduleFlexible: integer('schedule_flexible', { mode: 'boolean' }).notNull().default(true),
  constraints: text('constraints', { mode: 'json' }).$type<string[]>(),
  version: integer('version').notNull().default(1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const userEquipment = sqliteTable('user_equipment', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  equipment: text('equipment', { mode: 'json' }).$type<string[]>().notNull(),
  noEquipment: integer('no_equipment', { mode: 'boolean' }).notNull().default(false),
  version: integer('version').notNull().default(1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const dietaryPreferences = sqliteTable('dietary_preferences', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  dietPreferences: text('diet_preferences', { mode: 'json' }).$type<string[]>().notNull(),
  dislikedIngredients: text('disliked_ingredients', { mode: 'json' }).$type<string[]>(),
  cookingPreferences: text('cooking_preferences', { mode: 'json' }).$type<string[]>(),
  foodBudget: text('food_budget'),
  weeklyBudget: real('weekly_budget'),
  budgetCurrency: text('budget_currency'),
  budgetPeriod: text('budget_period'),
  mealsPerDay: integer('meals_per_day'),
  version: integer('version').notNull().default(1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const dietaryRestrictions = sqliteTable(
  'dietary_restrictions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    restrictionType: text('restriction_type', {
      enum: ['allergy', 'intolerance', 'religious', 'preference', 'professional_guidance'],
    }).notNull(),
    value: text('value').notNull(),
    structuredNote: text('structured_note'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('dietary_restrictions_user_type_value_unique').on(table.userId, table.restrictionType, table.value),
    index('dietary_restrictions_user_idx').on(table.userId),
  ],
);

export const cuisinePreferences = sqliteTable('cuisine_preferences', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  cuisines: text('cuisines', { mode: 'json' }).$type<string[]>().notNull(),
  version: integer('version').notNull().default(1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const dailySchedules = sqliteTable('daily_schedules', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  wakeTime: text('wake_time'),
  bedtime: text('bedtime'),
  workHoursStart: text('work_hours_start'),
  workHoursEnd: text('work_hours_end'),
  studyHoursStart: text('study_hours_start'),
  studyHoursEnd: text('study_hours_end'),
  mealTimes: text('meal_times', { mode: 'json' }).$type<Record<string, string | undefined>>(),
  dailyStepGoal: integer('daily_step_goal'),
  hydrationReminders: integer('hydration_reminders', { mode: 'boolean' }).notNull().default(true),
  workoutReminders: integer('workout_reminders', { mode: 'boolean' }).notNull().default(true),
  timezone: text('timezone').notNull().default('UTC'),
  spansMidnight: integer('spans_midnight', { mode: 'boolean' }).notNull().default(false),
  version: integer('version').notNull().default(1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const notificationPreferences = sqliteTable('notification_preferences', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  categories: text('categories', { mode: 'json' }).$type<NotificationCategoryPreferences>().notNull(),
  permissionStatus: text('permission_status').notNull().default('undetermined'),
  permissionAskedAt: integer('permission_asked_at', { mode: 'number' }),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(false),
  version: integer('version').notNull().default(1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const userDevices = sqliteTable(
  'user_devices',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    deviceIdentifierHash: text('device_identifier_hash').notNull(),
    deviceName: text('device_name'),
    deviceType: text('device_type', { enum: ['mobile', 'tablet', 'desktop', 'unknown'] })
      .notNull()
      .default('unknown'),
    platform: text('platform', { enum: ['ios', 'android', 'web', 'unknown'] }).notNull().default('unknown'),
    lastActiveAt: integer('last_active_at', { mode: 'number' }).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('user_devices_user_identifier_unique').on(table.userId, table.deviceIdentifierHash),
    index('user_devices_user_idx').on(table.userId),
  ],
);

export const profileAssets = sqliteTable(
  'profile_assets',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind').notNull().default('avatar'),
    objectKey: text('object_key').notNull(),
    contentType: text('content_type').notNull(),
    sizeBytes: integer('size_bytes').notNull(),
    width: integer('width'),
    height: integer('height'),
    checksum: text('checksum'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    deletedAt: integer('deleted_at', { mode: 'number' }),
  },
  (table) => [
    uniqueIndex('profile_assets_object_key_unique').on(table.objectKey),
    index('profile_assets_user_kind_idx').on(table.userId, table.kind),
  ],
);

export const securityEvents = sqliteTable(
  'security_events',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    eventType: text('event_type').notNull(),
    metadata: text('metadata', { mode: 'json' }).$type<Record<string, unknown>>(),
    requestId: text('request_id'),
    createdAt: createdAt(),
  },
  (table) => [
    index('security_events_user_created_idx').on(table.userId, table.createdAt),
    index('security_events_type_created_idx').on(table.eventType, table.createdAt),
  ],
);

export const syncOperations = sqliteTable(
  'sync_operations',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    clientOperationId: text('client_operation_id').notNull(),
    entity: text('entity').notNull(),
    operation: text('operation').notNull(),
    payloadHash: text('payload_hash'),
    status: text('status', { enum: ['pending', 'processed', 'failed'] }).notNull().default('processed'),
    result: text('result', { mode: 'json' }).$type<Record<string, unknown>>(),
    retryCount: integer('retry_count').notNull().default(0),
    createdAt: createdAt(),
    processedAt: integer('processed_at', { mode: 'number' }),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('sync_operations_user_client_unique').on(table.userId, table.clientOperationId),
    index('sync_operations_user_status_idx').on(table.userId, table.status),
  ],
);

export const accountDeletionRequests = sqliteTable(
  'account_deletion_requests',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    status: text('status', { enum: ['pending', 'processing', 'completed', 'failed', 'cancelled'] })
      .notNull()
      .default('pending'),
    confirmationMethod: text('confirmation_method').notNull().default('password'),
    failureCode: text('failure_code'),
    requestedAt: integer('requested_at', { mode: 'number' }).notNull(),
    processedAt: integer('processed_at', { mode: 'number' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index('account_deletion_requests_user_idx').on(table.userId, table.requestedAt)],
);
