import { index, integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { users } from './core';

const createdAt = () => integer('created_at', { mode: 'number' }).notNull();
const updatedAt = () => integer('updated_at', { mode: 'number' }).notNull();

export const weightLogs = sqliteTable(
  'weight_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    weightKg: real('weight_kg').notNull(),
    localDate: text('local_date').notNull(),
    timezone: text('timezone').notNull().default('UTC'),
    loggedAt: integer('logged_at', { mode: 'number' }).notNull(),
    note: text('note'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('weight_logs_user_date_unique').on(table.userId, table.localDate),
    index('weight_logs_user_logged_idx').on(table.userId, table.loggedAt),
  ],
);

export const bodyMeasurements = sqliteTable(
  'body_measurements',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    localDate: text('local_date').notNull(),
    timezone: text('timezone').notNull().default('UTC'),
    waistCm: real('waist_cm'),
    chestCm: real('chest_cm'),
    hipsCm: real('hips_cm'),
    armsCm: real('arms_cm'),
    thighsCm: real('thighs_cm'),
    bodyFatPercent: real('body_fat_percent'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [uniqueIndex('body_measurements_user_date_unique').on(table.userId, table.localDate)],
);

export const activityLogs = sqliteTable(
  'activity_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    localDate: text('local_date').notNull(),
    timezone: text('timezone').notNull().default('UTC'),
    steps: integer('steps').notNull().default(0),
    activeMinutes: integer('active_minutes').notNull().default(0),
    activeCalories: integer('active_calories').notNull().default(0),
    distanceKm: real('distance_km').notNull().default(0),
    source: text('source', { enum: ['demo', 'device', 'manual'] }).notNull().default('demo'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [uniqueIndex('activity_logs_user_date_unique').on(table.userId, table.localDate)],
);

export const sleepLogs = sqliteTable(
  'sleep_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    localDate: text('local_date').notNull(),
    timezone: text('timezone').notNull().default('UTC'),
    bedtime: text('bedtime').notNull(),
    wakeTime: text('wake_time').notNull(),
    durationMinutes: integer('duration_minutes').notNull(),
    quality: integer('quality').notNull().default(3),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [uniqueIndex('sleep_logs_user_date_unique').on(table.userId, table.localDate)],
);
