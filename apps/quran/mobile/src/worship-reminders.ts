/**
 * Worship reminders that follow prayer times: the adhkar windows, the last third of the night, Surah
 * Al-Kahf on Friday, a gentle reminder after each prayer time and an optional reminder before Fajr in
 * Ramadan. Pure, so it can be tested; src/reminders.ts schedules what it returns.
 *
 * Always from the real clock and the person's own place: explored time on the globe never reaches here.
 */
import {
  addDays,
  adhkarReminderTimes,
  fastingDay,
  fridayReminders,
  postSalahPlan,
  type AdhkarPreferences,
  type DayTimes,
  type FridayPreferences,
  type PostSalahPreferences,
} from '@noor/lifestyle';

export interface WorshipReminder {
  date: Date;
  kind: 'adhkar-morning' | 'adhkar-evening' | 'last-third' | 'kahf' | 'post-salah' | 'suhoor-precaution';
  /** For the text: the prayer for an after-prayer reminder, the Fajr time for the Ramadan one. */
  prayer?: string;
  time?: Date;
  url: string;
  channel: 'reading' | 'prayer';
  /** Quiet hours hold back optional reminders, but not those meant for the night. */
  quiet: boolean;
}

export interface WorshipInput {
  today: string;
  /** Times at the person's place for a day, or null. */
  timesOf: (day: string) => DayTimes | null;
  isRamadan: (day: string) => boolean;
  tz?: string;
  adhkar: boolean;
  adhkarTimes: AdhkarPreferences;
  lastThird: { enabled: boolean; minutes: number };
  kahf: FridayPreferences;
  postSalah: PostSalahPreferences;
  suhoorPrecaution: number;
  /** Minute of the day (0 to 1439) is inside quiet hours. */
  inQuiet?: (date: Date) => boolean;
}

export function planWorshipReminders(input: WorshipInput, now: Date): WorshipReminder[] {
  const out: WorshipReminder[] = [];
  for (let i = 0; i < 7; i++) {
    const day = addDays(input.today, i);
    const times = input.timesOf(day);
    if (!times) continue;
    if (input.adhkar && i < 4) {
      const at = adhkarReminderTimes(times, input.adhkarTimes, input.tz);
      out.push({ date: at.morning, kind: 'adhkar-morning', url: '/life/adhkar/morning', channel: 'reading', quiet: true });
      out.push({ date: at.evening, kind: 'adhkar-evening', url: '/life/adhkar/evening', channel: 'reading', quiet: true });
    }
    if (input.lastThird.enabled && i < 4) {
      const minutes = Math.max(0, Math.min(120, Math.round(input.lastThird.minutes) || 0));
      out.push({ date: new Date(times.lastThird.getTime() + minutes * 60_000), kind: 'last-third', url: '/wave/prayer/tahajjud', channel: 'prayer', quiet: false });
    }
    if (input.postSalah.enabled && i < 2) {
      for (const o of postSalahPlan(times, input.timesOf(addDays(day, 1)), input.postSalah)) {
        out.push({ date: o.opensAt, kind: 'post-salah', prayer: o.prayer, url: '/life/adhkar/after-prayer', channel: 'reading', quiet: true });
      }
    }
    if (input.suhoorPrecaution > 0 && input.isRamadan(day)) {
      const fast = fastingDay(times, input.suhoorPrecaution);
      if (fast.precautionReminder) out.push({ date: fast.precautionReminder, kind: 'suhoor-precaution', time: times.fajr, url: '/life/ramadan', channel: 'prayer', quiet: false });
    }
  }
  for (const k of fridayReminders(input.today, 8, input.kahf, input.timesOf, input.tz)) {
    out.push({ date: k.at, kind: 'kahf', url: '/surah/18', channel: 'reading', quiet: true });
  }
  const soon = now.getTime() + 5_000;
  return out.filter((r) => r.date.getTime() > soon && !(r.quiet && input.inQuiet?.(r.date)));
}

/** One notification per minute and screen: a second reminder for the same moment and place adds nothing. */
export function dedupeReminders<T extends { date: Date; url: string }>(list: readonly T[]): T[] {
  const seen = new Set<string>();
  return list.filter((p) => {
    const key = `${Math.floor(p.date.getTime() / 60_000)}|${p.url.split('?')[0]}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
