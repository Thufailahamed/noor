/**
 * The night and its thirds. By default the night runs from Maghrib to the next Fajr, the convention most
 * scholars use for the last third (Sahih al-Bukhari 1145, Sahih Muslim 758 speak of the last third of the
 * night). Some count from sunset to sunrise instead; both are offered. Tahajjud is not limited to the last third.
 */
import { addDays } from '../days';
import { prayerTimes, type Coords, type DayTimes, type PrayerSettings } from '../prayer';

export type NightConvention = 'maghrib-fajr' | 'sunset-sunrise';

export interface NightThirds {
  /** Start of the night (Maghrib, or sunset). */
  start: Date;
  /** End of the night (Fajr, or sunrise). */
  end: Date;
  durationMs: number;
  /** The three thirds, in order. */
  thirds: readonly [{ start: Date; end: Date }, { start: Date; end: Date }, { start: Date; end: Date }];
  /** Halfway through the night (Islamic midnight under this convention). */
  middle: Date;
  lastThirdStart: Date;
}

/** Splits a night into thirds. Null when the end is not after the start. */
export function nightThirds(start: Date, end: Date): NightThirds | null {
  const s = start.getTime();
  const e = end.getTime();
  if (!Number.isFinite(s) || !Number.isFinite(e) || e <= s) return null;
  const third = (e - s) / 3;
  const at = (n: number) => new Date(Math.round(s + n * third));
  return {
    start,
    end,
    durationMs: e - s,
    thirds: [
      { start, end: at(1) },
      { start: at(1), end: at(2) },
      { start: at(2), end },
    ],
    middle: new Date(Math.round(s + (e - s) / 2)),
    lastThirdStart: at(2),
  };
}

/** The night that begins on the evening of `day` and ends on the morning after. */
export function nightOf(evening: DayTimes, morning: DayTimes, convention: NightConvention = 'maghrib-fajr'): NightThirds | null {
  return convention === 'maghrib-fajr'
    ? nightThirds(evening.maghrib, morning.fajr)
    : nightThirds(evening.sunset ?? evening.maghrib, morning.sunrise);
}

export type NightPhase = 'day' | 'first' | 'second' | 'last';

export interface NightNow {
  /** The night under way, or the coming one during the day. */
  night: NightThirds;
  phase: NightPhase;
  /** Milliseconds until the night ends (Fajr by default); 0 during the day. */
  untilEndMs: number;
  /** Milliseconds until the last third begins; 0 once it has. */
  untilLastThirdMs: number;
  /** Fraction of the night passed, 0 to 1; 0 during the day. */
  progress: number;
}

/**
 * Where an instant falls in the night at a place. `dayFor` gives the place's calendar day for an instant.
 * Works across midnight and date boundaries. Null when the times cannot be computed.
 */
export function nightAt(
  coords: Coords,
  now: Date,
  settings: PrayerSettings,
  dayFor: (instant: Date) => string,
  convention: NightConvention = 'maghrib-fajr',
  isRamadan: (day: string) => boolean = () => false,
): NightNow | null {
  const today = dayFor(now);
  const day = (d: string) => prayerTimes(coords, d, settings, { ramadan: isRamadan(d) });
  const yesterday = day(addDays(today, -1));
  const current = day(today);
  const tomorrow = day(addDays(today, 1));
  if (!yesterday || !current || !tomorrow) return null;
  const t = now.getTime();
  const candidates = [nightOf(yesterday, current, convention), nightOf(current, tomorrow, convention)].filter((n): n is NightThirds => !!n);
  const inside = candidates.find((n) => t >= n.start.getTime() && t < n.end.getTime());
  if (inside) {
    const passed = t - inside.start.getTime();
    const phase: NightPhase = passed < inside.durationMs / 3 ? 'first' : passed < (2 * inside.durationMs) / 3 ? 'second' : 'last';
    return {
      night: inside,
      phase,
      untilEndMs: inside.end.getTime() - t,
      untilLastThirdMs: Math.max(0, inside.lastThirdStart.getTime() - t),
      progress: passed / inside.durationMs,
    };
  }
  const next = candidates.find((n) => n.start.getTime() > t);
  if (!next) return null;
  return { night: next, phase: 'day', untilEndMs: 0, untilLastThirdMs: next.lastThirdStart.getTime() - t, progress: 0 };
}
