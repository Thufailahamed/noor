/** Habit scheduling and consistency. Pure. Days are local "YYYY-MM-DD" strings. */
import { addDays, weekday } from '@noor/lifestyle';
import type { HabitCategory, LibraryHabit } from './library';

export type Schedule =
  | { kind: 'daily' }
  /** 0 is Sunday. */
  | { kind: 'weekdays'; days: number[] }
  | { kind: 'monthly'; date: number };

export interface Habit {
  id: string;
  libraryId?: string;
  title: string;
  category: HabitCategory;
  schedule: Schedule;
  /** Completions that make the day done: 1 for a tick, more for quantities or minutes. */
  target: number;
  /** "HH:MM" local, or null. */
  reminder: string | null;
  createdDay: string;
  /** Closed or open ranges in which the habit is not due. */
  pauses: { from: string; to?: string }[];
  archived: boolean;
}

/** day -> habit id -> count */
export type HabitLog = Record<string, Record<string, number>>;

export function fromLibrary(item: LibraryHabit, title: string, id: string, today: string): Habit {
  const schedule: Schedule =
    item.cadence === 'friday' ? { kind: 'weekdays', days: [5] }
    : item.cadence === 'weekly' ? { kind: 'weekdays', days: [weekday(today)] }
    : item.cadence === 'monthly' ? { kind: 'monthly', date: Math.min(28, Number(today.slice(8))) }
    : { kind: 'daily' };
  return { id, libraryId: item.id, title, category: item.category, schedule, target: 1, reminder: null, createdDay: today, pauses: [], archived: false };
}

export const isPaused = (h: Habit, day: string) => h.pauses.some((p) => day >= p.from && (!p.to || day < p.to));

export function isDue(h: Habit, day: string): boolean {
  if (h.archived || day < h.createdDay || isPaused(h, day)) return false;
  if (h.schedule.kind === 'weekdays') return h.schedule.days.includes(weekday(day));
  if (h.schedule.kind === 'monthly') return Number(day.slice(8)) === h.schedule.date;
  return true;
}

export const countOn = (log: HabitLog, id: string, day: string) => log[day]?.[id] ?? 0;
export const isDone = (h: Habit, log: HabitLog, day: string) => countOn(log, h.id, day) >= h.target;

/** Returns the log with a new count for one habit on one day, clamped to 0..target. */
export function setCount(log: HabitLog, h: Habit, day: string, count: number): HabitLog {
  const next = { ...log[day] };
  const value = Math.max(0, Math.min(h.target, Math.round(count)));
  if (value) next[h.id] = value;
  else delete next[h.id];
  return { ...log, [day]: next };
}

/** Days done out of days due, over the `days` ending at `until`. */
export function consistency(habits: Habit[], log: HabitLog, until: string, days: number) {
  let due = 0;
  let done = 0;
  for (let i = 0; i < days; i++) {
    const day = addDays(until, -i);
    for (const h of habits) {
      if (!isDue(h, day)) continue;
      due++;
      if (isDone(h, log, day)) done++;
    }
  }
  return { due, done };
}

/** How many habits due on `day` are done. */
export function dayCompletion(habits: Habit[], log: HabitLog, day: string) {
  let due = 0;
  let done = 0;
  for (const h of habits) {
    if (!isDue(h, day)) continue;
    due++;
    if (isDone(h, log, day)) done++;
  }
  return { due, done };
}

/** Longest and current runs of finished due days. Non-due and paused days do not break a run. */
export function habitStreak(h: Habit, log: HabitLog, until: string): { current: number; best: number } {
  const LOOKBACK = 3660;
  const floor = addDays(until, -(LOOKBACK - 1));
  const start = h.createdDay > floor ? h.createdDay : floor;

  let best = 0;
  let run = 0;
  for (let day = start; day <= until; day = addDays(day, 1)) {
    if (!isDue(h, day)) continue;
    if (isDone(h, log, day)) {
      run++;
      if (run > best) best = run;
    } else {
      run = 0;
    }
  }

  // Today may still be in progress: an unfinished today does not end the run through yesterday.
  let day = isDue(h, until) && !isDone(h, log, until) ? addDays(until, -1) : until;
  let current = 0;
  while (day >= start) {
    if (isDue(h, day)) {
      if (isDone(h, log, day)) current++;
      else break;
    }
    day = addDays(day, -1);
  }
  return { current, best };
}
