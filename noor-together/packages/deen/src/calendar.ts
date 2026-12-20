/**
 * Islamic calendar helpers. Dates are calculated using the tabular (arithmetic) Hijri calendar by
 * default for deterministic server results, or the platform Umm al-Qura calendar when selected and
 * available, and may be adjusted by up to three days for local moon sighting. A calculated date is
 * never presented as a locally confirmed date.
 */
import {
  HIJRI_MONTHS,
  addDays,
  arithmeticGregorian,
  arithmeticHijri,
  daysBetween,
  eventsOn,
  fastingStatus,
  formatHijri,
  gregorianFor,
  hijriMonth,
  intlHijri,
  isSacredMonth,
  nextHijriMonth,
  upcomingEvents,
  withOffset,
  type FastingReason,
  type FastingStatus,
  type HijriConverter,
  type HijriDate,
  type HijriMonth,
  type IslamicEvent,
  type UpcomingEvent,
} from '@noor/lifestyle';

export {
  HIJRI_MONTHS, addDays, arithmeticGregorian, arithmeticHijri, daysBetween, eventsOn, fastingStatus, formatHijri, gregorianFor, hijriMonth, intlHijri,
  isSacredMonth, nextHijriMonth, upcomingEvents, withOffset, type FastingReason, type FastingStatus, type HijriConverter, type HijriDate, type HijriMonth,
  type IslamicEvent, type UpcomingEvent,
};

export type HijriMethod = 'arithmetic' | 'umm_al_qura';

export interface HijriInfo {
  day: string;
  hijri: HijriDate;
  formatted: string;
  monthName: { en: string; ar: string };
  method: HijriMethod;
  /** True when the requested method was unavailable and arithmetic was used. */
  fallback: boolean;
  offsetDays: number;
  source: 'calculated';
  note: string;
}

/** A converter for the chosen method with a user offset (max ±3 days). Deterministic defaults. */
export function hijriConverter(method: HijriMethod = 'arithmetic', offsetDays = 0): { convert: HijriConverter; fallback: boolean } {
  const offset = Math.max(-3, Math.min(3, Math.round(offsetDays) || 0));
  if (method === 'umm_al_qura') {
    const platform = intlHijri();
    if (platform) return { convert: offset ? withOffset(platform, offset) : platform, fallback: false };
    const base = arithmeticHijri;
    return { convert: offset ? withOffset(base, offset) : base, fallback: true };
  }
  const base = arithmeticHijri;
  return { convert: offset ? withOffset(base, offset) : base, fallback: false };
}

export function hijriInfo(day: string, method: HijriMethod = 'arithmetic', offsetDays = 0): HijriInfo {
  const { convert, fallback } = hijriConverter(method, offsetDays);
  const hijri = convert(day);
  const monthName = HIJRI_MONTHS[hijri.month - 1] ?? { en: '', ar: '' };
  return {
    day,
    hijri,
    formatted: formatHijri(hijri, 'en'),
    monthName,
    method,
    fallback,
    offsetDays,
    source: 'calculated',
    note: 'Islamic dates are calculated and may differ by a day or two from your local moon sighting or authority. Adjust the offset in settings if needed.',
  };
}

/** Gregorian dates for an Islamic event in a given Hijri occurrence. */
export function eventDates(convert: HijriConverter, event: Pick<IslamicEvent, 'month' | 'day' | 'length'>, hijriYear: number): { start: string; end: string; days: number[] } | null {
  const start = gregorianFor(convert, { year: hijriYear, month: event.month, day: event.day });
  if (!start) return null;
  const length = event.length ?? 1;
  return { start, end: addDays(start, length - 1), days: [hijriYear, event.month, event.day] };
}

/** All occurrences of an occasion within a bounded Hijri year range. */
export function occasionsForYear(convert: HijriConverter, hijriYear: number): { event: IslamicEvent; start: string; end: string; hijriYear: number }[] {
  const out: { event: IslamicEvent; start: string; end: string; hijriYear: number }[] = [];
  for (const day of daysOfHijriYear(convert, hijriYear)) {
    const h = convert(day);
    for (const event of eventsOn(h)) {
      if (h.year !== hijriYear) continue;
      if (out.some((o) => o.event.id === event.id && o.hijriYear === hijriYear)) continue;
      const start = gregorianFor(convert, { year: hijriYear, month: event.month, day: event.day }) ?? day;
      out.push({ event, start, end: addDays(start, (event.length ?? 1) - 1), hijriYear });
    }
  }
  return out;
}

/** Every Gregorian day that belongs to a Hijri year under the converter. */
export function daysOfHijriYear(convert: HijriConverter, hijriYear: number): string[] {
  const start = gregorianFor(convert, { year: hijriYear, month: 1, day: 1 }) ?? arithmeticGregorian({ year: hijriYear, month: 1, day: 1 });
  const out: string[] = [];
  let day = start;
  for (let i = 0; i < 370; i++) {
    if (convert(day).year !== hijriYear) {
      if (out.length > 300) break;
      day = addDays(day, 1);
      continue;
    }
    out.push(day);
    day = addDays(day, 1);
  }
  return out;
}
