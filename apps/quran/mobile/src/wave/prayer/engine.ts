/**
 * Runs the global prayer field for the globe screens, on the device and offline.
 *
 * Three rates, each as slow as it can be:
 *  - the field (all astronomy) once per three-hour bucket, per profile and grid size, computed a few rows at
 *    a time between frames and kept in a small cache;
 *  - the picture (states, colours, lines) every 20 seconds while live, a few times a second while explored
 *    time plays, and at once when a setting changes;
 *  - the screen every frame, from the last picture, by the renderer.
 */
import { DEFAULT_PRAYER_SETTINGS, fieldJob, GRID, profileKey, type GlobalField, type GlobalProfile, type GridLevel } from '@noor/lifestyle';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from '../../store';
import type { GlobeData } from '../globe/contract';
import { useWave } from '../store';
import type { GlobalPrayerPreferences } from '../types';
import { composeScene, resolveLayer, type PrayerScene, type PrayerView } from './scene';

const BUCKET_MS = 3 * 3_600_000;
/** Fields kept: each fine one is about 2 MB. */
const CACHE_LIMIT = 4;
const cache = new Map<string, GlobalField>();
const stats = { hits: 0, misses: 0, computeMs: 0, composeMs: 0, lastCompose: 0 };

/** For the developer inspector. */
export const fieldCacheStats = () => ({ ...stats, entries: cache.size, keys: [...cache.keys()], fields: [...cache.values()].reverse() });
export const clearFieldCache = () => cache.clear();

const remember = (key: string, field: GlobalField) => {
  cache.delete(key);
  cache.set(key, field);
  while (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value!);
};

/** The global profile in force: the reference, the person's own method, or another they chose. */
export function useGlobalProfile(): { profile: GlobalProfile; custom?: (typeof DEFAULT_PRAYER_SETTINGS)['custom']; label: 'reference' | 'mine' | 'chosen' } {
  const choice = useWave((s) => s.globalPrayer.profile);
  const mine = useStore((s) => s.prayer);
  return useMemo(() => {
    if (choice.mode === 'mine') {
      // The global picture cannot follow a seasonal curve (Moonsighting Committee): its angles stand in for it.
      const method = mine.method === 'MoonsightingCommittee' ? 'MuslimWorldLeague' : mine.method;
      return { profile: { method, madhab: mine.madhab, highLatitude: mine.highLatitude }, custom: mine.custom, label: 'mine' as const };
    }
    if (choice.mode === 'chosen') return { profile: { method: choice.method, madhab: choice.madhab, highLatitude: choice.highLatitude }, label: 'chosen' as const };
    return { profile: { method: 'MuslimWorldLeague', madhab: 'shafi', highLatitude: 'auto' }, label: 'reference' as const };
  }, [choice, mine]);
}

/**
 * The field for an instant, from the cache or computed in slices. Returns the best field available now
 * (possibly the previous bucket's while the next one is computed) and whether work is pending.
 */
export function useGlobalField(utc: number, level: GridLevel, enabled = true): { field: GlobalField | null; computing: boolean } {
  const { profile, custom } = useGlobalProfile();
  const bucket = Math.floor(utc / BUCKET_MS);
  const key = `${profileKey(profile)}|${level}|${bucket}`;
  const [, bump] = useState(0);
  const last = useRef<GlobalField | null>(null);
  const found = cache.get(key);
  useEffect(() => {
    if (!enabled || cache.has(key)) return;
    stats.misses++;
    const job = fieldJob(GRID[level], bucket * BUCKET_MS + BUCKET_MS / 2, profile, { custom });
    let timer: ReturnType<typeof setTimeout>;
    let cancelled = false;
    const run = () => {
      if (cancelled) return;
      // About a sixth of a fine grid per slice: a few milliseconds, never a dropped frame's worth.
      if (job.step(level === 'fine' ? 30 : 40)) {
        stats.computeMs = job.field.computeMs;
        remember(key, job.field);
        bump((n) => n + 1);
      } else timer = setTimeout(run, 0);
    };
    timer = setTimeout(run, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [key, enabled]);
  if (found) {
    stats.hits++;
    last.current = found;
  }
  // A field from a neighbouring bucket of the same profile is still right to within a minute meanwhile.
  const usable = found ?? (last.current && last.current.key === profileKey(profile) && Math.abs(last.current.basis - utc) < 6 * 3_600_000 ? last.current : null);
  return { field: usable, computing: !found && enabled };
}

export interface SceneOptions {
  utc: number;
  /** Explored time playing: pictures are made more often and with a lighter grid. */
  playing?: boolean;
  /** Overrides of the saved preferences, for a screen with its own layer (Tahajjud). */
  override?: Partial<GlobalPrayerPreferences>;
  reduced: boolean;
  enabled?: boolean;
  low?: boolean;
  /** True while a finger is on the globe or it is still moving: a new picture then waits, so no frame is dropped. */
  busy?: () => boolean;
}

/** The globe data for the calculated prayer layers, refreshed at the rates above. */
export function useGlobalPrayerScene({ utc, playing = false, override, reduced, enabled = true, low = false, busy }: SceneOptions): {
  data: GlobeData | undefined;
  scene: PrayerScene | null;
  field: GlobalField | null;
  computing: boolean;
  view: PrayerView;
} {
  const saved = useWave((s) => s.globalPrayer);
  const prefs = useMemo(() => ({ ...saved, ...override }), [saved, override]);
  const level: GridLevel = low ? 'coarse' : playing ? 'medium' : 'fine';
  const { field, computing } = useGlobalField(utc, level, enabled && prefs.layer !== 'none');
  const view = useMemo<PrayerView>(
    () => ({
      layer: resolveLayer(prefs.layer),
      intensity: prefs.intensity,
      regions: prefs.regions,
      boundaries: prefs.boundaries,
      upcoming: prefs.upcoming,
      approachMinutes: prefs.approachMinutes,
      reduced,
      tolerance: level === 'fine' ? 0.08 : 0.15,
    }),
    [prefs, reduced, level],
  );
  const [scene, setScene] = useState<PrayerScene | null>(null);
  const scratch = useRef({});
  const isBusy = useRef(busy);
  isBusy.current = busy;
  // Pictures are made from a rounded instant, so the once-a-second clocks on screen do not remake them.
  const step = playing ? 1 : 20_000;
  const instant = Math.floor(utc / step) * step;
  useEffect(() => {
    if (!field || !enabled) return;
    if (view.layer === 'none') {
      setScene(null);
      return;
    }
    // After the current frame, and never while the globe is being turned: a picture costs tens of milliseconds
    // of the one JS thread that also runs touch and rendering.
    let timer: ReturnType<typeof setTimeout>;
    const run = () => {
      if (isBusy.current?.()) {
        timer = setTimeout(run, 300);
        return;
      }
      const made = composeScene(field, instant, view, scratch.current);
      stats.composeMs = made.composeMs;
      stats.lastCompose = Date.now();
      setScene(made);
    };
    timer = setTimeout(run, 0);
    return () => clearTimeout(timer);
  }, [field, instant, view, enabled]);
  const data = useMemo<GlobeData | undefined>(() => (scene && enabled ? { field: scene.field, overlays: scene.overlays } : undefined), [scene, enabled]);
  return { data, scene, field, computing, view };
}
