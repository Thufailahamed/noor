/**
 * Quran reading plans and shared goal progress helpers. Built over the verified structure in
 * @noor/quran-content. No reward, coin, leaderboard or religious score is produced anywhere here.
 */
import {
  AYAH_COUNTS,
  JUZ_STARTS,
  MUSHAF_PAGE_COUNT,
  QURAN_FONT,
  SURAH_COUNT,
  TANZIL,
  TOTAL_AYAHS,
  ayahCount,
  foldSearch,
  isValidAyah,
  juzOfAyah,
  pageAyahs,
  parseJump,
  parseReference,
  splitBasmalah,
  type Start,
} from '@noor/quran-content';
import { addDays, daysBetween } from '@noor/lifestyle';

export { AYAH_COUNTS, JUZ_STARTS, MUSHAF_PAGE_COUNT, QURAN_FONT, SURAH_COUNT, TANZIL, TOTAL_AYAHS, addDays, ayahCount, daysBetween, foldSearch, isValidAyah, juzOfAyah, pageAyahs, parseJump, parseReference, splitBasmalah, type Start };

export interface AyahRef { surah: number; ayah: number }

export const surahRange = (surah: number): AyahRef[] => {
  const count = ayahCount(surah);
  if (!count) return [];
  return Array.from({ length: count }, (_, i) => ({ surah, ayah: i + 1 }));
};

/** Every ayah between two references in mushaf order. */
export function ayahRange(from: AyahRef, to: AyahRef): AyahRef[] {
  if (!isValidAyah(from.surah, from.ayah) || !isValidAyah(to.surah, to.ayah)) return [];
  const out: AyahRef[] = [];
  let { surah, ayah } = from;
  for (let guard = 0; guard < TOTAL_AYAHS; guard++) {
    out.push({ surah, ayah });
    if (surah === to.surah && ayah === to.ayah) break;
    if (ayah < AYAH_COUNTS[surah - 1]!) ayah++;
    else {
      surah++;
      ayah = 1;
    }
    if (surah > SURAH_COUNT) break;
  }
  return out;
}

/** Ayahs in a Juz, in order. */
export function juzRange(juz: number): AyahRef[] {
  if (!Number.isInteger(juz) || juz < 1 || juz > 30) return [];
  const start = JUZ_STARTS[juz - 1]!;
  if (juz === 30) return ayahRange({ surah: start.surah, ayah: start.ayah }, { surah: 114, ayah: AYAH_COUNTS[113]! });
  const next = JUZ_STARTS[juz]!;
  const prevAyah = next.ayah === 1
    ? { surah: next.surah - 1, ayah: AYAH_COUNTS[next.surah - 2]! }
    : { surah: next.surah, ayah: next.ayah - 1 };
  return ayahRange({ surah: start.surah, ayah: start.ayah }, prevAyah);
}

export type ReadingPlanKind = 'surah' | 'juz' | 'range' | 'khatam' | 'listening' | 'reflection';

export interface ReadingPlanInput {
  kind: ReadingPlanKind;
  surah?: number | null;
  juz?: number | null;
  fromSurah?: number | null;
  fromAyah?: number | null;
  toSurah?: number | null;
  toAyah?: number | null;
  startDay: string;
  endDay: string;
  /** Optional explicit daily amount in ayahs; recalculated proportionally when schedule changes. */
  dailyTargetAyahs?: number | null;
}

export interface ReadingPlanDay {
  day: string;
  index: number;
  from: AyahRef;
  to: AyahRef;
  ayahCount: number;
  completed: boolean;
}

export interface ReadingPlanSchedule {
  kind: ReadingPlanKind;
  startDay: string;
  endDay: string;
  totalDays: number;
  totalAyahs: number;
  dailyTargetAyahs: number;
  rangeLabel: string;
  days: ReadingPlanDay[];
  /** True when the final day carries a partial portion smaller than the daily target. */
  flexible: boolean;
}

function resolveRange(input: ReadingPlanInput): AyahRef[] {
  if (input.kind === 'surah' && input.surah && isValidAyah(input.surah, 1)) return surahRange(input.surah);
  if (input.kind === 'juz' && input.juz) return juzRange(input.juz);
  if (input.kind === 'khatam') return ayahRange({ surah: 1, ayah: 1 }, { surah: 114, ayah: AYAH_COUNTS[113]! });
  if ((input.kind === 'range' || input.kind === 'reflection' || input.kind === 'listening') && input.fromSurah && input.fromAyah && input.toSurah && input.toAyah) {
    const from = { surah: input.fromSurah, ayah: input.fromAyah };
    const to = { surah: input.toSurah, ayah: input.toAyah };
    if (to.surah < from.surah || (to.surah === from.surah && to.ayah < from.ayah)) return [];
    return ayahRange(from, to);
  }
  return [];
}

/** Splits a reading range across the days between startDay and endDay. Recomputes when dates change. */
export function buildReadingPlan(input: ReadingPlanInput): ReadingPlanSchedule | null {
  const range = resolveRange(input);
  if (!range.length) return null;
  const spanDays = Math.max(1, daysBetween(input.startDay, input.endDay) + 1);
  const totalAyahs = range.length;
  // Never ask a reader to read more than a whole Quran in a day; cap daily target to the range.
  const perDay = input.dailyTargetAyahs && input.dailyTargetAyahs > 0
    ? Math.max(1, Math.min(totalAyahs, Math.round(input.dailyTargetAyahs)))
    : Math.ceil(totalAyahs / spanDays);
  const totalDays = Math.ceil(totalAyahs / perDay);
  const days: ReadingPlanDay[] = [];
  for (let i = 0; i < totalDays; i++) {
    const from = range[i * perDay]!;
    const to = range[Math.min(range.length - 1, (i + 1) * perDay - 1)]!;
    days.push({ day: addDays(input.startDay, i), index: i + 1, from, to, ayahCount: Math.min(perDay, range.length - i * perDay), completed: false });
  }
  const rangeLabel = input.kind === 'khatam' ? 'Whole Quran (shared reading plan — not an individual khatm)'
    : input.kind === 'surah' ? `Surah ${input.surah}`
      : input.kind === 'juz' ? `Juz ${input.juz}`
        : `${range[0]!.surah}:${range[0]!.ayah} – ${range[range.length - 1]!.surah}:${range[range.length - 1]!.ayah}`;
  return {
    kind: input.kind,
    startDay: input.startDay,
    endDay: input.endDay,
    totalDays: days.length,
    totalAyahs,
    dailyTargetAyahs: perDay,
    rangeLabel,
    days,
    flexible: totalAyahs % perDay !== 0,
  };
}

/** Progress fraction for a personal plan. Optional days remain flexible; missed days are never failure. */
export function planProgress(schedule: ReadingPlanSchedule, readAyahs: number): { read: number; total: number; percent: number; remaining: number } {
  const total = schedule.totalAyahs;
  const read = Math.max(0, Math.min(total, Math.round(readAyahs)));
  return { read, total, percent: total ? Math.round((read / total) * 100) : 0, remaining: total - read };
}

/** Whether a goal aims for an individual khatm or a shared reading plan (never conflated). */
export function goalCompletionLabel(goal: { kind: string; plan?: { kind?: string } | null; target: number; unit: string }, progressByUser: Record<string, number>): {
  total: number; target: number; percent: number; individualKhatm: boolean; label: string;
} {
  const total = Object.values(progressByUser).reduce((sum, n) => sum + Math.max(0, n), 0);
  const target = Math.max(1, goal.target);
  const individualKhatm = goal.kind === 'reading' && goal.unit === 'juz' && goal.plan?.kind === 'khatam';
  return {
    total,
    target,
    percent: Math.min(100, Math.round((total / target) * 100)),
    individualKhatm,
    label: individualKhatm ? 'Shared reading — not an individual khatm' : 'Shared goal progress (optional, not a religious measure)',
  };
}

/** Convert a reading log into the goal's unit where the unit is known. */
export function readingToUnits(ayahs: number, unit: string): number {
  if (unit === 'ayah') return ayahs;
  if (unit === 'juz') return ayahs / TOTAL_AYAHS; // progress across the whole Quran in juz-equivalent
  if (unit === 'page') return Math.ceil(ayahs / 10); // approximate; documented, purely a planning aid
  if (unit === 'minute') return Math.max(1, Math.round(ayahs * 0.25));
  return ayahs;
}

/** Offline-friendly validation of an ayah reference string like "2:255". */
export function parseAyahReference(query: string): AyahRef | null {
  const ref = parseReference(query);
  return ref && isValidAyah(ref.surah, ref.ayah) ? ref : null;
}

export const totalAyahs = TOTAL_AYAHS;
