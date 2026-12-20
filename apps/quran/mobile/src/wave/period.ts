/** Looking back over a week, a month, a Ramadan or a year. It counts what was kept and judges nothing. */
import { addDays, ramadanDates, ramadanYear, type HijriConverter } from '@noor/lifestyle';
import { waveById } from './catalog';
import type { SessionRecord, WaveId } from './types';

export type Period = 'week' | 'month' | 'ramadan' | 'year';
export const PERIODS: readonly Period[] = ['week', 'month', 'ramadan', 'year'];

/** First and last civil day. Ramadan is the one under way, or else the last one that began. */
export function periodRange(period: Period, today: string, convert: HijriConverter): { from: string; to: string } {
  switch (period) {
    case 'week':
      return { from: addDays(today, -6), to: today };
    case 'month':
      return { from: addDays(today, -29), to: today };
    case 'year':
      return { from: addDays(today, -364), to: today };
    case 'ramadan': {
      const year = ramadanYear(convert, today);
      const next = ramadanDates(convert, year);
      const dates = next.start <= today ? next : ramadanDates(convert, year - 1);
      return { from: dates.start, to: dates.end };
    }
  }
}

export function inRange<T>(items: readonly T[], at: (item: T) => number, range: { from: string; to: string }, dayOf: (d: Date) => string): T[] {
  return items.filter((i) => {
    const day = dayOf(new Date(at(i)));
    return day >= range.from && day <= range.to;
  });
}

/** The waves someone spent time in, in catalogue order: an order by amount would be a ranking. */
export function wavesIn(records: readonly SessionRecord[]): WaveId[] {
  const seen = new Set(records.map((r) => r.waveId));
  return [...seen].filter((id) => waveById(id));
}
