/**
 * Memorisation review schedule. Deterministic spaced repetition over calendar days: the reader says how
 * recall went, and the next review date follows from that alone.
 */
import { isValidAyah } from './reference';

/** Days until the next review after the first, second, third... successful recall in a row. */
export const HIFZ_INTERVALS = [1, 3, 7, 14, 30, 60] as const;

export interface HifzItem {
  /** Successful recalls in a row, capped at the last interval. */
  stage: number;
  /** Local calendar day, YYYY-MM-DD. */
  due: string;
  /** Day of the last review; absent until the ayah has been reviewed once. */
  reviewed?: string;
}

export type HifzRating = 'again' | 'hard' | 'good';

/** The device's calendar day, so a review is due at local midnight wherever the reader is. */
export function localDay(date: Date): string {
  const two = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
}

/** Calendar arithmetic in UTC, which has no daylight saving jumps. */
export function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

export function reviewHifz(item: HifzItem, rating: HifzRating, today: string): HifzItem {
  if (rating === 'again') return { stage: 0, due: today, reviewed: today };
  if (rating === 'hard') return { stage: Math.max(0, item.stage - 1), due: addDays(today, 1), reviewed: today };
  const days = HIFZ_INTERVALS[Math.min(item.stage, HIFZ_INTERVALS.length - 1)]!;
  return { stage: Math.min(item.stage + 1, HIFZ_INTERVALS.length), due: addDays(today, days), reviewed: today };
}

export const hifzKey = (surah: number, ayah: number) => `${surah}:${ayah}`;

/** Adds a range as due today. Ayahs already in the plan keep their progress. */
export function addHifz(items: Record<string, HifzItem>, surah: number, from: number, to: number, today: string): Record<string, HifzItem> {
  if (from > to || !isValidAyah(surah, from) || !isValidAyah(surah, to)) return items;
  const next = { ...items };
  for (let ayah = from; ayah <= to; ayah++) next[hifzKey(surah, ayah)] ??= { stage: 0, due: today };
  return next;
}

export interface HifzEntry {
  surah: number;
  ayah: number;
  item: HifzItem;
}

/** Every ayah in the plan, in mushaf order. */
export function hifzEntries(items: Record<string, HifzItem>): HifzEntry[] {
  return Object.entries(items)
    .map(([key, item]) => {
      const [surah, ayah] = key.split(':').map(Number) as [number, number];
      return { surah, ayah, item };
    })
    .sort((a, b) => a.surah - b.surah || a.ayah - b.ayah);
}

export const dueHifz = (items: Record<string, HifzItem>, today: string): HifzEntry[] =>
  hifzEntries(items).filter((entry) => entry.item.due <= today);
