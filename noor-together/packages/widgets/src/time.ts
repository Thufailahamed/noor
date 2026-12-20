/**
 * Calendar math for countdown widgets. Pure, date-only (YYYY-MM-DD), no time-zone drift: the
 * native widgets run the same algorithm against the device's local calendar day.
 */
const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;

export function parseDay(day: string): { y: number; m: number; d: number } | null {
  const match = ISO.exec(day);
  if (!match) return null;
  const y = Number(match[1]), m = Number(match[2]), d = Number(match[3]);
  if (m < 1 || m > 12 || d < 1 || d > daysInMonth(y, m)) return null;
  return { y, m, d };
}

export const isLeap = (y: number) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
export function daysInMonth(y: number, m: number) {
  return [31, isLeap(y) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][m - 1]!;
}
const toUtc = (p: { y: number; m: number; d: number }) => Date.UTC(p.y, p.m - 1, p.d);

/** Calendar day in a time zone, e.g. todayIn('Asia/Colombo'). */
export function dayIn(timeZone: string, at = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
  return parts;
}

/**
 * Years, months and days elapsed from `since` to `today` (both inclusive calendar days).
 * A Feb-29 start counts a full year on Feb 28 in non-leap years (clamped day-of-month).
 */
export function elapsed(since: string, today: string): { years: number; months: number; days: number; totalDays: number } | null {
  const a = parseDay(since), b = parseDay(today);
  if (!a || !b || toUtc(b) < toUtc(a)) return null;
  let years = b.y - a.y, months = b.m - a.m;
  if (months < 0) { years -= 1; months += 12; }
  // Anchor = since + years + months, clamped to month length.
  const anchor = (yy: number, mm: number) => {
    const y = a.y + yy + Math.floor((a.m - 1 + mm) / 12);
    const m = ((a.m - 1 + mm) % 12) + 1;
    return { y, m, d: Math.min(a.d, daysInMonth(y, m)) };
  };
  let at = anchor(years, months);
  if (toUtc(at) > toUtc(b)) {
    months -= 1;
    if (months < 0) { years -= 1; months += 12; }
    at = anchor(years, months);
  }
  const days = Math.round((toUtc(b) - toUtc(at)) / 86_400_000);
  const totalDays = Math.round((toUtc(b) - toUtc(a)) / 86_400_000);
  return { years, months, days, totalDays };
}

/** Next yearly occurrence of a month/day on or after `today`; Feb 29 falls back to Feb 28. */
export function nextOccurrence(since: string, today: string): { on: string; daysUntil: number; years: number } | null {
  const a = parseDay(since), b = parseDay(today);
  if (!a || !b) return null;
  for (const y of [b.y, b.y + 1]) {
    const d = Math.min(a.d, daysInMonth(y, a.m));
    const at = { y, m: a.m, d };
    if (toUtc(at) >= toUtc(b)) {
      const on = `${y}-${String(a.m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      return { on, daysUntil: Math.round((toUtc(at) - toUtc(b)) / 86_400_000), years: y - a.y };
    }
  }
  return null;
}
