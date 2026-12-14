/**
 * Prayer times and qibla. The astronomy is done by adhan-js (MIT, https://github.com/batoulapps/adhan-js),
 * which is widely used and tested against published timetables. This module only maps settings onto it.
 */
import {
  CalculationMethod,
  Coordinates,
  HighLatitudeRule,
  Madhab,
  PolarCircleResolution,
  PrayerTimes,
  Qibla,
  SunnahTimes,
  type CalculationParameters,
} from 'adhan';
import { addDays, dayInZone, dayOf, daysBetween, parseDay } from './days';

export const METHODS = [
  'MuslimWorldLeague',
  'NorthAmerica',
  'Egyptian',
  'Karachi',
  'UmmAlQura',
  'Dubai',
  'Kuwait',
  'Qatar',
  'Singapore',
  'Turkey',
  'Tehran',
  'MoonsightingCommittee',
] as const;
export type MethodId = (typeof METHODS)[number];

/** Who publishes each method and the twilight angles it uses, shown so the reader can match their mosque. */
export const METHOD_INFO: Record<MethodId, { name: string; detail: string }> = {
  MuslimWorldLeague: {
    name: 'Muslim World League',
    detail: 'Fajr 18°, Isha 17°',
  },
  NorthAmerica: { name: 'ISNA (North America)', detail: 'Fajr 15°, Isha 15°' },
  Egyptian: {
    name: 'Egyptian General Authority',
    detail: 'Fajr 19.5°, Isha 17.5°',
  },
  Karachi: {
    name: 'University of Islamic Sciences, Karachi',
    detail: 'Fajr 18°, Isha 18°',
  },
  UmmAlQura: {
    name: 'Umm al-Qura, Makkah',
    detail: 'Fajr 18.5°, Isha 90 min (120 in Ramadan)',
  },
  Dubai: { name: 'Dubai', detail: 'Fajr 18.2°, Isha 18.2°' },
  Kuwait: { name: 'Kuwait', detail: 'Fajr 18°, Isha 17.5°' },
  Qatar: { name: 'Qatar', detail: 'Fajr 18°, Isha 90 min' },
  Singapore: {
    name: 'Singapore, Malaysia, Indonesia',
    detail: 'Fajr 20°, Isha 18°',
  },
  Turkey: { name: 'Diyanet, Turkey', detail: 'Fajr 18°, Isha 17°' },
  Tehran: {
    name: 'Institute of Geophysics, Tehran',
    detail: 'Fajr 17.7°, Isha 14°, Maghrib 4.5°',
  },
  MoonsightingCommittee: {
    name: 'Moonsighting Committee',
    detail: 'Fajr 18°, Isha 18°, seasonal',
  },
};

export type Madhhab = 'shafi' | 'hanafi';
export type HighLatitude = 'auto' | 'middle' | 'seventh' | 'angle';

export const PRAYER_NAMES = ['fajr', 'sunrise', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
export type PrayerName = (typeof PRAYER_NAMES)[number];
/** The five daily prayers; sunrise ends the time of Fajr and is not a prayer. */
export const SALAH = ['fajr', 'dhuhr', 'asr', 'maghrib', 'isha'] as const;
export type Salah = (typeof SALAH)[number];

export interface PrayerSettings {
  method: MethodId;
  /** Asr starts when a shadow is one (Shafi'i, Maliki, Hanbali) or two (Hanafi) times an object's length. */
  madhab: Madhhab;
  highLatitude: HighLatitude;
  /** Minutes added to each time, as a local mosque may do. */
  adjustments: Record<PrayerName, number>;
}

export interface Coords {
  latitude: number;
  longitude: number;
  /** IANA zone of the place. Days are its civil days when given, otherwise days by the sun at the longitude. */
  tz?: string;
}

export const DEFAULT_PRAYER_SETTINGS: PrayerSettings = {
  method: 'MuslimWorldLeague',
  madhab: 'shafi',
  highLatitude: 'auto',
  adjustments: { fajr: 0, sunrise: 0, dhuhr: 0, asr: 0, maghrib: 0, isha: 0 },
};

export const isValidCoords = (c: Coords | null | undefined): c is Coords =>
  !!c && Number.isFinite(c.latitude) && Number.isFinite(c.longitude) && Math.abs(c.latitude) <= 90 && Math.abs(c.longitude) <= 180;

function parameters(coords: Coordinates, settings: PrayerSettings, ramadan: boolean): CalculationParameters {
  const params = CalculationMethod[settings.method]();
  params.madhab = settings.madhab === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  params.highLatitudeRule =
    settings.highLatitude === 'middle'
      ? HighLatitudeRule.MiddleOfTheNight
      : settings.highLatitude === 'seventh'
        ? HighLatitudeRule.SeventhOfTheNight
        : settings.highLatitude === 'angle'
          ? HighLatitudeRule.TwilightAngle
          : HighLatitudeRule.recommended(coords);
  // Above the polar circles the sun may not set or rise: borrow the nearest day that has the times.
  params.polarCircleResolution = PolarCircleResolution.AqrabYaum;
  const clamp = (n: number) => (Number.isFinite(n) ? Math.max(-60, Math.min(60, Math.round(n))) : 0);
  params.adjustments = {
    fajr: clamp(settings.adjustments.fajr),
    sunrise: clamp(settings.adjustments.sunrise),
    dhuhr: clamp(settings.adjustments.dhuhr),
    asr: clamp(settings.adjustments.asr),
    maghrib: clamp(settings.adjustments.maghrib),
    // Umm al-Qura sets Isha 120 minutes after Maghrib in Ramadan instead of 90; adhan leaves that to the caller.
    isha: clamp(settings.adjustments.isha) + (ramadan && settings.method === 'UmmAlQura' ? 30 : 0),
  };
  return params;
}

export interface DayTimes {
  day: string;
  fajr: Date;
  sunrise: Date;
  dhuhr: Date;
  asr: Date;
  maghrib: Date;
  isha: Date;
  /** Midpoint between Maghrib and the next Fajr. */
  middleOfNight: Date;
  /** Start of the last third of the night, between Maghrib and the next Fajr. */
  lastThird: Date;
}

/** The calendar day of an instant by the sun at a longitude: UTC shifted 4 minutes per degree. */
function solarDay(instant: Date, longitude: number): string {
  return new Date(instant.getTime() + (longitude / 15) * 3_600_000).toISOString().slice(0, 10);
}

/** Times for one calendar day at a place. Returns null when the place or a time cannot be computed. */
export function prayerTimes(coords: Coords, day: string, settings: PrayerSettings, options: { ramadan?: boolean } = {}): DayTimes | null {
  if (!isValidCoords(coords)) return null;
  const place = new Coordinates(coords.latitude, coords.longitude);
  const params = parameters(place, settings, options.ramadan ?? false);
  const compute = (target: string) => {
    const { year, month, date } = parseDay(target);
    // adhan reads the calendar fields of this date; midday keeps daylight saving changes away from them.
    return new PrayerTimes(place, new Date(year, month - 1, date, 12), params);
  };
  let times = compute(day);
  // adhan picks the solar day by its UTC date. Near the date line, solar noon falls on another UTC day and
  // every time comes out a day off. The place's own day of Dhuhr says which day was computed. Zones such as
  // UTC+14 at 157°W run a whole day ahead of the sun, so the zone decides when it is known.
  const computed = coords.tz ? dayInZone(times.dhuhr, coords.tz) : solarDay(times.dhuhr, coords.longitude);
  if (computed !== day) times = compute(addDays(day, -daysBetween(day, computed)));
  const sunnah = new SunnahTimes(times);
  const result: DayTimes = {
    day,
    fajr: times.fajr,
    sunrise: times.sunrise,
    dhuhr: times.dhuhr,
    asr: times.asr,
    maghrib: times.maghrib,
    isha: times.isha,
    middleOfNight: sunnah.middleOfTheNight,
    lastThird: sunnah.lastThirdOfTheNight,
  };
  for (const name of PRAYER_NAMES) if (!(result[name] instanceof Date) || Number.isNaN(result[name].getTime())) return null;
  return result;
}

export interface PrayerMoment {
  name: Salah;
  time: Date;
  day: string;
}

/**
 * The prayer whose time has most recently begun and the next one to begin, at an instant. Days are the
 * place's calendar days, given by `dayFor` (the device's local day unless the place is elsewhere).
 */
export function prayerWindow(
  coords: Coords,
  now: Date,
  settings: PrayerSettings,
  dayFor: (instant: Date) => string = dayOf,
  isRamadan: (day: string) => boolean = () => false,
): { current: PrayerMoment | null; next: PrayerMoment } | null {
  const today = dayFor(now);
  const moments: PrayerMoment[] = [];
  for (const day of [addDays(today, -1), today, addDays(today, 1)]) {
    const times = prayerTimes(coords, day, settings, {
      ramadan: isRamadan(day),
    });
    if (!times) return null;
    for (const name of SALAH) moments.push({ name, time: times[name], day });
  }
  moments.sort((a, b) => a.time.getTime() - b.time.getTime());
  const nextIndex = moments.findIndex((m) => m.time.getTime() > now.getTime());
  if (nextIndex <= 0) return null;
  return { current: moments[nextIndex - 1] ?? null, next: moments[nextIndex]! };
}

// Match the coordinates used by Adhan's bearing calculation.
export const KAABA: Coords = { latitude: 21.4225241, longitude: 39.8261818 };

/** Direction of the Kaaba in degrees clockwise from true north. */
export function qiblaBearing(coords: Coords): number {
  return Qibla(new Coordinates(coords.latitude, coords.longitude));
}

/** Great-circle distance in kilometres. */
export function distanceKm(a: Coords, b: Coords): number {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLng = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** A sensible starting method for a country (ISO 3166-1 alpha-2). The reader can always change it. */
export function suggestedSettings(countryCode: string | null | undefined): Pick<PrayerSettings, 'method' | 'madhab'> {
  const cc = (countryCode ?? '').toUpperCase();
  const hanafi = ['PK', 'IN', 'BD', 'AF', 'TR', 'UZ', 'TJ', 'KZ', 'KG', 'TM', 'AZ'].includes(cc);
  const byCountry: Record<string, MethodId> = {
    SA: 'UmmAlQura',
    YE: 'UmmAlQura',
    US: 'NorthAmerica',
    CA: 'NorthAmerica',
    MX: 'NorthAmerica',
    EG: 'Egyptian',
    SD: 'Egyptian',
    LY: 'Egyptian',
    SY: 'Egyptian',
    LB: 'Egyptian',
    IQ: 'Egyptian',
    JO: 'Egyptian',
    PS: 'Egyptian',
    MA: 'Egyptian',
    DZ: 'Egyptian',
    TN: 'Egyptian',
    PK: 'Karachi',
    IN: 'Karachi',
    BD: 'Karachi',
    AF: 'Karachi',
    LK: 'Karachi',
    AE: 'Dubai',
    OM: 'Dubai',
    BH: 'Dubai',
    KW: 'Kuwait',
    QA: 'Qatar',
    SG: 'Singapore',
    MY: 'Singapore',
    ID: 'Singapore',
    BN: 'Singapore',
    TR: 'Turkey',
    IR: 'Tehran',
    GB: 'MoonsightingCommittee',
  };
  return {
    method: byCountry[cc] ?? 'MuslimWorldLeague',
    madhab: hanafi ? 'hanafi' : 'shafi',
  };
}

/** "05:12" or "5:12 AM" for a time, in a given IANA zone when one is known. */
export function formatTime(date: Date, locale: string, timeZone?: string, hour12?: boolean): string {
  const options: Intl.DateTimeFormatOptions = {
    hour: 'numeric',
    minute: '2-digit',
    hour12,
  };
  try {
    return new Intl.DateTimeFormat(locale, timeZone ? { ...options, timeZone } : options).format(date);
  } catch {
    return new Intl.DateTimeFormat(locale, options).format(date);
  }
}

/** "2h 05m" style countdown parts, never negative. */
export function countdown(from: Date, to: Date): { hours: number; minutes: number; seconds: number } {
  const total = Math.max(0, Math.floor((to.getTime() - from.getTime()) / 1000));
  return {
    hours: Math.floor(total / 3600),
    minutes: Math.floor((total % 3600) / 60),
    seconds: total % 60,
  };
}
