/**
 * When each wave gathers, from the reader's own prayer times and Hijri calendar. Pure: all times come from
 * @noor/lifestyle, the same engine the Prayer tab uses, so Wave can never disagree with it.
 */
import {
  addDays,
  hijriMonth,
  prayerTimes,
  SALAH,
  weekday,
  type Coords,
  type DayTimes,
  type HijriConverter,
  type HijriMonth,
  type PrayerSettings,
} from '@noor/lifestyle';
import { FEATURED_ORDER, WAVES, waveById } from './catalog';
import type { SeasonWindow, WaveAvailability, WaveDefinition, WaveId, WaveOccurrence, WaveSchedule } from './types';

export interface ScheduleContext {
  place: Coords | null;
  prayer: PrayerSettings;
  convert: HijriConverter;
  /** The place's calendar day at an instant. */
  dayOf: (instant: Date) => string;
}

const MIN = 60_000;
const plus = (d: Date, minutes: number) => new Date(d.getTime() + minutes * MIN);
const earlier = (a: Date, b: Date) => (a.getTime() <= b.getTime() ? a : b);

/** Works out times for one context. Days and months are kept, as every wave asks for the same few. */
export function createScheduler(ctx: ScheduleContext) {
  const days = new Map<string, DayTimes | null>();
  const months = new Map<string, HijriMonth>();

  const times = (day: string): DayTimes | null => {
    let found = days.get(day);
    if (found === undefined) {
      found = ctx.place ? prayerTimes(ctx.place, day, ctx.prayer, { ramadan: ctx.convert(day).month === 9 }) : null;
      days.set(day, found);
    }
    return found;
  };

  const monthOf = (year: number, month: number): HijriMonth => {
    const key = `${year}-${month}`;
    let found = months.get(key);
    if (!found) months.set(key, (found = hijriMonth(ctx.convert, year, month)));
    return found;
  };

  /** A season's window on one fasting day. The night of a Hijri day comes before its daylight. */
  const season = (day: string, window: SeasonWindow): WaveOccurrence | null => {
    const today = times(day);
    const before = times(addDays(day, -1));
    if (!today || !before) return null;
    switch (window) {
      case 'suhoor':
        return { start: plus(today.fajr, -60), end: today.fajr };
      case 'iftar':
        return { start: plus(today.maghrib, -15), end: plus(today.maghrib, 30) };
      case 'taraweeh':
        return { start: before.isha, end: earlier(plus(before.isha, 150), today.fajr) };
      case 'night':
        return { start: before.maghrib, end: today.fajr };
      case 'fajr-to-maghrib':
        return { start: today.fajr, end: today.maghrib };
      case 'day':
        return { start: before.maghrib, end: today.maghrib };
    }
  };

  /** Gatherings that begin around a civil day, soonest first. */
  const onDay = (schedule: WaveSchedule, day: string): WaveOccurrence[] => {
    const t = times(day);
    if (!t) return [];
    switch (schedule.kind) {
      case 'fajr-to-sunrise':
        return [{ start: t.fajr, end: t.sunrise }];
      case 'asr-to-maghrib':
        return [{ start: t.asr, end: t.maghrib }];
      case 'salah':
        return [{ start: t[schedule.prayer], end: salahEnd(schedule.prayer, day, plus(t[schedule.prayer], schedule.minutes)) }];
      case 'after-salah':
        return SALAH.map((prayer) => {
          const start = plus(t[prayer], schedule.delay);
          return { start, end: salahEnd(prayer, day, plus(start, schedule.minutes)) };
        });
      case 'friday': {
        const eve = weekday(day) === 5 ? times(addDays(day, -1)) : null;
        return eve ? [{ start: eve.maghrib, end: t.maghrib }] : [];
      }
      case 'night': {
        const next = times(addDays(day, 1));
        if (!next) return [];
        return [{ start: schedule.part === 'whole' ? t.isha : t.lastThird, end: next.fajr }];
      }
      default:
        return [];
    }
  };

  const salahEnd = (prayer: (typeof SALAH)[number], day: string, wanted: Date): Date => {
    const next = SALAH[SALAH.indexOf(prayer) + 1];
    // Fajr's time ends at sunrise, and Isha is followed by the next day's Fajr.
    const limit = prayer === 'fajr' ? times(day)?.sunrise : next ? times(day)?.[next] : times(addDays(day, 1))?.fajr;
    return limit ? earlier(wanted, limit) : wanted;
  };

  /** Occurrences not yet over at `now`, soonest first, up to `limit`. */
  const occurrences = (schedule: WaveSchedule, now: Date, limit: number): WaveOccurrence[] => {
    if (schedule.kind === 'always' || !ctx.place) return [];
    const today = ctx.dayOf(now);
    const out: WaveOccurrence[] = [];
    const take = (o: WaveOccurrence | null) => {
      if (o && o.end.getTime() > now.getTime() && o.end.getTime() > o.start.getTime()) out.push(o);
    };
    if (schedule.kind === 'hijri') {
      const { year } = ctx.convert(today);
      for (const y of [year, year + 1]) {
        const month = monthOf(y, schedule.month);
        const last = Math.min(schedule.to, month.length);
        if (schedule.window === 'day') {
          // Whole days run into each other: one gathering for the season.
          const first = season(addDays(month.start, schedule.from - 1), 'day');
          const final = season(addDays(month.start, last - 1), 'day');
          if (first && final) take({ start: first.start, end: final.end });
        } else {
          for (let d = schedule.from; d <= last && out.length < limit; d++) {
            const day = addDays(month.start, d - 1);
            if (day >= today) take(season(day, schedule.window));
          }
        }
        if (out.length >= limit) break;
      }
      return out.slice(0, limit);
    }
    for (let i = -1; i <= 8 && out.length < limit; i++) for (const o of onDay(schedule, addDays(today, i))) take(o);
    return out.slice(0, limit);
  };

  const availability = (wave: WaveDefinition, now: Date): WaveAvailability => {
    if (wave.schedule.kind === 'always') return { state: 'always' };
    if (!ctx.place) return { state: 'needs-place' };
    const [next] = occurrences(wave.schedule, now, 1);
    if (!next) return { state: 'unknown' };
    return { state: next.start.getTime() <= now.getTime() ? 'open' : 'upcoming', ...next };
  };

  return { occurrences, availability, times, monthOf };
}

export type Scheduler = ReturnType<typeof createScheduler>;

/** The wave that leads the globe screen: the rarest one open now, or else the next to begin. */
export function featuredWave(scheduler: Scheduler, now: Date): { wave: WaveDefinition; availability: WaveAvailability } {
  let next: { wave: WaveDefinition; availability: WaveAvailability & { start: Date } } | null = null;
  for (const id of FEATURED_ORDER) {
    const wave = waveById(id)!;
    const availability = scheduler.availability(wave, now);
    if (availability.state === 'open') return { wave, availability };
    if (availability.state === 'upcoming' && (!next || availability.start < next.availability.start)) next = { wave, availability };
  }
  return next ?? { wave: waveById('silent-sanctuary')!, availability: { state: 'always' } };
}

/** Whether a session can begin now. A wave without known times can still be kept privately. */
export const canJoin = (a: WaveAvailability): boolean => a.state !== 'upcoming';

export interface PlannedWaveReminder {
  waveId: WaveId;
  at: Date;
  start: Date;
}

/** "HH:MM" quiet hours, which may run past midnight. `minutes` is the minute of the local day. */
export function inQuietHours(minutes: number, from: string, to: string): boolean {
  const value = (hhmm: string) => {
    const [h, m] = hhmm.split(':').map(Number) as [number, number];
    return h * 60 + m;
  };
  const a = value(from);
  const b = value(to);
  if (a === b) return false;
  return a < b ? minutes >= a && minutes < b : minutes >= a || minutes < b;
}

/** Night waves someone turned on themselves are meant to arrive at night, so quiet hours let them through. */
export const IGNORES_QUIET: readonly WaveId[] = ['fajr-awakening', 'tahajjud', 'suhoor', 'last-ten-nights'];

export function planWaveReminders(
  scheduler: Scheduler,
  prefs: { waves: Partial<Record<WaveId, true>>; quietHours: { enabled: boolean; from: string; to: string } },
  now: Date,
  minuteOfDay: (d: Date) => number = (d) => d.getHours() * 60 + d.getMinutes(),
): PlannedWaveReminder[] {
  const horizon = now.getTime() + 7 * 86_400_000;
  const out: PlannedWaveReminder[] = [];
  for (const wave of WAVES) {
    if (!prefs.waves[wave.id] || wave.remindBefore === null) continue;
    for (const { start } of scheduler.occurrences(wave.schedule, now, 4)) {
      const at = plus(start, -wave.remindBefore);
      if (at.getTime() <= now.getTime() || at.getTime() > horizon) continue;
      const quiet = prefs.quietHours.enabled && inQuietHours(minuteOfDay(at), prefs.quietHours.from, prefs.quietHours.to);
      if (quiet && !IGNORES_QUIET.includes(wave.id)) continue;
      out.push({ waveId: wave.id, at, start });
    }
  }
  return out.sort((a, b) => a.at.getTime() - b.at.getTime());
}
