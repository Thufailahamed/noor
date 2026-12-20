/**
 * Ramadan and Eid dates and timetables. Ramadan is the ninth Hijri month under the chosen converter;
 * nothing here hardcodes Gregorian dates. Suhoor ends at Fajr (with an optional precautionary imsak
 * offset chosen by the user) and iftar is at Maghrib.
 */
import {
  addDays,
  daysBetween,
  ramadanDates,
  ramadanPhase,
  ramadanTimetable,
  ramadanYear,
  type HijriConverter,
  type PrayerSettings,
  type RamadanDates,
  type TimetableRow,
} from '@noor/lifestyle';
import { formatTime, type Coords } from './prayer';
import { gregorianFor, hijriConverter, hijriInfo, type HijriInfo, type HijriMethod } from './calendar';

export { ramadanDates, ramadanPhase, ramadanTimetable, ramadanYear, type RamadanDates, type TimetableRow };

export interface RamadanContext {
  hijri: HijriInfo;
  year: number;
  dates: RamadanDates;
  phase: 'before' | 'during' | 'after';
  dayNumber: number | null;
  daysUntil: number;
  notice: string;
}

/** Which Ramadan to show: the one underway, otherwise the next one. */
export function ramadanContext(day: string, method: HijriMethod = 'arithmetic', offsetDays = 0): RamadanContext {
  const info = hijriInfo(day, method, offsetDays);
  const { convert } = hijriConverter(method, offsetDays);
  const year = ramadanYear(convert, day);
  const dates = ramadanDates(convert, year);
  const phase = ramadanPhase(dates, day);
  return {
    hijri: info,
    year,
    dates,
    phase: phase.phase,
    dayNumber: phase.phase === 'during' ? phase.dayNumber : null,
    daysUntil: phase.phase === 'before' ? phase.inDays : 0,
    notice: 'Ramadan and Eid dates depend on local moon sighting and authority. These dates are calculated and can differ by a day; adjust the Hijri offset in settings to match your local calendar.',
  };
}

export interface RamadanDayTimes {
  day: string;
  ramadanDay: number;
  imsak: string;
  fajr: string;
  maghrib: string;
  isha: string;
  formatted: { imsak: string; fajr: string; suhoorEnds: string; iftar: string; isha: string };
  /** Suhoor must end by Fajr. */
  suhoorEnds: string;
  /** Iftar is at Maghrib. */
  iftar: string;
}

export function ramadanDayTimes(
  coords: Coords & { tz: string },
  day: string,
  settings: PrayerSettings,
  imsakMinutes = 10,
  locale = 'en',
): RamadanDayTimes | null {
  const rows = ramadanTimetable(coords, settings, { year: 0, start: day, end: day, length: 1, days: [{ night: 1, day }] }, imsakMinutes);
  const row = rows[0];
  if (!row) return null;
  return {
    day,
    ramadanDay: row.ramadanDay,
    imsak: row.imsak.toISOString(),
    fajr: row.fajr.toISOString(),
    maghrib: row.maghrib.toISOString(),
    isha: row.isha.toISOString(),
    formatted: {
      imsak: formatTime(row.imsak, locale, coords.tz),
      fajr: formatTime(row.fajr, locale, coords.tz),
      suhoorEnds: formatTime(row.fajr, locale, coords.tz),
      iftar: formatTime(row.maghrib, locale, coords.tz),
      isha: formatTime(row.isha, locale, coords.tz),
    },
    suhoorEnds: row.fajr.toISOString(),
    iftar: row.maghrib.toISOString(),
  };
}

export interface RamadanCalendarDay {
  day: string;
  ramadanDay: number;
  weekday: string;
  imsak: string | null;
  fajr: string | null;
  maghrib: string | null;
  isha: string | null;
  formatted: { fajr: string; maghrib: string } | null;
}

/** Whole Ramadan timetable. Times are null when no location is configured. */
export function ramadanCalendar(
  coords: (Coords & { tz: string }) | null,
  settings: PrayerSettings,
  dates: RamadanDates,
  imsakMinutes = 10,
  locale = 'en',
): RamadanCalendarDay[] {
  const rows = coords ? ramadanTimetable(coords, settings, dates, imsakMinutes) : [];
  return dates.days.map(({ night, day }) => {
    const row = rows.find((r) => r.day === day);
    return {
      day,
      ramadanDay: night,
      weekday: new Date(`${day}T00:00:00Z`).toLocaleDateString('en', { weekday: 'short', timeZone: 'UTC' }),
      imsak: row?.imsak.toISOString() ?? null,
      fajr: row?.fajr.toISOString() ?? null,
      maghrib: row?.maghrib.toISOString() ?? null,
      isha: row?.isha.toISOString() ?? null,
      formatted: row && coords ? { fajr: formatTime(row.fajr, locale, coords.tz), maghrib: formatTime(row.maghrib, locale, coords.tz) } : null,
    };
  });
}

export interface LastTenNight {
  night: number;
  day: string;
  weekday: string;
  past: boolean;
  today: boolean;
  odd: boolean;
}

/** Nights 21 to 30 of Ramadan. Odd nights are marked as a prompt to seek Laylat al-Qadr, never dated. */
export function lastTenNights(dates: RamadanDates, today: string): LastTenNight[] {
  return dates.days
    .filter((d) => d.night >= 21)
    .map(({ night, day }) => ({
      night,
      day,
      weekday: new Date(`${day}T00:00:00Z`).toLocaleDateString('en', { weekday: 'short', timeZone: 'UTC' }),
      past: day < today,
      today: day === today,
      odd: night % 2 === 1,
    }));
}

export interface EidInfo {
  kind: 'eid_al_fitr' | 'eid_al_adha';
  name: string;
  day: string;
  inDays: number;
  hijriYear: number;
  notice: string;
}

/** Calculated Eid dates for a Hijri year, or the next occurrence from today. */
export function nextEids(day: string, method: HijriMethod = 'arithmetic', offsetDays = 0): EidInfo[] {
  const { convert } = hijriConverter(method, offsetDays);
  const current = convert(day);
  const out: EidInfo[] = [];
  for (const year of [current.year, current.year + 1]) {
    const fitr = gregorianFor(convert, { year, month: 10, day: 1 });
    const adha = gregorianFor(convert, { year, month: 12, day: 10 });
    if (fitr && daysBetween(day, fitr) >= -1) out.push({ kind: 'eid_al_fitr', name: 'Eid al-Fitr', day: fitr, inDays: daysBetween(day, fitr), hijriYear: year, notice: 'Eid al-Fitr is 1 Shawwal. Local moon sighting may differ by a day.' });
    if (adha && daysBetween(day, adha) >= -1) out.push({ kind: 'eid_al_adha', name: 'Eid al-Adha', day: adha, inDays: daysBetween(day, adha), hijriYear: year, notice: 'Eid al-Adha is 10 Dhu al-Hijjah. Local moon sighting may differ by a day.' });
  }
  return out.sort((a, b) => a.inDays - b.inDays).slice(0, 2);
}

export { addDays, hijriConverter, type HijriConverter };
