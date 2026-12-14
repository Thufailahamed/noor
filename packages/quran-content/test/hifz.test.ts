import { describe, expect, it } from 'vitest';
import { addDays, addHifz, dueHifz, localDay, reviewHifz, type HifzItem } from '../src';

const today = '2026-12-09';
const fresh: HifzItem = { stage: 0, due: today };

describe('hifz schedule', () => {
  it('lengthens the gap with each good recall and then stays at the longest', () => {
    let item = fresh;
    let day = today;
    const gaps: number[] = [];
    for (let i = 0; i < 8; i++) {
      item = reviewHifz(item, 'good', day);
      gaps.push((Date.parse(item.due) - Date.parse(day)) / 86_400_000);
      day = item.due;
    }
    expect(gaps).toEqual([1, 3, 7, 14, 30, 60, 60, 60]);
  });

  it('steps back after a hard recall and restarts after a forgotten one', () => {
    const learnt: HifzItem = { stage: 3, due: today };
    expect(reviewHifz(learnt, 'hard', today)).toEqual({ stage: 2, due: '2026-12-10', reviewed: today });
    expect(reviewHifz(learnt, 'again', today)).toEqual({ stage: 0, due: today, reviewed: today });
    expect(reviewHifz(fresh, 'hard', today).stage).toBe(0);
  });

  it('counts calendar days across months, years and leap days', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(localDay(new Date(2027, 0, 5, 23, 59))).toBe('2027-01-05');
  });

  it('adds a range without resetting progress, and rejects ayahs that do not exist', () => {
    const kept: HifzItem = { stage: 4, due: '2027-01-01', reviewed: today };
    const items = addHifz({ '1:2': kept }, 1, 1, 3, today);
    expect(items['1:2']).toBe(kept);
    expect(Object.keys(items).sort()).toEqual(['1:1', '1:2', '1:3']);
    expect(addHifz(items, 1, 5, 8, today)).toBe(items);
    expect(addHifz(items, 1, 3, 2, today)).toBe(items);
    expect(addHifz(items, 115, 1, 1, today)).toBe(items);
  });

  it('lists what is due in mushaf order', () => {
    const items = { '2:10': fresh, '2:2': fresh, '1:7': { stage: 1, due: '2026-12-01' }, '1:1': { stage: 1, due: '2026-12-10' } };
    expect(dueHifz(items, today).map((e) => `${e.surah}:${e.ayah}`)).toEqual(['1:7', '2:2', '2:10']);
  });
});
