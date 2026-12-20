/**
 * Turns a public snapshot into what the screens show. Pure, so the rules are tested on their own.
 *
 * The snapshot is already privacy-filtered by the server. Nothing here can make a hidden group visible; it can only
 * hide more (a filter, an outdated snapshot).
 */
import type { PresenceCategory, PresenceSnapshot, RegionalSummary } from '@noor/validation';
import type { Beacon } from '../globe/contract';

/** What the participation layer shows. "all" is every approved aggregate; the rest keep one kind. */
export type PresenceFilter = 'all' | 'quran' | 'fajr' | 'salah' | 'tahajjud' | 'adhkar' | 'kahf' | 'seasonal';
export const PRESENCE_FILTERS: readonly PresenceFilter[] = ['all', 'quran', 'fajr', 'salah', 'tahajjud', 'adhkar', 'kahf', 'seasonal'];

/** What the globe shows: calculated prayer times, anonymous participation, or both. */
export type GlobeMode = 'prayer' | 'presence' | 'combined';

const FILTER_CATEGORIES: Readonly<Record<Exclude<PresenceFilter, 'all'>, readonly PresenceCategory[]>> = {
  quran: ['quran'],
  fajr: ['fajr'],
  salah: ['salah'],
  tahajjud: ['tahajjud'],
  adhkar: ['adhkar'],
  kahf: ['kahf'],
  seasonal: ['ramadan', 'seasonal'],
};

/** The globe's colour family for each public category. Morning and evening adhkar share the warm ivory. */
export const BEACON_CATEGORY: Readonly<Record<PresenceCategory, NonNullable<Beacon['category']>>> = {
  salah: 'salah',
  fajr: 'fajr',
  quran: 'quran',
  kahf: 'kahf',
  tahajjud: 'tahajjud',
  adhkar: 'morning',
  ramadan: 'ramadan',
  seasonal: 'ramadan',
  silent: 'silent',
};

export type Freshness = 'live' | 'delayed' | 'stale';

/** A snapshot older than this, by the server's clock, is no longer called live. */
export const LIVE_MS = 75_000;

/**
 * How current a snapshot is. `skew` is server time minus device time, so a wrong device clock does not make old
 * data look new. Past `maxAgeMs` it is stale and must not be shown at all.
 */
export function freshness(snapshot: Pick<PresenceSnapshot, 'asOf'>, now: number, skew: number, maxAgeMs: number): Freshness {
  const age = now + skew - snapshot.asOf;
  if (age < LIVE_MS) return 'live';
  return age < maxAgeMs ? 'delayed' : 'stale';
}

export type Connection = 'idle' | 'connecting' | 'live' | 'reconnecting' | 'offline' | 'unavailable';

export type CounterState =
  | { kind: 'loading' }
  | { kind: 'available'; participants: number; delayed: boolean }
  /** Nobody has joined. Said plainly, with an invitation, never padded. */
  | { kind: 'zero'; delayed: boolean }
  /** Fewer than the threshold. Shown as "a few", never as a number. */
  | { kind: 'few'; delayed: boolean }
  | { kind: 'offline' }
  | { kind: 'reconnecting' }
  | { kind: 'unavailable' };

/** The worldwide counter's state. No number is ever shown that the server did not send. */
export function counterState(input: { connection: Connection; snapshot: PresenceSnapshot | null; freshness: Freshness | null }): CounterState {
  const { connection, snapshot, freshness: f } = input;
  if (connection === 'unavailable' || snapshot?.status === 'unavailable') return { kind: 'unavailable' };
  if (!snapshot || f === null || f === 'stale') {
    if (connection === 'offline') return { kind: 'offline' };
    if (connection === 'reconnecting') return { kind: 'reconnecting' };
    return { kind: 'loading' };
  }
  const delayed = f === 'delayed';
  const g = snapshot.global;
  if (g.participants !== null) return { kind: 'available', participants: g.participants, delayed };
  return g.anyone ? { kind: 'few', delayed } : { kind: 'zero', delayed };
}

/** The category a region is shown in for a filter, or null when the filter leaves it out. */
function categoryFor(region: RegionalSummary, filter: PresenceFilter): { category: PresenceCategory | null; participants: number } | null {
  if (filter === 'all') {
    // The largest approved category colours the beacon; with none approved it stays neutral.
    const top = [...region.categories].sort((a, b) => b.participants - a.participants)[0];
    return { category: top?.category ?? null, participants: region.participants };
  }
  const wanted = FILTER_CATEGORIES[filter];
  const parts = region.categories.filter((c) => wanted.includes(c.category));
  if (!parts.length) return null;
  const top = [...parts].sort((a, b) => b.participants - a.participants)[0]!;
  return { category: top.category, participants: parts.reduce((n, c) => n + c.participants, 0) };
}

/**
 * Bounded beacon size: grows with the log of participation, so a region of a million is about twice the size of a
 * region of twenty, not fifty thousand times.
 */
export const beaconSize = (intensity: number) => Math.round(7 + 13 * Math.max(0, Math.min(1, intensity)));

/** Regional beacons for the globe. One per approved region; never a point per person. */
export function beaconsFrom(snapshot: PresenceSnapshot | null, filter: PresenceFilter, f: Freshness | null): Beacon[] {
  if (!snapshot || f === null || f === 'stale' || snapshot.status === 'unavailable') return [];
  const beacons: Beacon[] = [];
  for (const region of snapshot.regions) {
    const shown = categoryFor(region, filter);
    if (!shown) continue;
    beacons.push({
      region: region.region,
      approximate: shown.participants,
      category: shown.category ? BEACON_CATEGORY[shown.category] : 'salah',
      size: beaconSize(region.intensity),
      // An outdated picture is dimmer and still, so it never reads as live.
      opacity: f === 'delayed' ? 0.5 : 0.95,
      animated: f === 'live',
      period: 7,
    });
  }
  return beacons;
}

export const regionSummary = (snapshot: PresenceSnapshot | null, region: string | null | undefined) =>
  region ? (snapshot?.regions.find((r) => r.region === region) ?? null) : null;
