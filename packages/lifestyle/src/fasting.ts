/** Fasting log: what was fasted or missed each day, and the make-up days still owed. */
import { isDay, parseDay } from './days';

export type FastKind = 'ramadan' | 'qada' | 'voluntary' | 'vow';
export type FastStatus = 'fasted' | 'missed';

export interface FastEntry {
  kind: FastKind;
  status: FastStatus;
}

export type FastLog = Record<string, FastEntry>;

export interface FastingSummary {
  /** Days fasted in the given Gregorian year. */
  fastedThisYear: number;
  ramadanFasted: number;
  ramadanMissed: number;
  qadaDone: number;
  voluntary: number;
  /** Missed Ramadan days, plus any carried in from before the log, less make-up days done. */
  qadaOwed: number;
  /** Fasts in the last 30 days ending today. */
  last30Days: number;
}

/** Only a Ramadan day can be logged as missed; other fasts are voluntary or make-up and simply happen. */
export function normaliseEntry(entry: FastEntry): FastEntry {
  return entry.kind === 'ramadan' ? entry : { kind: entry.kind, status: 'fasted' };
}

export function summariseFasts(log: FastLog, today: string, carriedOwed = 0): FastingSummary {
  const { year } = parseDay(today);
  const since = Date.parse(`${today}T00:00:00Z`) - 29 * 86_400_000;
  let fastedThisYear = 0;
  let ramadanFasted = 0;
  let ramadanMissed = 0;
  let qadaDone = 0;
  let voluntary = 0;
  let last30Days = 0;
  for (const [day, raw] of Object.entries(log)) {
    if (!isDay(day) || day > today || !raw) continue;
    const entry = normaliseEntry(raw);
    if (entry.kind === 'ramadan' && entry.status === 'missed') {
      ramadanMissed += 1;
      continue;
    }
    if (parseDay(day).year === year) fastedThisYear += 1;
    if (Date.parse(`${day}T00:00:00Z`) >= since) last30Days += 1;
    if (entry.kind === 'ramadan') ramadanFasted += 1;
    else if (entry.kind === 'qada') qadaDone += 1;
    else voluntary += 1;
  }
  const carried = Math.max(0, Math.floor(Number.isFinite(carriedOwed) ? carriedOwed : 0));
  return {
    fastedThisYear,
    ramadanFasted,
    ramadanMissed,
    qadaDone,
    voluntary,
    qadaOwed: Math.max(0, ramadanMissed + carried - qadaDone),
    last30Days,
  };
}
