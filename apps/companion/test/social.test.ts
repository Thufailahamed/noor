import { describe, expect, it } from 'vitest';
import {
  checkinDays,
  checkinOpen,
  circleSummary,
  formatCode,
  initials,
  inviteLink,
  juzActions,
  juzState,
  nextFree,
  portions,
  type CircleDetail,
} from '../src/circle-logic';
import { checkinMonth, checkinSummary, isCheckedIn, mergeFast, tickCount } from '../src/ramadan-checkin';
import { ASPECT, CARD_FORMATS, cardHeight, fitText, formatFor, needsSystemFont, visibleLength } from '../src/share-card-layout';

const ME = 'm-me';
const OTHER = 'm-other';

function detail(over: Partial<CircleDetail> = {}, role: 'owner' | 'member' = 'member'): CircleDetail {
  return {
    circle: {
      id: 'c1',
      name: 'Family',
      kind: 'khatam',
      inviteCode: 'K7QM3XPA',
      hijriYear: null,
      startDay: null,
      endDay: null,
      round: 1,
      roundsCompleted: 0,
      createdAt: 0,
    },
    me: { memberId: ME, role, displayName: 'Me' },
    members: [
      { id: OTHER, displayName: 'Umm Yusuf', role: role === 'owner' ? 'member' : 'owner', joinedAt: 1 },
      { id: ME, displayName: 'Me', role, joinedAt: 2 },
    ],
    juz: Array.from({ length: 30 }, (_, i) => ({ juz: i + 1, memberId: null, completed: false, completedAt: null })),
    checkins: {},
    ...over,
  };
}

const withJuz = (d: CircleDetail, changes: Record<number, { memberId: string | null; completed?: boolean }>) => ({
  ...d,
  juz: d.juz.map((j) => (changes[j.juz] ? { ...j, ...changes[j.juz], completed: changes[j.juz]!.completed ?? false } : j)),
});

describe('circle logic', () => {
  it('describes each juz from the reader’s side', () => {
    const d = withJuz(detail(), { 1: { memberId: ME }, 2: { memberId: ME, completed: true }, 3: { memberId: OTHER }, 4: { memberId: OTHER, completed: true } });
    expect(d.juz.slice(0, 5).map((j) => juzState(d, j))).toEqual(['mine', 'mine-done', 'taken', 'done', 'free']);
  });

  it('offers members only what the API allows them', () => {
    const d = withJuz(detail(), { 1: { memberId: ME }, 2: { memberId: OTHER }, 3: { memberId: OTHER, completed: true }, 4: { memberId: ME, completed: true } });
    expect(juzActions(d, d.juz[0]!)).toEqual(['read', 'complete', 'release']);
    expect(juzActions(d, d.juz[1]!)).toEqual(['read']);
    expect(juzActions(d, d.juz[2]!)).toEqual(['read']);
    expect(juzActions(d, d.juz[3]!)).toEqual(['read', 'uncomplete']);
    expect(juzActions(d, d.juz[4]!)).toEqual(['read', 'claim', 'complete']);
  });

  it('lets the owner manage anyone’s juz and give juz away', () => {
    const d = withJuz(detail({}, 'owner'), { 2: { memberId: OTHER }, 3: { memberId: OTHER, completed: true } });
    expect(juzActions(d, d.juz[1]!)).toEqual(['read', 'complete', 'release', 'assign']);
    expect(juzActions(d, d.juz[2]!)).toEqual(['read', 'uncomplete']);
    expect(juzActions(d, d.juz[0]!)).toEqual(['read', 'claim', 'complete', 'assign']);
    // Alone in the circle there is nobody to give it to.
    const alone = { ...d, members: d.members.filter((m) => m.id === ME) };
    expect(juzActions(alone, alone.juz[0]!)).not.toContain('assign');
  });

  it('sums up the round and the reader’s own portion', () => {
    const d = withJuz(detail(), { 1: { memberId: ME }, 2: { memberId: ME, completed: true }, 3: { memberId: OTHER }, 4: { memberId: null, completed: true } });
    expect(circleSummary(d)).toMatchObject({ done: 2, taken: 2, free: 26, complete: false, myOpen: [1], myDone: [2] });
    expect(nextFree(d)).toBe(5);
    const all = withJuz(detail(), Object.fromEntries(Array.from({ length: 30 }, (_, i) => [i + 1, { memberId: OTHER, completed: true }])));
    expect(circleSummary(all).complete).toBe(true);
    expect(nextFree(all)).toBeNull();
  });

  it('lists portions in join order, with juz read by people who left', () => {
    const d = withJuz(detail(), { 7: { memberId: OTHER, completed: true }, 8: { memberId: ME }, 9: { memberId: null, completed: true } });
    const { list, former } = portions(d);
    expect(list.map((x) => x.member.id)).toEqual([OTHER, ME]);
    expect(list[0]).toMatchObject({ done: [7], open: [] });
    expect(list[1]).toMatchObject({ done: [], open: [8] });
    expect(former).toEqual([9]);
  });

  it('builds the Ramadan month and knows when check-ins are open', () => {
    const d = detail({
      circle: { ...detail().circle, kind: 'ramadan', startDay: '2027-02-08', endDay: '2027-03-09' },
      checkins: { '2027-02-08': [ME, OTHER], '2027-02-09': [OTHER] },
    });
    const days = checkinDays(d, '2027-02-09');
    expect(days).toHaveLength(30);
    expect(days[0]).toMatchObject({ night: 1, count: 2, me: true, future: false });
    expect(days[1]).toMatchObject({ night: 2, count: 1, me: false, today: true });
    expect(days[2]!.future).toBe(true);
    expect(days[29]!.day).toBe('2027-03-09');
    expect(checkinOpen(d, '2027-02-09')).toBe(true);
    expect(checkinOpen(d, '2027-03-10')).toBe(false);
    expect(checkinOpen(detail(), '2027-02-09')).toBe(false);
  });

  it('formats codes, links and initials', () => {
    expect(formatCode('K7QM3XPA')).toBe('K7QM-3XPA');
    expect(inviteLink('K7QM3XPA')).toBe('noorcompanion://circles/join?code=K7QM3XPA');
    expect(initials('Umm Yusuf')).toBe('UY');
    expect(initials('aisha')).toBe('AI');
    expect(initials('عائشة')).toBe('عا');
    expect(initials('  ')).toBe('?');
  });
});

describe('Ramadan check-in', () => {
  const days = ['2027-02-08', '2027-02-09', '2027-02-10', '2027-02-11', '2027-02-12'].map((day, i) => ({ night: i + 1, day }));

  it('counts ticks', () => {
    expect(tickCount({ quran: true, dua: true })).toBe(2);
    expect(isCheckedIn({})).toBe(false);
    expect(isCheckedIn(undefined)).toBe(false);
  });

  it('takes the fast from the fasting log', () => {
    const merged = mergeFast(
      { '2027-02-08': { quran: true }, '2027-02-09': { fast: true } },
      { '2027-02-08': { kind: 'ramadan', status: 'fasted' }, '2027-02-10': { kind: 'ramadan', status: 'missed' }, '2027-02-11': { kind: 'ramadan', status: 'fasted' } },
    );
    expect(merged['2027-02-08']).toEqual({ quran: true, fast: true });
    // The log is the truth: a fast removed there is no longer ticked.
    expect(merged['2027-02-09']).toBeUndefined();
    expect(merged['2027-02-10']).toBeUndefined();
    expect(merged['2027-02-11']).toEqual({ fast: true });
  });

  it('summarises the month without breaking the run before today’s check-in', () => {
    expect(days.map((d) => d.day)).toEqual(['2027-02-08', '2027-02-09', '2027-02-10', '2027-02-11', '2027-02-12']);
    const checkins = { '2027-02-08': { quran: true }, '2027-02-10': { quran: true }, '2027-02-11': { dua: true, qiyam: true } };
    expect(checkinSummary(days, checkins, '2027-02-12')).toEqual({ checked: 3, elapsed: 5, run: 2 });
    expect(checkinSummary(days, { ...checkins, '2027-02-12': { fast: true } }, '2027-02-12').run).toBe(3);
    expect(checkinSummary(days, checkins, '2027-02-01')).toEqual({ checked: 0, elapsed: 0, run: 0 });
    const month = checkinMonth(days, checkins, '2027-02-11');
    expect(month.map((d) => d.ticks)).toEqual([1, 0, 1, 2, 0]);
    expect(month[3]!.today).toBe(true);
    expect(month[4]!.future).toBe(true);
  });
});

describe('share card layout', () => {
  const short = 'قُلْ هُوَ ٱللَّهُ أَحَدٌ';
  const long = 'ب'.repeat(1200);

  it('ignores vowel marks when measuring Arabic', () => {
    expect(visibleLength(short)).toBeLessThan(short.length);
    expect(visibleLength('ٱللَّهُ')).toBe(4);
  });

  it('keeps short ayahs large and shrinks long ones', () => {
    const big = fitText({ arabic: short }, 'square');
    expect(big.fits).toBe(true);
    expect(big.arabicSize).toBe(34);
    const medium = fitText({ arabic: 'ب'.repeat(300), meaning: 'm'.repeat(300) }, 'portrait');
    expect(medium.arabicSize).toBeLessThan(34);
    expect(medium.arabicSize).toBeGreaterThanOrEqual(15);
    expect(medium.meaningSize).toBeGreaterThanOrEqual(10.5);
  });

  it('moves to a taller card rather than cutting the text', () => {
    expect(formatFor({ arabic: short }, 'square')).toBe('square');
    expect(formatFor({ arabic: 'ب'.repeat(320), meaning: 'm'.repeat(400) }, 'square')).not.toBe('square');
    expect(formatFor({ arabic: long }, 'square')).toBe('story');
    // Never shorter than what was chosen.
    expect(formatFor({ arabic: short }, 'story')).toBe('story');
  });

  it('uses the platform sizes', () => {
    expect(CARD_FORMATS.map((f) => cardHeight(f) / 360)).toEqual(CARD_FORMATS.map((f) => ASPECT[f]));
    expect(cardHeight('story')).toBe(640);
  });

  it('knows which text needs a system font', () => {
    expect(needsSystemFont('In the name of Allah, the Entirely Merciful')).toBe(false);
    expect(needsSystemFont('Açúcar — “quoted”')).toBe(false);
    expect(needsSystemFont('اللہ کے نام سے')).toBe(true);
    expect(needsSystemFont('அல்லாஹ்வின்')).toBe(true);
  });
});
