export const DAY_MS = 86_400_000;

/** Calendar date (YYYY-MM-DD) as seen in a time zone. Falls back to UTC for unknown zones. */
export function dateInZone(now: number, timeZone: string): string {
  const format = (zone: string) =>
    new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  try {
    return format(timeZone);
  } catch {
    return format('UTC');
  }
}

export const isTimeZone = (zone: string): boolean => {
  try {
    new Intl.DateTimeFormat('en', { timeZone: zone });
    return true;
  } catch {
    return false;
  }
};

/** Whole days between two YYYY-MM-DD dates. */
export const daysBetween = (from: string, to: string): number =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS);

/** Next yearly occurrence of an anniversary, on or after today. */
export function nextAnniversary(date: string, today: string): string {
  const monthDay = date.slice(4);
  const year = Number(today.slice(0, 4));
  const candidate = `${year}${monthDay}`;
  return candidate >= today ? candidate : `${year + 1}${monthDay}`;
}

/** Local wall-clock time in a zone as UTC milliseconds. Used for schedules like future letters and question days. */
export function zonedTimeToUtc(date: string, time: string, timeZone: string): number {
  const [h = 0, m = 0, s = 0] = time.split(':').map(Number);
  const target = Date.UTC(Number(date.slice(0, 4)), Number(date.slice(5, 7)) - 1, Number(date.slice(8, 10)), h, m, s);
  const offsetAt = (instant: number) => {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    }).formatToParts(instant);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
    const asUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
    return asUtc - instant;
  };
  let guess = target - offsetAt(target);
  for (let i = 0; i < 2; i++) guess = target - offsetAt(guess);
  return guess;
}

/** UTC timestamp of local midnight starting `date` in the zone. Falls back to UTC for unknown zones. */
export function localMidnightUtc(date: string, timeZone: string): number {
  try {
    return zonedTimeToUtc(date, '00:00:00', timeZone);
  } catch {
    return zonedTimeToUtc(date, '00:00:00', 'UTC');
  }
}

/** Add days to a YYYY-MM-DD calendar date. */
export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Quiet hours as minutes after local midnight. The window may cross midnight. */
export function inQuietHours(minute: number, start: number | null, end: number | null): boolean {
  if (start === null || end === null || start === end) return false;
  return start < end ? minute >= start && minute < end : minute >= start || minute < end;
}

export function minuteInZone(now: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .formatToParts(now);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return get('hour') * 60 + get('minute');
}

/** Remembers recently seen ids so a repeated real-time event is handled once. */
export function createDeduper(capacity = 500) {
  const seen = new Set<string>();
  return (id: string): boolean => {
    if (seen.has(id)) return false;
    seen.add(id);
    if (seen.size > capacity) seen.delete(seen.values().next().value as string);
    return true;
  };
}

export const backoffMs = (attempt: number, random = Math.random()): number =>
  Math.round(Math.min(30_000, 1000 * 2 ** attempt) * (0.5 + random / 2));
