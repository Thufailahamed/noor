/**
 * Prayer facts for any point on the Earth: the zone its clocks keep, its times for the day, the prayer whose
 * time has begun, the next one and where the night stands. Used by the globe's region sheet and the city
 * explorer. Pure: it takes the instant and the settings, so explored time can be passed in without ever
 * touching the real clock used by reminders.
 */
import {
  addDays,
  dayInZone,
  nearestWorldCity,
  nightAt,
  prayerTimes,
  prayerWindow,
  type DayTimes,
  type NightNow,
  type PrayerMoment,
  type PrayerName,
  type PrayerSettings,
  type WorldCity,
} from '@noor/lifestyle';

export interface PlaceZone {
  tz: string;
  /** How the zone was found: the place's own, the nearest listed city, or the sun (one hour per 15°). */
  source: 'place' | 'city' | 'solar';
  city?: WorldCity;
  km?: number;
}

export interface PlaceReport {
  latitude: number;
  longitude: number;
  zone: PlaceZone;
  /** The place's calendar day at the instant. */
  day: string;
  times: DayTimes | null;
  current: PrayerMoment | null;
  next: PrayerMoment | null;
  night: NightNow | null;
  /** Why a time is not simply astronomical here, if it is not. */
  note: 'polar-day' | 'polar-night' | 'nearest-day' | 'high-latitude' | 'unavailable' | null;
}

/** An IANA fixed-offset zone by longitude. Etc/GMT signs are inverted: Etc/GMT-5 is UTC+5. */
export function solarZone(longitude: number): string {
  const hours = Math.max(-12, Math.min(14, Math.round(longitude / 15)));
  return hours === 0 ? 'Etc/GMT' : `Etc/GMT${hours > 0 ? '-' : '+'}${Math.abs(hours)}`;
}

/** The zone used for a point: its own when known, the nearest listed city within 400 km, else by the sun. */
export function zoneFor(latitude: number, longitude: number, tz?: string): PlaceZone {
  if (tz) return { tz, source: 'place' };
  const near = nearestWorldCity(latitude, longitude, 400);
  if (near) return { tz: near.city.tz, source: 'city', city: near.city, km: near.km };
  return { tz: solarZone(longitude), source: 'solar' };
}

const NOT_ASTRONOMICAL = new Set(['high-latitude', 'seasonal', 'nearest-day', 'interval']);

export function placeReport(
  point: { latitude: number; longitude: number; tz?: string },
  utc: number,
  settings: PrayerSettings,
  options: { isRamadan?: (day: string) => boolean; zone?: PlaceZone } = {},
): PlaceReport {
  const zone = options.zone ?? zoneFor(point.latitude, point.longitude, point.tz);
  const coords = { latitude: point.latitude, longitude: point.longitude, tz: zone.tz };
  const now = new Date(utc);
  const dayFor = (instant: Date) => dayInZone(instant, zone.tz);
  const isRamadan = options.isRamadan ?? (() => false);
  const day = dayFor(now);
  // A manual timetable belongs to the person's own place, never to a point elsewhere on the globe.
  const own = { ...settings, manual: undefined };
  const times = prayerTimes(coords, day, own, { ramadan: isRamadan(day) });
  const window = times ? prayerWindow(coords, now, own, dayFor, isRamadan) : null;
  const night = times ? nightAt(coords, now, own, dayFor, 'maghrib-fajr', isRamadan) : null;
  let note: PlaceReport['note'] = null;
  if (!times) note = 'unavailable';
  else if (times.polar === 'day') note = 'polar-day';
  else if (times.polar === 'night') note = 'polar-night';
  else if (times.basis && Object.values(times.basis).includes('nearest-day')) note = 'nearest-day';
  else if (times.basis && Object.values(times.basis).some((b) => NOT_ASTRONOMICAL.has(b))) note = 'high-latitude';
  return {
    latitude: point.latitude,
    longitude: point.longitude,
    zone,
    day,
    times,
    current: window?.current ?? null,
    next: window?.next ?? null,
    night,
    note,
  };
}

/** The times that are not simply astronomical, for a "how was this found" line. */
export function adjustedNames(times: DayTimes | null): PrayerName[] {
  if (!times?.basis) return [];
  return (Object.entries(times.basis) as [PrayerName, string][]).filter(([, b]) => b !== 'astronomical' && b !== 'manual').map(([n]) => n);
}

/** Tomorrow's day string at the zone, for screens that list both. */
export const nextDay = (report: PlaceReport) => addDays(report.day, 1);
