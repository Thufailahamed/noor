import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  AYAH_COUNTS,
  EMPTY_MARKS,
  MILESTONES,
  TOTAL_AYAHS,
  refAtIndex,
  ayahIndex,
  computeReadingProgress,
  countMarked,
  evaluateMilestones,
  firstUnmarked,
  isMarked,
  juzAyahCount,
  mark,
  parseTanzilMetadata,
  planLength,
  planReflections,
  planSchedule,
  planStatus,
  recordPlanRead,
  weeklyProgress,
  type KhatamPlan,
  type Reflection,
  type RemoteNote,
} from '../src';

const { pages } = parseTanzilMetadata(readFileSync(new URL('../data/quran-data.xml.txt', import.meta.url), 'utf8'));

const plan = (patch: Partial<KhatamPlan> = {}): KhatamPlan => ({
  id: 'p',
  kind: 'khatam',
  startDay: '2026-12-01',
  endDay: '2026-12-30',
  marks: EMPTY_MARKS,
  createdAt: 0,
  ...patch,
});

function markRange(marks: string, from: number, to: number) {
  let m = marks;
  for (let i = from; i < to; i++) m = mark(m, i);
  return m;
}

describe('ayah positions', () => {
  it('maps every ayah to a position and back', () => {
    let expected = 0;
    for (let s = 1; s <= 114; s++) {
      for (let a = 1; a <= AYAH_COUNTS[s - 1]!; a++) {
        expect(ayahIndex(s, a)).toBe(expected);
        expect(refAtIndex(expected)).toEqual({ surah: s, ayah: a });
        expected++;
      }
    }
    expect(expected).toBe(TOTAL_AYAHS);
    expect(ayahIndex(1, 8)).toBe(-1);
    expect(ayahIndex(115, 1)).toBe(-1);
  });
});

describe('read marks', () => {
  it('sets, reads and counts bits', () => {
    let m = EMPTY_MARKS;
    expect(countMarked(m)).toBe(0);
    for (const i of [0, 1, 5, 4000, TOTAL_AYAHS - 1]) m = mark(m, i);
    expect(mark(m, 5)).toBe(m);
    expect(countMarked(m)).toBe(5);
    expect(countMarked(m, 1, 6)).toBe(2);
    expect(countMarked(m, 2, 5)).toBe(0);
    expect(isMarked(m, 4000)).toBe(true);
    expect(isMarked(m, 3999)).toBe(false);
    expect(firstUnmarked(m)).toBe(2);
    expect(mark(m, -1)).toBe(m);
    expect(mark(m, TOTAL_AYAHS)).toBe(m);
    expect(countMarked(markRange(EMPTY_MARKS, 0, TOTAL_AYAHS))).toBe(TOTAL_AYAHS);
    expect(firstUnmarked(markRange(EMPTY_MARKS, 0, TOTAL_AYAHS))).toBe(-1);
  });

  it('treats corrupt marks as empty', () => {
    expect(countMarked('zz')).toBe(0);
    expect(countMarked(mark('bad', 3))).toBe(1);
  });
});

describe('khatam schedule', () => {
  it('splits a 30 day plan into whole pages that cover the Quran once', () => {
    const schedule = planSchedule(plan(), pages);
    expect(schedule).toHaveLength(30);
    expect(schedule[0]!.fromIndex).toBe(0);
    expect(schedule.at(-1)!.toIndex).toBe(TOTAL_AYAHS);
    for (let i = 1; i < schedule.length; i++) expect(schedule[i]!.fromIndex).toBe(schedule[i - 1]!.toIndex);
    expect(schedule.reduce((sum, p) => sum + p.ayahs, 0)).toBe(TOTAL_AYAHS);
    expect(schedule.reduce((sum, p) => sum + (p.pages![1] - p.pages![0] + 1), 0)).toBe(604);
    expect(schedule[0]!.pages).toEqual([1, 20]);
    expect(schedule[0]!.date).toBe('2026-12-01');
    expect(schedule.at(-1)!.date).toBe('2026-12-30');
  });

  it('shares ayahs out when there are more days than pages', () => {
    const schedule = planSchedule(plan({ endDay: '2028-12-31' }), pages);
    expect(schedule.length).toBeGreaterThan(604);
    expect(schedule.every((p) => p.pages === null && p.ayahs > 0)).toBe(true);
    expect(schedule.reduce((sum, p) => sum + p.ayahs, 0)).toBe(TOTAL_AYAHS);
  });

  it('copes with a one day plan', () => {
    const p = plan({ endDay: '2026-12-01' });
    expect(planLength(p)).toBe(1);
    expect(planSchedule(p, pages)[0]).toMatchObject({ fromIndex: 0, toIndex: TOTAL_AYAHS, pages: [1, 604] });
    expect(planLength(plan({ endDay: '2026-11-01' }))).toBe(1);
  });
});

describe('khatam status', () => {
  it('is upcoming before the start', () => {
    expect(planStatus(plan(), pages, '2026-11-30')).toMatchObject({ state: 'upcoming', dayNumber: 0, read: 0 });
  });

  it('is on track before today’s portion is read, ahead after it, behind when a day is missed', () => {
    const schedule = planSchedule(plan(), pages);
    const day1 = planStatus(plan(), pages, '2026-12-01');
    expect(day1).toMatchObject({ state: 'on-track', dayNumber: 1, daysLeft: 30, expectedBeforeToday: 0 });
    expect(day1.today?.dayNumber).toBe(1);
    expect(day1.neededPerDay).toBe(Math.ceil(TOTAL_AYAHS / 30));

    const doneDay1 = plan({ marks: markRange(EMPTY_MARKS, 0, schedule[0]!.toIndex) });
    expect(planStatus(doneDay1, pages, '2026-12-01').state).toBe('ahead');
    expect(planStatus(doneDay1, pages, '2026-12-02').state).toBe('on-track');
    const day3 = planStatus(doneDay1, pages, '2026-12-03');
    expect(day3.state).toBe('behind');
    expect(day3.expectedBeforeToday).toBe(schedule[0]!.ayahs + schedule[1]!.ayahs);
    expect(day3.daysLeft).toBe(28);
    expect(day3.nextIndex).toBe(schedule[0]!.toIndex);
    expect(day3.projectedEnd).not.toBeNull();
  });

  it('is overdue after the end and complete once every ayah is read', () => {
    expect(planStatus(plan(), pages, '2027-01-02')).toMatchObject({ state: 'overdue', daysLeft: 0, today: null });
    const full = plan({ marks: markRange(EMPTY_MARKS, 0, TOTAL_AYAHS) });
    expect(planStatus(full, pages, '2026-12-10')).toMatchObject({ state: 'complete', remaining: 0, neededPerDay: 0, percent: 100 });
  });

  it('records reading and completion', () => {
    let p = plan({ marks: markRange(EMPTY_MARKS, 0, TOTAL_AYAHS - 1) });
    p = recordPlanRead(p, 1, 1, '2026-12-05');
    expect(p.completedDay).toBeUndefined();
    p = recordPlanRead(p, 114, 6, '2026-12-05');
    expect(p.completedDay).toBe('2026-12-05');
    expect(recordPlanRead(p, 2, 1, '2026-12-06')).toBe(p);
    expect(recordPlanRead(plan(), 1, 99, '2026-12-06').marks).toBe(EMPTY_MARKS);
  });
});

describe('weekly progress', () => {
  it('totals this week against last week', () => {
    const w = weeklyProgress(
      {
        '2026-12-09': { ayahsRead: 12, audioSeconds: 900 },
        '2026-12-05': { ayahsRead: 4, hifzReviewed: 3 },
        '2026-12-03': { ayahsRead: 50 },
        '2026-12-02': { ayahsRead: 8, audioSeconds: 59 },
        '2026-11-20': { ayahsRead: 99 },
      },
      '2026-12-09',
      10,
      10,
    );
    expect(w.days.map((d) => d.day)).toEqual([
      '2026-12-03',
      '2026-12-04',
      '2026-12-05',
      '2026-12-06',
      '2026-12-07',
      '2026-12-08',
      '2026-12-09',
    ]);
    expect(w.current).toEqual({
      ayahsRead: 66,
      audioMinutes: 15,
      activeDays: 3,
      readingGoalDays: 2,
      listeningGoalDays: 1,
      hifzReviewed: 3,
      tafsirViewed: 0,
    });
    expect(w.previous).toMatchObject({ ayahsRead: 8, audioMinutes: 0, activeDays: 1 });
    expect(w.ayahsChange).toBe(725);
    expect(w.minutesChange).toBeNull();
  });

  it('never counts goals that are switched off', () => {
    const w = weeklyProgress({ '2026-12-09': { ayahsRead: 12, audioSeconds: 900 } }, '2026-12-09', 0, 0);
    expect(w.current.readingGoalDays).toBe(0);
    expect(w.current.listeningGoalDays).toBe(0);
  });
});

describe('milestones', () => {
  it('measures each milestone and hides streaks when turned off', () => {
    const readAyahs: Record<string, number[]> = { '1': [1, 2, 3, 4, 5, 6, 7], '2': Array.from({ length: 286 }, (_, i) => i + 1) };
    const input = {
      reading: computeReadingProgress(readAyahs),
      longestStreak: 8,
      totalAudioSeconds: 3700,
      reflections: 2,
      khatamsCompleted: 0,
      hifzMastered: 0,
      streaksEnabled: true,
    };
    const result = Object.fromEntries(evaluateMilestones(input).map((m) => [m.id, m]));
    expect(result['first-surah']!.achieved).toBe(true);
    expect(result['al-baqarah']!.achieved).toBe(true);
    expect(result['ayahs-100']!.achieved).toBe(true);
    expect(result['ayahs-1000']).toMatchObject({ achieved: false, current: 293 });
    expect(result['streak-7']!.achieved).toBe(true);
    expect(result['listen-1h']!.achieved).toBe(true);
    expect(result['reflection-10']).toMatchObject({ achieved: false, current: 2 });
    expect(result['khatam-1']!.achieved).toBe(false);
    expect(evaluateMilestones({ ...input, streaksEnabled: false }).some((m) => m.group === 'streak')).toBe(false);
    expect(MILESTONES.find((m) => m.id === 'juz-amma')!.target).toBe(juzAyahCount(30));
  });
});

describe('reflection sync plan', () => {
  const local = (patch: Partial<Reflection>): Reflection => ({
    id: 'a',
    surah: 1,
    ayah: 1,
    text: 'x',
    createdAt: 1,
    updatedAt: 1,
    dirty: false,
    remoteAt: 10,
    ...patch,
  });
  const remote = (patch: Partial<RemoteNote>): RemoteNote => ({
    id: 'a',
    surahNumber: 1,
    ayahNumber: 1,
    note: 'x',
    createdAt: 1,
    updatedAt: 10,
    ...patch,
  });

  it('uploads new reflections and edits made on this device', () => {
    const p = planReflections(
      [local({ id: 'new', remoteAt: null, dirty: true }), local({ dirty: true, text: 'edited' })],
      [remote({})],
      [],
    );
    expect(p.upload.map((r) => r.id)).toEqual(['new']);
    expect(p.update.map((r) => r.id)).toEqual(['a']);
    expect(p.pull).toEqual([]);
  });

  it('pulls reflections and edits from elsewhere', () => {
    const p = planReflections([local({})], [remote({ note: 'changed', updatedAt: 20 }), remote({ id: 'b' })], []);
    expect(p.pull.map((r) => r.id).sort()).toEqual(['a', 'b']);
  });

  it('removes what was deleted elsewhere, and deletes what was deleted here', () => {
    const p = planReflections([local({})], [remote({ id: 'gone' })], ['gone']);
    expect(p.removeLocal).toEqual(['a']);
    expect(p.deleteRemote).toEqual(['gone']);
  });

  it('keeps a local edit to something deleted elsewhere', () => {
    expect(planReflections([local({ dirty: true })], [], []).upload.map((r) => r.id)).toEqual(['a']);
  });

  it('does nothing when both sides agree', () => {
    expect(planReflections([local({})], [remote({})], [])).toEqual({ upload: [], update: [], deleteRemote: [], removeLocal: [], pull: [] });
  });
});
