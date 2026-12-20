/**
 * Explored time for the globe. It lives only in memory and only in the globe's views: reminders, sessions,
 * the prayer screens and the countdowns read the real clock and never this. Leaving exploration returns to
 * live time.
 */
import { useEffect, useState } from 'react';
import { create } from 'zustand';

export const SPEEDS = [60, 600, 3600, 14400] as const;
export type Speed = (typeof SPEEDS)[number];

/** How far exploration may go from now: the field and the calendar both hold well within this. */
export const RANGE_MS = 400 * 86_400_000;

interface ExploredTime {
  /** null while live. */
  anchor: { simulated: number; real: number } | null;
  playing: boolean;
  /** Simulated seconds per real second. */
  speed: Speed;
  set(utc: number): void;
  play(on: boolean): void;
  setSpeed(speed: Speed): void;
  live(): void;
}

const clampRange = (utc: number, now: number) => Math.max(now - RANGE_MS, Math.min(now + RANGE_MS, utc));

export const useExploredTime = create<ExploredTime>()((set, get) => ({
  anchor: null,
  playing: false,
  speed: 3600,
  set: (utc) => set({ anchor: { simulated: clampRange(utc, Date.now()), real: Date.now() } }),
  play: (on) => {
    const now = Date.now();
    const s = get();
    set({ playing: on, anchor: { simulated: s.anchor ? exploredAt(s, now) : now, real: now } });
  },
  setSpeed: (speed) => {
    const now = Date.now();
    const s = get();
    set({ speed, anchor: s.anchor ? { simulated: exploredAt(s, now), real: now } : null });
  },
  live: () => set({ anchor: null, playing: false }),
}));

/** The explored instant at a real instant, or the real instant itself while live. */
export function exploredAt(s: Pick<ExploredTime, 'anchor' | 'playing' | 'speed'>, real = Date.now()): number {
  if (!s.anchor) return real;
  return clampRange(s.playing ? s.anchor.simulated + (real - s.anchor.real) * s.speed : s.anchor.simulated, real);
}

export const isExploring = () => useExploredTime.getState().anchor !== null;

/**
 * The globe's instant, re-rendered every `ms` (live) or several times a second while playing.
 * Only globe views use it.
 */
export function useGlobeTime(liveMs = 15_000): { utc: number; exploring: boolean; playing: boolean } {
  const state = useExploredTime();
  const [, tick] = useState(0);
  const every = state.anchor ? (state.playing ? 150 : 0) : liveMs;
  useEffect(() => {
    if (!every) return;
    const timer = setInterval(() => tick((n) => n + 1), every);
    return () => clearInterval(timer);
  }, [every]);
  return { utc: exploredAt(state), exploring: state.anchor !== null, playing: state.playing };
}

/** Dates worth comparing: this year's equinoxes and solstices (UTC noon). */
export function seasonDates(now = Date.now()): { key: 'marchEquinox' | 'juneSolstice' | 'septemberEquinox' | 'decemberSolstice'; utc: number }[] {
  const y = new Date(now).getUTCFullYear();
  return [
    { key: 'marchEquinox', utc: Date.UTC(y, 2, 20, 12) },
    { key: 'juneSolstice', utc: Date.UTC(y, 5, 21, 12) },
    { key: 'septemberEquinox', utc: Date.UTC(y, 8, 22, 12) },
    { key: 'decemberSolstice', utc: Date.UTC(y, 11, 21, 12) },
  ];
}
