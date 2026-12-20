/**
 * Worship experiences the app can offer at a place: morning and evening remembrance, remembrance after
 * Salah, Friday and Surah Al-Kahf, and the Ramadan day. Every window here is an application setting, not a
 * religious ruling, and every session is started by the person. Nothing here records that anyone prayed.
 */
import { addDays, weekday, zonedInstant } from '../days';
import type { HijriConverter } from '../hijri';
import { SALAH, type DayTimes, type Salah } from '../prayer';
import { upcomingEvents } from '../events';

// ----------------------------------------------------------------- adhkar

/**
 * When morning and evening remembrance are offered. Scholars differ: many hold the morning adhkar from Fajr
 * to sunrise and the evening ones from Asr to Maghrib; others extend them to the forenoon and to Isha, or
 * begin the evening at Maghrib. The app's default is the narrower reading; the person may choose another.
 */
export type MorningWindow = 'fajr-sunrise' | 'fajr-dhuhr';
export type EveningWindow = 'asr-maghrib' | 'asr-isha' | 'maghrib-isha';

export interface AdhkarPreferences {
  morning: MorningWindow;
  evening: EveningWindow;
  /** Reminder time: 'auto' places it inside the window, or a fixed "HH:MM" in the place's zone. */
  morningReminder: 'auto' | string;
  eveningReminder: 'auto' | string;
}

export const DEFAULT_ADHKAR: AdhkarPreferences = { morning: 'fajr-sunrise', evening: 'asr-maghrib', morningReminder: 'auto', eveningReminder: 'auto' };

export interface TimeWindow {
  start: Date;
  end: Date;
}

export function adhkarWindows(times: DayTimes, prefs: AdhkarPreferences = DEFAULT_ADHKAR): { morning: TimeWindow; evening: TimeWindow } {
  const morning = { start: times.fajr, end: prefs.morning === 'fajr-dhuhr' ? times.dhuhr : times.sunrise };
  const evening =
    prefs.evening === 'maghrib-isha'
      ? { start: times.maghrib, end: times.isha }
      : { start: times.asr, end: prefs.evening === 'asr-isha' ? times.isha : times.maghrib };
  return { morning, evening };
}

/**
 * Reminder instants for one day. 'auto' is 20 minutes into the window, or its middle if that is sooner; a
 * fixed time outside the window is moved inside it so a reminder never arrives after its window closed.
 */
export function adhkarReminderTimes(times: DayTimes, prefs: AdhkarPreferences, timeZone?: string): { morning: Date; evening: Date } {
  const w = adhkarWindows(times, prefs);
  const place = (window: TimeWindow, choice: string): Date => {
    const s = window.start.getTime();
    const e = window.end.getTime();
    const auto = new Date(Math.min(s + 20 * 60_000, (s + e) / 2));
    if (choice === 'auto' || !timeZone) return auto;
    const fixed = zonedInstant(times.day, choice, timeZone);
    if (!fixed) return auto;
    return new Date(Math.max(s, Math.min(e - 60_000, fixed.getTime())));
  };
  return { morning: place(w.morning, prefs.morningReminder), evening: place(w.evening, prefs.eveningReminder) };
}

// ----------------------------------------------------------- after Salah

export interface PostSalahPreferences {
  enabled: boolean;
  /** Minutes after the prayer time before the gentle reminder. */
  delay: number;
  /** Length of the optional session the person may start. */
  sessionMinutes: 3 | 5;
  prayers: Salah[];
}

export const DEFAULT_POST_SALAH: PostSalahPreferences = { enabled: false, delay: 15, sessionMinutes: 3, prayers: [...SALAH] };

export interface PostSalahOpening {
  prayer: Salah;
  /** When the reminder may appear. Never before the prayer time; the person starts any session themselves. */
  opensAt: Date;
  /** The latest the reminder still makes sense: the next prayer time. */
  closesAt: Date;
  sessionMinutes: 3 | 5;
  /** Always true: the app never assumes the prayer was prayed. */
  userInitiated: true;
}

export function postSalahPlan(today: DayTimes, tomorrow: DayTimes | null, prefs: PostSalahPreferences): PostSalahOpening[] {
  if (!prefs.enabled) return [];
  const delay = Math.max(5, Math.min(90, Math.round(prefs.delay))) * 60_000;
  const nextOf: Record<Salah, Date | undefined> = {
    fajr: today.sunrise,
    dhuhr: today.asr,
    asr: today.maghrib,
    maghrib: today.isha,
    isha: tomorrow?.fajr,
  };
  return SALAH.filter((p) => prefs.prayers.includes(p)).flatMap((prayer) => {
    const closesAt = nextOf[prayer];
    const opensAt = new Date(today[prayer].getTime() + delay);
    if (!closesAt || opensAt.getTime() >= closesAt.getTime()) return [];
    return [{ prayer, opensAt, closesAt, sessionMinutes: prefs.sessionMinutes, userInitiated: true as const }];
  });
}

// ---------------------------------------------------------------- Friday

export type KahfReminder = 'thursday-maghrib' | 'friday-morning' | 'both';

export interface FridayPreferences {
  enabled: boolean;
  when: KahfReminder;
  /** Friday morning reminder, "HH:MM" in the place's zone. */
  morningTime: string;
  /** Optional reading session length in minutes. */
  sessionMinutes: 10 | 15 | 20 | 30;
}

export const DEFAULT_FRIDAY: FridayPreferences = { enabled: false, when: 'friday-morning', morningTime: '09:00', sessionMinutes: 15 };

export interface FridayWindow {
  /** The Friday, YYYY-MM-DD, in the place's zone. */
  friday: string;
  /** From Maghrib on Thursday. Scholars mention reading Al-Kahf on the night and the day of Friday. */
  start: Date;
  /** To Maghrib on Friday. */
  end: Date;
}

/** The Friday window that is open at `today` or the next one. `timesOf` gives a day's prayer times at the place. */
export function fridayWindow(today: string, now: Date, timesOf: (day: string) => DayTimes | null): FridayWindow | null {
  for (let i = -1; i < 8; i++) {
    const friday = addDays(today, i);
    if (weekday(friday) !== 5) continue;
    const thursday = timesOf(addDays(friday, -1));
    const fri = timesOf(friday);
    if (!thursday || !fri) continue;
    if (fri.maghrib.getTime() <= now.getTime()) continue;
    return { friday, start: thursday.maghrib, end: fri.maghrib };
  }
  return null;
}

/** Reminder instants for the coming Fridays, from the place's own Thursday Maghrib and its own Friday morning. */
export function fridayReminders(
  today: string,
  days: number,
  prefs: FridayPreferences,
  timesOf: (day: string) => DayTimes | null,
  timeZone: string | undefined,
): { at: Date; kind: 'thursday-maghrib' | 'friday-morning'; friday: string }[] {
  if (!prefs.enabled) return [];
  const out: { at: Date; kind: 'thursday-maghrib' | 'friday-morning'; friday: string }[] = [];
  for (let i = 0; i < days; i++) {
    const day = addDays(today, i);
    if (weekday(day) !== 5) continue;
    if (prefs.when !== 'friday-morning') {
      const thu = timesOf(addDays(day, -1));
      if (thu) out.push({ at: new Date(thu.maghrib.getTime() + 10 * 60_000), kind: 'thursday-maghrib', friday: day });
    }
    if (prefs.when !== 'thursday-maghrib' && timeZone) {
      const fri = timesOf(day);
      const at = zonedInstant(day, prefs.morningTime, timeZone);
      if (at && (!fri || at.getTime() < fri.maghrib.getTime())) out.push({ at, kind: 'friday-morning', friday: day });
    }
  }
  return out;
}

// ---------------------------------------------------------------- Ramadan

export interface FastingDay {
  day: string;
  /** Eating and drinking end at the beginning of Fajr. */
  fastStarts: Date;
  /** Iftar is at Maghrib. */
  iftar: Date;
  durationMs: number;
  /**
   * An optional reminder before Fajr, only when the person sets minutes above 0. It is a reminder, not a
   * rule: the fast begins at Fajr.
   */
  precautionReminder: Date | null;
}

export function fastingDay(times: DayTimes, reminderMinutes = 0): FastingDay {
  const m = Math.max(0, Math.min(60, Math.round(reminderMinutes) || 0));
  return {
    day: times.day,
    fastStarts: times.fajr,
    iftar: times.maghrib,
    durationMs: times.maghrib.getTime() - times.fajr.getTime(),
    precautionReminder: m > 0 ? new Date(times.fajr.getTime() - m * 60_000) : null,
  };
}

/** The last ten nights of a Ramadan: the evening (Maghrib) each night begins, by the place's calendar. */
export function lastTenNights(ramadanDays: { night: number; day: string }[], timesOf: (day: string) => DayTimes | null) {
  return ramadanDays
    .filter((d) => d.night >= 21)
    .map((d) => {
      const eve = timesOf(addDays(d.day, -1));
      return { night: d.night, day: d.day, begins: eve?.maghrib ?? null, odd: d.night % 2 === 1 };
    });
}

// --------------------------------------------------------------- calendar

export interface CalendarOccasion {
  id: string;
  day: string;
  hijri: { year: number; month: number; day: number };
  inDays: number;
  /** Always 'calculated': dates come from a calendar computation, not a moon sighting announcement. */
  status: 'calculated';
}

/** The occasions Wave prepares for, with dates under the active (offset) calendar. Never presented as confirmed. */
export function calendarOccasions(convert: HijriConverter, from: string, horizon = 400): CalendarOccasion[] {
  const wanted = new Set(['new-year', 'ashura', 'ramadan', 'last-ten', 'eid-al-fitr', 'dhul-hijjah-ten', 'arafah', 'eid-al-adha']);
  return upcomingEvents(convert, from, horizon)
    .filter((u) => wanted.has(u.event.id))
    .map((u) => ({ id: u.event.id, day: u.day, hijri: convert(u.day), inDays: u.inDays, status: 'calculated' as const }));
}
