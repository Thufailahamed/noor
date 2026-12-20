/**
 * Qibla direction. Great-circle bearing from the user's coordinates to the Kaaba using adhan-js.
 * Device compass readings are an aid only: magnetic interference and calibration affect accuracy.
 */
import { KAABA, distanceKm, qiblaBearing, type Coords } from '@noor/lifestyle';

export { KAABA, distanceKm, qiblaBearing };

export interface QiblaResult {
  bearing: number;
  /** Degrees clockwise from true north, 0–360, rounded to one decimal. */
  bearingRounded: number;
  /** Great-circle distance to the Kaaba in kilometres. */
  distanceKm: number;
  /** Bearing back from the Kaaba to the user (for map-based fallback). */
  reverseBearing: number;
  guidance: string;
  limitations: string;
  source: 'adhan-js (MIT) great-circle calculation';
}

export function qiblaFor(coords: Coords): QiblaResult {
  const bearing = ((qiblaBearing(coords) % 360) + 360) % 360;
  return {
    bearing,
    bearingRounded: Math.round(bearing * 10) / 10,
    distanceKm: Math.round(distanceKm(coords, KAABA) * 10) / 10,
    reverseBearing: Math.round((((bearing + 180) % 360) * 10)) / 10,
    guidance: 'Hold the device flat and rotate until the qibla marker points to the top of the circle. Use the numeric bearing with a compass if the sensor behaves unexpectedly.',
    limitations: 'A phone’s magnetometer can be affected by magnetic cases, metal, electronics and nearby interference. Calibrate by moving the device in a figure-of-eight and verify with a trusted local qibla direction when precision matters.',
    source: 'adhan-js (MIT) great-circle calculation',
  };
}

export type CompassAlignment = 'aligned' | 'close' | 'turn_right' | 'turn_left';

/** Smallest signed difference in degrees from current heading to the qibla bearing. */
export function bearingDelta(heading: number, qibla: number): number {
  return ((((qibla - heading) % 360) + 540) % 360) - 180;
}

export function alignmentStatus(heading: number, qibla: number, tolerance = 5): CompassAlignment {
  const delta = bearingDelta(heading, qibla);
  const abs = Math.abs(delta);
  if (abs <= tolerance) return 'aligned';
  if (abs <= 15) return 'close';
  return delta > 0 ? 'turn_right' : 'turn_left';
}

/** Approximate compass calibration prompts (no sensor access on the server). */
export const CALIBRATION_STEPS = [
  'Hold the phone away from metal objects, magnets and magnetic cases.',
  'Move the phone in a figure-of-eight pattern a few times.',
  'Rest the phone flat and rotate slowly until the reading settles.',
  'If the heading still drifts, use the numeric bearing with a separate compass.',
];
