/**
 * Pure, deterministic progress & summary calculations across Quran reading,
 * Hifz memorisation, daily streaks/goals, and cross-feature study activity.
 */
import { addDays, type HifzItem } from './hifz';
import { AYAH_COUNTS, JUZ_COUNT, SURAH_COUNT, TOTAL_AYAHS, ayahCount, isValidAyah } from './reference';
import type { Start } from './tanzil';

/**
 * Canonical 30 Juz start positions (matching Tanzil quran-data.xml).
 * Embedded as a static table so progress helpers stay pure and synchronous.
 */
export const JUZ_STARTS: readonly Start[] = [
  { index: 1, surah: 1, ayah: 1 },
  { index: 2, surah: 2, ayah: 142 },
  { index: 3, surah: 2, ayah: 253 },
  { index: 4, surah: 3, ayah: 93 },
  { index: 5, surah: 4, ayah: 24 },
  { index: 6, surah: 4, ayah: 148 },
  { index: 7, surah: 5, ayah: 82 },
  { index: 8, surah: 6, ayah: 111 },
  { index: 9, surah: 7, ayah: 88 },
  { index: 10, surah: 8, ayah: 41 },
  { index: 11, surah: 9, ayah: 93 },
  { index: 12, surah: 11, ayah: 6 },
  { index: 13, surah: 12, ayah: 53 },
  { index: 14, surah: 15, ayah: 1 },
  { index: 15, surah: 17, ayah: 1 },
  { index: 16, surah: 18, ayah: 75 },
  { index: 17, surah: 21, ayah: 1 },
  { index: 18, surah: 23, ayah: 1 },
  { index: 19, surah: 25, ayah: 21 },
  { index: 20, surah: 27, ayah: 56 },
  { index: 21, surah: 29, ayah: 46 },
  { index: 22, surah: 33, ayah: 31 },
  { index: 23, surah: 36, ayah: 28 },
  { index: 24, surah: 39, ayah: 32 },
  { index: 25, surah: 41, ayah: 47 },
  { index: 26, surah: 46, ayah: 1 },
  { index: 27, surah: 51, ayah: 31 },
  { index: 28, surah: 58, ayah: 1 },
  { index: 29, surah: 67, ayah: 1 },
  { index: 30, surah: 78, ayah: 1 },
];

/** Stage threshold (14+ day interval) at which a Hifz ayah is considered mastered. */
export const HIFZ_MASTERED_STAGE = 4;

/** Returns the 1-based Juz number (1..30) containing the given ayah, or undefined if invalid. */
export function juzOfAyah(surah: number, ayah: number): number | undefined {
  if (!isValidAyah(surah, ayah)) return undefined;
  let result = 1;
  for (const start of JUZ_STARTS) {
    if (start.surah > surah || (start.surah === surah && start.ayah > ayah)) break;
    result = start.index;
  }
  return result;
}

const JUZ_AYAH_COUNTS: readonly number[] = (() => {
  const counts = Array.from({ length: JUZ_COUNT }, () => 0);
  for (let surah = 1; surah <= SURAH_COUNT; surah++) {
    const total = AYAH_COUNTS[surah - 1]!;
    for (let ayah = 1; ayah <= total; ayah++) {
      const juz = juzOfAyah(surah, ayah)!;
      counts[juz - 1]! += 1;
    }
  }
  return counts;
})();

/** Total number of ayahs in a Juz (1..30), or undefined if out of range. */
export function juzAyahCount(juz: number): number | undefined {
  return Number.isInteger(juz) ? JUZ_AYAH_COUNTS[juz - 1] : undefined;
}

const pct = (part: number, total: number): number =>
  total > 0 ? Math.min(100, Math.max(0, (part / total) * 100)) : 0;

export interface SurahProgress {
  surah: number;
  totalAyahs: number;
  readAyahs: number;
  percentage: number;
  started: boolean;
  completed: boolean;
}

export interface JuzProgress {
  juz: number;
  totalAyahs: number;
  readAyahs: number;
  percentage: number;
  started: boolean;
  completed: boolean;
}

export interface ReadingProgress {
  totalAyahs: number;
  readAyahs: number;
  khatmPercentage: number;
  totalSurahs: number;
  surahsStarted: number;
  surahsCompleted: number;
  totalJuz: number;
  juzStarted: number;
  juzCompleted: number;
  surahs: SurahProgress[];
  juzs: JuzProgress[];
}

/**
 * Computes overall Quran reading progress from a map of surah -> read ayah numbers.
 * Deduplicates ayahs and ignores invalid surah/ayah numbers.
 */
export function computeReadingProgress(
  readAyahsMap: Record<string | number, readonly number[]> = {},
): ReadingProgress {
  const surahSets: Set<number>[] = Array.from({ length: SURAH_COUNT }, () => new Set<number>());

  for (const [rawSurah, ayahs] of Object.entries(readAyahsMap)) {
    const surah = Number(rawSurah);
    const maxAyah = ayahCount(surah);
    if (maxAyah === undefined || !Array.isArray(ayahs)) continue;
    const set = surahSets[surah - 1]!;
    for (const ayah of ayahs) {
      if (Number.isInteger(ayah) && ayah >= 1 && ayah <= maxAyah) {
        set.add(ayah);
      }
    }
  }

  const juzReadCounts = Array.from({ length: JUZ_COUNT }, () => 0);
  let totalRead = 0;

  const surahs: SurahProgress[] = surahSets.map((set, idx) => {
    const surah = idx + 1;
    const totalAyahs = AYAH_COUNTS[idx]!;
    const readCount = set.size;
    totalRead += readCount;
    for (const ayah of set) {
      const juz = juzOfAyah(surah, ayah)!;
      juzReadCounts[juz - 1]! += 1;
    }
    return {
      surah,
      totalAyahs,
      readAyahs: readCount,
      percentage: pct(readCount, totalAyahs),
      started: readCount > 0,
      completed: readCount === totalAyahs,
    };
  });

  const juzs: JuzProgress[] = JUZ_AYAH_COUNTS.map((totalAyahs, idx) => {
    const readCount = juzReadCounts[idx]!;
    return {
      juz: idx + 1,
      totalAyahs,
      readAyahs: readCount,
      percentage: pct(readCount, totalAyahs),
      started: readCount > 0,
      completed: readCount === totalAyahs,
    };
  });

  return {
    totalAyahs: TOTAL_AYAHS,
    readAyahs: totalRead,
    khatmPercentage: pct(totalRead, TOTAL_AYAHS),
    totalSurahs: SURAH_COUNT,
    surahsStarted: surahs.filter((s) => s.started).length,
    surahsCompleted: surahs.filter((s) => s.completed).length,
    totalJuz: JUZ_COUNT,
    juzStarted: juzs.filter((j) => j.started).length,
    juzCompleted: juzs.filter((j) => j.completed).length,
    surahs,
    juzs,
  };
}

export interface SurahHifzProgress {
  surah: number;
  totalAyahs: number;
  inPlan: number;
  mastered: number;
  learning: number;
  dueToday: number;
  percentage: number;
}

export interface HifzSummary {
  totalInPlan: number;
  dueToday: number;
  mastered: number;
  learning: number;
  reviewedToday: number;
  masteryPercentage: number;
  surahs: SurahHifzProgress[];
}

/**
 * Computes Hifz memorisation summary across all items in the plan.
 * Items with `stage >= HIFZ_MASTERED_STAGE` are counted as mastered; others are learning.
 */
export function computeHifzSummary(
  hifz: Record<string, HifzItem> = {},
  today: string,
): HifzSummary {
  const perSurah = Array.from({ length: SURAH_COUNT }, (_, idx) => ({
    surah: idx + 1,
    totalAyahs: AYAH_COUNTS[idx]!,
    inPlan: 0,
    mastered: 0,
    learning: 0,
    dueToday: 0,
  }));

  let totalInPlan = 0;
  let dueToday = 0;
  let mastered = 0;
  let learning = 0;
  let reviewedToday = 0;

  for (const [key, item] of Object.entries(hifz)) {
    const parts = key.split(':');
    if (parts.length !== 2) continue;
    const surah = Number(parts[0]);
    const ayah = Number(parts[1]);
    if (!isValidAyah(surah, ayah) || !item) continue;

    const bucket = perSurah[surah - 1]!;
    totalInPlan += 1;
    bucket.inPlan += 1;

    if (item.stage >= HIFZ_MASTERED_STAGE) {
      mastered += 1;
      bucket.mastered += 1;
    } else {
      learning += 1;
      bucket.learning += 1;
    }

    if (item.due <= today) {
      dueToday += 1;
      bucket.dueToday += 1;
    }

    if (item.reviewed === today) {
      reviewedToday += 1;
    }
  }

  return {
    totalInPlan,
    dueToday,
    mastered,
    learning,
    reviewedToday,
    masteryPercentage: pct(mastered, totalInPlan),
    surahs: perSurah.map((s) => ({
      ...s,
      percentage: pct(s.inPlan, s.totalAyahs),
    })),
  };
}

export interface DailyActivity {
  ayahsRead: number;
  hifzReviewed: number;
  tafsirViewed: number;
  audioSeconds: number;
  aiExplained: number;
}

export type DailyActivityInput = Partial<DailyActivity>;

export interface DailyActivitySeriesItem extends DailyActivity {
  day: string;
  totalActions: number;
  metTarget: boolean;
}

export interface StreakAndGoalSummary {
  today: string;
  dailyTarget: number;
  todayProgress: number;
  todayPercentage: number;
  goalMetToday: boolean;
  remainingToday: number;
  currentStreak: number;
  longestStreak: number;
  totalActiveDays: number;
  last7Days: DailyActivitySeriesItem[];
  last14Days: DailyActivitySeriesItem[];
}

const normalizeActivity = (entry?: DailyActivityInput): DailyActivity => ({
  ayahsRead: Math.max(0, entry?.ayahsRead ?? 0),
  hifzReviewed: Math.max(0, entry?.hifzReviewed ?? 0),
  tafsirViewed: Math.max(0, entry?.tafsirViewed ?? 0),
  audioSeconds: Math.max(0, entry?.audioSeconds ?? 0),
  aiExplained: Math.max(0, entry?.aiExplained ?? 0),
});

const isDayActive = (a: DailyActivity): boolean =>
  a.ayahsRead > 0 || a.hifzReviewed > 0 || a.tafsirViewed > 0 || a.aiExplained > 0 || a.audioSeconds > 0;

const isValidDayKey = (day: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(day);

function buildSeries(
  dailyActivity: Record<string, DailyActivityInput>,
  dailyTarget: number,
  today: string,
  days: number,
): DailyActivitySeriesItem[] {
  const result: DailyActivitySeriesItem[] = [];
  for (let offset = days - 1; offset >= 0; offset--) {
    const day = addDays(today, -offset);
    const a = normalizeActivity(dailyActivity[day]);
    const totalActions =
      a.ayahsRead + a.hifzReviewed + a.tafsirViewed + a.aiExplained + Math.floor(a.audioSeconds / 60);
    result.push({
      day,
      ...a,
      totalActions,
      metTarget: dailyTarget > 0 ? a.ayahsRead >= dailyTarget : isDayActive(a),
    });
  }
  return result;
}

/**
 * Computes daily goal progress, current/longest streaks, and 7-day / 14-day activity series.
 * Current streak counts consecutive active days ending today, or ending yesterday if today has no activity yet.
 */
export function computeStreakAndGoal(
  dailyActivity: Record<string, DailyActivityInput> = {},
  dailyTarget: number,
  today: string,
): StreakAndGoalSummary {
  const safeTarget = Math.max(0, Number.isFinite(dailyTarget) ? dailyTarget : 0);
  const todayEntry = normalizeActivity(dailyActivity[today]);
  const todayProgress = todayEntry.ayahsRead;
  const todayPercentage = safeTarget > 0 ? pct(todayProgress, safeTarget) : todayProgress > 0 ? 100 : 0;
  const goalMetToday = safeTarget > 0 ? todayProgress >= safeTarget : todayProgress > 0;
  const remainingToday = Math.max(0, safeTarget - todayProgress);

  const activeDaysSet = new Set<string>();
  for (const [day, entry] of Object.entries(dailyActivity)) {
    if (!isValidDayKey(day) || day > today) continue;
    if (isDayActive(normalizeActivity(entry))) {
      activeDaysSet.add(day);
    }
  }

  let currentStreak = 0;
  let cursor = activeDaysSet.has(today) ? today : addDays(today, -1);
  while (activeDaysSet.has(cursor)) {
    currentStreak += 1;
    cursor = addDays(cursor, -1);
  }

  const sortedActiveDays = [...activeDaysSet].sort();
  let longestStreak = 0;
  let run = 0;
  let prevDay: string | null = null;
  for (const day of sortedActiveDays) {
    if (prevDay !== null && addDays(prevDay, 1) === day) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longestStreak) longestStreak = run;
    prevDay = day;
  }

  const last14Days = buildSeries(dailyActivity, safeTarget, today, 14);
  const last7Days = last14Days.slice(7);

  return {
    today,
    dailyTarget: safeTarget,
    todayProgress,
    todayPercentage,
    goalMetToday,
    remainingToday,
    currentStreak,
    longestStreak,
    totalActiveDays: activeDaysSet.size,
    last7Days,
    last14Days,
  };
}

export interface ProgressInput {
  readAyahs?: Record<string | number, readonly number[]>;
  hifz?: Record<string, HifzItem>;
  dailyActivity?: Record<string, DailyActivityInput>;
  dailyTarget?: number;
  today: string;
  bookmarksCount?: number;
  downloadedTranslationsCount?: number;
  savedRecitationsCount?: number;
  totalTafsirViewed?: number;
  totalAiExplained?: number;
  totalAudioSeconds?: number;
}

export interface ProgressSummary {
  reading: ReadingProgress;
  hifz: HifzSummary;
  streaks: StreakAndGoalSummary;
  tafsir: {
    totalViewed: number;
    todayViewed: number;
  };
  aiStudy: {
    totalExplained: number;
    todayExplained: number;
  };
  recitation: {
    savedSurahs: number;
    totalAudioSeconds: number;
    todayAudioSeconds: number;
  };
  translations: {
    downloadedCount: number;
  };
  bookmarks: {
    count: number;
  };
}

/**
 * Aggregates progress across all Noor features: reading, hifz, streaks/goals,
 * tafsir, AI study, recitation/audio, translations, and bookmarks.
 */
export function computeProgressSummary(input: ProgressInput): ProgressSummary {
  const dailyActivity = input.dailyActivity ?? {};
  const reading = computeReadingProgress(input.readAyahs);
  const hifz = computeHifzSummary(input.hifz, input.today);
  const streaks = computeStreakAndGoal(dailyActivity, input.dailyTarget ?? 10, input.today);

  let summedTafsir = 0;
  let summedAi = 0;
  let summedAudio = 0;
  for (const entry of Object.values(dailyActivity)) {
    const a = normalizeActivity(entry);
    summedTafsir += a.tafsirViewed;
    summedAi += a.aiExplained;
    summedAudio += a.audioSeconds;
  }

  const todayActivity = normalizeActivity(dailyActivity[input.today]);

  return {
    reading,
    hifz,
    streaks,
    tafsir: {
      totalViewed: Math.max(0, input.totalTafsirViewed ?? 0, summedTafsir),
      todayViewed: todayActivity.tafsirViewed,
    },
    aiStudy: {
      totalExplained: Math.max(0, input.totalAiExplained ?? 0, summedAi),
      todayExplained: todayActivity.aiExplained,
    },
    recitation: {
      savedSurahs: Math.max(0, input.savedRecitationsCount ?? 0),
      totalAudioSeconds: Math.max(0, input.totalAudioSeconds ?? 0, summedAudio),
      todayAudioSeconds: todayActivity.audioSeconds,
    },
    translations: {
      downloadedCount: Math.max(0, input.downloadedTranslationsCount ?? 0),
    },
    bookmarks: {
      count: Math.max(0, input.bookmarksCount ?? 0),
    },
  };
}
