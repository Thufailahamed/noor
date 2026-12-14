/**
 * Following the device's location: when a new fix counts as a move, and which day the Hijri date belongs to.
 */
import { addDays } from './days';
import { distanceKm, type Coords } from './prayer';

type LatLng = Coords;

/**
 * Prayer times shift by about a minute for every 15 to 20 km east or west, so a move of a few kilometres
 * is enough to matter. Smaller changes are GPS noise and must not rename the place or reschedule alerts.
 */
export const MOVE_THRESHOLD_KM = 3;

export function hasMoved(from: (LatLng & { tz?: string }) | null, to: LatLng & { tz?: string }, thresholdKm = MOVE_THRESHOLD_KM): boolean {
  if (!from) return true;
  if (from.tz && to.tz && from.tz !== to.tz) return true;
  return distanceKm(from, to) >= thresholdKm;
}

/** The Islamic day begins at sunset: after Maghrib the Hijri date is that of the next civil day. */
export function hijriDayAt(day: string, now: Date, maghrib: Date | null | undefined): string {
  return maghrib && now.getTime() >= maghrib.getTime() ? addDays(day, 1) : day;
}
