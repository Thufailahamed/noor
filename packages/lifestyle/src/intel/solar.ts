/**
 * Solar position for prayer intelligence. This is the NOAA solar calculator (after Meeus, "Astronomical
 * Algorithms", 2nd ed.), written separately from adhan-js so that each can check the other.
 *
 * Accuracy: declination within about 0.01°, equation of time within about 0.1 minute for years 1900 to 2100.
 * Altitudes are geometric (no refraction); the standard horizon of -0.833° folds in refraction and the Sun's
 * radius, as adhan-js and most published timetables do.
 */

export const RAD = Math.PI / 180;
/** Geometric altitude of the Sun's centre at apparent sunrise and sunset (34′ refraction plus 16′ semidiameter). */
export const HORIZON = -50 / 60;
const DAY_MS = 86_400_000;

export interface SunPosition {
  /** Degrees north of the celestial equator. */
  declination: number;
  /** Apparent minus mean solar time, in minutes. */
  equationOfTime: number;
}

/** Julian centuries since J2000.0 for a UTC instant in milliseconds. */
export const julianCentury = (utc: number) => (utc / DAY_MS + 2440587.5 - 2451545) / 36525;

export function sunPosition(utc: number): SunPosition {
  const t = julianCentury(utc);
  const l0 = (((280.46646 + t * (36000.76983 + 0.0003032 * t)) % 360) + 360) % 360;
  const m = 357.52911 + t * (35999.05029 - 0.0001537 * t);
  const e = 0.016708634 - t * (0.000042037 + 0.0000001267 * t);
  const mr = m * RAD;
  const center =
    Math.sin(mr) * (1.914602 - t * (0.004817 + 0.000014 * t)) + Math.sin(2 * mr) * (0.019993 - 0.000101 * t) + Math.sin(3 * mr) * 0.000289;
  const omega = 125.04 - 1934.136 * t;
  const apparent = l0 + center - 0.00569 - 0.00478 * Math.sin(omega * RAD);
  const obliquity = 23 + (26 + (21.448 - t * (46.815 + t * (0.00059 - t * 0.001813))) / 60) / 60 + 0.00256 * Math.cos(omega * RAD);
  const declination = Math.asin(Math.sin(obliquity * RAD) * Math.sin(apparent * RAD)) / RAD;
  const y = Math.tan((obliquity * RAD) / 2) ** 2;
  const l = l0 * RAD;
  const eot =
    y * Math.sin(2 * l) -
    2 * e * Math.sin(mr) +
    4 * e * y * Math.sin(mr) * Math.cos(2 * l) -
    0.5 * y * y * Math.sin(4 * l) -
    1.25 * e * e * Math.sin(2 * mr);
  return { declination, equationOfTime: (4 * eot) / RAD };
}

/** Geometric altitude of the Sun, in degrees, at a place and instant. */
export function solarAltitude(latitude: number, longitude: number, utc: number): number {
  const { declination, equationOfTime } = sunPosition(utc);
  const minutes = (((utc % DAY_MS) + DAY_MS) % DAY_MS) / 60_000;
  const hourAngle = (minutes + equationOfTime + 4 * longitude) / 4 - 180;
  const phi = latitude * RAD;
  const d = declination * RAD;
  const s = Math.sin(phi) * Math.sin(d) + Math.cos(phi) * Math.cos(d) * Math.cos(hourAngle * RAD);
  return Math.asin(Math.max(-1, Math.min(1, s))) / RAD;
}

/**
 * Hour angle, in degrees from the meridian, at which the Sun stands at `altitude`. NaN when it never reaches
 * that altitude that day (polar day, polar night, or twilight that never deepens enough).
 */
export function hourAngle(latitude: number, declination: number, altitude: number): number {
  const phi = latitude * RAD;
  const d = declination * RAD;
  const c = (Math.sin(altitude * RAD) - Math.sin(phi) * Math.sin(d)) / (Math.cos(phi) * Math.cos(d));
  if (!(c >= -1 && c <= 1)) return Number.NaN;
  return Math.acos(c) / RAD;
}

/** Highest and lowest altitude of the Sun over a day, from the declination alone. */
export function dailyExtremes(latitude: number, declination: number): { highest: number; lowest: number } {
  return { highest: 90 - Math.abs(latitude - declination), lowest: Math.abs(latitude + declination) - 90 };
}

/**
 * Altitude of the Sun when an object's shadow is its noon shadow plus `factor` times its length.
 * factor 1 is the standard (Shafi'i, Maliki, Hanbali) Asr; factor 2 is the Hanafi Asr.
 */
export function asrAltitude(latitude: number, declination: number, factor: 1 | 2): number {
  return Math.atan(1 / (factor + Math.tan(Math.abs(latitude - declination) * RAD))) / RAD;
}

/** Solar noon (upper transit) in UTC milliseconds nearest to `near` at a longitude. Two passes refine the equation of time. */
export function solarTransit(longitude: number, near: number): number {
  let transit = near;
  for (let i = 0; i < 3; i++) {
    const { equationOfTime } = sunPosition(transit);
    const midnight = Math.floor(transit / DAY_MS) * DAY_MS;
    let at = midnight + (720 - 4 * longitude - equationOfTime) * 60_000;
    // Keep the transit nearest to `near`, whichever UTC day it falls on.
    while (at - near > DAY_MS / 2) at -= DAY_MS;
    while (near - at > DAY_MS / 2) at += DAY_MS;
    if (Math.abs(at - transit) < 1000) return at;
    transit = at;
  }
  return transit;
}

export const DAY = DAY_MS;
