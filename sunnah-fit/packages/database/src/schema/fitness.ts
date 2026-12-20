import { index, integer, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { users } from './core';

const createdAt = () => integer('created_at', { mode: 'number' }).notNull();
const updatedAt = () => integer('updated_at', { mode: 'number' }).notNull();

export const muscleGroups = sqliteTable(
  'muscle_groups',
  {
    id: text('id').primaryKey(),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    bodyRegion: text('body_region', { enum: ['upper', 'lower', 'core', 'full_body', 'mobility'] }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [uniqueIndex('muscle_groups_slug_unique').on(table.slug)],
);

export const exercises = sqliteTable(
  'exercises',
  {
    id: text('id').primaryKey(),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    description: text('description').notNull(),
    primaryMuscleGroup: text('primary_muscle_group')
      .notNull()
      .references(() => muscleGroups.slug, { onDelete: 'restrict' }),
    secondaryMuscleGroups: text('secondary_muscle_groups', { mode: 'json' }).$type<string[]>().notNull(),
    equipment: text('equipment', {
      enum: ['none', 'mat', 'dumbbells', 'resistance_bands', 'kettlebell', 'pull_up_bar', 'bench', 'full_gym'],
    }).notNull(),
    difficulty: text('difficulty', { enum: ['beginner', 'intermediate', 'advanced'] }).notNull(),
    instructions: text('instructions', { mode: 'json' }).$type<string[]>().notNull(),
    tips: text('tips', { mode: 'json' }).$type<string[]>().notNull(),
    mediaKey: text('media_key'),
    isSeed: integer('is_seed', { mode: 'boolean' }).notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('exercises_slug_unique').on(table.slug),
    index('exercises_muscle_idx').on(table.primaryMuscleGroup),
    index('exercises_equipment_idx').on(table.equipment),
    index('exercises_difficulty_idx').on(table.difficulty),
  ],
);

export const workoutPrograms = sqliteTable(
  'workout_programs',
  {
    id: text('id').primaryKey(),
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    goal: text('goal').notNull(),
    level: text('level', { enum: ['beginner', 'intermediate', 'advanced'] }).notNull(),
    location: text('location', { enum: ['home', 'gym', 'outdoors'] }).notNull(),
    durationWeeks: integer('duration_weeks').notNull(),
    sessionsPerWeek: integer('sessions_per_week').notNull(),
    isRamadan: integer('is_ramadan', { mode: 'boolean' }).notNull().default(false),
    coverKey: text('cover_key').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [uniqueIndex('workout_programs_slug_unique').on(table.slug)],
);

export const workouts = sqliteTable(
  'workouts',
  {
    id: text('id').primaryKey(),
    programId: text('program_id').references(() => workoutPrograms.id, { onDelete: 'set null' }),
    slug: text('slug').notNull(),
    title: text('title').notNull(),
    description: text('description').notNull(),
    level: text('level', { enum: ['beginner', 'intermediate', 'advanced'] }).notNull(),
    location: text('location', { enum: ['home', 'gym', 'outdoors'] }).notNull(),
    estimatedMinutes: integer('estimated_minutes').notNull(),
    equipment: text('equipment', { mode: 'json' }).$type<string[]>().notNull(),
    tags: text('tags', { mode: 'json' }).$type<string[]>().notNull(),
    coverKey: text('cover_key').notNull(),
    isRamadan: integer('is_ramadan', { mode: 'boolean' }).notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('workouts_slug_unique').on(table.slug),
    index('workouts_program_idx').on(table.programId),
    index('workouts_level_idx').on(table.level),
    index('workouts_location_idx').on(table.location),
  ],
);

export const workoutExercises = sqliteTable(
  'workout_exercises',
  {
    id: text('id').primaryKey(),
    workoutId: text('workout_id')
      .notNull()
      .references(() => workouts.id, { onDelete: 'cascade' }),
    exerciseId: text('exercise_id')
      .notNull()
      .references(() => exercises.id, { onDelete: 'restrict' }),
    position: integer('position').notNull(),
    sets: integer('sets').notNull(),
    reps: text('reps').notNull(),
    restSeconds: integer('rest_seconds').notNull(),
    targetWeightKg: real('target_weight_kg'),
    notes: text('notes'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('workout_exercises_position_unique').on(table.workoutId, table.position),
    index('workout_exercises_workout_idx').on(table.workoutId),
  ],
);

export const workoutSessions = sqliteTable(
  'workout_sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    workoutId: text('workout_id').references(() => workouts.id, { onDelete: 'set null' }),
    workoutTitleSnapshot: text('workout_title_snapshot').notNull(),
    status: text('status', { enum: ['in_progress', 'completed', 'abandoned'] }).notNull().default('in_progress'),
    startedAt: integer('started_at', { mode: 'number' }).notNull(),
    completedAt: integer('completed_at', { mode: 'number' }),
    durationSeconds: integer('duration_seconds').notNull().default(0),
    totalVolumeKg: real('total_volume_kg').notNull().default(0),
    caloriesBurnedEstimated: integer('calories_burned_estimated').notNull().default(0),
    localDate: text('local_date').notNull(),
    timezone: text('timezone').notNull().default('UTC'),
    notes: text('notes'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('workout_sessions_user_started_idx').on(table.userId, table.startedAt),
    index('workout_sessions_user_date_idx').on(table.userId, table.localDate),
    index('workout_sessions_status_idx').on(table.status),
  ],
);

export const workoutSets = sqliteTable(
  'workout_sets',
  {
    id: text('id').primaryKey(),
    sessionId: text('session_id')
      .notNull()
      .references(() => workoutSessions.id, { onDelete: 'cascade' }),
    workoutExerciseId: text('workout_exercise_id').references(() => workoutExercises.id, { onDelete: 'set null' }),
    exerciseId: text('exercise_id')
      .notNull()
      .references(() => exercises.id, { onDelete: 'restrict' }),
    exerciseNameSnapshot: text('exercise_name_snapshot').notNull(),
    setNumber: integer('set_number').notNull(),
    reps: integer('reps').notNull(),
    weightKg: real('weight_kg').notNull().default(0),
    completed: integer('completed', { mode: 'boolean' }).notNull().default(false),
    completedAt: integer('completed_at', { mode: 'number' }),
    isPr: integer('is_pr', { mode: 'boolean' }).notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index('workout_sets_session_idx').on(table.sessionId), index('workout_sets_exercise_idx').on(table.exerciseId)],
);

export const personalRecords = sqliteTable(
  'personal_records',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    exerciseId: text('exercise_id')
      .notNull()
      .references(() => exercises.id, { onDelete: 'cascade' }),
    recordType: text('record_type', { enum: ['max_weight', 'max_reps', 'max_volume'] }).notNull(),
    value: real('value').notNull(),
    unit: text('unit').notNull(),
    achievedAt: integer('achieved_at', { mode: 'number' }).notNull(),
    sessionId: text('session_id').references(() => workoutSessions.id, { onDelete: 'set null' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    uniqueIndex('personal_records_unique').on(table.userId, table.exerciseId, table.recordType),
    index('personal_records_user_idx').on(table.userId),
  ],
);
