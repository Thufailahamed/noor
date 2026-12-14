/** Ramadan dates and the daily suhoor and iftar timetable. */
import { addDays, daysBetween } from './days';
import { hijriMonth, type HijriConverter } from './hijri';
import { prayerTimes, type Coords, type PrayerSettings } from './prayer';

/** The Hijri year of the Ramadan under way, or else of the next one. */
export function ramadanYear(convert: HijriConverter, today: string): number {
  const h = convert(today);
  return h.month <= 9 ? h.year : h.year + 1;
}

export interface RamadanDates {
  year: number;
  start: string;
  /** Last day of Ramadan under the converter (29th or 30th). */
  end: string;
  length: number;
  days: { night: number; day: string }[];
}

export function ramadanDates(convert: HijriConverter, year: number): RamadanDates {
  const month = hijriMonth(convert, year, 9);
  return {
    year,
    start: month.start,
    end: addDays(month.start, month.length - 1),
    length: month.length,
    days: month.days.map((d) => ({ night: d.hijriDay, day: d.day })),
  };
}

/** Where today sits relative to a Ramadan: before it (days until), during it (which day), or after. */
export function ramadanPhase(
  dates: RamadanDates,
  today: string,
): { phase: 'before'; inDays: number } | { phase: 'during'; dayNumber: number } | { phase: 'after' } {
  const fromStart = daysBetween(dates.start, today);
  if (fromStart < 0) return { phase: 'before', inDays: -fromStart };
  if (fromStart < dates.length) return { phase: 'during', dayNumber: fromStart + 1 };
  return { phase: 'after' };
}

export interface TimetableRow {
  day: string;
  /** Day of Ramadan, 1 to 30. */
  ramadanDay: number;
  /** A precautionary stop, `imsakMinutes` before Fajr. */
  imsak: Date;
  /** Suhoor must end by the start of Fajr. */
  fajr: Date;
  sunrise: Date;
  dhuhr: Date;
  asr: Date;
  /** Iftar is at Maghrib. */
  maghrib: Date;
  isha: Date;
}

export function ramadanTimetable(coords: Coords, settings: PrayerSettings, dates: RamadanDates, imsakMinutes = 10): TimetableRow[] {
  const rows: TimetableRow[] = [];
  for (const { night, day } of dates.days) {
    const times = prayerTimes(coords, day, settings, { ramadan: true });
    if (!times) continue;
    rows.push({
      day,
      ramadanDay: night,
      imsak: new Date(times.fajr.getTime() - Math.max(0, imsakMinutes) * 60_000),
      fajr: times.fajr,
      sunrise: times.sunrise,
      dhuhr: times.dhuhr,
      asr: times.asr,
      maghrib: times.maghrib,
      isha: times.isha,
    });
  }
  return rows;
}
