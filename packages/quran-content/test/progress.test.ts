import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  AYAH_COUNTS,
  HIFZ_MASTERED_STAGE,
  JUZ_COUNT,
  JUZ_STARTS,
  SURAH_COUNT,
  TOTAL_AYAHS,
  computeHifzSummary,
  computeProgressSummary,
  computeReadingProgress,
  computeStreakAndGoal,
  juzAyahCount,
  juzOfAyah,
  parseTanzilMetadata,
  type HifzItem,
} from '../src';

const today = '2026-12-09';

describe('juz metadata & boundaries', () => {
  it('matches canonical Tanzil quran-data.xml juz starts', () => {
    const xml = readFileSync(new URL('../data/quran-data.xml.txt', import.meta.url), 'utf8');
    const { juzs } = parseTanzilMetadata(xml);
    expect(JUZ_STARTS).toEqual(juzs);
  });

  it('maps ayahs to the right juz across boundaries and rejects invalid ayahs', () => {
    expect(juzOfAyah(1, 1)).toBe(1);
    expect(juzOfAyah(2, 141)).toBe(1);
    expect(juzOfAyah(2, 142)).toBe(2);
    expect(juzOfAyah(2, 252)).toBe(2);
    expect(juzOfAyah(2, 253)).toBe(3);
    expect(juzOfAyah(78, 1)).toBe(30);
    expect(juzOfAyah(114, 6)).toBe(30);

    expect(juzOfAyah(0, 1)).toBeUndefined();
    expect(juzOfAyah(115, 1)).toBeUndefined();
    expect(juzOfAyah(1, 8)).toBeUndefined();
    expect(juzOfAyah(1, 0)).toBeUndefined();
  });

  it('sums all 30 juz ayah counts to 6,236', () => {
    let sum = 0;
    for (let j = 1; j <= JUZ_COUNT; j++) {
      const count = juzAyahCount(j);
      expect(count).toBeGreaterThan(0);
      sum += count!;
    }
    expect(sum).toBe(TOTAL_AYAHS);
    expect(juzAyahCount(0)).toBeUndefined();
    expect(juzAyahCount(31)).toBeUndefined();
  });
});

describe('computeReadingProgress', () => {
  it('handles empty state cleanly', () => {
    const res = computeReadingProgress({});
    expect(res.totalAyahs).toBe(TOTAL_AYAHS);
    expect(res.readAyahs).toBe(0);
    expect(res.khatmPercentage).toBe(0);
    expect(res.surahsStarted).toBe(0);
    expect(res.surahsCompleted).toBe(0);
    expect(res.juzStarted).toBe(0);
    expect(res.juzCompleted).toBe(0);
    expect(res.surahs).toHaveLength(SURAH_COUNT);
    expect(res.juzs).toHaveLength(JUZ_COUNT);
  });

  it('deduplicates ayahs, ignores invalid entries, and tracks partial vs completed surahs', () => {
    const res = computeReadingProgress({
      1: [1, 2, 2, 3, 4, 5, 6, 7, 99], // 99 is invalid, 2 is duplicated -> 7/7
      2: [1, 2, 0, -1, 300], // only 1, 2 valid -> 2/286
      115: [1, 2], // invalid surah
    });

    expect(res.readAyahs).toBe(9);
    expect(res.surahsStarted).toBe(2);
    expect(res.surahsCompleted).toBe(1);
    expect(res.surahs[0]).toMatchObject({
      surah: 1,
      totalAyahs: 7,
      readAyahs: 7,
      percentage: 100,
      started: true,
      completed: true,
    });
    expect(res.surahs[1]).toMatchObject({
      surah: 2,
      totalAyahs: 286,
      readAyahs: 2,
      started: true,
      completed: false,
    });
  });

  it('tracks juz completion across surah boundaries (Juz 1 = Al-Fatiha + Al-Baqarah 1..141)', () => {
    const baqarahJuz1 = Array.from({ length: 141 }, (_, i) => i + 1);
    const res = computeReadingProgress({
      1: [1, 2, 3, 4, 5, 6, 7],
      2: baqarahJuz1,
    });

    expect(res.juzStarted).toBe(1);
    expect(res.juzCompleted).toBe(1);
    expect(res.juzs[0]).toMatchObject({
      juz: 1,
      totalAyahs: 148,
      readAyahs: 148,
      percentage: 100,
      started: true,
      completed: true,
    });
    expect(res.surahsCompleted).toBe(1); // Surah 2 is still partial
  });

  it('computes 100% khatm when all 6,236 ayahs are read', () => {
    const all: Record<number, number[]> = {};
    for (let s = 1; s <= SURAH_COUNT; s++) {
      all[s] = Array.from({ length: AYAH_COUNTS[s - 1]! }, (_, i) => i + 1);
    }
    const res = computeReadingProgress(all);
    expect(res.readAyahs).toBe(TOTAL_AYAHS);
    expect(res.khatmPercentage).toBe(100);
    expect(res.surahsCompleted).toBe(114);
    expect(res.juzCompleted).toBe(30);
  });
});

describe('computeHifzSummary', () => {
  it('handles empty hifz plan', () => {
    const res = computeHifzSummary({}, today);
    expect(res.totalInPlan).toBe(0);
    expect(res.dueToday).toBe(0);
    expect(res.mastered).toBe(0);
    expect(res.learning).toBe(0);
    expect(res.reviewedToday).toBe(0);
    expect(res.masteryPercentage).toBe(0);
    expect(res.surahs).toHaveLength(SURAH_COUNT);
  });

  it('classifies due, mastered, learning, reviewedToday, and per-surah counts', () => {
    const plan: Record<string, HifzItem> = {
      '1:1': { stage: HIFZ_MASTERED_STAGE, due: '2026-12-20', reviewed: today },
      '1:2': { stage: 6, due: '2026-12-01' }, // overdue & mastered
      '1:3': { stage: 2, due: today }, // due today & learning
      '112:1': { stage: 0, due: '2026-12-10', reviewed: today }, // not due, learning
      'invalid:key': { stage: 5, due: today }, // ignored
      '1:99': { stage: 5, due: today }, // invalid ayah ignored
    };

    const res = computeHifzSummary(plan, today);
    expect(res.totalInPlan).toBe(4);
    expect(res.mastered).toBe(2);
    expect(res.learning).toBe(2);
    expect(res.dueToday).toBe(2);
    expect(res.reviewedToday).toBe(2);
    expect(res.masteryPercentage).toBe(50);

    expect(res.surahs[0]).toMatchObject({
      surah: 1,
      totalAyahs: 7,
      inPlan: 3,
      mastered: 2,
      learning: 1,
      dueToday: 2,
    });
    expect(res.surahs[111]).toMatchObject({
      surah: 112,
      totalAyahs: 4,
      inPlan: 1,
      mastered: 0,
      learning: 1,
      dueToday: 0,
      percentage: 25,
    });
  });
});

describe('computeStreakAndGoal', () => {
  it('handles empty activity with 7-day and 14-day series', () => {
    const res = computeStreakAndGoal({}, 10, today);
    expect(res.todayProgress).toBe(0);
    expect(res.todayPercentage).toBe(0);
    expect(res.goalMetToday).toBe(false);
    expect(res.remainingToday).toBe(10);
    expect(res.currentStreak).toBe(0);
    expect(res.longestStreak).toBe(0);
    expect(res.totalActiveDays).toBe(0);
    expect(res.last7Days).toHaveLength(7);
    expect(res.last14Days).toHaveLength(14);
    expect(res.last7Days[0]?.day).toBe('2026-12-03');
    expect(res.last7Days[6]?.day).toBe(today);
    expect(res.last14Days[0]?.day).toBe('2026-11-26');
  });

  it('keeps current streak alive if yesterday was active and today has no activity yet', () => {
    const res = computeStreakAndGoal(
      {
        '2026-12-06': { ayahsRead: 5 },
        '2026-12-07': { hifzReviewed: 3 },
        '2026-12-08': { tafsirViewed: 1 },
      },
      10,
      today,
    );
    expect(res.currentStreak).toBe(3);
    expect(res.longestStreak).toBe(3);
    expect(res.todayProgress).toBe(0);
  });

  it('computes longest streak across gaps and today goal completion', () => {
    const res = computeStreakAndGoal(
      {
        // 4-day streak in Nov
        '2026-11-20': { ayahsRead: 10 },
        '2026-11-21': { ayahsRead: 12 },
        '2026-11-22': { audioSeconds: 120 },
        '2026-11-23': { aiExplained: 1 },
        // gap on 2026-11-24..2026-12-07
        // 2-day current streak
        '2026-12-08': { ayahsRead: 4 },
        '2026-12-09': { ayahsRead: 12, hifzReviewed: 2 },
        // future date should not count
        '2026-12-10': { ayahsRead: 20 },
      },
      10,
      today,
    );
    expect(res.currentStreak).toBe(2);
    expect(res.longestStreak).toBe(4);
    expect(res.totalActiveDays).toBe(6);
    expect(res.todayProgress).toBe(12);
    expect(res.todayPercentage).toBe(100);
    expect(res.goalMetToday).toBe(true);
    expect(res.remainingToday).toBe(0);
    expect(res.last7Days[6]?.metTarget).toBe(true);
    expect(res.last7Days[5]?.metTarget).toBe(false);
  });
});

describe('computeProgressSummary', () => {
  it('aggregates all features and falls back to dailyActivity sums when totals are omitted', () => {
    const res = computeProgressSummary({
      today,
      dailyTarget: 15,
      readAyahs: { 1: [1, 2, 3] },
      hifz: { '1:1': { stage: 4, due: '2026-12-15' } },
      dailyActivity: {
        '2026-12-08': { ayahsRead: 5, tafsirViewed: 2, audioSeconds: 90, aiExplained: 1 },
        '2026-12-09': { ayahsRead: 3, tafsirViewed: 1, audioSeconds: 30, aiExplained: 2 },
      },
      bookmarksCount: 4,
      downloadedTranslationsCount: 2,
      savedRecitationsCount: 6,
    });

    expect(res.reading.readAyahs).toBe(3);
    expect(res.hifz.mastered).toBe(1);
    expect(res.streaks.currentStreak).toBe(2);
    expect(res.streaks.todayProgress).toBe(3);
    expect(res.streaks.remainingToday).toBe(12);
    expect(res.tafsir).toEqual({ totalViewed: 3, todayViewed: 1 });
    expect(res.aiStudy).toEqual({ totalExplained: 3, todayExplained: 2 });
    expect(res.recitation).toEqual({ savedSurahs: 6, totalAudioSeconds: 120, todayAudioSeconds: 30 });
    expect(res.translations).toEqual({ downloadedCount: 2 });
    expect(res.bookmarks).toEqual({ count: 4 });
  });
});
