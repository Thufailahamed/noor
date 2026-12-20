/**
 * Hourly Our Deen reminder dispatcher. Optional, user-scheduled, time-zone aware and de-duplicated.
 * Never reads prayer records, fasting records, duas, reflections or any private worship data; the
 * only input is the reminder schedule and (for shared prayer reminders) the user's own calculated
 * prayer time and saved preferences. Lock-screen copy stays neutral via @noor-together/notifications.
 */
import { computeDayTimes, hijriInfo } from '@noor-together/deen';
import { deliverScheduledDuaLetters } from './dua-letters';
import { notify, type Category } from '@noor-together/notifications';
import type { Env } from '../env';
import { coordsFromPrefs, prefsToDto, prayerSettingsFromDto, safeJson, todayIn } from './deen';
import { all, first, run } from './db';

const CATEGORY_MAP: Record<string, { category: Category; route: string }> = {
  prayer: { category: 'salah', route: '/deen/salah' },
  quran: { category: 'quran', route: '/deen/quran' },
  quran_goal: { category: 'quran', route: '/deen/goals' },
  morning_adhkar: { category: 'dhikr', route: '/deen/dhikr' },
  evening_adhkar: { category: 'dhikr', route: '/deen/dhikr' },
  dua: { category: 'dua', route: '/deen/duas' },
  ramadan: { category: 'ramadan', route: '/deen/ramadan' },
  suhoor: { category: 'ramadan', route: '/deen/ramadan' },
  iftar: { category: 'ramadan', route: '/deen/ramadan' },
  learning: { category: 'learning', route: '/deen/learning' },
  hijri: { category: 'hijri', route: '/deen/calendar' },
  charity: { category: 'charity', route: '/deen/charity' },
  pilgrimage: { category: 'pilgrimage', route: '/deen/pilgrimage' },
};

function localClock(now: number, timeZone: string): { day: string; weekday: number; hour: number; minute: number } {
  const day = todayIn(timeZone, now);
  const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return { day, weekday, hour: get('hour'), minute: get('minute') };
}

/** Personal scheduled reminders (dua, adhkar, reading, learning, …). */
async function sendPersonalReminders(env: Env, now: number): Promise<number> {
  const rows = await all<{ id: string; user_id: string; couple_id: string | null; category: string; label: string; time_minute: number; days: string; time_zone: string; last_sent_day: string | null; relative_kind: string | null; relative_offset_minutes: number }>(env,
    'SELECT id,user_id,couple_id,category,label,time_minute,days,time_zone,last_sent_day,relative_kind,relative_offset_minutes FROM deen_reminders WHERE enabled=1 LIMIT 1000');
  let sent = 0;
  for (const r of rows) {
    const clock = localClock(now, r.time_zone || 'UTC');
    let targetHour = Math.floor(r.time_minute / 60);
    if (r.relative_kind === 'suhoor_end' || r.relative_kind === 'iftar') {
      // Optional relative suhoor/iftar reminder calculated from the user's own saved location and prayer settings.
      const prefRow = await first<Parameters<typeof prefsToDto>[0]>(env, 'SELECT * FROM user_deen_preferences WHERE user_id=?', r.user_id);
      if (!prefRow) continue;
      const dto = prefsToDto(prefRow);
      const coords = coordsFromPrefs(dto);
      if (!coords) continue;
      const h = hijriInfo(clock.day, dto.hijriMethod, dto.hijriOffsetDays).hijri;
      const times = computeDayTimes(coords, clock.day, prayerSettingsFromDto(dto), { ramadan: h.month === 9 });
      if (!times) continue;
      const iso = r.relative_kind === 'suhoor_end' ? times.times.times.fajr : times.times.times.maghrib;
      if (!iso) continue;
      const target = new Date(Date.parse(iso) + (r.relative_offset_minutes ?? 0) * 60_000);
      const parts = new Intl.DateTimeFormat('en-GB', { timeZone: coords.tz, hour: '2-digit', hourCycle: 'h23' }).formatToParts(target);
      targetHour = Number(parts.find((p) => p.type === 'hour')?.value ?? -1);
    }
    if (clock.hour !== targetHour) continue;
    const days = safeJson<number[]>(r.days, [0, 1, 2, 3, 4, 5, 6]);
    if (!days.includes(clock.weekday)) continue;
    if (r.last_sent_day === clock.day) continue;
    const target = CATEGORY_MAP[r.category] ?? { category: 'deen' as Category, route: '/deen/overview' };
    const id = await notify(env, { userId: r.user_id, coupleId: r.couple_id, category: target.category, route: target.route });
    // Even when the category is disabled, mark the day so it is not reconsidered every hour.
    await run(env, 'UPDATE deen_reminders SET last_sent_day=?, updated_at=? WHERE id=?', clock.day, now, r.id);
    if (id) sent++;
  }
  return sent;
}

/**
 * Shared prayer reminders: each member gets a gentle reminder before their own prayer time,
 * calculated separately at their own saved location with their own calculation method. A user
 * without a configured location is skipped. No prayer record state is ever consulted.
 */
async function sendSharedPrayerReminders(env: Env, now: number): Promise<number> {
  const couples = await all<{ couple_id: string; prayer: string; minutes_before: number; message: string | null }>(env,
    `SELECT r.couple_id, r.prayer, r.minutes_before, r.message FROM deen_shared_reminders r
     JOIN couples c ON c.id=r.couple_id AND c.status='active' WHERE r.enabled=1 LIMIT 500`);
  let sent = 0;
  for (const r of couples) {
    const members = await all<{ user_id: string }>(env, "SELECT user_id FROM couple_members WHERE couple_id=? AND status='active'", r.couple_id);
    for (const m of members) {
      const prefRow = await first<Parameters<typeof prefsToDto>[0]>(env, 'SELECT * FROM user_deen_preferences WHERE user_id=?', m.user_id);
      if (!prefRow) continue;
      const dto = prefsToDto(prefRow);
      const coords = coordsFromPrefs(dto);
      if (!coords) continue;
      const clock = localClock(now, dto.timeZone || 'UTC');
      const h = hijriInfo(clock.day, dto.hijriMethod, dto.hijriOffsetDays).hijri;
      const times = computeDayTimes(coords, clock.day, prayerSettingsFromDto(dto), { ramadan: h.month === 9 });
      if (!times) continue;
      const prayerIso = times.times.times[r.prayer as keyof typeof times.times.times];
      if (!prayerIso) continue;
      const target = new Date(Date.parse(prayerIso) - r.minutes_before * 60_000);
      const targetParts = new Intl.DateTimeFormat('en-GB', { timeZone: coords.tz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(target);
      const targetHour = Number(targetParts.find((p) => p.type === 'hour')?.value ?? 0);
      const targetDay = todayIn(coords.tz, target.getTime());
      if (targetDay !== clock.day) continue;
      if (clock.hour !== targetHour) continue;
      const kind = `sched:${m.user_id}`;
      const claim = await run(env, 'INSERT OR IGNORE INTO salah_reminder_log (couple_id,prayer,day,kind,sender_id,created_at) VALUES (?,?,?,?,?,?)',
        r.couple_id, r.prayer, clock.day, kind, null, now);
      if (!claim.meta.changes) continue;
      const id = await notify(env, { userId: m.user_id, coupleId: r.couple_id, category: 'salah', route: '/deen/salah' });
      if (id) sent++;
    }
  }
  return sent;
}

export async function sendDeenReminders(env: Env, now = Date.now()): Promise<{ sent: number; lettersDelivered: number }> {
  const personal = await sendPersonalReminders(env, now);
  const shared = await sendSharedPrayerReminders(env, now);
  const lettersDelivered = await deliverScheduledDuaLetters(env, now);
  return { sent: personal + shared, lettersDelivered };
}
