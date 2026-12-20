import { EMPTY_MARKS, type KhatamPlan } from '@noor/quran-content';
import { describe, expect, it } from 'vitest';
import type { Habit } from '../src/habits/engine';
import {
  applyRecords,
  chunk,
  idOf,
  merge,
  planProgress,
  stable,
  toRecords,
  type BaseEntry,
  type Progress,
} from '../src/progress-sync';

const goals = { goal: 'read', dailyTarget: 10, listeningTarget: 10, streaksEnabled: true, qadaCarried: 0 };
const empty: Progress = { hifz: {}, plans: [], dailyActivity: {}, readAyahs: {}, fasts: {}, milestonesAt: {}, habits: [], habitLog: {}, goals };
const habit: Habit = {
  id: 'h1',
  title: 'Read one page of Quran',
  category: 'quran',
  schedule: { kind: 'daily' },
  target: 1,
  reminder: '07:30',
  createdDay: '2026-12-01',
  pauses: [],
  archived: false,
};
const plan = (over: Partial<KhatamPlan> = {}): KhatamPlan => ({
  id: 'p1',
  kind: 'khatam',
  startDay: '2026-12-01',
  endDay: '2026-12-30',
  marks: EMPTY_MARKS,
  createdAt: 1,
  ...over,
});
const day = { ayahsRead: 3, hifzReviewed: 0, tafsirViewed: 1, audioSeconds: 0, aiExplained: 0 };
const H = idOf('hifz', '1:1');

/** Base entries as if both sides had agreed on `p` at version 1. */
const agreed = (p: Progress): Record<string, BaseEntry> =>
  Object.fromEntries([...toRecords(p)].map(([id, json]) => [id, { json, version: 1 }]));

describe('progress records', () => {
  it('gives the same text for the same value in any key order', () => {
    expect(stable({ b: 1, a: [{ d: 2, c: 3 }] })).toBe(stable({ a: [{ c: 3, d: 2 }], b: 1 }));
  });

  it('round-trips the saved data through records', () => {
    const p: Progress = {
      ...empty,
      hifz: { '1:1': { stage: 1, due: '2026-12-10', reviewed: '2026-12-09' } },
      plans: [plan()],
      dailyActivity: { '2026-12-09': day },
      readAyahs: { '1': [1, 2, 3] },
      fasts: { '2026-12-07': { kind: 'voluntary', status: 'fasted' } },
      milestonesAt: { 'first-ayah': '2026-12-01' },
      habits: [habit],
      habitLog: { '2026-12-17': { h1: 1 } },
    };
    const records = toRecords(p);
    const patch = applyRecords(empty, [...records].map(([id, json]) => ({ id, json })));
    expect(toRecords({ ...empty, ...patch })).toEqual(records);
  });

  it('syncs habit definitions and daily logs', () => {
    const edited = { ...habit, target: 3 };
    expect(merge('habitdays', { h1: 1, h2: 2 }, { h1: 3 })).toEqual({ h1: 3, h2: 2 });
    expect(merge('habit', habit, edited)).toBe(habit);
    expect(merge('habit', null, edited)).toEqual(edited);
    const patch = applyRecords(empty, [
      { id: idOf('habit', 'h1'), json: stable(edited) },
      { id: idOf('habitdays', '2026-12-17'), json: stable({ h1: 2 }) },
    ]);
    expect(patch.habits).toEqual([edited]);
    expect(patch.habitLog).toEqual({ '2026-12-17': { h1: 2 } });
    const removed = applyRecords({ ...empty, habits: [habit] }, [{ id: idOf('habit', 'h1'), json: null }]);
    expect(removed.habits).toEqual([]);
    // Malformed definitions from another device are not applied.
    const out = planProgress(toRecords({ ...empty, habits: [habit] }), agreed({ ...empty, habits: [habit] }), new Map([
      [idOf('habit', 'h1'), { json: stable({ ...habit, schedule: { kind: 'sometimes' } }), version: 2 }],
    ]));
    expect(out.apply).toEqual([]);
  });
});

describe('three-way plan', () => {
  it('uploads everything on first sync, and does nothing when both sides agree', () => {
    const p = { ...empty, hifz: { '1:1': { stage: 0, due: '2026-12-09' } } };
    const first = planProgress(toRecords(p), {}, new Map());
    expect(first.push.map((c) => [c.id, c.base])).toEqual([
      [H, 0],
      [idOf('goals', 'goals'), 0],
    ]);
    const again = planProgress(toRecords(p), agreed(p), new Map());
    expect(again).toEqual({ push: [], apply: [], settle: {} });
  });

  it('applies a remote change and pushes a local one with the version it replaces', () => {
    const p = { ...empty, hifz: { '1:1': { stage: 0, due: '2026-12-09' } } };
    const remote = new Map([[H, { json: stable({ stage: 1, due: '2026-12-10', reviewed: '2026-12-09' }), version: 4 }]]);
    const pulled = planProgress(toRecords(p), agreed(p), remote);
    expect(pulled.push).toEqual([]);
    expect(pulled.apply).toEqual([{ id: H, json: remote.get(H)!.json }]);
    expect(pulled.settle[H]?.version).toBe(4);

    const mine = { ...p, hifz: { '1:1': { stage: 1, due: '2026-12-10', reviewed: '2026-12-09' } } };
    const pushed = planProgress(toRecords(mine), agreed(p), new Map());
    expect(pushed.push).toEqual([{ id: H, json: stable(mine.hifz['1:1']), base: 1 }]);
  });

  it('sends a local deletion and applies a remote one', () => {
    const p = { ...empty, hifz: { '1:1': { stage: 0, due: '2026-12-09' } } };
    expect(planProgress(toRecords(empty), agreed(p), new Map()).push).toEqual([{ id: H, json: null, base: 1 }]);
    const gone = planProgress(toRecords(p), agreed(p), new Map([[H, { json: null, version: 2 }]]));
    expect(gone.apply).toEqual([{ id: H, json: null }]);
    expect(applyRecords(p, gone.apply).hifz).toEqual({});
  });

  it('merges a record changed on both devices and pushes the result', () => {
    const base = { ...empty, dailyActivity: { '2026-12-09': day } };
    const local = { ...empty, dailyActivity: { '2026-12-09': { ...day, ayahsRead: 8 } } };
    const remoteDay = { ...day, tafsirViewed: 4 };
    const id = idOf('day', '2026-12-09');
    const out = planProgress(toRecords(local), agreed(base), new Map([[id, { json: stable(remoteDay), version: 7 }]]));
    const merged = stable({ ...day, ayahsRead: 8, tafsirViewed: 4 });
    expect(out.apply).toEqual([{ id, json: merged }]);
    expect(out.push).toEqual([{ id, json: merged, base: 7 }]);
  });

  it('ignores a malformed value from the server', () => {
    const p = { ...empty, hifz: { '1:1': { stage: 0, due: '2026-12-09' } } };
    const out = planProgress(toRecords(p), agreed(p), new Map([[H, { json: stable({ evil: true }), version: 3 }]]));
    expect(out.apply).toEqual([]);
    expect(out.settle[H]).toEqual({ json: stable(p.hifz['1:1']), version: 3 });
  });
});

describe('merging by kind', () => {
  it('keeps a change over a deletion', () => {
    expect(merge('hifz', null, { stage: 1, due: '2026-12-10' })).toEqual({ stage: 1, due: '2026-12-10' });
    expect(merge('plan', plan(), null)).toEqual(plan());
  });

  it('keeps the later Hifz review', () => {
    const older = { stage: 3, due: '2026-12-20', reviewed: '2026-12-06' };
    const newer = { stage: 0, due: '2026-12-10', reviewed: '2026-12-09' };
    expect(merge('hifz', older, newer)).toBe(newer);
  });

  it('combines khatam reading marks and keeps the extension and earliest finish', () => {
    const a = plan({ marks: `8${EMPTY_MARKS.slice(1)}` });
    const b = plan({ marks: `1${EMPTY_MARKS.slice(1)}`, endDay: '2027-01-05', completedDay: '2026-12-29' });
    expect(merge('plan', a, b)).toMatchObject({ marks: `9${EMPTY_MARKS.slice(1)}`, endDay: '2027-01-05', completedDay: '2026-12-29' });
  });

  it('unions ayahs read and keeps the first milestone day', () => {
    expect(merge('read', [1, 3], [2, 3])).toEqual([1, 2, 3]);
    expect(merge('milestone', '2026-12-09', '2026-12-01')).toBe('2026-12-01');
  });
});

describe('requests', () => {
  it('splits by count and size', () => {
    const small = Array.from({ length: 450 }, () => ({ json: 'x' }));
    expect(chunk(small).map((c) => c.length)).toEqual([200, 200, 50]);
    const big = Array.from({ length: 40 }, () => ({ json: 'x'.repeat(1700) }));
    expect(chunk(big).every((c) => c.reduce((n, i) => n + i.json.length + 80, 0) <= 48_000)).toBe(true);
  });

  it('orders plans active first after applying', () => {
    const done = plan({ id: 'old', completedDay: '2026-11-30', createdAt: 0 });
    const patch = applyRecords({ ...empty, plans: [done] }, [{ id: idOf('plan', 'p1'), json: stable(plan()) }]);
    expect(patch.plans?.map((p) => p.id)).toEqual(['p1', 'old']);
  });
});
