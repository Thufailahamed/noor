import { CITIES } from '@noor/lifestyle';
import { basis, dot, fit, normal, type Geo } from './geo';
import type { GlobeCamera } from './contract';
import type { RegionBucket } from '../types';
export type Place = Geo & { name: string; country?: string; cc?: string; tz?: string; local?: boolean; approximate?: number; region?: RegionBucket };
const priority = [
  'Makkah',
  'Madinah',
  'Jakarta',
  'Kuala Lumpur',
  'Colombo',
  'Dhaka',
  'Istanbul',
  'Cairo',
  'London',
  'New York',
  'Sydney',
  'Tokyo',
  'Lagos',
  'São Paulo',
  'Cape Town',
  'Delhi',
];
const rank = (s: string) => (priority.includes(s) ? priority.indexOf(s) : priority.length);
export const atlas: Place[] = CITIES.map(({ name, country, cc, lat, lng, tz }) => ({
  name,
  country,
  cc,
  latitude: lat,
  longitude: lng,
  tz,
})).sort((a, b) => rank(a.name) - rank(b.name));
export const cityIndex = new Map(atlas.map((c) => [c.name, c]));
export const centers: Record<RegionBucket, [number, number]> = {
  'north-america': [42, -100],
  'latin-america': [-12, -60],
  'western-europe': [48, 7],
  'eastern-europe': [51, 32],
  'north-africa': [27, 13],
  'west-africa': [9, 0],
  'east-africa': [3, 37],
  'southern-africa': [-23, 25],
  'middle-east': [27, 45],
  'central-asia': [42, 66],
  'south-asia': [23, 78],
  'southeast-asia': [5, 107],
  'east-asia': [37, 117],
  oceania: [-25, 140],
};
export function center(region: RegionBucket) {
  const [latitude, longitude] = centers[region];
  return { latitude, longitude };
}
export function labels(places: Place[], c: GlobeCamera, size: number) {
  if (c.zoom <= 1.15) places = places.filter((p) => p.local);
  const result: { x: number; y: number; opacity: number; place: Place; text: string }[] = [];
  // Runs on every frame the Earth moves, so the camera's axes are worked out once rather than once per city.
  const [r, u, f] = basis(c),
    k = fit * c.zoom;
  for (const place of places) {
    const p = normal(place),
      z = dot(f, p),
      x = ((1 + k * dot(r, p)) * size) / 2,
      y = ((1 - k * dot(u, p)) * size) / 2,
      visible = z > 0 && x >= 0 && y >= 0 && x <= size && y <= size;
    if (
      !visible ||
      z < 0.18 ||
      x < 50 ||
      x > size - 50 ||
      y < 16 ||
      y > size - 22 ||
      result.some((l) => Math.abs(x - l.x) < 104 && Math.abs(y - l.y) < 36)
    )
      continue;
    const text = (c.zoom < 2.1 && !place.local ? place.country : null) || place.name;
    if (!result.some((l) => l.text === text))
      result.push({ x, y, place, text, opacity: Math.min(1, (z - 0.18) * 5, place.local ? 1 : Math.max(0, (c.zoom - 1.15) * 3)) });
    if (result.length === 6) break;
  }
  return result.filter((x) => x.opacity > 0);
}
