/**
 * What can be joined or opened at a place now and soon: the calculated prayer times, the last third of the
 * night and the application's remembrance windows. Each entry says whether its window is a calculated prayer
 * time or an application setting. Nothing here knows or claims who is taking part; Phase 4 adds anonymous
 * counts through a separate service, and the two are kept apart in every type.
 */
import { SALAH, type DayTimes, type Salah } from '../prayer';
import { adhkarWindows, DEFAULT_ADHKAR, type AdhkarPreferences } from './experiences';
import { nightOf } from './night';

export type ExperienceKind = Salah | 'sunrise' | 'lastThird' | 'morningAdhkar' | 'eveningAdhkar';

export interface Experience {
  kind: ExperienceKind;
  start: Date;
  end: Date;
  /** 'prayer-time': a calculated prayer time. 'application': a window the app chose for a reminder or session. */
  basis: 'prayer-time' | 'application';
  state: 'open' | 'upcoming';
}

/**
 * Experiences open at `now` or beginning within `horizonMs`, soonest first. `yesterday`, `today` and
 * `tomorrow` are the place's prayer times for its own calendar days.
 */
export function experiencesAt(
  yesterday: DayTimes,
  today: DayTimes,
  tomorrow: DayTimes,
  now: Date,
  horizonMs = 12 * 3_600_000,
  adhkar: AdhkarPreferences = DEFAULT_ADHKAR,
): Experience[] {
  const t = now.getTime();
  const out: Experience[] = [];
  const push = (kind: ExperienceKind, start: Date, end: Date, basis: Experience['basis']) => {
    if (end.getTime() <= t || start.getTime() > t + horizonMs || end.getTime() <= start.getTime()) return;
    out.push({ kind, start, end, basis, state: start.getTime() <= t ? 'open' : 'upcoming' });
  };
  for (const [day, next] of [
    [yesterday, today],
    [today, tomorrow],
  ] as const) {
    const ends: Record<Salah, Date> = { fajr: day.sunrise, dhuhr: day.asr, asr: day.maghrib, maghrib: day.isha, isha: next.fajr };
    for (const s of SALAH) push(s, day[s], ends[s], 'prayer-time');
    const night = nightOf(day, next);
    if (night) push('lastThird', night.lastThirdStart, night.end, 'prayer-time');
    const w = adhkarWindows(day, adhkar);
    push('morningAdhkar', w.morning.start, w.morning.end, 'application');
    push('eveningAdhkar', w.evening.start, w.evening.end, 'application');
  }
  const seen = new Set<string>();
  return out
    .filter((e) => {
      const key = `${e.kind}@${e.start.getTime()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.start.getTime() - b.start.getTime());
}
