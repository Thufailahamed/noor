import { Hono } from 'hono';
import { and, desc, eq } from 'drizzle-orm';
import {
  fastingLogs,
  fastingPreferences,
  prayerPreferences,
  ramadanPreferences,
} from '@sunnahfit/database';
import type { FastingLog, FastingPreferences, PrayerPreferences, PrayerSchedule, RamadanPreferences } from '@sunnahfit/shared';
import {
  fastingLogSchema,
  fastingPreferencesSchema,
  prayerPreferencesSchema,
  ramadanPreferencesSchema,
  dateQuerySchema,
} from '@sunnahfit/validation';
import {
  getRamadanOverview,
  getSampleFastingCalendar,
  getSamplePrayerSchedule,
} from '@sunnahfit/islamic';
import { created, isoDateOrToday, ok, parseJson, parseQuery } from '../http';
import type { AppEnv } from '../env';
import { getDb, requireAuth } from '../auth';
import {
  DEFAULT_FASTING_PREFS,
  DEFAULT_PRAYER_VISIBILITY,
} from '../defaults';
import {
  loadGoals,
  loadHydrationForDate,
  loadProfile,
  loadRamadanPreferences,
} from '../services/dashboard';

async function loadPrayerPreferences(env: AppEnv['Bindings'], userId: string): Promise<PrayerPreferences> {
  const db = getDb(env);
  const rows = await db.select().from(prayerPreferences).where(eq(prayerPreferences.userId, userId)).limit(1).all();
  const row = rows[0];
  if (!row) {
    return {
      calculationMethod: 'muslim_world_league',
      asrMethod: 'standard',
      locationName: 'Sample location',
      timezone: 'UTC',
      hijriOffsetDays: 0,
      prayerVisibility: { ...DEFAULT_PRAYER_VISIBILITY },
    };
  }
  const visibility = row.prayerVisibility ?? DEFAULT_PRAYER_VISIBILITY;
  return {
    calculationMethod: row.calculationMethod as PrayerPreferences['calculationMethod'],
    asrMethod: row.asrMethod,
    locationName: row.locationName,
    latitude: row.latitude != null ? Number(row.latitude) : undefined,
    longitude: row.longitude != null ? Number(row.longitude) : undefined,
    timezone: row.timezone,
    hijriOffsetDays: row.hijriOffsetDays,
    prayerVisibility: {
      fajr: visibility.fajr ?? true,
      dhuhr: visibility.dhuhr ?? true,
      asr: visibility.asr ?? true,
      maghrib: visibility.maghrib ?? true,
      isha: visibility.isha ?? true,
    },
  };
}

export const prayerRoute = new Hono<AppEnv>();
prayerRoute.use('*', requireAuth);

prayerRoute.get('/', async (c) => {
  const query = parseQuery(c, dateQuerySchema);
  const date = isoDateOrToday(query.localDate);
  const preferences = await loadPrayerPreferences(c.env, c.get('userId'));
  const schedule: PrayerSchedule = getSamplePrayerSchedule(date, preferences.timezone);
  return ok(c, { schedule, preferences });
});

prayerRoute.put('/preferences', async (c) => {
  const input = await parseJson(c, prayerPreferencesSchema.partial());
  const db = getDb(c.env);
  const userId = c.get('userId');
  const current = await loadPrayerPreferences(c.env, userId);
  const merged: PrayerPreferences = {
    ...current,
    ...input,
    prayerVisibility: { ...current.prayerVisibility, ...(input.prayerVisibility ?? {}) },
  };
  const now = Date.now();
  const row = {
    calculationMethod: merged.calculationMethod,
    asrMethod: merged.asrMethod,
    locationName: merged.locationName,
    latitude: merged.latitude != null ? String(merged.latitude) : null,
    longitude: merged.longitude != null ? String(merged.longitude) : null,
    timezone: merged.timezone,
    hijriOffsetDays: merged.hijriOffsetDays,
    prayerVisibility: merged.prayerVisibility,
    updatedAt: now,
  };
  const existing = await db
    .select({ userId: prayerPreferences.userId })
    .from(prayerPreferences)
    .where(eq(prayerPreferences.userId, userId))
    .limit(1)
    .all();
  if (existing[0]) {
    await db.update(prayerPreferences).set(row).where(eq(prayerPreferences.userId, userId)).run();
  } else {
    await db.insert(prayerPreferences).values({ userId, ...row, createdAt: now }).run();
  }
  return ok(c, await loadPrayerPreferences(c.env, userId));
});

async function loadFastingPreferences(env: AppEnv['Bindings'], userId: string): Promise<FastingPreferences> {
  const db = getDb(env);
  const rows = await db.select().from(fastingPreferences).where(eq(fastingPreferences.userId, userId)).limit(1).all();
  const row = rows[0];
  if (!row) {
    return {
      ...DEFAULT_FASTING_PREFS,
      preferredFastingDays: [...DEFAULT_FASTING_PREFS.preferredFastingDays] as FastingPreferences['preferredFastingDays'],
    };
  }
  return {
    ramadanModeEnabled: row.ramadanModeEnabled,
    preferredFastingDays: (row.preferredFastingDays ?? []) as FastingPreferences['preferredFastingDays'],
    showNonFastingDays: row.showNonFastingDays,
    showSuhoorReminder: row.showSuhoorReminder,
    showIftarReminder: row.showIftarReminder,
  };
}

function rowToFastingLog(row: typeof fastingLogs.$inferSelect): FastingLog {
  return {
    id: row.id,
    userId: row.userId,
    localDate: row.localDate,
    timezone: row.timezone,
    fastingType: row.fastingType,
    status: row.status,
    suhoorLogged: row.suhoorLogged,
    iftarLogged: row.iftarLogged,
    note: row.note ?? undefined,
  };
}

export const fastingRoute = new Hono<AppEnv>();
fastingRoute.use('*', requireAuth);

fastingRoute.get('/', async (c) => {
  const db = getDb(c.env);
  const userId = c.get('userId');
  const [preferences, logs] = await Promise.all([
    loadFastingPreferences(c.env, userId),
    db.select().from(fastingLogs).where(eq(fastingLogs.userId, userId)).orderBy(desc(fastingLogs.localDate)).all(),
  ]);
  return ok(c, { preferences, logs: logs.map(rowToFastingLog) });
});

fastingRoute.put('/preferences', async (c) => {
  const input = await parseJson(c, fastingPreferencesSchema.partial());
  const db = getDb(c.env);
  const userId = c.get('userId');
  const current = await loadFastingPreferences(c.env, userId);
  const merged: FastingPreferences = { ...current, ...input };
  const now = Date.now();
  const row = {
    ramadanModeEnabled: merged.ramadanModeEnabled,
    preferredFastingDays: merged.preferredFastingDays,
    showNonFastingDays: merged.showNonFastingDays,
    showSuhoorReminder: merged.showSuhoorReminder,
    showIftarReminder: merged.showIftarReminder,
    updatedAt: now,
  };
  const existing = await db
    .select({ userId: fastingPreferences.userId })
    .from(fastingPreferences)
    .where(eq(fastingPreferences.userId, userId))
    .limit(1)
    .all();
  if (existing[0]) {
    await db.update(fastingPreferences).set(row).where(eq(fastingPreferences.userId, userId)).run();
  } else {
    await db.insert(fastingPreferences).values({ userId, ...row, createdAt: now }).run();
  }
  return ok(c, await loadFastingPreferences(c.env, userId));
});

fastingRoute.post('/logs', async (c) => {
  const input = await parseJson(c, fastingLogSchema);
  const db = getDb(c.env);
  const userId = c.get('userId');
  const profile = await loadProfile(db, userId);
  const now = Date.now();
  const timezone = input.timezone ?? profile?.timezone ?? 'UTC';
  const id = crypto.randomUUID();
  await db
    .insert(fastingLogs)
    .values({
      id,
      userId,
      localDate: input.localDate,
      timezone,
      fastingType: input.fastingType,
      status: input.status,
      suhoorLogged: input.suhoorLogged ?? false,
      iftarLogged: input.iftarLogged ?? false,
      note: input.note ?? null,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: [fastingLogs.userId, fastingLogs.localDate, fastingLogs.fastingType],
      set: {
        status: input.status,
        suhoorLogged: input.suhoorLogged ?? false,
        iftarLogged: input.iftarLogged ?? false,
        note: input.note ?? null,
        updatedAt: now,
      },
    })
    .run();
  const rows = await db
    .select()
    .from(fastingLogs)
    .where(
      and(
        eq(fastingLogs.userId, userId),
        eq(fastingLogs.localDate, input.localDate),
        eq(fastingLogs.fastingType, input.fastingType),
      ),
    )
    .limit(1)
    .all();
  return created(c, rowToFastingLog(rows[0]!));
});

function rowToRamadanPreferences(row: typeof ramadanPreferences.$inferSelect): RamadanPreferences {
  return {
    year: row.year,
    ramadanDay: row.ramadanDay,
    totalDays: row.totalDays,
    startDate: row.startDate,
    suhoorEndTime: row.suhoorEndTime,
    iftarTime: row.iftarTime,
    timezone: row.timezone,
    isSample: true,
  };
}

export const ramadanRoute = new Hono<AppEnv>();
ramadanRoute.use('*', requireAuth);

ramadanRoute.get('/', async (c) => {
  const query = parseQuery(c, dateQuerySchema);
  const date = isoDateOrToday(query.localDate);
  const db = getDb(c.env);
  const userId = c.get('userId');
  const [profile, preferences, hydration, goals] = await Promise.all([
    loadProfile(db, userId),
    loadRamadanPreferences(db, userId, date, 'UTC'),
    loadHydrationForDate(db, userId, date),
    loadGoals(db, userId),
  ]);
  const hydrationMl = hydration.reduce((total, log) => total + log.amountMl, 0);
  const overview = getRamadanOverview({
    preferences,
    hijriOffsetDays: profile?.hijriOffsetDays ?? 0,
    hydrationMl,
    hydrationTargetMl: goals.waterTargetMl,
    challengeCompleted: 4,
    challengeTotal: 6,
  });
  return ok(c, {
    preferences,
    overview,
    calendar: getSampleFastingCalendar(date, preferences),
    isSample: true,
  });
});

ramadanRoute.put('/preferences', async (c) => {
  const input = await parseJson(c, ramadanPreferencesSchema);
  const db = getDb(c.env);
  const userId = c.get('userId');
  const now = Date.now();
  const row = {
    year: input.year,
    ramadanDay: input.ramadanDay,
    totalDays: input.totalDays,
    startDate: input.startDate,
    suhoorEndTime: input.suhoorEndTime,
    iftarTime: input.iftarTime,
    timezone: input.timezone,
    updatedAt: now,
  };
  const existing = await db
    .select({ userId: ramadanPreferences.userId })
    .from(ramadanPreferences)
    .where(eq(ramadanPreferences.userId, userId))
    .limit(1)
    .all();
  if (existing[0]) {
    await db.update(ramadanPreferences).set(row).where(eq(ramadanPreferences.userId, userId)).run();
  } else {
    await db.insert(ramadanPreferences).values({ userId, ...row, createdAt: now }).run();
  }
  const rows = await db.select().from(ramadanPreferences).where(eq(ramadanPreferences.userId, userId)).limit(1).all();
  return ok(c, rowToRamadanPreferences(rows[0]!));
});
