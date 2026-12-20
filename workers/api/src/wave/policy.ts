/**
 * The privacy policy: the only way raw counts become public. Pure functions, so they are tested on their own.
 *
 * Rules, in order:
 * 1. A group below its threshold is left out. Nothing below a threshold is ever sent, not even as zero.
 * 2. A group first appears at threshold + hysteresis and leaves when it falls below the threshold, so a group
 *    hovering at the edge does not flicker in and out, which would reveal single joins and leaves.
 * 3. If what is shown would let someone subtract their way to a hidden group smaller than the threshold, the
 *    smallest shown part is hidden too, until the remainder is zero or large enough.
 * 4. Every number shown is rounded down to a step, so one person joining rarely changes it.
 * 5. Regions use fixed approved centroids, never positions of people.
 */
import {
  PRESENCE_CATEGORIES,
  REGION_BUCKETS,
  REGION_CENTROIDS,
  WAVE_IDS,
  type GlobalSummary,
  type PresenceCategory,
  type PresenceRegion,
  type PresenceWaveId,
  type RegionalSummary,
  type WaveSummary,
} from '@noor/validation';
import type { PresenceConfig } from './config';

/** Raw counts. Internal only: these never leave the server as they are. */
export interface Counts {
  /** Distinct participants with at least one active public session. */
  participants: number;
  sessions: number;
  foreground: number;
  screenFree: number;
  /** Distinct participants per wave. */
  waves: Partial<Record<PresenceWaveId, number>>;
  /** Distinct participants per region (region participation only). */
  regions: Partial<Record<PresenceRegion, number>>;
  /** Distinct participants per region and category, keyed "region|category". */
  cells: Record<string, number>;
}

export const emptyCounts = (): Counts => ({ participants: 0, sessions: 0, foreground: 0, screenFree: 0, waves: {}, regions: {}, cells: {} });

/** Sums counts from different shards. Exact, because every participant lives in exactly one shard. */
export function mergeCounts(list: readonly Counts[]): Counts {
  const out = emptyCounts();
  const add = (into: Record<string, number>, from: Record<string, number | undefined>) => {
    for (const [k, v] of Object.entries(from)) if (v) into[k] = (into[k] ?? 0) + v;
  };
  for (const c of list) {
    out.participants += c.participants;
    out.sessions += c.sessions;
    out.foreground += c.foreground;
    out.screenFree += c.screenFree;
    add(out.waves, c.waves);
    add(out.regions, c.regions);
    add(out.cells, c.cells);
  }
  return out;
}

export const isEmpty = (c: Counts) => c.participants === 0 && c.sessions === 0;

/** Rounds down: 5s below 100, 10s below 10,000, 100s below 100,000, then 1,000s. Never shows more than there is. */
export function roundCount(n: number): number {
  const step = n < 100 ? 5 : n < 10_000 ? 10 : n < 100_000 ? 100 : 1_000;
  return Math.floor(n / step) * step;
}

/** Glow of a beacon, 0 to 1, logarithmic and bounded so a dense region never drowns the Earth. */
export function intensityOf(n: number): number {
  if (n <= 0) return 0;
  return Math.round(Math.min(1, Math.max(0.15, Math.log10(n) / 5)) * 100) / 100;
}

/** Whether a group may be shown, with hysteresis on its previous state. */
function passes(n: number, min: number, hysteresis: number, wasShown: boolean): boolean {
  return wasShown ? n >= min : n >= min + hysteresis;
}

/**
 * Hides the smallest shown parts while the hidden remainder of `total` would be between 1 and `min - 1`.
 * Parts may overlap (one person on two devices in two waves), in which case the remainder can be negative and
 * reveals nothing on its own.
 */
export function protectRemainder<K extends string>(total: number, parts: Map<K, number>, min: number): Map<K, number> {
  const shown = new Map(parts);
  for (;;) {
    let sum = 0;
    for (const v of shown.values()) sum += v;
    const rest = total - sum;
    if (rest <= 0 || rest >= min || shown.size === 0) return shown;
    let smallest: K | null = null;
    for (const [k, v] of shown) if (smallest === null || v < shown.get(smallest)!) smallest = k;
    shown.delete(smallest!);
  }
}

export interface Published {
  global: GlobalSummary;
  waves: WaveSummary[];
  regions: RegionalSummary[];
  /** Keys shown this time, for hysteresis next time. */
  shown: Set<string>;
}

export function publish(counts: Counts, config: PresenceConfig, previouslyShown: ReadonlySet<string> = new Set()): Published {
  const t = config.thresholds;
  const shown = new Set<string>();
  const was = (key: string) => previouslyShown.has(key);

  // Worldwide numbers.
  const globalOk = passes(counts.participants, t.global, t.hysteresis, was('g'));
  if (globalOk) shown.add('g');
  const visible = (n: number) => (globalOk && n >= t.global ? roundCount(n) : null);
  // Foreground and screen free add up to sessions, so both are shown or neither.
  const phasesOk = counts.foreground >= t.global && counts.screenFree >= t.global;
  const global: GlobalSummary = {
    anyone: counts.participants > 0,
    participants: globalOk ? roundCount(counts.participants) : null,
    sessions: visible(counts.sessions),
    foreground: phasesOk ? visible(counts.foreground) : null,
    screenFree: phasesOk ? visible(counts.screenFree) : null,
  };

  // Waves, only beside a shown worldwide number.
  let waveParts = new Map<PresenceWaveId, number>();
  if (globalOk) {
    for (const id of WAVE_IDS) {
      const n = counts.waves[id] ?? 0;
      if (passes(n, t.wave, t.hysteresis, was(`w:${id}`))) waveParts.set(id, n);
    }
    waveParts = protectRemainder(counts.participants, waveParts, t.wave);
  }
  const waves: WaveSummary[] = [];
  for (const id of WAVE_IDS) {
    const n = waveParts.get(id);
    if (n === undefined) continue;
    shown.add(`w:${id}`);
    waves.push({ wave: id, participants: roundCount(n) });
  }

  // Regions, then categories within each region.
  let regionParts = new Map<PresenceRegion, number>();
  if (globalOk) {
    for (const r of REGION_BUCKETS) {
      if (config.suppressedRegions.includes(r)) continue;
      const n = counts.regions[r] ?? 0;
      if (passes(n, t.region, t.hysteresis, was(`r:${r}`))) regionParts.set(r, n);
    }
    regionParts = protectRemainder(counts.participants, regionParts, t.region);
  }
  const regions: RegionalSummary[] = [];
  for (const r of REGION_BUCKETS) {
    const n = regionParts.get(r);
    if (n === undefined) continue;
    shown.add(`r:${r}`);
    let cells = new Map<PresenceCategory, number>();
    for (const c of PRESENCE_CATEGORIES) {
      const m = counts.cells[`${r}|${c}`] ?? 0;
      if (passes(m, t.category, t.hysteresis, was(`c:${r}|${c}`))) cells.set(c, m);
    }
    cells = protectRemainder(n, cells, t.category);
    const categories = PRESENCE_CATEGORIES.flatMap((c) => {
      const m = cells.get(c);
      if (m === undefined) return [];
      shown.add(`c:${r}|${c}`);
      return [{ category: c, participants: roundCount(m) }];
    });
    const [lat, lon] = REGION_CENTROIDS[r];
    regions.push({ region: r, centroid: [lat, lon], resolution: 'region', participants: roundCount(n), categories, intensity: intensityOf(n) });
  }

  return { global, waves, regions, shown };
}
