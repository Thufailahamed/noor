/**
 * The offline world city list for prayer exploration: the app's own curated cities first, then about 2,200
 * places from city-timezones (MIT) with their IANA zones. No network is needed to search or compute.
 * Cities with the same name are kept apart by id, province and country.
 */
import { CITIES } from './cities';
import { WORLD_CITY_ROWS, WORLD_ZONES } from './world-cities-data';

export interface WorldCity {
  /** Stable id, unique across the list, such as "hyderabad-in" or "london-ca". */
  id: string;
  name: string;
  province: string;
  country: string;
  /** ISO 3166-1 alpha-2. */
  cc: string;
  lat: number;
  lng: number;
  tz: string;
  population: number;
  /** From the app's curated list. */
  curated: boolean;
}

const slug = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const RAD = Math.PI / 180;
const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const h =
    Math.sin(((b.lat - a.lat) * RAD) / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(((b.lng - a.lng) * RAD) / 2) ** 2;
  return 2 * 6371.0088 * Math.asin(Math.min(1, Math.sqrt(h)));
};

let built: WorldCity[] | null = null;

/** All places. Built on first use (a few milliseconds), then kept. */
export function worldCities(): WorldCity[] {
  if (built) return built;
  const ids = new Set<string>();
  const out: WorldCity[] = CITIES.map((c) => {
    let id = `${slug(c.name)}-${c.cc.toLowerCase()}`;
    while (ids.has(id)) id += '-2';
    ids.add(id);
    return { id, name: c.name, province: '', country: c.country, cc: c.cc, lat: c.lat, lng: c.lng, tz: c.tz, population: 0, curated: true };
  });
  const curated = out.slice();
  for (const line of WORLD_CITY_ROWS.split('\n')) {
    const [id, name, province, country, cc, lat, lng, population, zone] = line.split('|');
    const place = { lat: Number(lat), lng: Number(lng) };
    // The curated list already has this place, under the name the app uses (Makkah, not Mecca).
    if (curated.some((c) => c.cc === cc && km(c, place) < 30)) continue;
    if (!id || ids.has(id)) continue;
    ids.add(id);
    out.push({
      id,
      name: name!,
      province: province ?? '',
      country: country ?? '',
      cc: cc!,
      ...place,
      tz: WORLD_ZONES[Number(zone)]!,
      population: Number(population) || 0,
      curated: false,
    });
  }
  built = out;
  return out;
}

const fold = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Search by city, province or country. Name matches come before country matches; larger places first. */
export function searchWorldCities(query: string, limit = 40): WorldCity[] {
  const q = fold(query.trim());
  const all = worldCities();
  if (!q) return all.slice(0, limit);
  const scored: { c: WorldCity; s: number }[] = [];
  for (const c of all) {
    const name = fold(c.name);
    const s = name === q ? 0 : name.startsWith(q) ? 1 : name.includes(q) ? 2 : fold(c.country).startsWith(q) || c.cc.toLowerCase() === q ? 3 : fold(c.province).includes(q) ? 4 : -1;
    if (s >= 0) scored.push({ c, s });
  }
  return scored
    .sort((a, b) => a.s - b.s || Number(b.c.curated) - Number(a.c.curated) || b.c.population - a.c.population)
    .slice(0, limit)
    .map((x) => x.c);
}

let index: Map<string, WorldCity> | null = null;
export function worldCityById(id: string): WorldCity | undefined {
  index ??= new Map(worldCities().map((c) => [c.id, c]));
  return index.get(id);
}

/** The nearest listed place within `maxKm`, for naming a point picked on the globe and borrowing its zone. */
export function nearestWorldCity(lat: number, lng: number, maxKm = 400): { city: WorldCity; km: number } | null {
  let best: WorldCity | null = null;
  let bestKm = Infinity;
  for (const c of worldCities()) {
    if (Math.abs(c.lat - lat) > maxKm / 100) continue;
    const d = km(c, { lat, lng });
    if (d < bestKm) {
      bestKm = d;
      best = c;
    }
  }
  return best && bestKm <= maxKm ? { city: best, km: bestKm } : null;
}

/** "Hyderabad, Telangana, India" when the name alone is ambiguous, otherwise "Hyderabad, India". */
export function cityLabel(c: WorldCity): string {
  const twins = worldCities().filter((o) => o.name === c.name && o.id !== c.id);
  const parts = [c.name, twins.some((t) => t.cc === c.cc) && c.province ? c.province : null, c.country];
  return parts.filter(Boolean).join(', ');
}
