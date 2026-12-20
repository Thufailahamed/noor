import { describe, expect, it } from 'vitest';
import { say, situationFor } from '../src/companion/dialogue';
import { PERSONALITIES, dayPhase } from '../src/companion/model';
import { buildJourney } from '../src/daily/journey';
import { consistency, fromLibrary, isDone, isDue, setCount, type Habit } from '../src/habits/engine';
import { CATEGORIES, HABIT_LIBRARY } from '../src/habits/library';
import { setStatus, summary } from '../src/salah/tracker';

const FRIDAY = '2026-12-18';
const item = (cadence: string) => HABIT_LIBRARY.find((h) => h.cadence === cadence)!;
const habit = (over: Partial<Habit> = {}): Habit => ({ ...fromLibrary(item('daily'), 'x', 'h', '2026-12-01'), ...over });

describe('habit library', () => {
  it('has at least 150 entries in 16 categories with both languages and unique ids', () => {
    expect(HABIT_LIBRARY.length).toBeGreaterThanOrEqual(150);
    expect(CATEGORIES).toHaveLength(16);
    expect(new Set(HABIT_LIBRARY.map((h) => h.id)).size).toBe(HABIT_LIBRARY.length);
    expect(HABIT_LIBRARY.every((h) => h.en && h.ar)).toBe(true);
  });
});

describe('habits', () => {
  it('schedules by cadence', () => {
    const friday = fromLibrary(item('friday'), 'x', 'f', '2026-12-01');
    expect(isDue(friday, FRIDAY)).toBe(true);
    expect(isDue(friday, '2026-12-19')).toBe(false);
  });
  it('is not due while paused, archived or before it was created', () => {
    expect(isDue(habit({ pauses: [{ from: '2026-12-10' }] }), '2026-12-11')).toBe(false);
    expect(isDue(habit({ pauses: [{ from: '2026-12-10', to: '2026-12-12' }] }), '2026-12-12')).toBe(true);
    expect(isDue(habit({ archived: true }), FRIDAY)).toBe(false);
    expect(isDue(habit(), '2026-11-30')).toBe(false);
  });
  it('counts towards a target and clamps', () => {
    const h = habit({ target: 3 });
    let log = setCount({}, h, FRIDAY, 2);
    expect(isDone(h, log, FRIDAY)).toBe(false);
    log = setCount(log, h, FRIDAY, 9);
    expect(log[FRIDAY]![h.id]).toBe(3);
    expect(consistency([h], log, FRIDAY, 7)).toEqual({ due: 7, done: 1 });
  });
});

describe('salah record', () => {
  it('treats a missing entry as not recorded, and forgets cleared days', () => {
    const log = setStatus(setStatus({}, FRIDAY, 'fajr', 'done'), FRIDAY, 'asr', 'exempt');
    expect(summary(log, FRIDAY, 1)).toEqual({ done: 1, exempt: 1, skip: 0, unrecorded: 3 });
    expect(setStatus(setStatus({}, FRIDAY, 'fajr', 'done'), FRIDAY, 'fajr', null)).toEqual({});
  });
});

describe('daily journey', () => {
  const base = { times: null, habits: [habit()], habitLog: {}, salahLog: {}, ayahsReadToday: 0, dailyTarget: 10, hifzDue: 0, ticked: [] };
  it('orders the day and adds Friday reading only on Friday', () => {
    const ids = buildJourney({ ...base, day: FRIDAY }).map((a) => a.id);
    expect(ids.indexOf('fajr')).toBeLessThan(ids.indexOf('isha'));
    expect(ids).toContain('kahf');
    expect(ids).toContain('h');
    expect(buildJourney({ ...base, day: '2026-12-19' }).map((a) => a.id)).not.toContain('kahf');
  });
  it('marks reading done from the real count', () => {
    const done = buildJourney({ ...base, day: FRIDAY, ayahsReadToday: 10 }).find((a) => a.id === 'readQuran');
    expect(done?.done).toBe(true);
  });
});

describe('dialogue', () => {
  it('has a line for every personality and fills values', () => {
    for (const p of PERSONALITIES) {
      expect(say('greet', p, 'ar').length).toBeGreaterThan(0);
      expect(say('prayerSoon', p, 'en', { prayer: 'Asr', time: '5m' })).toBe('Asr is coming up in 5m.');
    }
  });
  it('picks the situation', () => {
    expect(situationFor('day', 10, 3)).toBe('prayerSoon');
    expect(situationFor('day', null, 0)).toBe('allDone');
    expect(situationFor(dayPhase(23), null, 3)).toBe('night');
  });
});
