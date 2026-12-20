/**
 * Our Deen — dashboard, preferences, Salah companion, Qibla, Islamic calendar, sharing permissions,
 * reminders, content catalogue and reading-room / seasonal home integration.
 */
import {
  CALIBRATION_STEPS, CORE_SOURCES, HIGH_LATITUDE_GUIDE, SHARING_SCOPES, TANZIL, canPublish, computeDayTimes, dailyIndex, daySegmentFor, eventsOn, hijriInfo, nextEids, nextPrayer, personalizationSections, qiblaFor, ramadanContext,
} from '@noor-together/deen';
import { isTimeZone } from '@noor-together/shared-utils';
import type {
  DeenActivityDto, DeenDashboardDto, DuaCatalogItemDto, DeenNotificationPrefsDto, DeenReminderDto, IslamicCalendarEventDto, PrayerRecordDto, PrayerTimesDto, QiblaDto, SharingScopeDto,
} from '@noor-together/types';
import {
  deenCalendarEventSchema, deenCalendarEventUpdateSchema, deenContentReportSchema, deenNotificationPrefsSchema, deenReminderSchema, deenReminderUpdateSchema, prayerRecordSchema, prayerSettingsSchema,
  prayerRemindSchema, qiblaQuerySchema, seasonalItemPreferenceSchema, sharedPrayerReminderSchema, sharingPermissionSchema,
} from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { membershipOf, requireCouple } from '../lib/couple';
import {
  PUBLISHED_CONTENT_SQL, coordsFromPrefs, ensureDeenPrefs, hijriDto, mapContentRow, mapSourceRow, notifyDeen, prayerSettingsFromDto, prefsToDto, publishDeen, safeJson, todayIn,
  type ContentJoinRow, type SourceRow,
} from '../lib/deen';
import { all, first, run, stmt, track, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { register } from '../lib/router';
import { activeUpcomingSession } from '../lib/sessions';
import { journeyDayRow } from '../lib/journey';
import { mapGoal, type GoalRow } from './deen-quran';

const USER = requireUser;

// ---- Shared content helpers -------------------------------------------------------------------------------------
export async function publishedContentByType(env: Env, type: string | string[]): Promise<ContentJoinRow[]> {
  const types = Array.isArray(type) ? type : [type];
  const placeholders = types.map(() => '?').join(',');
  return all<ContentJoinRow>(env,
    `SELECT i.*, s.title AS source_title FROM islamic_content i LEFT JOIN content_sources s ON s.id=i.source_id
     WHERE ${PUBLISHED_CONTENT_SQL} AND i.content_type IN (${placeholders}) ORDER BY i.id`, ...types);
}

async function dailyOf<T>(env: Env, type: string | string[], day: string, mapper: (row: ContentJoinRow) => T): Promise<T | null> {
  const rows = await publishedContentByType(env, type);
  if (!rows.length) return null;
  return mapper(rows[dailyIndex(day, rows.length)]!);
}

const dailyReflectionFor = (env: Env, day: string) => dailyOf(env, 'reflection', day, (r) => {
  const c = mapContentRow(r);
  return { id: c.id, title: c.title, body: c.body };
});

const dailyDuaFor = (env: Env, day: string): Promise<DuaCatalogItemDto | null> => dailyOf<DuaCatalogItemDto>(env, ['dua', 'dhikr'], day, (r) => {
  const c = mapContentRow(r);
  // Mirror the catalog mapper: Quranic supplications carry a reference in `body`, not Arabic text.
  const quran = Array.isArray(c.metadata.quran) ? c.metadata.quran : null;
  const quranic = Boolean(quran && quran.length > 0);
  return {
    id: c.id.replace(/^dua:/, ''), kind: quranic ? 'quranic' : 'transmitted', title: { en: c.title, ar: '' }, categories: c.tags,
    spouseRelevant: false, arabic: quranic ? null : c.body, transliteration: null,
    meaning: typeof c.metadata.meaning === 'string' ? c.metadata.meaning : null, quran,
    count: typeof c.metadata.count === 'number' ? c.metadata.count : 1, source: c.sourceReference ?? '',
    review: { status: c.reviewStatus, scholarlyReview: c.scholarlyReview, note: 'Source citation verified; scholarly review pending.' },
  };
});

// ---- Content types / helpers ------------------------------------------------------------------------------------
interface PrayerRecordRow { id: string; day: string; prayer: PrayerRecordDto['prayer']; state: PrayerRecordDto['state']; note: string | null; created_at: number; updated_at: number }
const toPrayerRecord = (r: PrayerRecordRow): PrayerRecordDto => ({ id: r.id, day: r.day, prayer: r.prayer, state: r.state, note: r.note, updatedAt: r.updated_at });

interface ReminderRow { id: string; category: DeenReminderDto['category']; label: string; time_minute: number; days: string; time_zone: string; enabled: number; created_at: number; updated_at: number; relative_kind?: string | null; relative_offset_minutes?: number }
const REMINDER_ROWS = (env: Env, userId: string) =>
  all<ReminderRow>(
    env, 'SELECT id,category,label,time_minute,days,time_zone,enabled,created_at,updated_at,relative_kind,relative_offset_minutes FROM deen_reminders WHERE user_id=? ORDER BY time_minute', userId,
  );
const toReminder = (r: ReminderRow): DeenReminderDto => ({
  id: r.id, category: r.category, label: r.label, timeMinute: r.time_minute, days: safeJson<number[]>(r.days, [0, 1, 2, 3, 4, 5, 6]), timeZone: r.time_zone,
  enabled: Boolean(r.enabled), relativeKind: r.relative_kind === 'suhoor_end' || r.relative_kind === 'iftar' ? r.relative_kind : null,
  relativeOffsetMinutes: r.relative_offset_minutes ?? 0, createdAt: r.created_at, updatedAt: r.updated_at,
});

const DEEN_NOTIFICATION_CATEGORIES: { key: string; title: string; description: string }[] = [
  { key: 'deen', title: 'General Our Deen reminders', description: 'Occasional gentle reminders you schedule.' },
  { key: 'salah', title: 'Prayer reminders', description: 'Voluntary reminders around prayer times, or a gentle note from your spouse.' },
  { key: 'quran', title: 'Quran reading & goals', description: 'Reading reminders and shared Quran goal invitations or updates.' },
  { key: 'quran_session', title: 'Shared listening', description: 'Invitations to listen to a surah together.' },
  { key: 'dua', title: 'Duas & journal', description: 'A spouse shared a dua with you.' },
  { key: 'dhikr', title: 'Adhkar', description: 'Optional morning or evening adhkar reminders.' },
  { key: 'ramadan', title: 'Ramadan Together', description: 'Suhoor, iftar and Ramadan plan reminders.' },
  { key: 'learning', title: 'Islamic learning', description: 'Optional learning and collection reminders.' },
  { key: 'hijri', title: 'Islamic calendar', description: 'Upcoming calculated occasions and your own events.' },
  { key: 'charity', title: 'Charity & pilgrimage plans', description: 'Updates to shared charity or pilgrimage plans.' },
  { key: 'pilgrimage', title: 'Hajj & Umrah planning', description: 'Optional preparation reminders.' },
  { key: 'eid', title: 'Eid Together', description: 'Eid cards and celebration reminders.' },
];
const DEEN_NOTIFICATION_KEYS = new Set(DEEN_NOTIFICATION_CATEGORIES.map((c) => c.key));

const DEEN_HOME_ACTIONS = [
  { objectKey: 'quran_stand', actionKey: 'quran', label: 'Quran stand', description: 'Open the verified Quran reader.', route: '/deen/quran', illustrationKey: 'deen' },
  { objectKey: 'bookshelf', actionKey: 'learning', label: 'Bookshelf', description: 'Browse Islamic knowledge collections.', route: '/deen/learning', illustrationKey: 'learn' },
  { objectKey: 'prayer_rug', actionKey: 'salah', label: 'Prayer rug', description: 'Open the personal Salah companion.', route: '/deen/salah', illustrationKey: 'heart' },
  { objectKey: 'tasbih_beads', actionKey: 'dhikr', label: 'Tasbih beads', description: 'Open the Dhikr and Tasbih experience.', route: '/deen/dhikr', illustrationKey: 'deen' },
  { objectKey: 'writing_desk', actionKey: 'reflections', label: 'Writing desk', description: 'Open your private reflection journal.', route: '/deen/reflections', illustrationKey: 'mail' },
  { objectKey: 'ramadan_lantern', actionKey: 'ramadan', label: 'Ramadan lantern', description: 'Open Ramadan Together.', route: '/deen/ramadan', illustrationKey: 'deen' },
  { objectKey: 'wall_calendar', actionKey: 'calendar', label: 'Decorative calendar', description: 'Open the Islamic calendar.', route: '/deen/calendar', illustrationKey: 'calendar' },
];

async function sharedActivitiesFor(env: Env, coupleId: string): Promise<DeenActivityDto[]> {
  const rows = await all<{ key: string; title: string; description: string; category: string; classification: DeenActivityDto['classification']; source: string | null; review_status: string; status: string; act_status: string | null; reflection: string | null; done_at: number | null; saved: number | null }>(env,
    `SELECT d.key,d.title,d.description,d.category,d.classification,d.source,d.review_status,d.status,
       a.status AS act_status, a.reflection, a.done_at, a.saved
     FROM deen_activity_definitions d
     LEFT JOIN deen_activities a ON a.activity_key=d.key AND a.couple_id=?
     WHERE d.status='published' ORDER BY d.position LIMIT 30`, coupleId);
  return rows.map((r) => ({
    key: r.key, title: r.title, description: r.description, category: r.category, classification: r.classification, source: r.source,
    reviewStatus: r.review_status, status: r.status, saved: Boolean(r.saved), statusForCouple: (r.act_status as DeenActivityDto['statusForCouple']) ?? 'available',
    reflection: r.reflection, completedAt: r.done_at ?? null,
  }));
}

async function sharingState(env: Env, userId: string) {
  const rows = await all<{ scope: string; enabled: number }>(env, 'SELECT scope,enabled FROM deen_sharing_permissions WHERE user_id=?', userId);
  const map = new Map(rows.map((r) => [r.scope, Boolean(r.enabled)]));
  const scopes: SharingScopeDto[] = SHARING_SCOPES.map((s) => ({ key: s.key, title: s.title, description: s.description, enabled: map.get(s.key) ?? s.defaultEnabled, items: [...s.items] }));
  return {
    scopes,
    summary: 'Private by default. Turning a scope off immediately makes every item you shared in that scope private and notifies your spouse only that sharing changed — never with content.',
    privateByDefault: ['Prayer records', 'Fasting records', 'Personal Quran reading history', 'Personal duas and reflections', 'Dhikr sessions', 'Individual charity and savings contributions', 'Location', 'Personal preferences'],
  };
}

export function deenRoutes(app: Hono<AppEnv>) {
  // ---- Dashboard ------------------------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/deen/dashboard', summary: 'Our Deen dashboard (personalised, privacy-scoped)', auth: 'user' }, USER, async (c) => {
    const userId = c.get('userId');
    const prefsRow = await ensureDeenPrefs(c.env, userId);
    const prefs = prefsToDto(prefsRow);
    const today = todayIn(prefs.timeZone);
    const now = new Date();
    const info = hijriInfo(today, prefs.hijriMethod, prefs.hijriOffsetDays);
    const profile = await first<{ display_name: string | null }>(c.env, 'SELECT display_name FROM user_profiles WHERE user_id=?', userId);
    const name = (profile?.display_name ?? '').split(' ')[0] || 'friend';
    const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: prefs.timeZone, hour: '2-digit', hourCycle: 'h23' }).format(now));
    const partOfDay = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
    const coords = coordsFromPrefs(prefs);
    const settings = prayerSettingsFromDto(prefs);
    const hourOfIso = (iso: string | null | undefined) => (iso ? Number(new Intl.DateTimeFormat('en-GB', { timeZone: prefs.timeZone, hour: '2-digit', hourCycle: 'h23' }).format(new Date(iso))) : null);
    let next: DeenDashboardDto['nextPrayer'] = null;
    let daySegment: DeenDashboardDto['daySegment'] = daySegmentFor({ hour });
    if (coords) {
      const p = nextPrayer(coords, now, settings, { isRamadan: (d) => hijriInfo(d, prefs.hijriMethod, prefs.hijriOffsetDays).hijri.month === 9 });
      if (p) next = { name: p.name, at: p.at, formatted: p.formatted, countdownSeconds: p.countdownSeconds };
      const dayTimes = computeDayTimes(coords, today, settings, { ramadan: hijriInfo(today, prefs.hijriMethod, prefs.hijriOffsetDays).hijri.month === 9 });
      if (dayTimes) daySegment = daySegmentFor({ hour, fajr: hourOfIso(dayTimes.times.times.fajr), maghrib: hourOfIso(dayTimes.times.times.maghrib), isha: hourOfIso(dayTimes.times.times.isha) });
    }
    const pos = await first<{ surah: number; ayah: number; page: number | null }>(c.env, 'SELECT surah,ayah,page FROM quran_reading_positions WHERE user_id=?', userId);
    const surahName = pos ? (await first<{ name_simple: string }>(c.env, 'SELECT name_simple FROM quran_surahs WHERE number=?', pos.surah))?.name_simple ?? null : null;
    const m = await membershipOf(c.env, userId);
    let sharedGoal: DeenDashboardDto['sharedQuranGoal'] = null;
    let sharedActivities: DeenActivityDto[] = [];
    if (m) {
      const goal = await first<GoalRow>(c.env, "SELECT * FROM quran_goals WHERE couple_id=? AND status IN ('active','invited','paused') ORDER BY updated_at DESC LIMIT 1", m.coupleId);
      if (goal) sharedGoal = await mapGoal(c.env, goal, userId);
      sharedActivities = (await sharedActivitiesFor(c.env, m.coupleId)).filter((a) => a.statusForCouple !== 'available').slice(0, 4);
    }
    const convert = (day: string) => hijriInfo(day, prefs.hijriMethod, prefs.hijriOffsetDays).hijri;
    const { upcomingEvents } = await import('@noor-together/deen');
    const upcoming = upcomingEvents(convert, today, 120).slice(0, 6).map((u) => ({ id: u.event.id, name: u.event.en.name, start: u.day, inDays: u.inDays, kind: u.event.kind, source: u.event.source }));
    const ctx = ramadanContext(today, prefs.hijriMethod, prefs.hijriOffsetDays);
    const eids = nextEids(today, prefs.hijriMethod, prefs.hijriOffsetDays);
    const collections = await all<{ id: string; key: string; title: string; description: string; category: string; cover: string }>(c.env,
      "SELECT id,key,title,description,category,cover FROM deen_learning_collections WHERE status='published' ORDER BY position LIMIT 6");
    const progressRows = await all<{ lesson_id: string; completed_at: number | null; saved: number }>(c.env,
      'SELECT lesson_id,completed_at,saved FROM deen_learning_progress WHERE user_id=?', userId);
    const lessonCounts = await all<{ collection_id: string; n: number }>(c.env, "SELECT collection_id, COUNT(*) AS n FROM deen_learning_lessons WHERE status='published' GROUP BY collection_id");
    const lessonCollection = await all<{ id: string; collection_id: string }>(c.env, 'SELECT id,collection_id FROM deen_learning_lessons WHERE status=\'published\'');
    const collOfLesson = new Map(lessonCollection.map((l) => [l.id, l.collection_id]));
    const lessonCountMap = new Map(lessonCounts.map((l) => [l.collection_id, l.n]));
    const completedByCollection = new Map<string, number>();
    let savedLessons = 0;
    for (const p of progressRows) {
      if (p.saved) savedLessons++;
      if (p.completed_at) { const cid = collOfLesson.get(p.lesson_id); if (cid) completedByCollection.set(cid, (completedByCollection.get(cid) ?? 0) + 1); }
    }
    const learningCollections = collections.map((col) => ({
      id: col.id, key: col.key, title: col.title, description: col.description, category: col.category, cover: col.cover,
      lessonCount: lessonCountMap.get(col.id) ?? 0, completedCount: completedByCollection.get(col.id) ?? 0, savedCount: 0, reviewStatus: 'editorial_approved', status: 'published',
    }));
    const savedDuas = await first<{ n: number }>(c.env, 'SELECT COUNT(*) AS n FROM dua_favorites WHERE user_id=?', userId);
    const savedContent = await first<{ n: number }>(c.env, 'SELECT COUNT(*) AS n FROM deen_saved_content WHERE user_id=?', userId);
    const eid = eids[0] ? { kind: eids[0].kind, name: eids[0].name, day: eids[0].day, inDays: eids[0].inDays } : null;
    const journeyLength = ctx.dates.length === 30 ? 30 : 29;
    let journeyToday: DeenDashboardDto['journeyToday'] = null;
    let journeySummary: DeenDashboardDto['journey'] = ctx.phase === 'before'
      ? { ramadanDay: null, todayTitle: null, countdownEnabled: prefs.ramadanCountdownEnabled }
      : null;
    if (ctx.phase === 'during' && ctx.dayNumber) {
      const jrow = await journeyDayRow(c.env, Math.min(ctx.dayNumber, journeyLength));
      if (jrow) {
        const jday = await (await import('../lib/journey')).journeyDayDto(c.env, jrow, undefined);
        journeyToday = {
          ramadanDay: jday.ramadanDay, slug: jday.slug, title: jday.title, theme: jday.theme, environmentKey: jday.environmentKey,
          quran: { surah: jrow.quran_surah, from: jrow.quran_from, to: jrow.quran_to },
          reflectionTitle: jday.reflectionTitle, reflectionBody: jday.reflectionBody, reflectionAttribution: jday.reflectionAttribution,
          activityTitle: jday.activityTitle, activityBody: jday.activityBody, journalPrompt: jday.journalPrompt,
          dua: jday.dua ? { id: jday.dua.id, title: jday.dua.title, arabic: jday.dua.arabic, meaning: jday.dua.meaning, source: jday.dua.source } : null,
        };
        journeySummary = { ramadanDay: jday.ramadanDay, todayTitle: jday.title, countdownEnabled: prefs.ramadanCountdownEnabled };
      }
    }
    const upcomingSession = m ? await activeUpcomingSession(c.env, userId, m.coupleId) : null;
    const data: DeenDashboardDto = {
      greeting: { name, partOfDay },
      daySegment,
      personalization: { enabled: prefs.personalizationEnabled, topics: prefs.personalizationTopics, sections: personalizationSections(prefs.personalizationEnabled, prefs.personalizationTopics) },
      journey: journeySummary,
      immersionEnvironment: prefs.quranImmersionEnvironment,
      journeyToday,
      upcomingSession,
      today,
      hijri: { formatted: info.formatted, monthName: info.monthName, method: info.method, offsetDays: info.offsetDays, fallback: info.fallback, note: info.note },
      nextPrayer: next,
      prayerNotice: coords ? 'Calculated prayer times can differ from your local mosque timetable.' : 'Add your location in Salah settings to see prayer times and qibla.',
      continueReading: pos ? { surah: pos.surah, ayah: pos.ayah, surahName: surahName ?? '', page: pos.page } : null,
      dailyDua: await dailyDuaFor(c.env, today),
      dailyReflection: await dailyReflectionFor(c.env, today),
      sharedQuranGoal: sharedGoal,
      sharedActivities,
      upcomingOccasions: upcoming,
      ramadan: { phase: ctx.phase, dayNumber: ctx.dayNumber, daysUntil: ctx.daysUntil, year: ctx.year, start: ctx.dates.start, length: journeyLength, countdownEnabled: prefs.ramadanCountdownEnabled },
      eid,
      learningCollections,
      savedCounts: { duas: savedDuas?.n ?? 0, lessons: savedLessons, content: savedContent?.n ?? 0 },
      season: ctx.phase === 'during' ? 'ramadan' : eid && eid.inDays === 0 ? 'eid' : 'default',
      notices: [
        'Our Deen never judges, ranks or measures your religious worth. Everything here is voluntary.',
        'Only source-verified content is shown. Scholarly review of transmitted supplications and religious guidance remains pending.',
        info.note,
      ],
    };
    return c.json(data);
  });

  // ---- Preferences ----------------------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/deen/preferences', summary: 'Your private Our Deen preferences (never shared with your spouse)', auth: 'user' }, USER, async (c) => {
    const prefs = prefsToDto(await ensureDeenPrefs(c.env, c.get('userId')));
    return c.json({
      preferences: prefs,
      methods: await import('../lib/deen').then((m) => m.prayerMethodsResponse()),
      highLatitudeGuide: HIGH_LATITUDE_GUIDE,
      notice: 'Location and personal religious preferences are private and are never exposed to your spouse.',
    });
  });

  register(app, { method: 'patch', path: '/deen/preferences', summary: 'Update personal Our Deen preferences', auth: 'user', body: prayerSettingsSchema }, USER, async (c) => {
    const input = await readBody(c, prayerSettingsSchema);
    const userId = c.get('userId');
    const row = await ensureDeenPrefs(c.env, userId);
    if (input.timeZone !== undefined && !isTimeZone(input.timeZone)) throw new ApiError(400, 'validation_failed', 'Unknown time zone');
    const mode = input.locationMode ?? row.location_mode;
    const lat = input.latitude === undefined ? row.latitude : input.latitude;
    const lng = input.longitude === undefined ? row.longitude : input.longitude;
    if (mode !== 'none' && (lat === null || lng === null)) throw new ApiError(400, 'validation_failed', 'Add both latitude and longitude, or set location mode to none');
    const now = Date.now();
    const legacyStyles = ['wood', 'emerald', 'pearl', 'midnight', 'blossom', 'minimal'];
    const nextStyle = input.tasbihStyle ?? row.tasbih_style_v2 ?? row.tasbih_style;
    const baseStyle = legacyStyles.includes(nextStyle) ? nextStyle : (row.tasbih_style_v2 && legacyStyles.includes(row.tasbih_style) ? row.tasbih_style : 'wood');
    const styleV2 = legacyStyles.includes(nextStyle) ? null : nextStyle;
    const oldTopics = safeJson<string[]>(row.personalization_topics, []);
    const topics = input.personalizationTopics === undefined ? oldTopics : [...new Set(input.personalizationTopics)];
    await run(c.env,
      `UPDATE user_deen_preferences SET location_mode=?, latitude=?, longitude=?, location_label=?, time_zone=?, prayer_method=?, madhab=?, high_latitude=?, adjustments=?,
        hijri_method=?, hijri_offset_days=?, imsak_minutes=?, tracking_enabled=?, quran_font_size=?, quran_translation_key=?, quran_show_translation=?, quran_layout=?, quran_theme=?,
        tasbih_style=?, tasbih_haptics=?, tasbih_sound=?, ramadan_theme=?, updated_at=?,
        ramadan_countdown_enabled=?, personalization_enabled=?, personalization_topics=?, quran_immersion_environment=?, quran_immersion_static=?, tasbih_style_v2=? WHERE user_id=?`,
      mode, mode === 'none' ? null : lat, mode === 'none' ? null : lng, input.locationLabel === undefined ? row.location_label : input.locationLabel,
      input.timeZone ?? row.time_zone, input.method ?? row.prayer_method, input.madhab ?? row.madhab, input.highLatitude ?? row.high_latitude,
      input.adjustments ? JSON.stringify(input.adjustments) : row.adjustments, input.hijriMethod ?? row.hijri_method,
      input.hijriOffsetDays ?? row.hijri_offset_days, input.imsakMinutes ?? row.imsak_minutes, input.trackingEnabled === undefined ? row.tracking_enabled : input.trackingEnabled ? 1 : 0,
      input.quranFontSize ?? row.quran_font_size, input.quranTranslationKey === undefined ? row.quran_translation_key : input.quranTranslationKey,
      input.quranShowTranslation === undefined ? row.quran_show_translation : input.quranShowTranslation ? 1 : 0, input.quranLayout ?? row.quran_layout,
      input.quranTheme ?? row.quran_theme, baseStyle, input.tasbihHaptics === undefined ? row.tasbih_haptics : input.tasbihHaptics ? 1 : 0,
      input.tasbihSound === undefined ? row.tasbih_sound : input.tasbihSound ? 1 : 0, input.ramadanTheme === undefined ? row.ramadan_theme : input.ramadanTheme ? 1 : 0,
      now,
      input.ramadanCountdownEnabled === undefined ? (row.ramadan_countdown_enabled ?? 1) : input.ramadanCountdownEnabled ? 1 : 0,
      input.personalizationEnabled === undefined ? (row.personalization_enabled ?? 1) : input.personalizationEnabled ? 1 : 0,
      JSON.stringify(topics),
      input.quranImmersionEnvironment ?? row.quran_immersion_environment ?? 'galaxy-stars',
      input.quranImmersionStatic === undefined ? (row.quran_immersion_static ?? 0) : input.quranImmersionStatic ? 1 : 0,
      styleV2, userId);
    return c.json({ preferences: prefsToDto(await ensureDeenPrefs(c.env, userId)) });
  });

  // ---- Prayer settings / times / qibla ---------------------------------------------------------------------------
  register(app, { method: 'get', path: '/deen/prayer/settings', summary: 'Prayer calculation settings and method explanations', auth: 'user' }, USER, async (c) => {
    const prefs = prefsToDto(await ensureDeenPrefs(c.env, c.get('userId')));
    const { prayerMethodsResponse } = await import('../lib/deen');
    return c.json({
      preferences: prefs,
      methods: prayerMethodsResponse(),
      highLatitudeGuide: HIGH_LATITUDE_GUIDE,
      asrNote: 'Asr starts when a shadow is one length (most schools) or two lengths (Hanafi). This is your personal choice and never inferred from location or nationality.',
      notice: 'Calculated times are an aid. Follow your local mosque timetable if it differs; you can adjust each prayer by up to 60 minutes.',
    });
  });

  register(app, { method: 'patch', path: '/deen/prayer/settings', summary: 'Update prayer calculation preferences', auth: 'user', body: prayerSettingsSchema }, USER, async (c) => {
    const input = await readBody(c, prayerSettingsSchema);
    const userId = c.get('userId');
    const row = await ensureDeenPrefs(c.env, userId);
    const now = Date.now();
    if (input.timeZone !== undefined && !isTimeZone(input.timeZone)) throw new ApiError(400, 'validation_failed', 'Unknown time zone');
    await run(c.env,
      'UPDATE user_deen_preferences SET location_mode=?, latitude=?, longitude=?, location_label=?, time_zone=?, prayer_method=?, madhab=?, high_latitude=?, adjustments=?, updated_at=? WHERE user_id=?',
      input.locationMode ?? row.location_mode, input.latitude === undefined ? row.latitude : input.latitude, input.longitude === undefined ? row.longitude : input.longitude,
      input.locationLabel === undefined ? row.location_label : input.locationLabel, input.timeZone ?? row.time_zone, input.method ?? row.prayer_method,
      input.madhab ?? row.madhab, input.highLatitude ?? row.high_latitude, input.adjustments ? JSON.stringify(input.adjustments) : row.adjustments, now, userId);
    return c.json({ preferences: prefsToDto(await ensureDeenPrefs(c.env, userId)) });
  });

  register(app, { method: 'get', path: '/deen/prayer/times', summary: 'Calculated prayer times for a day in your configured location', auth: 'user' }, USER, async (c) => {
    const q = validate(z.object({ day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional() }), c.req.query());
    const prefs = prefsToDto(await ensureDeenPrefs(c.env, c.get('userId')));
    const coords = coordsFromPrefs(prefs);
    if (!coords) throw new ApiError(400, 'location_required', 'Add a location in Salah settings first');
    const today = todayIn(prefs.timeZone);
    const day = q.day ?? today;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(`${day}T00:00:00Z`))) throw new ApiError(400, 'validation_failed', 'Invalid day');
    const h = hijriInfo(day, prefs.hijriMethod, prefs.hijriOffsetDays);
    const ramadan = h.hijri.month === 9;
    const result = computeDayTimes(coords, day, prayerSettingsFromDto(prefs), { ramadan });
    if (!result) throw new ApiError(422, 'calculation_unavailable', 'Prayer times could not be calculated for this location and day');
    const p = nextPrayer(coords, new Date(), prayerSettingsFromDto(prefs), { isRamadan: (d) => hijriInfo(d, prefs.hijriMethod, prefs.hijriOffsetDays).hijri.month === 9 });
    const data: PrayerTimesDto = {
      day, timeZone: prefs.timeZone, method: result.method, madhab: result.madhab, ramadan,
      times: result.times.times, formatted: result.times.formatted,
      hijri: hijriDto(day, prefs.hijriMethod, prefs.hijriOffsetDays),
      nextPrayer: p && p.day === day ? { name: p.name, at: p.at, formatted: p.formatted, countdownSeconds: p.countdownSeconds } : null,
      notice: result.notice,
    };
    return c.json(data);
  });

  register(app, { method: 'get', path: '/deen/prayer/month', summary: 'Monthly prayer timetable for your configured location', auth: 'user' }, USER, async (c) => {
    const q = validate(z.object({ month: z.string().regex(/^\d{4}-\d{2}$/).optional() }), c.req.query());
    const prefs = prefsToDto(await ensureDeenPrefs(c.env, c.get('userId')));
    const coords = coordsFromPrefs(prefs);
    if (!coords) throw new ApiError(400, 'location_required', 'Add a location in Salah settings first');
    const month = q.month ?? todayIn(prefs.timeZone).slice(0, 7);
    const year = Number(month.slice(0, 4));
    const monthNumber = Number(month.slice(5, 7));
    const count = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
    const days: { day: string; formatted: Record<string, string> }[] = [];
    for (let d = 1; d <= count; d++) {
      const day = `${month}-${String(d).padStart(2, '0')}`;
      const h = hijriInfo(day, prefs.hijriMethod, prefs.hijriOffsetDays).hijri;
      const result = computeDayTimes(coords, day, prayerSettingsFromDto(prefs), { ramadan: h.month === 9 });
      if (result) days.push({ day, formatted: result.times.formatted });
    }
    return c.json({ month, timeZone: prefs.timeZone, method: prefs.prayerMethod, days, notice: 'Calculated timetable. Local mosques may differ slightly.' });
  });

  register(app, { method: 'get', path: '/deen/prayer/qibla', summary: 'Qibla bearing and limitations from your configured coordinates', auth: 'user' }, USER, async (c) => {
    const q = validate(qiblaQuerySchema, c.req.query());
    const prefs = prefsToDto(await ensureDeenPrefs(c.env, c.get('userId')));
    const coords = q.latitude !== undefined && q.longitude !== undefined ? { latitude: q.latitude, longitude: q.longitude } : coordsFromPrefs(prefs);
    if (!coords) {
      const data: QiblaDto = { available: false, bearing: null, distanceKm: null, guidance: 'Add a location in Salah settings to calculate the qibla direction.', limitations: 'Device sensors can be affected by magnetic interference.', locationLabel: prefs.locationLabel, notice: 'Your location is never shared with your spouse.' };
      return c.json({ ...data, calibration: CALIBRATION_STEPS });
    }
    const result = qiblaFor(coords);
    const data: QiblaDto = {
      available: true, bearing: result.bearingRounded, distanceKm: result.distanceKm, guidance: result.guidance, limitations: result.limitations,
      locationLabel: q.latitude !== undefined ? 'Manual coordinates (not saved)' : prefs.locationLabel,
      notice: 'Qibla direction is calculated from your coordinates. Your exact location is never exposed to your spouse.',
    };
    return c.json({ ...data, calibration: CALIBRATION_STEPS, exactBearing: result.bearing, source: result.source });
  });

  // ---- Personal prayer journal (private; never shared) ---------------------------------------------------------
  register(app, { method: 'get', path: '/deen/prayer/records', summary: 'Your private prayer journal records', auth: 'user' }, USER, async (c) => {
    const q = validate(z.object({ from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), limit: z.coerce.number().int().min(1).max(400).default(200) }), c.req.query());
    const rows = await all<PrayerRecordRow>(c.env,
      'SELECT id,day,prayer,state,note,created_at,updated_at FROM prayer_records WHERE user_id=? AND (? IS NULL OR day>=?) AND (? IS NULL OR day<=?) ORDER BY day DESC, prayer LIMIT ?',
      c.get('userId'), q.from ?? null, q.from ?? null, q.to ?? null, q.to ?? null, q.limit);
    return c.json({ items: rows.map(toPrayerRecord), privacy: 'Only you can read these records. They are never sent to your spouse, notifications or realtime events.' });
  });

  register(app, { method: 'put', path: '/deen/prayer/records', summary: 'Record or correct a private prayer entry (no reason required)', auth: 'user', body: prayerRecordSchema }, USER, async (c) => {
    const input = await readBody(c, prayerRecordSchema);
    const userId = c.get('userId');
    const now = Date.now();
    await run(c.env,
      `INSERT INTO prayer_records (id,user_id,day,prayer,state,note,visibility,created_at,updated_at) VALUES (?,?,?,?,?,?,'private',?,?)
       ON CONFLICT(user_id,day,prayer) DO UPDATE SET state=excluded.state, note=excluded.note, visibility='private', updated_at=excluded.updated_at`,
      uid(), userId, input.day, input.prayer, input.state, input.note ?? null, now, now);
    const row = await first<PrayerRecordRow>(c.env, 'SELECT id,day,prayer,state,note,created_at,updated_at FROM prayer_records WHERE user_id=? AND day=? AND prayer=?', userId, input.day, input.prayer);
    return c.json(toPrayerRecord(row!), 201);
  });

  register(app, { method: 'delete', path: '/deen/prayer/records/:id', summary: 'Delete one of your private prayer records', auth: 'user' }, USER, async (c) => {
    const res = await run(c.env, 'DELETE FROM prayer_records WHERE id=? AND user_id=?', c.req.param('id')!, c.get('userId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  register(app, { method: 'delete', path: '/deen/prayer/records', summary: 'Delete all your private prayer tracking history', auth: 'user', body: z.object({ confirm: z.literal('CLEAR') }) }, USER, async (c) => {
    await readBody(c, z.object({ confirm: z.literal('CLEAR') }));
    await run(c.env, 'DELETE FROM prayer_records WHERE user_id=?', c.get('userId'));
    return c.body(null, 204);
  });

  register(app, { method: 'get', path: '/deen/prayer/summary', summary: 'Private prayer journal summary (no score or streak)', auth: 'user' }, USER, async (c) => {
    const q = validate(z.object({ month: z.string().regex(/^\d{4}-\d{2}$/).optional() }), c.req.query());
    const prefs = await ensureDeenPrefs(c.env, c.get('userId'));
    const month = q.month ?? todayIn(prefs.time_zone).slice(0, 7);
    const rows = await all<{ prayer: string; state: string; n: number }>(c.env,
      'SELECT prayer,state,COUNT(*) AS n FROM prayer_records WHERE user_id=? AND day LIKE ? GROUP BY prayer,state', c.get('userId'), `${month}-%`);
    const counts: Record<string, Record<string, number>> = {};
    let total = 0;
    for (const r of rows) { counts[r.prayer] ??= {}; counts[r.prayer]![r.state] = r.n; total += r.n; }
    return c.json({ month, counts, totalRecorded: total, trackingEnabled: Boolean(prefs.tracking_enabled), notice: 'Records are voluntary and private. There is no score, streak or comparison; pausing is always allowed.' });
  });

  // ---- Voluntary shared prayer reminders -------------------------------------------------------------------------
  register(app, { method: 'get', path: '/deen/prayer/reminders', summary: 'Mutually configured gentle prayer reminders for your couple space', auth: 'user' }, USER, async (c) => {
    const m = await membershipOf(c.env, c.get('userId'));
    if (!m) return c.json({ items: [], paired: false });
    const rows = await all<{ prayer: string; minutes_before: number; enabled: number; message: string | null; created_by: string | null; updated_at: number }>(c.env,
      'SELECT prayer,minutes_before,enabled,message,created_by,updated_at FROM deen_shared_reminders WHERE couple_id=? ORDER BY prayer', m.coupleId);
    return c.json({
      items: rows.map((r) => ({ prayer: r.prayer, minutesBefore: r.minutes_before, enabled: Boolean(r.enabled), message: r.message, createdBy: r.created_by, updatedAt: r.updated_at })),
      paired: Boolean(m.partnerId),
      notice: 'Reminders are optional and configurable. A spouse is never notified about whether a prayer was recorded.',
    });
  });

  register(app, { method: 'put', path: '/deen/prayer/reminders', summary: 'Configure or mute a shared prayer reminder', auth: 'couple', body: sharedPrayerReminderSchema }, USER, requireCouple(), async (c) => {
    const input = await readBody(c, sharedPrayerReminderSchema);
    const now = Date.now();
    await run(c.env,
      `INSERT INTO deen_shared_reminders (couple_id,prayer,created_by,minutes_before,enabled,message,updated_at) VALUES (?,?,?,?,?,?,?)
       ON CONFLICT(couple_id,prayer) DO UPDATE SET created_by=excluded.created_by, minutes_before=excluded.minutes_before, enabled=excluded.enabled, message=excluded.message, updated_at=excluded.updated_at`,
      c.get('coupleId'), input.prayer, c.get('userId'), input.minutesBefore, input.enabled ? 1 : 0, input.message ?? null, now);
    return c.json({ prayer: input.prayer, minutesBefore: input.minutesBefore, enabled: input.enabled, message: input.message ?? null, updatedAt: now });
  });

  register(app, { method: 'post', path: '/deen/prayer/remind', summary: 'Send a gentle optional prayer reminder to your spouse', auth: 'paired', body: prayerRemindSchema }, USER, requireCouple(true), async (c) => {
    const input = await readBody(c, prayerRemindSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const prefs = prefsToDto(await ensureDeenPrefs(c.env, userId));
    const day = todayIn(prefs.timeZone);
    // One reminder per prayer, kind and local day prevents spam. Never based on prayer records.
    const res = await run(c.env, 'INSERT OR IGNORE INTO salah_reminder_log (couple_id,prayer,day,kind,sender_id,created_at) VALUES (?,?,?,?,?,?)', coupleId, input.prayer, day, input.kind, userId, Date.now());
    if (!res.meta.changes) return c.json({ sent: false, reason: 'already_sent', message: 'A gentle reminder was already sent for this prayer today.' });
    await notifyDeen(c.env, { userId: c.get('partnerId'), coupleId, category: 'salah', route: '/deen/salah' });
    await publishDeen(c.env, coupleId, 'deen.shared.progress.updated', userId, { reminder: input.prayer, kind: input.kind });
    await track(c.env, 'deen_prayer_reminder_sent', userId, coupleId);
    return c.json({ sent: true, message: input.kind === 'reflection_invite' ? 'Would you like to spend a little time reflecting together?' : `A gentle reminder that ${input.prayer[0]!.toUpperCase()}${input.prayer.slice(1)} is approaching.` });
  });

  // ---- Islamic calendar -----------------------------------------------------------------------------------------
  const personalEvents = async (env: Env, userId: string) => {
    const m = await membershipOf(env, userId);
    return all<{ id: string; user_id: string; title: string; day: string | null; hijri_month: number | null; hijri_day: number | null; yearly: number; visibility: 'private' | 'shared'; note: string | null; created_at: number }>(env,
      `SELECT * FROM deen_calendar_events WHERE user_id=?1 OR (visibility='shared' AND couple_id=?2 AND user_id=?3) ORDER BY COALESCE(day,'9999-12-31'), created_at`,
      userId, m?.coupleId ?? null, m?.partnerId ?? null);
  };
  const toCalEvent = (r: { id: string; user_id?: string; title: string; day: string | null; hijri_month: number | null; hijri_day: number | null; yearly: number; visibility: 'private' | 'shared'; note: string | null; created_at?: number }, viewerId?: string): IslamicCalendarEventDto & { mine?: boolean } => ({
    id: r.id, title: r.title, kind: 'personal', day: r.day, hijriMonth: r.hijri_month, hijriDay: r.hijri_day, yearly: Boolean(r.yearly),
    visibility: r.visibility, note: r.note, calculated: false, createdAt: r.created_at, ...(viewerId ? { mine: r.user_id === viewerId } : {}),
  });

  register(app, { method: 'get', path: '/deen/calendar', summary: 'Islamic calendar month with calculated Hijri dates, occasions and personal events', auth: 'user' }, USER, async (c) => {
    const q = validate(z.object({ month: z.string().regex(/^\d{4}-\d{2}$/).optional() }), c.req.query());
    const prefs = prefsToDto(await ensureDeenPrefs(c.env, c.get('userId')));
    const today = todayIn(prefs.timeZone);
    const month = q.month ?? today.slice(0, 7);
    const year = Number(month.slice(0, 4));
    const monthNumber = Number(month.slice(5, 7));
    const count = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
    const days: { day: string; hijri: { year: number; month: number; day: number }; formatted: string; ramadan: boolean; occasions: { id: string; name: string; source: string }[] }[] = [];
    for (let d = 1; d <= count; d++) {
      const day = `${month}-${String(d).padStart(2, '0')}`;
      const info = hijriInfo(day, prefs.hijriMethod, prefs.hijriOffsetDays);
      days.push({
        day, hijri: info.hijri, formatted: info.formatted, ramadan: info.hijri.month === 9,
        occasions: eventsOn(info.hijri).map((e) => ({ id: e.id, name: e.en.name, source: e.source })),
      });
    }
    const convert = (day: string) => hijriInfo(day, prefs.hijriMethod, prefs.hijriOffsetDays).hijri;
    const { upcomingEvents } = await import('@noor-together/deen');
    const upcoming = upcomingEvents(convert, today, 180).slice(0, 12).map((u) => ({ id: u.event.id, name: u.event.en.name, start: u.day, inDays: u.inDays, kind: u.event.kind, about: u.event.en.about, source: u.event.source, calculated: true }));
    const events = (await personalEvents(c.env, c.get('userId'))).map((e) => toCalEvent(e, c.get('userId')));
    return c.json({
      month, timeZone: prefs.timeZone, today,
      hijriToday: hijriInfo(today, prefs.hijriMethod, prefs.hijriOffsetDays),
      method: prefs.hijriMethod, offsetDays: prefs.hijriOffsetDays, days, upcoming, events,
      notice: 'Islamic dates are calculated and may differ from local moon sighting or your local authority. Personal events are private unless you explicitly share them.',
    });
  });

  register(app, { method: 'post', path: '/deen/calendar/events', summary: 'Add a personal Islamic calendar event', auth: 'user', body: deenCalendarEventSchema }, USER, async (c) => {
    const input = await readBody(c, deenCalendarEventSchema);
    const m = await membershipOf(c.env, c.get('userId'));
    if (input.visibility === 'shared' && !m) throw new ApiError(403, 'no_couple', 'Join a couple space before sharing calendar events');
    const id = uid();
    const now = Date.now();
    await run(c.env,
      `INSERT INTO deen_calendar_events (id,user_id,couple_id,title,day,hijri_month,hijri_day,yearly,visibility,note,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      id, c.get('userId'), m?.coupleId ?? null, input.title, input.day ?? null, input.hijriMonth ?? null, input.hijriDay ?? null, input.yearly === false ? 0 : 1,
      input.visibility, input.note ?? null, now, now);
    const row = await first<{ id: string; user_id: string; title: string; day: string | null; hijri_month: number | null; hijri_day: number | null; yearly: number; visibility: 'private' | 'shared'; note: string | null; created_at: number }>(c.env, 'SELECT * FROM deen_calendar_events WHERE id=?', id);
    return c.json(toCalEvent(row!, c.get('userId')), 201);
  });

  register(app, { method: 'get', path: '/deen/calendar/events', summary: 'Your calendar events and shared spouse events', auth: 'user' }, USER, async (c) => {
    const rows = await personalEvents(c.env, c.get('userId'));
    return c.json({ items: rows.map((e) => toCalEvent(e, c.get('userId'))) });
  });

  register(app, { method: 'patch', path: '/deen/calendar/events/:id', summary: 'Edit your personal calendar event', auth: 'user', body: deenCalendarEventUpdateSchema }, USER, async (c) => {
    const input = await readBody(c, deenCalendarEventUpdateSchema);
    const row = await first<{ id: string; user_id: string; title: string; day: string | null; hijri_month: number | null; hijri_day: number | null; yearly: number; visibility: 'private' | 'shared'; note: string | null; created_at: number }>(c.env, 'SELECT * FROM deen_calendar_events WHERE id=? AND user_id=?', c.req.param('id')!, c.get('userId'));
    if (!row) throw notFound();
    await run(c.env, 'UPDATE deen_calendar_events SET title=?, day=?, hijri_month=?, hijri_day=?, yearly=?, visibility=?, note=?, updated_at=? WHERE id=? AND user_id=?',
      input.title ?? row.title, input.day === undefined ? row.day : input.day, input.hijriMonth === undefined ? row.hijri_month : input.hijriMonth,
      input.hijriDay === undefined ? row.hijri_day : input.hijriDay, input.yearly === undefined ? row.yearly : input.yearly ? 1 : 0,
      input.visibility ?? row.visibility, input.note === undefined ? row.note : input.note, Date.now(), row.id, c.get('userId'));
    const fresh = await first<typeof row>(c.env, 'SELECT * FROM deen_calendar_events WHERE id=?', row.id);
    return c.json(toCalEvent(fresh!, c.get('userId')));
  });

  register(app, { method: 'delete', path: '/deen/calendar/events/:id', summary: 'Delete your personal calendar event', auth: 'user' }, USER, async (c) => {
    const res = await run(c.env, 'DELETE FROM deen_calendar_events WHERE id=? AND user_id=?', c.req.param('id')!, c.get('userId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  // ---- Sharing permissions --------------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/deen/sharing', summary: 'What you are sharing and one-tap revocation per scope', auth: 'user' }, USER, async (c) => c.json(await sharingState(c.env, c.get('userId'))));

  register(app, { method: 'put', path: '/deen/sharing', summary: 'Enable or revoke a sharing scope (revocation also makes shared items private)', auth: 'user', body: sharingPermissionSchema }, USER, async (c) => {
    const input = await readBody(c, sharingPermissionSchema);
    if (!SHARING_SCOPES.some((s) => s.key === input.scope)) throw new ApiError(400, 'validation_failed', 'Unknown sharing scope');
    const userId = c.get('userId');
    const now = Date.now();
    await run(c.env,
      'INSERT INTO deen_sharing_permissions (user_id,scope,enabled,updated_at) VALUES (?,?,?,?) ON CONFLICT(user_id,scope) DO UPDATE SET enabled=excluded.enabled, updated_at=excluded.updated_at',
      userId, input.scope, input.enabled ? 1 : 0, now);
    if (!input.enabled) {
      const batch = [];
      if (input.scope === 'quran_reflections') batch.push(stmt(c.env, "UPDATE quran_reflections SET visibility='private', shared_at=NULL, updated_at=? WHERE user_id=? AND visibility='shared'", now, userId));
      if (input.scope === 'duas') batch.push(stmt(c.env, "UPDATE deen_duas SET visibility='private', updated_at=? WHERE user_id=? AND visibility='shared'", now, userId));
      if (input.scope === 'fasting') batch.push(stmt(c.env, "UPDATE fasting_records SET visibility='private', updated_at=? WHERE user_id=? AND visibility='shared'", now, userId));
      if (input.scope === 'prayer_records') batch.push(stmt(c.env, "UPDATE prayer_records SET visibility='private', updated_at=? WHERE user_id=? AND visibility='shared'", now, userId));
      if (input.scope === 'charity') {
        batch.push(stmt(c.env, "UPDATE charity_contributions SET visibility='private', updated_at=? WHERE user_id=? AND visibility='shared'", now, userId));
        batch.push(stmt(c.env, "UPDATE deen_savings_contributions SET visibility='private' WHERE user_id=? AND visibility='shared'", userId));
        batch.push(stmt(c.env, 'UPDATE zakat_plans SET shared=0, updated_at=? WHERE user_id=? AND shared=1', now, userId));
      }
      if (input.scope === 'learning') batch.push(stmt(c.env, 'UPDATE deen_learning_progress SET shared=0, updated_at=? WHERE user_id=? AND shared=1', now, userId));
      if (input.scope === 'dua_garden') batch.push(stmt(c.env, "UPDATE deen_dua_garden_markers SET visibility='private', updated_at=? WHERE user_id=? AND visibility='shared'", now, userId));
      if (input.scope === 'spiritual_journey') batch.push(stmt(c.env, "UPDATE deen_spiritual_journey_entries SET visibility='private', updated_at=? WHERE user_id=? AND visibility='shared'", now, userId));
      if (batch.length) await c.env.DB.batch(batch);
      const m = await membershipOf(c.env, userId);
      if (m) await publishDeen(c.env, m.coupleId, 'deen.sharing.revoked', userId, { scope: input.scope });
      await track(c.env, 'deen_sharing_revoked', userId, m?.coupleId ?? null);
    }
    return c.json(await sharingState(c.env, userId));
  });

  // ---- Reminders and notification preferences -------------------------------------------------------------------
  register(app, { method: 'get', path: '/deen/reminders', summary: 'Your optional personal Our Deen reminders', auth: 'user' }, USER, async (c) => c.json({ items: (await REMINDER_ROWS(c.env, c.get('userId'))).map(toReminder) }));

  register(app, { method: 'post', path: '/deen/reminders', summary: 'Create an optional reminder', auth: 'user', body: deenReminderSchema }, USER, async (c) => {
    const input = await readBody(c, deenReminderSchema);
    if (!isTimeZone(input.timeZone)) throw new ApiError(400, 'validation_failed', 'Unknown time zone');
    const m = await membershipOf(c.env, c.get('userId'));
    const id = uid();
    const now = Date.now();
    await run(c.env,
      'INSERT INTO deen_reminders (id,user_id,couple_id,category,label,time_minute,days,time_zone,enabled,created_at,updated_at,relative_kind,relative_offset_minutes) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)',
      id, c.get('userId'), m?.coupleId ?? null, input.category, input.label, input.timeMinute, JSON.stringify([...new Set(input.days)].sort()), input.timeZone, input.enabled ? 1 : 0, now, now,
      input.relativeKind ?? null, input.relativeOffsetMinutes ?? 0);
    const row = (await REMINDER_ROWS(c.env, c.get('userId'))).find((r) => r.id === id)!;
    return c.json(toReminder(row), 201);
  });

  register(app, { method: 'patch', path: '/deen/reminders/:id', summary: 'Edit or pause a reminder', auth: 'user', body: deenReminderUpdateSchema }, USER, async (c) => {
    const input = await readBody(c, deenReminderUpdateSchema);
    const row = await first<ReminderRow & { category: string }>(c.env,
      'SELECT * FROM deen_reminders WHERE id=? AND user_id=?', c.req.param('id')!, c.get('userId'));
    if (!row) throw notFound();
    if (input.timeZone !== undefined && !isTimeZone(input.timeZone)) throw new ApiError(400, 'validation_failed', 'Unknown time zone');
    await run(c.env, 'UPDATE deen_reminders SET category=?, label=?, time_minute=?, days=?, time_zone=?, enabled=?, relative_kind=?, relative_offset_minutes=?, updated_at=? WHERE id=? AND user_id=?',
      input.category ?? row.category, input.label ?? row.label, input.timeMinute ?? row.time_minute,
      input.days ? JSON.stringify([...new Set(input.days)].sort()) : row.days, input.timeZone ?? row.time_zone,
      input.enabled === undefined ? row.enabled : input.enabled ? 1 : 0,
      input.relativeKind === undefined ? (row.relative_kind ?? null) : input.relativeKind,
      input.relativeOffsetMinutes === undefined ? (row.relative_offset_minutes ?? 0) : input.relativeOffsetMinutes,
      Date.now(), row.id, c.get('userId'));
    const fresh = (await REMINDER_ROWS(c.env, c.get('userId'))).find((r) => r.id === row.id)!;
    return c.json(toReminder(fresh));
  });

  register(app, { method: 'delete', path: '/deen/reminders/:id', summary: 'Delete a reminder', auth: 'user' }, USER, async (c) => {
    const res = await run(c.env, 'DELETE FROM deen_reminders WHERE id=? AND user_id=?', c.req.param('id')!, c.get('userId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  register(app, { method: 'get', path: '/deen/notifications', summary: 'Our Deen notification preferences', auth: 'user' }, USER, async (c) => {
    const [rows, prefs] = await Promise.all([
      all<{ category: string; enabled: number }>(c.env, 'SELECT category,enabled FROM notification_preferences WHERE user_id=?', c.get('userId')),
      first<{ quiet_start: number | null; quiet_end: number | null; show_previews: number }>(c.env, 'SELECT quiet_start,quiet_end,show_previews FROM user_preferences WHERE user_id=?', c.get('userId')),
    ]);
    const map = new Map(rows.map((r) => [r.category, Boolean(r.enabled)]));
    const data: DeenNotificationPrefsDto = {
      categories: DEEN_NOTIFICATION_CATEGORIES.map((cat) => ({ ...cat, enabled: map.get(cat.key) ?? true })),
      quietHours: { start: prefs?.quiet_start ?? null, end: prefs?.quiet_end ?? null },
      showPreviews: Boolean(prefs?.show_previews ?? 0),
    };
    return c.json({ ...data, notice: 'Lock-screen previews stay neutral and never contain worship records, dua text or reflection content.' });
  });

  register(app, { method: 'put', path: '/deen/notifications', summary: 'Update Our Deen notification preferences', auth: 'user', body: deenNotificationPrefsSchema }, USER, async (c) => {
    const input = await readBody(c, deenNotificationPrefsSchema);
    const userId = c.get('userId');
    for (const [category, enabled] of Object.entries(input.preferences)) {
      if (!DEEN_NOTIFICATION_KEYS.has(category)) throw new ApiError(400, 'validation_failed', `Unknown notification category: ${category}`);
      await run(c.env, 'INSERT INTO notification_preferences (user_id,category,enabled) VALUES (?,?,?) ON CONFLICT(user_id,category) DO UPDATE SET enabled=excluded.enabled', userId, category, enabled ? 1 : 0);
    }
    const rows = await all<{ category: string; enabled: number }>(c.env, 'SELECT category,enabled FROM notification_preferences WHERE user_id=?', userId);
    const map = new Map(rows.map((r) => [r.category, Boolean(r.enabled)]));
    return c.json({ categories: DEEN_NOTIFICATION_CATEGORIES.map((cat) => ({ ...cat, enabled: map.get(cat.key) ?? true })) });
  });

  // ---- Content catalogue / daily / sources / reports ------------------------------------------------------------
  register(app, { method: 'get', path: '/deen/content', summary: 'Published, source-verified Islamic content catalogue', auth: 'user' }, USER, async (c) => {
    const q = validate(z.object({ type: z.string().max(40).optional(), search: z.string().trim().max(80).optional(), limit: z.coerce.number().int().min(1).max(100).default(40) }), c.req.query());
    const rows = await all<ContentJoinRow>(c.env,
      `SELECT i.*, s.title AS source_title FROM islamic_content i LEFT JOIN content_sources s ON s.id=i.source_id
       WHERE ${PUBLISHED_CONTENT_SQL} ${q.type ? 'AND i.content_type=?' : ''} ORDER BY i.published_at DESC, i.id LIMIT ?`,
      ...(q.type ? [q.type] : []), q.limit);
    const saved = new Set((await all<{ content_id: string }>(c.env, 'SELECT content_id FROM deen_saved_content WHERE user_id=?', c.get('userId'))).map((s) => s.content_id));
    let items = rows.map((r) => ({ ...mapContentRow(r), saved: saved.has(r.id) }));
    if (q.search) {
      const needle = q.search.toLowerCase();
      items = items.filter((i) => `${i.title} ${i.summary ?? ''} ${i.body}`.toLowerCase().includes(needle));
    }
    return c.json({ items, total: items.length, notice: 'Only content with a verified source and required approval level is listed.' });
  });

  register(app, { method: 'get', path: '/deen/content/:id', summary: 'One published content item with source registry entry', auth: 'user' }, USER, async (c) => {
    const row = await first<ContentJoinRow>(c.env,
      `SELECT i.*, s.title AS source_title FROM islamic_content i LEFT JOIN content_sources s ON s.id=i.source_id WHERE i.id=? AND ${PUBLISHED_CONTENT_SQL}`, c.req.param('id')!);
    if (!row) throw notFound();
    const mapCheck = canPublish({
      contentType: row.content_type as never, workflowStatus: row.workflow_status as never, approvalKind: (row.approval_kind ?? null) as never,
      sourceId: row.source_id, hasCitationOrBody: Boolean(row.body || row.source_reference), correctionRequired: row.workflow_status === 'correction_required',
    });
    if (!mapCheck.ok) throw notFound();
    const source = row.source_id ? await first<SourceRow>(c.env, 'SELECT * FROM content_sources WHERE id=?', row.source_id) : null;
    const saved = Boolean(await first(c.env, 'SELECT 1 AS ok FROM deen_saved_content WHERE user_id=? AND content_id=?', c.get('userId'), row.id));
    return c.json({ item: { ...mapContentRow(row), saved }, source: source ? mapSourceRow(source) : null });
  });

  register(app, { method: 'get', path: '/deen/daily', summary: 'Daily knowledge, dua and reflection (published content only)', auth: 'user' }, USER, async (c) => {
    const prefs = prefsToDto(await ensureDeenPrefs(c.env, c.get('userId')));
    const day = todayIn(prefs.timeZone);
    const knowledge = await dailyOf(c.env, 'daily_knowledge', day, (r) => {
      const m = mapContentRow(r);
      return { id: m.id, title: m.title, body: m.body, sourceTitle: m.sourceTitle, sourceReference: m.sourceReference, metadata: m.metadata };
    });
    return c.json({ day, knowledge, dua: await dailyDuaFor(c.env, day), reflection: await dailyReflectionFor(c.env, day), notice: 'Daily items are selected deterministically from published content only. Missing items remain hidden until reviewed.' });
  });

  register(app, { method: 'post', path: '/deen/content/:id/save', summary: 'Save published content to your private collection', auth: 'user' }, USER, async (c) => {
    const exists = await first(c.env, `SELECT 1 AS ok FROM islamic_content WHERE id=? AND ${PUBLISHED_CONTENT_SQL}`, c.req.param('id')!);
    if (!exists) throw notFound();
    await run(c.env, 'INSERT OR IGNORE INTO deen_saved_content (user_id,content_id,created_at) VALUES (?,?,?)', c.get('userId'), c.req.param('id')!, Date.now());
    return c.body(null, 204);
  });

  register(app, { method: 'delete', path: '/deen/content/:id/save', summary: 'Remove saved content', auth: 'user' }, USER, async (c) => {
    await run(c.env, 'DELETE FROM deen_saved_content WHERE user_id=? AND content_id=?', c.get('userId'), c.req.param('id')!);
    return c.body(null, 204);
  });

  register(app, { method: 'get', path: '/deen/saved', summary: 'Your saved content', auth: 'user' }, USER, async (c) => {
    const rows = await all<ContentJoinRow>(c.env,
      `SELECT i.*, s.title AS source_title FROM deen_saved_content d JOIN islamic_content i ON i.id=d.content_id LEFT JOIN content_sources s ON s.id=i.source_id
       WHERE d.user_id=? AND ${PUBLISHED_CONTENT_SQL.replace(/publication_status/g, 'i.publication_status').replace(/review_status/g, 'i.review_status').replace(/workflow_status/g, 'i.workflow_status').replace(/source_id/g, 'i.source_id').replace(/content_type/g, 'i.content_type').replace(/\bapproval_kind\b/g, 'i.approval_kind')}
       ORDER BY d.created_at DESC`, c.get('userId'));
    return c.json({ items: rows.map((r) => ({ ...mapContentRow(r), saved: true })) });
  });

  register(app, { method: 'post', path: '/deen/content/:id/report', summary: 'Report a concern about religious content', auth: 'user', body: deenContentReportSchema }, USER, async (c) => {
    const input = await readBody(c, deenContentReportSchema);
    const row = await first<{ id: string }>(c.env, 'SELECT id FROM islamic_content WHERE id=?', c.req.param('id')!);
    if (!row) throw notFound();
    const id = uid();
    await run(c.env, 'INSERT INTO content_reports (id,reporter_id,target_type,target_id,reason,status,created_at,note) VALUES (?,?,?,?,?,?,?,?)',
      id, c.get('userId'), 'islamic_content', row.id, input.reason, 'open', Date.now(), input.note ?? null);
    return c.json({ id, status: 'open' }, 201);
  });

  register(app, { method: 'get', path: '/deen/sources', summary: 'Public religious content source registry', auth: 'user' }, USER, async (c) => {
    const rows = await all<SourceRow>(c.env, 'SELECT * FROM content_sources ORDER BY id');
    return c.json({ items: rows.map(mapSourceRow), core: CORE_SOURCES });
  });

  // ---- Reading room interaction points and seasonal home ---------------------------------------------------------
  register(app, { method: 'get', path: '/deen/home-actions', summary: 'Islamic reading room object interaction points', auth: 'user' }, USER, async (c) => {
    const m = await membershipOf(c.env, c.get('userId'));
    let objects: { objectKey: string; actions: { actionKey: string; label: string; description: string; route: string; illustrationKey: string }[] }[] = [];
    if (m) {
      const rows = await all<{ object_key: string; action_key: string; label: string; description: string; route: string; illustration_key: string }>(c.env,
        "SELECT object_key,action_key,label,description,route,illustration_key FROM home_object_actions WHERE enabled=1 AND object_key IN ('quran_stand','bookshelf','prayer_rug','tasbih_beads','writing_desk','ramadan_lantern','wall_calendar','iftar_table','gift_box','garden_bench') ORDER BY position");
      const byObject = new Map<string, typeof objects[number]['actions']>();
      for (const r of rows) {
        const list = byObject.get(r.object_key) ?? [];
        if (!list.some((a) => a.actionKey === r.action_key)) {
          const mapped = { actionKey: r.action_key, label: r.label, description: r.description, route: r.route, illustrationKey: r.illustration_key };
          list.push(mapped);
        }
        byObject.set(r.object_key, list);
      }
      objects = [...byObject.entries()].map(([objectKey, actions]) => ({ objectKey, actions }));
    }
    if (!objects.length) {
      const fallback = new Map<string, { actionKey: string; label: string; description: string; route: string; illustrationKey: string }[]>();
      for (const a of DEEN_HOME_ACTIONS) {
        const key = a.objectKey === 'tasbih_beads' ? 'tasbih' : a.objectKey;
        const list = fallback.get(a.objectKey) ?? [];
        if (!list.some((x) => x.actionKey === a.actionKey)) list.push({ actionKey: a.actionKey, label: a.label, description: a.description, route: a.route, illustrationKey: a.illustrationKey });
        fallback.set(key, list);
      }
      objects = [...fallback.entries()].map(([objectKey, actions]) => ({ objectKey, actions }));
    }
    let seasonal: { themeKey: string | null; enabled: boolean } | null = null;
    if (m) {
      const row = await first<{ theme_key: string | null; enabled: number }>(c.env, 'SELECT theme_key,enabled FROM home_seasonal_preferences WHERE couple_id=?', m.coupleId);
      if (row) seasonal = { themeKey: row.theme_key, enabled: Boolean(row.enabled) };
    }
    return c.json({ objects, seasonal, notice: 'Sacred objects are presented respectfully as interactive prompts only. No Quranic text is printed on decorative artwork.' });
  });

  register(app, { method: 'get', path: '/home/seasonal', summary: 'Optional Ramadan and Eid home seasonal themes (cosmetic only)', auth: 'couple' }, USER, requireCouple(), async (c) => {
    const themes = await all<{ key: string; name: string; season: string; description: string; preview_art: string }>(c.env, "SELECT key,name,season,description,preview_art FROM home_seasonal_themes WHERE status='published' ORDER BY position");
    const items = await all<{ key: string; theme_key: string; name: string; description: string; art_key: string; slot: string }>(c.env, "SELECT key,theme_key,name,description,art_key,slot FROM home_seasonal_items WHERE status='published' ORDER BY position");
    const current = await first<{ theme_key: string | null; enabled: number; updated_at: number }>(c.env, 'SELECT theme_key,enabled,updated_at FROM home_seasonal_preferences WHERE couple_id=?', c.get('coupleId'));
    const disabled = await all<{ item_key: string }>(c.env, 'SELECT item_key FROM home_seasonal_item_preferences WHERE couple_id=? AND enabled=0', c.get('coupleId'));
    return c.json({
      themes: themes.map((t) => ({ key: t.key, name: t.name, season: t.season, description: t.description, previewArt: t.preview_art, items: items.filter((i) => i.theme_key === t.key).map((i) => ({ key: i.key, name: i.name, description: i.description, artKey: i.art_key, slot: i.slot })) })),
      selected: current ? { themeKey: current.theme_key, enabled: Boolean(current.enabled), updatedAt: current.updated_at, disabledItemKeys: disabled.map((d) => d.item_key) } : null,
      notice: 'Seasonal themes are decorative and available to every couple. They are never unlocked by prayers, fasting, Quran verses or Dhikr counts.',
    });
  });

  register(app, { method: 'put', path: '/home/seasonal', summary: 'Apply or remove an optional seasonal home theme', auth: 'couple', body: z.object({ themeKey: z.string().max(60).nullable(), enabled: z.boolean() }) }, USER, requireCouple(), async (c) => {
    const input = await readBody(c, z.object({ themeKey: z.string().max(60).nullable(), enabled: z.boolean() }));
    if (input.enabled) {
      if (!input.themeKey) throw new ApiError(400, 'validation_failed', 'Choose a theme to apply');
      const exists = await first(c.env, "SELECT 1 AS ok FROM home_seasonal_themes WHERE key=? AND status='published'", input.themeKey);
      if (!exists) throw notFound();
    }
    const now = Date.now();
    await run(c.env,
      `INSERT INTO home_seasonal_preferences (couple_id,theme_key,enabled,updated_at) VALUES (?,?,?,?)
       ON CONFLICT(couple_id) DO UPDATE SET theme_key=excluded.theme_key, enabled=excluded.enabled, updated_at=excluded.updated_at`,
      c.get('coupleId'), input.themeKey, input.enabled ? 1 : 0, now);
    await publishDeen(c.env, c.get('coupleId'), 'deen.home.season', c.get('userId'), { themeKey: input.themeKey ?? 'none', enabled: input.enabled });
    return c.json({ selected: { themeKey: input.themeKey, enabled: input.enabled, updatedAt: now } });
  });

  register(app, { method: 'put', path: '/home/seasonal/items', summary: 'Customise which decorative seasonal items appear in the shared home', auth: 'couple', body: seasonalItemPreferenceSchema }, USER, requireCouple(), async (c) => {
    const input = await readBody(c, seasonalItemPreferenceSchema);
    const item = await first<{ key: string; theme_key: string }>(c.env, "SELECT key,theme_key FROM home_seasonal_items WHERE key=? AND status='published'", input.itemKey);
    if (!item) throw notFound();
    const current = await first<{ theme_key: string | null; enabled: number }>(c.env, 'SELECT theme_key,enabled FROM home_seasonal_preferences WHERE couple_id=?', c.get('coupleId'));
    if (!current || !current.enabled || current.theme_key !== item.theme_key) throw new ApiError(400, 'no_active_theme', 'Apply this item’s seasonal theme before customising it');
    await run(c.env,
      `INSERT INTO home_seasonal_item_preferences (couple_id,item_key,enabled,updated_at) VALUES (?,?,?,?)
       ON CONFLICT(couple_id,item_key) DO UPDATE SET enabled=excluded.enabled, updated_at=excluded.updated_at`,
      c.get('coupleId'), input.itemKey, input.enabled ? 1 : 0, Date.now());
    await publishDeen(c.env, c.get('coupleId'), 'deen.home.season', c.get('userId'), { themeKey: current.theme_key ?? 'none', enabled: true, itemKey: input.itemKey, itemEnabled: input.enabled });
    return c.json({ itemKey: input.itemKey, enabled: input.enabled });
  });

  // ---- Offline manifest -----------------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/deen/offline/manifest', summary: 'Manifest of downloadable offline packs with verified checksums', auth: 'user' }, USER, async (c) => {
    const meta = await all<{ key: string; value: string }>(c.env, 'SELECT key,value FROM quran_metadata');
    const map = new Map(meta.map((m) => [m.key, m.value]));
    const editions = await all<{ key: string; version: string; sha256: string; bytes: number; title: string }>(c.env, "SELECT key,version,sha256,bytes,title FROM quran_translation_editions WHERE status='published'");
    const [counts] = await Promise.all([
      first<{ journeyDays: number; discoveryCards: number; stationery: number; environments: number; sessionTemplates: number; reflectionCards: number; duas: number; verses: number }>(c.env,
        `SELECT (SELECT COUNT(*) FROM deen_ramadan_journey_days WHERE content_status='published') AS journeyDays,
         (SELECT COUNT(*) FROM deen_discovery_cards WHERE status='published') AS discoveryCards,
         (SELECT COUNT(*) FROM deen_dua_letter_stationery WHERE status='published') AS stationery,
         (SELECT COUNT(*) FROM deen_immersion_environments WHERE status='published') AS environments,
         (SELECT COUNT(*) FROM deen_session_templates WHERE status='published') AS sessionTemplates,
         (SELECT COUNT(*) FROM deen_reflection_cards WHERE status='published') AS reflectionCards,
         (SELECT COUNT(*) FROM islamic_content WHERE content_type IN ('dua','dhikr') AND publication_status='published') AS duas,
         (SELECT COUNT(*) FROM quran_ayahs) AS verses`),
    ]);
    return c.json({
      version: 'deen-offline-v2',
      generatedAt: Date.now(),
      quran: {
        version: TANZIL.textVersion, source: 'Tanzil Project (CC BY 3.0)', textSha256: map.get('uthmani_sha256') ?? TANZIL.textSha256,
        metadataSha256: map.get('metadata_sha256') ?? TANZIL.metadataSha256, surahCount: 114, ayahCount: 6236,
        endpoints: { surahs: '/deen/quran/surahs', surah: '/deen/quran/surah/:number?translation=', page: '/deen/quran/page/:number?translation=' },
      },
      translations: editions,
      packs: [
        { key: 'quran-corpus', version: TANZIL.textVersion, sha256: map.get('uthmani_sha256') ?? TANZIL.textSha256, count: counts?.verses ?? 0, unit: 'ayahs', endpoints: ['/deen/quran/surahs', '/deen/quran/surah/:number', '/deen/quran/page/:number'] },
        { key: 'ramadan-journey', version: 'editorial-v1', count: counts?.journeyDays ?? 0, unit: 'days', endpoints: ['/deen/ramadan/journey', '/deen/ramadan/journey/:day'] },
        { key: 'islamic-discovery', version: 'editorial-v1', count: counts?.discoveryCards ?? 0, unit: 'cards', endpoints: ['/deen/discovery', '/deen/discovery/:id'] },
        { key: 'dua-library', version: 'cited-v1', count: counts?.duas ?? 0, unit: 'duas', endpoints: ['/deen/duas/catalog', '/deen/dhikr/catalog'], reviewNotice: 'Scholarly review of transmitted duas remains pending.' },
        { key: 'dua-letter-stationery', version: 'design-v1', count: counts?.stationery ?? 0, unit: 'designs', endpoints: ['/deen/dua-letters/stationery'] },
        { key: 'quran-immersion-metadata', version: 'design-v1', count: counts?.environments ?? 0, unit: 'environments', endpoints: ['/deen/immersion/environments'] },
        { key: 'ramadan-session-templates', version: 'editorial-v1', count: counts?.sessionTemplates ?? 0, unit: 'templates', endpoints: ['/deen/sessions/templates'] },
        { key: 'reflection-cards', version: 'editorial-v1', count: counts?.reflectionCards ?? 0, unit: 'cards', endpoints: ['/deen/reflection-cards'] },
      ],
      content: {
        duas: '/deen/duas/catalog', adhkar: '/deen/dhikr/catalog', calendar: '/deen/calendar', journey: '/deen/ramadan/journey',
        downloads: 'Audio downloads are only offered where the source licence permits. Quran text, translations, journey/day and discovery packs can be cached by the client; on-device persistent cache verification is partial in this build and documented in OFFLINE_DEEN_ARCHITECTURE.md.',
        notice: 'Downloaded content is verified against these checksums and versions. Private journals, letters, duas, garden markers, reflection history and calendar entries are never included in shared caches. Offline writes sync when connectivity returns only through authenticated, idempotent endpoints.',
      },
    });
  });
}
