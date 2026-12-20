import { Hono } from 'hono';
import { and, asc, eq, sql } from 'drizzle-orm';
import { z } from 'zod';
import {
  exercises,
  personalRecords,
  workoutPrograms,
  workoutSessions,
  workoutSets,
  workouts,
  type SunnahDatabase,
} from '@sunnahfit/database';
import {
  createWorkoutSession,
  estimateCaloriesBurned,
  sumWorkoutVolume,
} from '@sunnahfit/fitness';
import type { WorkoutProgram, WorkoutSession, WorkoutSetLog } from '@sunnahfit/shared';
import {
  paginationSchema,
  workoutSessionCreateSchema,
  workoutSessionUpdateSchema,
} from '@sunnahfit/validation';
import { ApiError, created, ok, paginationMeta, parseJson, parseQuery } from '../http';
import type { AppEnv } from '../env';
import { getDb, requireAuth } from '../auth';
import { rowToExercise, rowToWorkoutSession } from '../mappers';
import {
  loadAllWorkouts,
  loadProfile,
  loadWorkoutById,
  loadWorkoutSessions,
} from '../services/dashboard';

export const exercisesRoute = new Hono<AppEnv>();
exercisesRoute.use('*', requireAuth);

const exerciseQuerySchema = paginationSchema.extend({
  muscleGroup: z.string().trim().max(40).optional(),
  equipment: z.string().trim().max(40).optional(),
});

exercisesRoute.get('/', async (c) => {
  const query = parseQuery(c, exerciseQuerySchema);
  const db = getDb(c.env);
  const conditions = [];
  if (query.muscleGroup) conditions.push(eq(exercises.primaryMuscleGroup, query.muscleGroup));
  if (query.equipment) conditions.push(eq(exercises.equipment, query.equipment as typeof exercises.$inferSelect.equipment));
  const whereClause = conditions.length ? and(...conditions) : undefined;
  const [rows, countRows] = await Promise.all([
    db.select().from(exercises).where(whereClause).orderBy(asc(exercises.name)).limit(query.limit).offset(query.offset).all(),
    db.select({ count: sqlCount() }).from(exercises).where(whereClause).all(),
  ]);
  return ok(
    c,
    rows.map(rowToExercise),
    paginationMeta(Number(countRows[0]?.count ?? 0), query.limit, query.offset),
  );
});

exercisesRoute.get('/:id', async (c) => {
  const db = getDb(c.env);
  const rows = await db.select().from(exercises).where(eq(exercises.id, c.req.param('id'))).limit(1).all();
  const row = rows[0];
  if (!row) throw new ApiError(404, 'EXERCISE_NOT_FOUND', 'Exercise not found.');
  return ok(c, rowToExercise(row));
});

function sqlCount() {
  // Small helper keeps the Drizzle select shape explicit.
  return sql<number>`count(*)`;
}

export const workoutsRoute = new Hono<AppEnv>();
workoutsRoute.use('*', requireAuth);

const workoutQuerySchema = paginationSchema.extend({
  level: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
  location: z.enum(['home', 'gym', 'outdoors']).optional(),
});

workoutsRoute.get('/', async (c) => {
  const query = parseQuery(c, workoutQuerySchema);
  const db = getDb(c.env);
  let list = await loadAllWorkouts(db);
  if (query.level) list = list.filter((workout) => workout.level === query.level);
  if (query.location) list = list.filter((workout) => workout.location === query.location);
  const total = list.length;
  return ok(c, list.slice(query.offset, query.offset + query.limit), paginationMeta(total, query.limit, query.offset));
});

workoutsRoute.get('/programs', async (c) => {
  const db = getDb(c.env);
  const [programRows, workoutRows] = await Promise.all([
    db.select().from(workoutPrograms).orderBy(asc(workoutPrograms.title)).all(),
    db.select({ id: workouts.id, programId: workouts.programId }).from(workouts).all(),
  ]);
  const programs: WorkoutProgram[] = programRows.map((row) => ({
    id: row.id,
    slug: row.slug,
    title: row.title,
    description: row.description,
    goal: row.goal as WorkoutProgram['goal'],
    level: row.level,
    location: row.location,
    durationWeeks: row.durationWeeks,
    sessionsPerWeek: row.sessionsPerWeek,
    isRamadan: row.isRamadan,
    coverKey: row.coverKey,
    workoutIds: workoutRows.filter((workout) => workout.programId === row.id).map((workout) => workout.id),
  }));
  return ok(c, programs);
});

workoutsRoute.get('/:id', async (c) => {
  const workout = await loadWorkoutById(getDb(c.env), c.req.param('id'));
  if (!workout) throw new ApiError(404, 'WORKOUT_NOT_FOUND', 'Workout not found.');
  return ok(c, workout);
});

export const workoutSessionsRoute = new Hono<AppEnv>();
workoutSessionsRoute.use('*', requireAuth);

/** D1 allows at most 100 bound parameters per statement; 13 columns × 7 rows = 91. */
async function insertSetRows(
  db: SunnahDatabase,
  rows: Array<typeof workoutSets.$inferInsert>,
): Promise<void> {
  for (let index = 0; index < rows.length; index += 7) {
    await db.insert(workoutSets).values(rows.slice(index, index + 7)).run();
  }
}

workoutSessionsRoute.get('/', async (c) => {
  const limit = Math.min(100, Math.max(1, Number(c.req.query('limit') ?? 20) || 20));
  const sessions = await loadWorkoutSessions(getDb(c.env), c.get('userId'), limit);
  return ok(c, sessions);
});

async function loadSessionById(db: SunnahDatabase, userId: string, sessionId: string): Promise<WorkoutSession | null> {
  const rows = await db
    .select()
    .from(workoutSessions)
    .where(and(eq(workoutSessions.id, sessionId), eq(workoutSessions.userId, userId)))
    .limit(1)
    .all();
  const row = rows[0];
  if (!row) return null;
  const sets = await db.select().from(workoutSets).where(eq(workoutSets.sessionId, row.id)).all();
  const exercisesList = row.workoutId
    ? (await loadWorkoutById(db, row.workoutId))?.exercises ?? []
    : [];
  return rowToWorkoutSession(row, sets, exercisesList);
}

workoutSessionsRoute.post('/', async (c) => {
  const input = await parseJson(c, workoutSessionCreateSchema);
  const db = getDb(c.env);
  const userId = c.get('userId');
  const workout = await loadWorkoutById(db, input.workoutId);
  if (!workout) throw new ApiError(404, 'WORKOUT_NOT_FOUND', 'Workout not found.');
  const profile = await loadProfile(db, userId);
  const startedAt = input.startedAt ? new Date(input.startedAt) : new Date();
  const safeStartedAt = Number.isNaN(startedAt.getTime()) ? new Date() : startedAt;
  const timezone = input.timezone ?? profile?.timezone ?? 'UTC';
  const session = createWorkoutSession(workout, userId, input.localDate, timezone, safeStartedAt);
  const now = Date.now();
  await db
    .insert(workoutSessions)
    .values({
      id: session.id,
      userId,
      workoutId: workout.id,
      workoutTitleSnapshot: session.workoutTitle,
      status: 'in_progress',
      startedAt: safeStartedAt.getTime(),
      completedAt: null,
      durationSeconds: 0,
      totalVolumeKg: 0,
      caloriesBurnedEstimated: 0,
      localDate: input.localDate,
      timezone,
      notes: null,
      createdAt: now,
      updatedAt: now,
    })
    .run();
  if (session.sets.length > 0) {
    await insertSetRows(
      db,
      session.sets.map((set) => ({
        id: set.id,
        sessionId: session.id,
        workoutExerciseId: set.workoutExerciseId ?? null,
        exerciseId: set.exerciseId,
        exerciseNameSnapshot: set.exerciseName,
        setNumber: set.setNumber,
        reps: set.reps,
        weightKg: set.weightKg,
        completed: false,
        completedAt: null,
        isPr: false,
        createdAt: now,
        updatedAt: now,
      })),
    );
  }
  const loaded = await loadSessionById(db, userId, session.id);
  return created(c, loaded ?? session);
});

workoutSessionsRoute.get('/:id', async (c) => {
  const session = await loadSessionById(getDb(c.env), c.get('userId'), c.req.param('id'));
  if (!session) throw new ApiError(404, 'WORKOUT_SESSION_NOT_FOUND', 'Workout session not found.');
  return ok(c, session);
});

workoutSessionsRoute.patch('/:id', async (c) => {
  const input = await parseJson(c, workoutSessionUpdateSchema);
  const db = getDb(c.env);
  const userId = c.get('userId');
  const sessionId = c.req.param('id');
  const existing = await loadSessionById(db, userId, sessionId);
  if (!existing) throw new ApiError(404, 'WORKOUT_SESSION_NOT_FOUND', 'Workout session not found.');
  const now = Date.now();
  await db
    .update(workoutSessions)
    .set({
      status: input.status ?? existing.status,
      completedAt: input.completedAt ? new Date(input.completedAt).getTime() : existing.completedAt ? new Date(existing.completedAt).getTime() : null,
      durationSeconds: input.durationSeconds ?? existing.durationSeconds,
      notes: input.notes ?? null,
      updatedAt: now,
    })
    .where(and(eq(workoutSessions.id, sessionId), eq(workoutSessions.userId, userId)))
    .run();
  if (input.sets) {
    await db.delete(workoutSets).where(eq(workoutSets.sessionId, sessionId)).run();
    if (input.sets.length > 0) {
      await insertSetRows(
        db,
        input.sets.map((set) => ({
          id: set.id ?? crypto.randomUUID(),
          sessionId,
          workoutExerciseId: set.workoutExerciseId ?? null,
          exerciseId: set.exerciseId,
          exerciseNameSnapshot: set.exerciseName,
          setNumber: set.setNumber,
          reps: set.reps,
          weightKg: set.weightKg,
          completed: set.completed,
          completedAt: set.completedAt ? new Date(set.completedAt).getTime() : null,
          isPr: false,
          createdAt: now,
          updatedAt: now,
        })),
      );
    }
  }
  return ok(c, await loadSessionById(db, userId, sessionId));
});

const completeBodySchema = z.object({
  durationSeconds: z.number().int().min(0).max(86_400),
  notes: z.string().trim().max(500).optional(),
  sets: z
    .array(
      z.object({
        id: z.string().trim().min(1).optional(),
        workoutExerciseId: z.string().trim().min(1).optional(),
        exerciseId: z.string().trim().min(1),
        exerciseName: z.string().trim().min(1).max(100),
        setNumber: z.number().int().min(1).max(20),
        reps: z.number().int().min(0).max(200),
        weightKg: z.number().min(0).max(500),
        completed: z.boolean(),
        completedAt: z.union([z.number().int().nonnegative(), z.iso.datetime()]).optional(),
      }),
    )
    .max(200)
    .optional(),
});

workoutSessionsRoute.post('/:id/complete', async (c) => {
  const input = await parseJson(c, completeBodySchema);
  const db = getDb(c.env);
  const userId = c.get('userId');
  const sessionId = c.req.param('id');
  const existing = await loadSessionById(db, userId, sessionId);
  if (!existing) throw new ApiError(404, 'WORKOUT_SESSION_NOT_FOUND', 'Workout session not found.');
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  const finalSets: WorkoutSetLog[] = (input.sets ?? existing.sets).map((set) => {
    let completedAt: string | undefined;
    if (set.completed) {
      if (typeof set.completedAt === 'number') completedAt = new Date(set.completedAt).toISOString();
      else completedAt = set.completedAt ?? nowIso;
    }
    return {
      id: set.id ?? crypto.randomUUID(),
      sessionId,
      workoutExerciseId: set.workoutExerciseId,
      exerciseId: set.exerciseId,
      exerciseName: set.exerciseName,
      setNumber: set.setNumber,
      reps: set.reps,
      weightKg: set.weightKg,
      completed: set.completed,
      completedAt,
    };
  });
  const volume = sumWorkoutVolume(finalSets);
  const completedSets = finalSets.filter((set) => set.completed);
  const profile = await loadProfile(db, userId);
  const bodyWeightKg = 75;
  const calories = estimateCaloriesBurned(input.durationSeconds, bodyWeightKg);
  void profile;
  await db
    .update(workoutSessions)
    .set({
      status: 'completed',
      completedAt: now,
      durationSeconds: input.durationSeconds,
      totalVolumeKg: volume,
      caloriesBurnedEstimated: calories,
      notes: input.notes ?? null,
      updatedAt: now,
    })
    .where(and(eq(workoutSessions.id, sessionId), eq(workoutSessions.userId, userId)))
    .run();
  await db.delete(workoutSets).where(eq(workoutSets.sessionId, sessionId)).run();
  if (finalSets.length > 0) {
    await insertSetRows(
      db,
      finalSets.map((set) => ({
        id: set.id,
        sessionId,
        workoutExerciseId: set.workoutExerciseId ?? null,
        exerciseId: set.exerciseId,
        exerciseNameSnapshot: set.exerciseName,
        setNumber: set.setNumber,
        reps: set.reps,
        weightKg: set.weightKg,
        completed: set.completed,
        completedAt: set.completedAt ? new Date(set.completedAt).getTime() : null,
        isPr: false,
        createdAt: now,
        updatedAt: now,
      })),
    );
  }
  // Update max-weight personal records for completed weighted sets.
  for (const set of completedSets) {
    if (set.weightKg <= 0) continue;
    const current = await db
      .select()
      .from(personalRecords)
      .where(
        and(
          eq(personalRecords.userId, userId),
          eq(personalRecords.exerciseId, set.exerciseId),
          eq(personalRecords.recordType, 'max_weight'),
        ),
      )
      .limit(1)
      .all();
    if (!current[0] || set.weightKg > current[0].value) {
      await db
        .insert(personalRecords)
        .values({
          id: current[0]?.id ?? crypto.randomUUID(),
          userId,
          exerciseId: set.exerciseId,
          recordType: 'max_weight',
          value: set.weightKg,
          unit: 'kg',
          achievedAt: now,
          sessionId,
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [personalRecords.userId, personalRecords.exerciseId, personalRecords.recordType],
          set: { value: set.weightKg, achievedAt: now, sessionId, updatedAt: now },
        })
        .run();
    }
  }
  return ok(c, await loadSessionById(db, userId, sessionId));
});
