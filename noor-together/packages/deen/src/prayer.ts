/**
 * Salah companion calculations. Thin, typed wrappers over the audited adhan-js mapping in
 * @noor/lifestyle (MIT). All astronomy is local and deterministic for a given location, date and
 * method; no network or AI calls are involved.
 */
import {
  DEFAULT_PRAYER_SETTINGS,
  METHOD_INFO,
  METHODS,
  SALAH,
  countdown,
  formatTime,
  prayerTimes,
  prayerWindow,
  suggestedSettings,
  type Coords,
  type DayTimes,
  type HighLatitude,
  type Madhhab,
  type MethodId,
  type PrayerName,
  type PrayerSettings,
  type Salah,
} from '@noor/lifestyle';

export {
  DEFAULT_PRAYER_SETTINGS, METHOD_INFO, METHODS, SALAH, countdown, formatTime, prayerTimes, prayerWindow, suggestedSettings, type Coords, type DayTimes,
  type HighLatitude, type Madhhab, type MethodId, type PrayerName, type PrayerSettings, type Salah,
};

export const MADHHABS: readonly Madhhab[] = ['shafi', 'hanafi'];
export const HIGH_LATITUDE_RULES: readonly HighLatitude[] = ['auto', 'middle', 'seventh', 'angle'];
/** The five prayers plus sunrise (information only; sunrise is not a prayer). */
export const TIMETABLE_NAMES: readonly PrayerName[] = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'];

/** The method's own published angles, shown so a reader can match their local mosque. */
export const prayerMethodInfo = () => METHODS.map((id) => ({ id, ...METHOD_INFO[id] }));

export const isValidMethod = (value: string): value is MethodId => (METHODS as readonly string[]).includes(value);

/** Default adjustments. Never inferred from nationality or location; chosen only by the user. */
export const defaultAdjustments = (): Record<PrayerName, number> => ({ fajr: 0, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 });

export interface SerializedDayTimes {
  day: string;
  timeZone: string;
  times: Record<PrayerName, string>;
  formatted: Record<PrayerName, string>;
  middleOfNight: string;
  lastThird: string;
}

const iso = (d: Date) => d.toISOString();

export function serializeDayTimes(times: DayTimes, timeZone: string, locale = 'en', hour12?: boolean): SerializedDayTimes {
  const timesOut = {} as Record<PrayerName, string>;
  const formatted = {} as Record<PrayerName, string>;
  for (const name of TIMETABLE_NAMES) {
    timesOut[name] = iso(times[name]);
    formatted[name] = formatTime(times[name], locale, timeZone, hour12);
  }
  return { day: times.day, timeZone, times: timesOut, formatted, middleOfNight: iso(times.middleOfNight), lastThird: iso(times.lastThird) };
}

export interface DailyTimesResult {
  day: string;
  timeZone: string;
  method: MethodId;
  madhab: Madhhab;
  highLatitude: HighLatitude;
  ramadan: boolean;
  times: SerializedDayTimes;
  /** Plain explanation that calculated times can differ from a local mosque timetable. */
  notice: string;
}

export function computeDayTimes(coords: Coords & { tz: string }, day: string, settings: PrayerSettings, options: { locale?: string; hour12?: boolean; ramadan?: boolean } = {}): DailyTimesResult | null {
  const times = prayerTimes(coords, day, settings, { ramadan: options.ramadan });
  if (!times) return null;
  return {
    day,
    timeZone: coords.tz,
    method: settings.method,
    madhab: settings.madhab,
    highLatitude: settings.highLatitude,
    ramadan: Boolean(options.ramadan),
    times: serializeDayTimes(times, coords.tz, options.locale ?? 'en', options.hour12),
    notice: 'Calculated prayer times can differ by a few minutes from your local mosque timetable. You can adjust each prayer time in Salah settings or follow your local timetable.',
  };
}

export interface NextPrayerResult {
  name: Salah;
  at: string;
  day: string;
  formatted: string;
  countdownSeconds: number;
  current: { name: Salah; at: string; day: string } | null;
}

/** Next prayer and remaining seconds, computed from the place's own time zone. */
export function nextPrayer(
  coords: Coords & { tz: string },
  now: Date,
  settings: PrayerSettings,
  options: { locale?: string; hour12?: boolean; isRamadan?: (day: string) => boolean } = {},
): NextPrayerResult | null {
  const dayFor = (instant: Date) => {
    const parts = new Intl.DateTimeFormat('en-CA', { timeZone: coords.tz, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(instant);
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
    return `${get('year')}-${get('month')}-${get('day')}`;
  };
  const window = prayerWindow(coords, now, settings, dayFor, options.isRamadan ?? (() => false));
  if (!window) return null;
  return {
    name: window.next.name,
    at: iso(window.next.time),
    day: window.next.day,
    formatted: formatTime(window.next.time, options.locale ?? 'en', coords.tz, options.hour12),
    countdownSeconds: Math.max(0, Math.floor((window.next.time.getTime() - now.getTime()) / 1000)),
    current: window.current ? { name: window.current.name, at: iso(window.current.time), day: window.current.day } : null,
  };
}

/** A month of daily times in the place's time zone. */
export function monthTimetable(
  coords: Coords & { tz: string },
  year: number,
  month: number,
  settings: PrayerSettings,
  options: { isRamadan?: (day: string) => boolean } = {},
): { days: DailyTimesResult[]; missing: string[] } {
  const days: DailyTimesResult[] = [];
  const missing: string[] = [];
  const count = new Date(Date.UTC(year, month, 0)).getUTCDate();
  for (let date = 1; date <= count; date++) {
    const day = `${year}-${String(month).padStart(2, '0')}-${String(date).padStart(2, '0')}`;
    const result = computeDayTimes(coords, day, settings, { ramadan: options.isRamadan?.(day) });
    if (result) days.push(result);
    else missing.push(day);
  }
  return { days, missing };
}

export interface PrayerPreferences {
  method: MethodId;
  madhab: Madhhab;
  highLatitude: HighLatitude;
  adjustments: Record<PrayerName, number>;
}

export const defaultPrayerPreferences = (): PrayerPreferences => ({
  method: DEFAULT_PRAYER_SETTINGS.method,
  madhab: DEFAULT_PRAYER_SETTINGS.madhab,
  highLatitude: DEFAULT_PRAYER_SETTINGS.highLatitude,
  adjustments: defaultAdjustments(),
});

/** High-latitude rules matter above ~48°; we explain the options without choosing for the user. */
export const HIGH_LATITUDE_GUIDE: { id: HighLatitude; title: string; detail: string }[] = [
  { id: 'auto', title: 'Automatic', detail: 'Uses the middle of the night in moderate latitudes and a twilight angle further north.' },
  { id: 'middle', title: 'Middle of the night', detail: 'Fajr and Isha are placed midway between sunset and sunrise.' },
  { id: 'seventh', title: 'One seventh of the night', detail: 'Fajr and Isha are one seventh of the night from sunrise or sunset.' },
  { id: 'angle', title: 'Twilight angle', detail: 'One seventh of the night is added to the twilight angle.' },
];

export const ASR_NOTE = 'Asr begins when an object’s shadow equals its length plus the noon shadow (most schools) or twice its length (Hanafi). This is your personal choice.';
