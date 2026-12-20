import { KAABA, distanceKm, qiblaBearing } from '@noor/lifestyle';

type Coordinates = Parameters<typeof qiblaBearing>[0];

const RAD = Math.PI / 180;
const EARTH_RADIUS_KM = 6371.0088;
export const ALIGNMENT_DEGREES = 5;

export const wrapDegrees = (angle: number) => ((angle % 360) + 360) % 360;
export const turnDegrees = (from: number, to: number) => wrapDegrees(to - from + 180) - 180;

export function navigationHeading({ trueHeading, accuracy }: { trueHeading: number; accuracy: number }) {
  if (!Number.isFinite(trueHeading) || trueHeading < 0 || trueHeading > 360) return null;
  if (!Number.isFinite(accuracy) || accuracy < 3) return null;
  return wrapDegrees(trueHeading);
}

export function qiblaDestination(origin: Coordinates) {
  if (
    !Number.isFinite(origin.latitude) || Math.abs(origin.latitude) > 90 ||
    !Number.isFinite(origin.longitude) || Math.abs(origin.longitude) > 180
  ) return null;
  const km = distanceKm(origin, KAABA);
  const antipode = {
    latitude: -KAABA.latitude,
    longitude: KAABA.longitude - 180,
  };
  const fromAntipode = distanceKm(origin, antipode);
  const bearing = km > 0.001 && fromAntipode > 0.001 && Math.abs(origin.latitude) < 90
    ? qiblaBearing(origin)
    : null;
  return { km, bearing, fromAntipode };
}

/** The worst-case shift in initial bearing for a position inside the horizontal accuracy circle. */
export function positionSupportsGuidance(km: number, fromAntipode: number, accuracyMeters: number | null) {
  if (accuracyMeters == null || !Number.isFinite(accuracyMeters) || accuracyMeters < 0) return false;
  const angularError = accuracyMeters / (1000 * EARTH_RADIUS_KM);
  if (angularError >= Math.PI / 2) return false;
  const crossTrack = Math.sin(Math.min(km, fromAntipode) / EARTH_RADIUS_KM);
  return Math.sin(angularError) <= crossTrack * Math.sin(ALIGNMENT_DEGREES * RAD);
}

/** Sample the same great circle as the bearing and unwrap its longitudes for the route map. */
export function qiblaRoute(origin: Coordinates, km: number, bearing: number | null) {
  if (bearing == null) return [origin, { ...KAABA, longitude: origin.longitude + turnDegrees(origin.longitude, KAABA.longitude) }];
  const latitude = origin.latitude * RAD;
  const azimuth = bearing * RAD;
  let previous = origin.longitude;
  const count = 48;
  return Array.from({ length: count + 1 }, (_, i): Coordinates => {
    if (i === 0) return origin;
    const arc = i / count * km / EARTH_RADIUS_KM;
    const end = Math.asin(Math.max(-1, Math.min(1,
      Math.sin(latitude) * Math.cos(arc) + Math.cos(latitude) * Math.sin(arc) * Math.cos(azimuth),
    )));
    const longitude = i === count ? KAABA.longitude : origin.longitude + Math.atan2(
      Math.sin(azimuth) * Math.sin(arc) * Math.cos(latitude),
      Math.cos(arc) - Math.sin(latitude) * Math.sin(end),
    ) / RAD;
    previous += turnDegrees(previous, longitude);
    return { latitude: i === count ? KAABA.latitude : end / RAD, longitude: previous };
  });
}
