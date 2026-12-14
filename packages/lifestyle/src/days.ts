/** Calendar days as "YYYY-MM-DD" strings. Arithmetic is done in UTC, which has no daylight saving jumps. */

const two = (n: number) => String(n).padStart(2, '0');

export const isDay = (value: unknown): value is string =>
  typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));

export function parseDay(day: string): {
  year: number;
  month: number;
  date: number;
} {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number];
  return { year, month, date };
}

export const makeDay = (year: number, month: number, date: number) => `${String(year).padStart(4, '0')}-${two(month)}-${two(date)}`;

/** The device's local calendar day for an instant. */
export const dayOf = (instant: Date) => makeDay(instant.getFullYear(), instant.getMonth() + 1, instant.getDate());

/** The calendar day in an IANA time zone, falling back to the device's own day. */
export function dayInZone(instant: Date, timeZone?: string): string {
  if (!timeZone) return dayOf(instant);
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
    }).formatToParts(instant);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
    const year = get('year');
    const month = get('month');
    const date = get('day');
    if ([year, month, date].every(Number.isFinite)) return makeDay(year, month, date);
  } catch {
    // Unknown zone or no Intl time zone support.
  }
  return dayOf(instant);
}

export function addDays(day: string, days: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** Whole days from a to b (b - a). */
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/** 0 = Sunday ... 6 = Saturday. */
export const weekday = (day: string) => new Date(`${day}T00:00:00Z`).getUTCDay();

/** Julian Day Number of a Gregorian day (proleptic). */
export function dayToJdn(day: string): number {
  const { year, month, date } = parseDay(day);
  const a = Math.floor((14 - month) / 12);
  const y = year + 4800 - a;
  const m = month + 12 * a - 3;
  return date + Math.floor((153 * m + 2) / 5) + 365 * y + Math.floor(y / 4) - Math.floor(y / 100) + Math.floor(y / 400) - 32045;
}

export function jdnToDay(jdn: number): string {
  const a = jdn + 32044;
  const b = Math.floor((4 * a + 3) / 146097);
  const c = a - Math.floor((146097 * b) / 4);
  const d = Math.floor((4 * c + 3) / 1461);
  const e = c - Math.floor((1461 * d) / 4);
  const m = Math.floor((5 * e + 2) / 153);
  const date = e - Math.floor((153 * m + 2) / 5) + 1;
  const month = m + 3 - 12 * Math.floor(m / 10);
  const year = 100 * b + d - 4800 + Math.floor(m / 10);
  return makeDay(year, month, date);
}
