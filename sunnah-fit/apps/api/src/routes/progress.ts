import { Hono } from 'hono';
import { and, desc, eq, gte } from 'drizzle-orm';
import { z } from 'zod';
import {
  activityLogs,
  hydrationLogs,
  personalRecords,
  weightLogs,
} from '@sunnahfit/database';
import { addDays, average, getRecentDates, toISODate, type ActivityLog, type PersonalRecord } from '@sunnahfit/shared';
import { weightCreateSchema } from '@sunnahfit/validation';
import { ApiError, created, ok, parseJson, parseQuery } from '../http';
import type { AppEnv } from '../env';
import { getDb, requireAuth } from '../auth';
import { rowToWeightLog } from '../mappers';
import {
  loadProfile,
  loadWeightLogs,
  loadWorkoutSessions,
} from '../services/dashboard';

export const weightRoute = new Hono<AppEnv>();
weightRoute.use('*', requireAuth);

const weightListQuery = z.object({
  limit: z.coerce.number().int().min(1).max(365).default(90),
});

weightRoute.get('/', async (c) => {
  const query = parseQuery(c, weightListQuery);
  const logs = await loadWeightLogs(getDb(c.env), c.get('userId'));
  return ok(c, logs.slice(-query.limit));
});

weightRoute.post('/', async (c) => {
  const input = await parseJson(c, weightCreateSchema);
  const db = getDb(c.env);
  const userId = c.get('userId');
  const profile = await loadProfile(db, userId);
  const now = Date.now();
  const loggedAt = input.loggedAt ? new Date(input.loggedAt).getTime() : now;
  const safeLoggedAt = Number.isFinite(loggedAt) ? loggedAt : now;
  const timezone = input.timezone ?? profile?.timezone ?? 'UTC';
  await db
    .insert(weightLogs)
    .values({
      id: crypto.randomUUID(),
      userId,
      weightKg: input.weightKg,
      localDate: input.localDate,
      timezone,
      loggedAt: safeLoggedAt,
      note: input.note ?? null,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [weightLogs.userId, weightLogs.localDate],
      set: {
        weightKg: input.weightKg,
        timezone,
        loggedAt: safeLoggedAt,
        note: input.note ?? null,
        updatedAt: now,
      },
    })
    .run();
  const rows = await db
    .select()
    .from(weightLogs)
    .where(and(eq(weightLogs.userId, userId), eq(weightLogs.localDate, input.localDate)))
    .limit(1)
    .all();
  if (!rows[0]) throw new ApiError(500, 'WEIGHT_SAVE_FAILED', 'Weight entry could not be saved.');
  return created(c, rowToWeightLog(rows[0]));
});

export const progressRoute = new Hono<AppEnv>();
progressRoute.use('*', requireAuth);

const periodSchema = z.object({
  period: z.enum(['7d', '30d', '90d', '1y', 'all']).default('30d'),
});

const PERIOD_DAYS: Record<string, number | null> = {
  '7d': 7,
  '30d': 30,
  '90d': 90,
  '1y': 365,
  all: null,
};

progressRoute.get('/', async (c) => {
  const { period } = parseQuery(c, periodSchema);
  const db = getDb(c.env);
  const userId = c.get('userId');
  const today = toISODate(new Date());
  const days = PERIOD_DAYS[period] ?? 30;
  const start = days ? addDays(today, -(days - 1)) : '0000-01-01';

  const [allWeights, activityRows, prRows, sessionList, hydrationRows] = await Promise.all([
    loadWeightLogs(db, userId),
    db
      .select()
      .from(activityLogs)
      .where(and(eq(activityLogs.userId, userId), gte(activityLogs.localDate, start)))
      .orderBy(desc(activityLogs.localDate))
      .all(),
    db.select().from(personalRecords).where(eq(personalRecords.userId, userId)).orderBy(desc(personalRecords.achievedAt)).all(),
    loadWorkoutSessions(db, userId, 100),
    db
      .select()
      .from(hydrationLogs)
      .where(and(eq(hydrationLogs.userId, userId), gte(hydrationLogs.localDate, addDays(today, -6))))
      .all(),
  ]);

  const weights = allWeights.filter((log) => log.localDate >= start);
  const activities: ActivityLog[] = activityRows.map((row) => ({
    id: row.id,
    userId: row.userId,
    localDate: row.localDate,
    timezone: row.timezone,
    steps: row.steps,
    activeMinutes: row.activeMinutes,
    activeCalories: row.activeCalories,
    distanceKm: row.distanceKm,
    source: row.source,
    createdAt: new Date(row.createdAt).toISOString(),
  }));
  const records: PersonalRecord[] = prRows.map((row) => ({
    id: row.id,
    userId: row.userId,
    exerciseId: row.exerciseId,
    exerciseName: row.exerciseId,
    recordType: row.recordType,
    value: row.value,
    unit: row.unit as PersonalRecord['unit'],
    achievedAt: new Date(row.achievedAt).toISOString(),
    sessionId: row.sessionId ?? undefined,
  }));
  const sessions = sessionList.filter(
    (session) => session.status === 'completed' && session.localDate >= start,
  );
  const lastSevenDates = getRecentDates(today, 7);
  const dailyHydration = lastSevenDates.map((date) =>
    hydrationRows.filter((row) => row.localDate === date).reduce((total, row) => total + row.amountMl, 0),
  );

  return ok(c, {
    period,
    weights,
    activities,
    workouts: sessions,
    personalRecords: records,
    hydrationAverageMl: Math.round(average(dailyHydration)),
  });
});
