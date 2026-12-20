import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { users } from './core';

const createdAt = () => integer('created_at', { mode: 'number' }).notNull();
const updatedAt = () => integer('updated_at', { mode: 'number' }).notNull();

export const prayerPreferences = sqliteTable('prayer_preferences', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  calculationMethod: text('calculation_method').notNull().default('muslim_world_league'),
  asrMethod: text('asr_method', { enum: ['standard', 'hanafi'] }).notNull().default('standard'),
  locationName: text('location_name').notNull().default('Makkah (sample)'),
  latitude: text('latitude'),
  longitude: text('longitude'),
  timezone: text('timezone').notNull().default('UTC'),
  hijriOffsetDays: integer('hijri_offset_days').notNull().default(0),
  prayerVisibility: text('prayer_visibility', { mode: 'json' }).$type<Record<string, boolean>>().notNull(),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(false),
  schedulingAware: integer('scheduling_aware', { mode: 'boolean' }).notNull().default(false),
  showOnDashboard: integer('show_on_dashboard', { mode: 'boolean' }).notNull().default(true),
  remindersEnabled: integer('reminders_enabled', { mode: 'boolean' }).notNull().default(false),
  timeDisplayEnabled: integer('time_display_enabled', { mode: 'boolean' }).notNull().default(true),
  manualAdjustmentMinutes: integer('manual_adjustment_minutes').notNull().default(0),
  cityMode: text('city_mode').notNull().default('manual_city'),
  hijriCalendarEnabled: integer('hijri_calendar_enabled', { mode: 'boolean' }).notNull().default(true),
  version: integer('version').notNull().default(1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const fastingPreferences = sqliteTable('fasting_preferences', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  ramadanModeEnabled: integer('ramadan_mode_enabled', { mode: 'boolean' }).notNull().default(false),
  preferredFastingDays: text('preferred_fasting_days', { mode: 'json' }).$type<string[]>().notNull(),
  showNonFastingDays: integer('show_non_fasting_days', { mode: 'boolean' }).notNull().default(true),
  showSuhoorReminder: integer('show_suhoor_reminder', { mode: 'boolean' }).notNull().default(true),
  showIftarReminder: integer('show_iftar_reminder', { mode: 'boolean' }).notNull().default(true),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(false),
  schedule: text('schedule', { mode: 'json' }).$type<string[]>(),
  version: integer('version').notNull().default(1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const fastingLogs = sqliteTable(
  'fasting_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    localDate: text('local_date').notNull(),
    timezone: text('timezone').notNull().default('UTC'),
    fastingType: text('fasting_type', {
      enum: ['ramadan', 'monday_thursday', 'white_days', 'shawwal', 'arafah', 'ashura', 'makeup', 'custom'],
    }).notNull(),
    status: text('status', { enum: ['planned', 'fasted', 'not_fasted', 'excused'] }).notNull().default('planned'),
    suhoorLogged: integer('suhoor_logged', { mode: 'boolean' }).notNull().default(false),
    iftarLogged: integer('iftar_logged', { mode: 'boolean' }).notNull().default(false),
    note: text('note'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('fasting_logs_user_date_type_unique').on(table.userId, table.localDate, table.fastingType),
    index('fasting_logs_user_date_idx').on(table.userId, table.localDate),
  ],
);

export const ramadanPreferences = sqliteTable('ramadan_preferences', {
  userId: text('user_id')
    .primaryKey()
    .references(() => users.id, { onDelete: 'cascade' }),
  year: integer('year').notNull(),
  ramadanDay: integer('ramadan_day').notNull().default(1),
  totalDays: integer('total_days').notNull().default(30),
  startDate: text('start_date').notNull(),
  suhoorEndTime: text('suhoor_end_time').notNull().default('05:10'),
  iftarTime: text('iftar_time').notNull().default('18:12'),
  timezone: text('timezone').notNull().default('UTC'),
  enabled: integer('enabled', { mode: 'boolean' }).notNull().default(false),
  focus: text('focus', { mode: 'json' }).$type<string[]>(),
  workoutPeriods: text('workout_periods', { mode: 'json' }).$type<string[]>(),
  nonFastingDays: text('non_fasting_days', { mode: 'json' }).$type<number[]>(),
  suhoorReminders: integer('suhoor_reminders', { mode: 'boolean' }).notNull().default(true),
  iftarReminders: integer('iftar_reminders', { mode: 'boolean' }).notNull().default(true),
  version: integer('version').notNull().default(1),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});
