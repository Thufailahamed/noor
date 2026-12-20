import { describe, expect, it } from 'vitest';
import {
  consistency,
  countOn,
  dayCompletion,
  fromLibrary,
  habitStreak,
  isDone,
  isDue,
  isPaused,
  setCount,
  type Habit,
  type HabitLog,
} from '../src/habits/engine';
import { CATEGORIES, HABIT_LIBRARY } from '../src/habits/library';

const habit = (over: Partial<Habit> = {}): Habit => ({
  id: 'h1',
  title: 'Read one page of Quran',
  category: 'quran',
  schedule: { kind: 'daily' },
  target: 1,
  reminder: null,
  createdDay: '2026-12-01',
  pauses: [],
  archived: false,
  ...over,
});

describe('habit library', () => {
  it('has a unique, bilingual, categorised catalogue', () => {
    expect(CATEGORIES.length).toBe(16);
    expect(HABIT_LIBRARY.length).toBeGreaterThan(150);
    expect(new Set(HABIT_LIBRARY.map((h) => h.id)).size).toBe(HABIT_LIBRARY.length);
    for (const item of HABIT_LIBRARY) {
      expect(item.en.trim().length).toBeGreaterThan(2);
      expect(item.ar.trim().length).toBeGreaterThan(2);
      expect(CATEGORIES.some((c) => c.id === item.category)).toBe(true);
    }
    expect(HABIT_LIBRARY.some((h) => h.cadence === 'daily')).toBe(true);
    expect(HABIT_LIBRARY.some((h) => h.cadence === 'friday')).toBe(true);
    expect(HABIT_LIBRARY.some((h) => h.cadence === 'weekly')).toBe(true);
    expect(HABIT_LIBRARY.some((h) => h.cadence === 'monthly')).toBe(true);
  });
});

describe('fromLibrary', () => {
  it('turns daily and Friday cadences into schedules', () => {
    const daily = fromLibrary({ id: 'quran-1', category: 'quran', en: 'Read one page', ar: 'قراءة صفحة', cadence: 'daily' }, 'Read one page', 'id-1', '2026-12-17');
    expect(daily).toMatchObject({ id: 'id-1', libraryId: 'quran-1', title: 'Read one page', schedule: { kind: 'daily' }, target: 1, reminder: null, pauses: [], archived: false });
    const friday = fromLibrary({ id: 'salah-10', category: 'salah', en: 'Attend Jumu’ah', ar: 'صلاة الجمعة', cadence: 'friday' }, 'Attend Jumu’ah', 'id-2', '2026-12-17');
    expect(friday.schedule).toEqual({ kind: 'weekdays', days: [5] });
  });

  it('anchors weekly habits to the starting weekday and monthly habits to the starting date', () => {
    // 2026-12-17 is a Thursday (4).
    const weekly = fromLibrary({ id: 'x-1', category: 'quran', en: 'Weekly', ar: 'أسبوعي', cadence: 'weekly' }, 'Weekly', 'id-3', '2026-12-17');
    expect(weekly.schedule).toEqual({ kind: 'weekdays', days: [4] });
    const monthly = fromLibrary({ id: 'x-2', category: 'charity', en: 'Monthly', ar: 'شهري', cadence: 'monthly' }, 'Monthly', 'id-4', '2026-12-31');
    expect(monthly.schedule).toEqual({ kind: 'monthly', date: 28 });
  });
});

describe('scheduling rules', () => {
  it('is not due before it was created, or when archived or paused', () => {
    expect(isDue(habit(), '2026-11-30')).toBe(false);
    expect(isDue(habit(), '2026-12-01')).toBe(true);
    expect(isDue(habit({ archived: true }), '2026-12-05')).toBe(false);
    const paused = habit({ pauses: [{ from: '2026-12-03' }] });
    expect(isDue(paused, '2026-12-02')).toBe(true);
    expect(isDue(paused, '2026-12-03')).toBe(false);
    const ranged = habit({ pauses: [{ from: '2026-12-03', to: '2026-12-05' }] });
    expect(isPaused(ranged, '2026-12-04')).toBe(true);
    expect(isPaused(ranged, '2026-12-05')).toBe(false);
    expect(isDue(ranged, '2026-12-05')).toBe(true);
  });

  it('follows chosen weekdays and monthly dates', () => {
    const monThu = habit({ schedule: { kind: 'weekdays', days: [1, 4] } });
    expect(isDue(monThu, '2026-12-14')).toBe(true); // Monday
    expect(isDue(monThu, '2026-12-15')).toBe(false); // Tuesday
    expect(isDue(monThu, '2026-12-17')).toBe(true); // Thursday
    const monthly = habit({ schedule: { kind: 'monthly', date: 15 } });
    expect(isDue(monthly, '2026-12-15')).toBe(true);
    expect(isDue(monthly, '2026-12-16')).toBe(false);
  });
});

describe('logging and progress', () => {
  it('clamps counts to the target and never mutates the log', () => {
    const h = habit({ target: 3 });
    const log: HabitLog = {};
    const one = setCount(log, h, '2026-12-17', 1.4);
    expect(countOn(one, 'h1', '2026-12-17')).toBe(1);
    expect(isDone(h, one, '2026-12-17')).toBe(false);
    expect(isDone(h, one, '2026-12-16')).toBe(false);
    const capped = setCount(one, h, '2026-12-17', 99);
    expect(countOn(capped, 'h1', '2026-12-17')).toBe(3);
    expect(isDone(h, capped, '2026-12-17')).toBe(true);
    const cleared = setCount(capped, h, '2026-12-17', -2);
    expect(countOn(cleared, 'h1', '2026-12-17')).toBe(0);
    expect(cleared['2026-12-17']).toEqual({});
    expect(capped['2026-12-17']).toEqual({ h1: 3 });
  });

  it('counts consistency over due days only', () => {
    const daily = habit();
    const mondays = habit({ id: 'h2', schedule: { kind: 'weekdays', days: [1] }, createdDay: '2026-12-01' });
    let log: HabitLog = {};
    log = setCount(log, daily, '2026-12-14', 1);
    log = setCount(log, daily, '2026-12-15', 1);
    log = setCount(log, daily, '2026-12-17', 1);
    log = setCount(log, mondays, '2026-12-14', 1);
    // 2026-12-14..17: daily due 4 (3 done), mondays due 1 (1 done).
    expect(consistency([daily, mondays], log, '2026-12-17', 4)).toEqual({ due: 5, done: 4 });
    expect(consistency([daily, habit({ archived: true })], log, '2026-12-17', 4)).toEqual({ due: 4, done: 3 });
    expect(dayCompletion([daily, mondays], log, '2026-12-14')).toEqual({ due: 2, done: 2 });
    expect(dayCompletion([daily, mondays], log, '2026-12-16')).toEqual({ due: 1, done: 0 });
  });

  it('tracks the current streak without breaking an unfinished today, and a best streak', () => {
    const h = habit();
    let log: HabitLog = {};
    for (const day of ['2026-12-14', '2026-12-15', '2026-12-16']) log = setCount(log, h, day, 1);
    // Today (17th) is due but not done yet: the run through yesterday still counts.
    expect(habitStreak(h, log, '2026-12-17')).toEqual({ current: 3, best: 3 });
    log = setCount(log, h, '2026-12-17', 1);
    expect(habitStreak(h, log, '2026-12-17')).toEqual({ current: 4, best: 4 });
    // A missed due day resets the current streak but not the best.
    log = setCount(log, h, '2026-12-18', 0);
    log = setCount(log, h, '2026-12-19', 1);
    log = setCount(log, h, '2026-12-20', 1);
    expect(habitStreak(h, log, '2026-12-20')).toEqual({ current: 2, best: 4 });
  });

  it('skips non-due and paused days in the streak', () => {
    // Mondays only: 7, 14, 21 December 2026.
    const mondays = habit({ schedule: { kind: 'weekdays', days: [1] }, pauses: [{ from: '2026-12-14', to: '2026-12-15' }] });
    let log: HabitLog = {};
    for (const day of ['2026-12-07', '2026-12-21']) log = setCount(log, mondays, day, 1);
    expect(habitStreak(mondays, log, '2026-12-21')).toEqual({ current: 2, best: 2 });
  });
});
