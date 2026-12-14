/**
 * Hijri dates. Two sources:
 *
 * - The Umm al-Qura calendar from the platform (Intl, `islamic-umalqura`), used when the platform has it.
 * - The tabular (arithmetic) Islamic calendar, always available, which can differ by a day or two.
 *
 * Moon sighting decides the start of a month in many places, so the reader can shift either by up to
 * three days. Month starts are found by asking the active converter, never assumed.
 */
import { addDays, dayToJdn, daysBetween, jdnToDay } from './days';

export interface HijriDate {
  year: number;
  /** 1 = Muharram ... 12 = Dhu al-Hijjah. */
  month: number;
  day: number;
}

export type HijriConverter = (day: string) => HijriDate;

export const HIJRI_MONTHS: { en: string; ar: string }[] = [
  { en: 'Muharram', ar: 'محرم' },
  { en: 'Safar', ar: 'صفر' },
  { en: "Rabi' al-Awwal", ar: 'ربيع الأول' },
  { en: "Rabi' al-Thani", ar: 'ربيع الآخر' },
  { en: 'Jumada al-Ula', ar: 'جمادى الأولى' },
  { en: 'Jumada al-Akhirah', ar: 'جمادى الآخرة' },
  { en: 'Rajab', ar: 'رجب' },
  { en: "Sha'ban", ar: 'شعبان' },
  { en: 'Ramadan', ar: 'رمضان' },
  { en: 'Shawwal', ar: 'شوال' },
  { en: "Dhu al-Qa'dah", ar: 'ذو القعدة' },
  { en: 'Dhu al-Hijjah', ar: 'ذو الحجة' },
];

/** The four sacred months (Quran 9:36): Muharram, Rajab, Dhu al-Qa'dah, Dhu al-Hijjah. */
export const SACRED_MONTHS = [1, 7, 11, 12];

// Tabular Islamic calendar, civil epoch (16 July 622 Julian), leap years 2, 5, 7, 10, 13, 16, 18, 21, 24, 26, 29.
const EPOCH_JDN = 1948439;

export function hijriToJdn({ year, month, day }: HijriDate): number {
  return day + Math.ceil(29.5 * (month - 1)) + (year - 1) * 354 + Math.floor((3 + 11 * year) / 30) + EPOCH_JDN;
}

export function jdnToHijri(jdn: number): HijriDate {
  let year = Math.floor((30 * (jdn - EPOCH_JDN - 1) + 10646) / 10631);
  if (hijriToJdn({ year, month: 1, day: 1 }) > jdn) year -= 1;
  else if (hijriToJdn({ year: year + 1, month: 1, day: 1 }) <= jdn) year += 1;
  const month = Math.min(12, Math.ceil((jdn - (29 + hijriToJdn({ year, month: 1, day: 1 }))) / 29.5) + 1);
  const day = jdn - hijriToJdn({ year, month, day: 1 }) + 1;
  return { year, month, day };
}

export const arithmeticHijri: HijriConverter = (day) => jdnToHijri(dayToJdn(day));
export const arithmeticGregorian = (h: HijriDate) => jdnToDay(hijriToJdn(h));

/**
 * The platform's Umm al-Qura calendar, or null when the platform does not have it. The answer is checked
 * against the arithmetic calendar, so a platform that silently falls back to Gregorian is caught.
 */
export function intlHijri(): HijriConverter | null {
  let format: Intl.DateTimeFormat;
  try {
    format = new Intl.DateTimeFormat('en-u-ca-islamic-umalqura-nu-latn', {
      timeZone: 'UTC',
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
    });
    if (!format.resolvedOptions().calendar.startsWith('islamic')) return null;
  } catch {
    return null;
  }
  const convert: HijriConverter = (day) => {
    const parts = format.formatToParts(new Date(`${day}T12:00:00Z`));
    const get = (type: string) => parseInt(parts.find((p) => p.type === type)?.value ?? '', 10);
    return { year: get('year'), month: get('month'), day: get('day') };
  };
  try {
    for (const probe of ['2026-02-18', '2030-06-01', '2045-11-20']) {
      const a = convert(probe);
      const b = arithmeticHijri(probe);
      if (![a.year, a.month, a.day].every(Number.isFinite)) return null;
      if (Math.abs(hijriToJdn(a) - hijriToJdn(b)) > 3) return null;
    }
  } catch {
    return null;
  }
  return convert;
}

/** Shifts a converter by whole days, for a local moon sighting. */
export function withOffset(convert: HijriConverter, offsetDays: number): HijriConverter {
  const offset = Math.max(-3, Math.min(3, Math.round(offsetDays) || 0));
  return offset === 0 ? convert : (day) => convert(addDays(day, offset));
}

const sameDate = (a: HijriDate, b: HijriDate) => a.year === b.year && a.month === b.month && a.day === b.day;

/** The Gregorian day on which a Hijri date falls for a converter, or null if it skips that date. */
export function gregorianFor(convert: HijriConverter, target: HijriDate): string | null {
  const estimate = arithmeticGregorian(target);
  for (const delta of [0, -1, 1, -2, 2, -3, 3, -4, 4, -5, 5]) {
    const day = addDays(estimate, delta);
    if (sameDate(convert(day), target)) return day;
  }
  return null;
}

export const nextHijriMonth = ({ year, month }: Pick<HijriDate, 'year' | 'month'>) =>
  month === 12 ? { year: year + 1, month: 1 } : { year, month: month + 1 };
export const previousHijriMonth = ({ year, month }: Pick<HijriDate, 'year' | 'month'>) =>
  month === 1 ? { year: year - 1, month: 12 } : { year, month: month - 1 };

export interface HijriMonth {
  year: number;
  month: number;
  /** Gregorian day of the 1st. */
  start: string;
  /** 29 or 30. */
  length: number;
  days: { hijriDay: number; day: string }[];
}

/** A whole Hijri month: its first Gregorian day and its length under the converter. */
export function hijriMonth(convert: HijriConverter, year: number, month: number): HijriMonth {
  const start = gregorianFor(convert, { year, month, day: 1 }) ?? arithmeticGregorian({ year, month, day: 1 });
  const next = nextHijriMonth({ year, month });
  const nextStart = gregorianFor(convert, { ...next, day: 1 }) ?? arithmeticGregorian({ ...next, day: 1 });
  const length = Math.max(29, Math.min(30, daysBetween(start, nextStart)));
  return {
    year,
    month,
    start,
    length,
    days: Array.from({ length }, (_, i) => ({
      hijriDay: i + 1,
      day: addDays(start, i),
    })),
  };
}

export function formatHijri(h: HijriDate, language: 'en' | 'ar'): string {
  const name = HIJRI_MONTHS[h.month - 1];
  if (!name) return '';
  if (language === 'ar') {
    const n = (v: number) => v.toLocaleString('ar-EG');
    return `${n(h.day)} ${name.ar} ${n(h.year)} هـ`;
  }
  return `${h.day} ${name.en} ${h.year} AH`;
}
