/**
 * Prayer times and qibla. The astronomy is done by adhan-js (MIT, https://github.com/batoulapps/adhan-js),
 * which is widely used and tested against published timetables. This module only maps settings onto it.
 */
import {
  CalculationMethod,
  CalculationParameters as AdhanParameters,
  Coordinates,
  HighLatitudeRule,
  Madhab,
  PolarCircleResolution,
  PrayerTimes,
  Qibla,
  SunnahTimes,
  type CalculationParameters,
} from 'adhan';
import { addDays, dayInZone, dayOf, daysBetween, parseDay, zonedInstant } from './days';
import { clampCustom, regionalParameters, type CustomMethod, type RegionalMethodId } from './intel/methods';
import { asrAltitude, dailyExtremes, hourAngle, HORIZON, solarTransit, sunPosition } from './intel/solar';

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
  'Malaysia',
  'Indonesia',
  'France',
  'Russia',
  'Gulf',
  'Custom',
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
  Malaysia: { name: 'JAKIM, Malaysia', detail: 'Fajr 20°, Isha 18°' },
  Indonesia: { name: 'KEMENAG, Indonesia', detail: 'Fajr 20°, Isha 18°' },
  France: { name: 'France (UOIF)', detail: 'Fajr 12°, Isha 12°' },
  Russia: { name: 'Spiritual Administration of Muslims of Russia', detail: 'Fajr 16°, Isha 15°' },
  Gulf: { name: 'Gulf region', detail: 'Fajr 19.5°, Isha 90 min' },
  Custom: { name: 'Custom', detail: 'Your own angles' },
};

const REGIONAL: readonly string[] = ['Malaysia', 'Indonesia', 'France', 'Russia', 'Gulf'];
const isRegional = (m: MethodId): m is RegionalMethodId => REGIONAL.includes(m);

/** How one time of the day was found, so the screens can say when it is not a plain astronomical event. */
export type TimeBasis =
  /** The Sun reaches the angle (or the horizon) that day. */
  | 'astronomical'
  /** A fixed number of minutes after Maghrib. */
  | 'interval'
  /** The twilight angle is not reached or comes too late; the high-latitude rule set the time. */
  | 'high-latitude'
  /** The Moonsighting Committee's seasonal curve. */
  | 'seasonal'
  /** The Sun does not rise or set that day; the times of the nearest day that has them are used. */
  | 'nearest-day'
  /** A timetable entered by hand for this place. */
  | 'manual';

/** A locally approved timetable, as "HH:MM" in the place's zone, used instead of calculation. */
export interface ManualSchedule {
  enabled: boolean;
  times: Partial<Record<'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha', string>>;
}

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
  /** Angles for the Custom method. */
  custom?: CustomMethod;
  /** A timetable entered by hand. Needs the place's zone. */
  manual?: ManualSchedule;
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

/** The method's own adhan-js parameters, before the Asr convention, high-latitude rule and offsets. */
export function methodParameters(settings: PrayerSettings): CalculationParameters {
  const m = settings.method;
  if (m === 'Custom') {
    const c = clampCustom(settings.custom);
    return new AdhanParameters('Other', c.fajrAngle, c.ishaAngle, c.ishaInterval, c.maghribAngle);
  }
  if (isRegional(m)) return regionalParameters(m);
  const make = CalculationMethod[m as keyof typeof CalculationMethod] as (() => CalculationParameters) | undefined;
  return make ? make() : CalculationMethod.MuslimWorldLeague();
}

/** adhan-js parameters for a place and settings: the method, Asr convention, high-latitude rule and offsets. */
export function parameters(coords: Coordinates, settings: PrayerSettings, ramadan: boolean): CalculationParameters {
  const params = methodParameters(settings);
  params.madhab = settings.madhab === 'hanafi' ? Madhab.Hanafi : Madhab.Shafi;
  params.highLatitudeRule =
    settings.highLatitude === 'middle'
      ? HighLatitudeRule.MiddleOfTheNight
      : settings.highLatitude === 'seventh'
        ? HighLatitudeRule.SeventhOfTheNight
        : settings.highLatitude === 'angle'
          ? HighLatitudeRule.TwilightAngle
          : HighLatitudeRule.recommended(coords);
  // Above the polar circles the Sun may not set or rise: prayerTimes borrows the nearest day itself.
  params.polarCircleResolution = PolarCircleResolution.Unresolved;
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
  /** Astronomical sunset. Maghrib is usually this, but some methods add minutes or use an angle. */
  sunset?: Date;
  /** How each time was found. */
  basis?: Record<PrayerName, TimeBasis>;
  /** Set when the Sun stays up (day) or down (night) all day at this place. */
  polar?: 'day' | 'night' | null;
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
  let shift = 0;
  if (computed !== day) shift = -daysBetween(day, computed);
  if (shift) times = compute(addDays(day, shift));
  const solarDate = addDays(day, shift);
  let result: DayTimes;
  const own = isPolar(coords, times) ? null : sane(coords, times, params);
  if (!own) {
    const borrowed = nearestDay(coords, solarDate, compute, params);
    if (!borrowed) return null;
    result = { ...borrowed.times, day, polar: borrowed.polar };
  } else {
    const sunnah = new SunnahTimes(times);
    result = {
      day,
      ...own,
      middleOfNight: sunnah.middleOfTheNight,
      lastThird: sunnah.lastThirdOfTheNight,
      ...describeBasis(coords, times, params),
    };
  }
  for (const name of PRAYER_NAMES) if (!(result[name] instanceof Date) || Number.isNaN(result[name].getTime())) return null;
  // Never hand out a day whose times are out of order: the screens explain a missing day instead.
  for (let i = 1; i < PRAYER_NAMES.length; i++) if (result[PRAYER_NAMES[i]!].getTime() <= result[PRAYER_NAMES[i - 1]!].getTime()) return null;
  return applyManual(result, coords, settings);
}

const validDate = (d: Date) => d instanceof Date && !Number.isNaN(d.getTime());

type Six = Pick<DayTimes, 'fajr' | 'sunrise' | 'dhuhr' | 'asr' | 'maghrib' | 'isha'> & { sunset: Date };

/**
 * adhan-js's times, with Asr checked against the shadow rule worked out by the solar module. Where they
 * differ by more than three minutes (adhan-js's formula fails when the noon Sun stands under a few degrees,
 * near the polar circles) the solar module's Asr is used.
 * Null when the day still is not in order.
 */
function sane(coords: Coords, t: PrayerTimes, params: CalculationParameters): Six | null {
  let asr = t.asr;
  const transit = solarTransit(coords.longitude, t.dhuhr.getTime());
  const { declination } = sunPosition(transit);
  const angle = hourAngle(coords.latitude, declination, asrAltitude(coords.latitude, declination, params.madhab === Madhab.Hanafi ? 2 : 1));
  if (angle === angle) {
    const minutes = angle * 4 + (params.adjustments.asr || 0) + (params.methodAdjustments.asr || 0);
    const ours = Math.round((transit + minutes * 60_000) / 60_000) * 60_000;
    // The two agree within a minute in ordinary places; a larger gap means adhan-js's Asr formula broke down.
    if (!validDate(asr) || Math.abs(asr.getTime() - ours) > 3 * 60_000) asr = new Date(ours);
  } else if (!validDate(asr) || asr.getTime() <= t.dhuhr.getTime() || asr.getTime() >= t.maghrib.getTime()) return null;
  const six: Six = { fajr: t.fajr, sunrise: t.sunrise, dhuhr: t.dhuhr, asr, maghrib: t.maghrib, isha: t.isha, sunset: t.sunset };
  const order = [six.fajr, six.sunrise, six.dhuhr, six.asr, six.maghrib, six.isha];
  if (order.some((x, i) => !validDate(x) || (i > 0 && x.getTime() <= order[i - 1]!.getTime()))) return null;
  return six;
}

/** The Sun does not rise or set on this day here (or adhan-js could not place sunrise or sunset). */
function isPolar(coords: Coords, times: PrayerTimes): boolean {
  if (!validDate(times.sunrise) || !validDate(times.sunset) || !validDate(times.fajr) || !validDate(times.isha)) return true;
  const { declination } = sunPosition(solarTransit(coords.longitude, times.dhuhr.getTime()));
  const { highest, lowest } = dailyExtremes(coords.latitude, declination);
  return highest < HORIZON || lowest > HORIZON;
}

/**
 * Nearest-day resolution (aqrab al-ayyam): the times of the closest day on which the Sun both rises and sets,
 * moved onto this day by the difference between the two solar noons, so every time keeps its place relative
 * to noon. Dhuhr stays this day's own transit. Every time but Dhuhr is marked 'nearest-day'.
 */
function nearestDay(
  coords: Coords,
  day: string,
  compute: (day: string) => PrayerTimes,
  params: CalculationParameters,
): { times: Omit<DayTimes, 'day'>; polar: 'day' | 'night' | null } | null {
  const first = compute(day);
  const transitToday = solarTransit(coords.longitude, first.dhuhr.getTime());
  const { declination } = sunPosition(transitToday);
  const { highest, lowest } = dailyExtremes(coords.latitude, declination);
  const polar = lowest > HORIZON ? 'day' : highest < HORIZON ? 'night' : null;
  for (let k = 1; k <= 183; k++) {
    for (const d of [addDays(day, -k), addDays(day, k)]) {
      const raw = compute(d);
      const next = compute(addDays(d, 1));
      if (isPolar(coords, raw) || isPolar(coords, next)) continue;
      const t = sane(coords, raw, params);
      if (!t) continue;
      const delta = transitToday - solarTransit(coords.longitude, t.dhuhr.getTime());
      const move = (x: Date) => new Date(x.getTime() + delta);
      const maghrib = move(t.maghrib);
      const nextFajr = new Date(next.fajr.getTime() + delta);
      const night = nextFajr.getTime() - maghrib.getTime();
      const basis: Record<PrayerName, TimeBasis> = {
        fajr: 'nearest-day',
        sunrise: 'nearest-day',
        dhuhr: 'astronomical',
        asr: 'nearest-day',
        maghrib: 'nearest-day',
        isha: 'nearest-day',
      };
      return {
        polar,
        times: {
          fajr: move(t.fajr),
          sunrise: move(t.sunrise),
          dhuhr: new Date(first.dhuhr.getTime()),
          asr: move(t.asr),
          maghrib,
          isha: move(t.isha),
          sunset: move(t.sunset),
          middleOfNight: new Date(Math.round(maghrib.getTime() + night / 2)),
          lastThird: new Date(Math.round(maghrib.getTime() + (2 * night) / 3)),
          basis,
        },
      };
    }
  }
  return null;
}

/**
 * Says how each time was reached: by the Sun itself, an interval, a high-latitude rule, a seasonal curve or a
 * neighbouring day. Uses the separate NOAA solar module, so the check does not lean on adhan-js.
 */
function describeBasis(coords: Coords, times: PrayerTimes, params: CalculationParameters): Pick<DayTimes, 'basis' | 'polar'> {
  const transit = solarTransit(coords.longitude, times.dhuhr.getTime());
  const { declination } = sunPosition(transit);
  const { highest, lowest } = dailyExtremes(coords.latitude, declination);
  const polar = highest < HORIZON ? 'night' : lowest > HORIZON ? 'day' : null;
  const reaches = (angle: number) => lowest <= -angle;
  const seasonal = params.method === 'MoonsightingCommittee';
  const sun: TimeBasis = polar ? 'nearest-day' : 'astronomical';
  const twilight = (angle: number): TimeBasis => {
    if (polar) return 'nearest-day';
    if (seasonal) return 'seasonal';
    if (!reaches(angle)) return 'high-latitude';
    return 'astronomical';
  };
  let fajr = twilight(params.fajrAngle);
  let isha: TimeBasis = params.ishaInterval > 0 ? (polar ? 'nearest-day' : 'interval') : twilight(params.ishaAngle);
  // The angle is reached, but the rule's limit can still be earlier for Isha or later for Fajr: compare.
  if (fajr === 'astronomical' || isha === 'astronomical') {
    const sunrise = times.sunrise.getTime() - (params.adjustments.sunrise + params.methodAdjustments.sunrise) * 60_000;
    const sunset = times.sunset.getTime();
    const night = 86_400_000 - (sunset - sunrise);
    const portions = params.nightPortions();
    const limitFajr = sunrise - portions.fajr * night;
    const limitIsha = sunset + portions.isha * night;
    const rawFajr = times.fajr.getTime() - (params.adjustments.fajr + params.methodAdjustments.fajr) * 60_000;
    const rawIsha = times.isha.getTime() - (params.adjustments.isha + params.methodAdjustments.isha) * 60_000;
    // adhan-js takes the rule's limit whenever the angle time falls outside it, so landing on it means the rule decided.
    if (fajr === 'astronomical' && Math.abs(rawFajr - limitFajr) < 61_000) fajr = 'high-latitude';
    if (isha === 'astronomical' && Math.abs(rawIsha - limitIsha) < 61_000) isha = 'high-latitude';
  }
  return { polar, basis: { fajr, sunrise: sun, dhuhr: sun === 'nearest-day' ? 'nearest-day' : 'astronomical', asr: sun, maghrib: sun, isha } };
}

/** Replaces calculated times with a hand-entered timetable, where one is set and the zone is known. */
function applyManual(times: DayTimes, coords: Coords, settings: PrayerSettings): DayTimes {
  const manual = settings.manual;
  if (!manual?.enabled || !coords.tz) return times;
  const out: DayTimes = { ...times, basis: { ...(times.basis ?? ({} as Record<PrayerName, TimeBasis>)) } };
  let changed = false;
  for (const name of PRAYER_NAMES) {
    const hhmm = manual.times[name];
    const at = hhmm ? zonedInstant(times.day, hhmm, coords.tz) : null;
    if (!at) continue;
    out[name] = at;
    out.basis![name] = 'manual';
    changed = true;
  }
  if (!changed) return times;
  // Keep the day in order: a manual time that would break the order is not applied.
  for (let i = 1; i < PRAYER_NAMES.length; i++) {
    if (out[PRAYER_NAMES[i]!].getTime() <= out[PRAYER_NAMES[i - 1]!].getTime()) return times;
  }
  return out;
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
    BN: 'Singapore',
    TR: 'Turkey',
    IR: 'Tehran',
    MY: 'Malaysia',
    ID: 'Indonesia',
    RU: 'Russia',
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
