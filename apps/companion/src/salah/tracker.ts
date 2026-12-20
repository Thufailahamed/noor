/**
 * Private prayer record. A prayer with no entry is "not recorded": the app never reads that as missed.
 */
import { addDays, SALAH } from '@noor/lifestyle';

export const EXTRA_PRAYERS = ['witr', 'duha', 'tahajjud', 'sunnah', 'taraweeh'] as const;
export type TrackedPrayer = (typeof SALAH)[number] | (typeof EXTRA_PRAYERS)[number];
/** done: prayed. exempt: not required. skip: the reader chose not to track it. */
export type PrayerStatus = 'done' | 'exempt' | 'skip';
export type SalahLog = Record<string, Partial<Record<TrackedPrayer, PrayerStatus>>>;

export function setStatus(log: SalahLog, day: string, prayer: TrackedPrayer, status: PrayerStatus | null): SalahLog {
  const next = { ...log[day] };
  if (status) next[prayer] = status;
  else delete next[prayer];
  const out = { ...log, [day]: next };
  if (!Object.keys(next).length) delete out[day];
  return out;
}

/** Counts of the five daily prayers over the `days` ending at `until`. */
export function summary(log: SalahLog, until: string, days: number) {
  const totals = { done: 0, exempt: 0, skip: 0, unrecorded: 0 };
  for (let i = 0; i < days; i++) {
    const entry = log[addDays(until, -i)];
    for (const name of SALAH) totals[entry?.[name] ?? 'unrecorded']++;
  }
  return totals;
}
