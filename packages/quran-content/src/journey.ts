/**
 * Personal Quran journey: khatam plans, weekly progress, milestones and reflection sync planning.
 * Pure and deterministic; the app keeps the state and passes it in.
 */
import { addDays } from './hifz';
import type { DailyActivityInput, ReadingProgress } from './progress';
import { AYAH_COUNTS, SURAH_COUNT, TOTAL_AYAHS, isValidAyah } from './reference';
import type { Start } from './tanzil';

// Ayah positions in mushaf order, 0 to 6235.

const OFFSETS: readonly number[] = (() => {
  const offsets: number[] = [];
  let sum = 0;
  for (const count of AYAH_COUNTS) {
    offsets.push(sum);
    sum += count;
  }
  return offsets;
})();

/** Position of an ayah in the whole Quran, or -1 if it does not exist. */
export function ayahIndex(surah: number, ayah: number): number {
  return isValidAyah(surah, ayah) ? OFFSETS[surah - 1]! + ayah - 1 : -1;
}

export function refAtIndex(index: number): { surah: number; ayah: number } {
  const i = Math.max(0, Math.min(TOTAL_AYAHS - 1, Math.floor(index)));
  let lo = 0;
  let hi = SURAH_COUNT - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (OFFSETS[mid]! <= i) lo = mid;
    else hi = mid - 1;
  }
  return { surah: lo + 1, ayah: i - OFFSETS[lo]! + 1 };
}

// Read marks: one bit per ayah, as hex (1559 characters), small enough to keep per plan.

const HEX_LENGTH = Math.ceil(TOTAL_AYAHS / 4);
export const EMPTY_MARKS = '0'.repeat(HEX_LENGTH);

const validMarks = (marks: string) => (marks.length === HEX_LENGTH && /^[0-9a-f]*$/.test(marks) ? marks : EMPTY_MARKS);

export function isMarked(marks: string, index: number): boolean {
  if (index < 0 || index >= TOTAL_AYAHS) return false;
  const nibble = parseInt(validMarks(marks)[index >> 2]!, 16);
  return ((nibble >> (index & 3)) & 1) === 1;
}

export function mark(marks: string, index: number): string {
  if (index < 0 || index >= TOTAL_AYAHS) return marks;
  const safe = validMarks(marks);
  const at = index >> 2;
  const nibble = parseInt(safe[at]!, 16) | (1 << (index & 3));
  const next = nibble.toString(16);
  return safe[at] === next ? safe : safe.slice(0, at) + next + safe.slice(at + 1);
}

const BITS = [0, 1, 1, 2, 1, 2, 2, 3, 1, 2, 2, 3, 2, 3, 3, 4];

/** Marked ayahs in [from, to). */
export function countMarked(marks: string, from = 0, to = TOTAL_AYAHS): number {
  const safe = validMarks(marks);
  const start = Math.max(0, from);
  const end = Math.min(TOTAL_AYAHS, to);
  let count = 0;
  let i = start;
  while (i < end && i & 3) count += isMarked(safe, i++) ? 1 : 0;
  while (i + 4 <= end) {
    count += BITS[parseInt(safe[i >> 2]!, 16)]!;
    i += 4;
  }
  while (i < end) count += isMarked(safe, i++) ? 1 : 0;
  return count;
}

export function firstUnmarked(marks: string, from = 0): number {
  for (let i = Math.max(0, from); i < TOTAL_AYAHS; i++) if (!isMarked(marks, i)) return i;
  return -1;
}

// Khatam plans.

export type PlanKind = 'khatam' | 'ramadan';

export interface KhatamPlan {
  id: string;
  kind: PlanKind;
  /** First and last calendar day of the plan, inclusive. */
  startDay: string;
  endDay: string;
  marks: string;
  createdAt: number;
  /** Day the last unread ayah was read. */
  completedDay?: string;
  /** For a Ramadan plan, the Hijri year. */
  hijriYear?: number;
}

export const dayDiff = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

export const planLength = (plan: Pick<KhatamPlan, 'startDay' | 'endDay'>) => Math.max(1, dayDiff(plan.startDay, plan.endDay) + 1);

export interface Portion {
  /** 1-based day of the plan. */
  dayNumber: number;
  date: string;
  /** Ayah range [fromIndex, toIndex). */
  fromIndex: number;
  toIndex: number;
  /** Mushaf pages covered, when the plan is split by page. */
  pages: [number, number] | null;
  ayahs: number;
  read: number;
  done: boolean;
}

/**
 * The daily portions. Whole mushaf pages per day when there are at least as many pages as days, so each
 * day starts at the top of a page; otherwise the ayahs are shared out evenly.
 */
export function planSchedule(plan: KhatamPlan, pages: readonly Start[]): Portion[] {
  const days = planLength(plan);
  const pageStarts = pages.map((p) => ayahIndex(p.surah, p.ayah));
  const byPage = pageStarts.length > 0 && pageStarts.every((i) => i >= 0) && days <= pageStarts.length;
  const portions: Portion[] = [];
  for (let d = 0; d < days; d++) {
    let fromIndex: number;
    let toIndex: number;
    let range: [number, number] | null = null;
    if (byPage) {
      const P = pageStarts.length;
      const first = Math.floor((d * P) / days);
      const end = Math.floor(((d + 1) * P) / days);
      fromIndex = pageStarts[first]!;
      toIndex = end < P ? pageStarts[end]! : TOTAL_AYAHS;
      range = [first + 1, end];
    } else {
      fromIndex = Math.floor((d * TOTAL_AYAHS) / days);
      toIndex = Math.floor(((d + 1) * TOTAL_AYAHS) / days);
    }
    const ayahs = toIndex - fromIndex;
    const read = countMarked(plan.marks, fromIndex, toIndex);
    portions.push({
      dayNumber: d + 1,
      date: addDays(plan.startDay, d),
      fromIndex,
      toIndex,
      pages: range,
      ayahs,
      read,
      done: read >= ayahs,
    });
  }
  return portions;
}

export type PlanState = 'upcoming' | 'ahead' | 'on-track' | 'behind' | 'complete' | 'overdue';

export interface PlanStatus {
  state: PlanState;
  totalDays: number;
  /** 1-based day of the plan today; 0 before it starts; above totalDays once it has ended. */
  dayNumber: number;
  /** Days left including today, 0 once the plan has ended. */
  daysLeft: number;
  read: number;
  remaining: number;
  percent: number;
  /** Today's scheduled portion, when the plan is under way. */
  today: Portion | null;
  /** Ayahs the schedule expects to be read before today. */
  expectedBeforeToday: number;
  /** Ayahs the schedule expects by the end of today. */
  expectedByToday: number;
  /** Ayahs a day needed from today to finish on time. */
  neededPerDay: number;
  /** First ayah of the plan not yet read, or -1. */
  nextIndex: number;
  /** At the average pace so far, the day the plan would finish; null with no reading yet. */
  projectedEnd: string | null;
}

export function planStatus(plan: KhatamPlan, pages: readonly Start[], today: string): PlanStatus {
  const schedule = planSchedule(plan, pages);
  const totalDays = schedule.length;
  const read = countMarked(plan.marks);
  const remaining = TOTAL_AYAHS - read;
  const dayNumber = dayDiff(plan.startDay, today) + 1;
  const daysLeft = Math.max(0, totalDays - Math.max(1, dayNumber) + 1);
  const before = schedule.filter((p) => p.dayNumber < dayNumber);
  const expectedBeforeToday = before.reduce((sum, p) => sum + p.ayahs, 0);
  const todayPortion = dayNumber >= 1 && dayNumber <= totalDays ? schedule[dayNumber - 1]! : null;
  const expectedByToday = expectedBeforeToday + (todayPortion?.ayahs ?? 0);
  const elapsed = Math.max(1, Math.min(dayNumber, dayDiff(plan.startDay, plan.completedDay ?? today) + 1));
  const projectedEnd = read > 0 && remaining > 0 && dayNumber >= 1 ? addDays(today, Math.ceil(remaining / (read / elapsed))) : null;

  let state: PlanState;
  if (remaining === 0) state = 'complete';
  else if (dayNumber < 1) state = 'upcoming';
  else if (dayNumber > totalDays) state = 'overdue';
  else if (read >= expectedByToday) state = 'ahead';
  else if (read >= expectedBeforeToday) state = 'on-track';
  else state = 'behind';

  return {
    state,
    totalDays,
    dayNumber,
    daysLeft,
    read,
    remaining,
    percent: (read / TOTAL_AYAHS) * 100,
    today: todayPortion,
    expectedBeforeToday,
    expectedByToday,
    neededPerDay: remaining === 0 ? 0 : Math.ceil(remaining / Math.max(1, daysLeft)),
    nextIndex: firstUnmarked(plan.marks),
    projectedEnd,
  };
}

/** Marks an ayah in a plan; sets completedDay when it was the last one. */
export function recordPlanRead(plan: KhatamPlan, surah: number, ayah: number, today: string): KhatamPlan {
  if (plan.completedDay) return plan;
  const index = ayahIndex(surah, ayah);
  if (index < 0) return plan;
  const marks = mark(plan.marks, index);
  if (marks === plan.marks) return plan;
  return countMarked(marks) === TOTAL_AYAHS ? { ...plan, marks, completedDay: today } : { ...plan, marks };
}

// Weekly progress.

export interface WeekTotals {
  ayahsRead: number;
  audioMinutes: number;
  activeDays: number;
  readingGoalDays: number;
  listeningGoalDays: number;
  hifzReviewed: number;
  tafsirViewed: number;
}

export interface WeekDay {
  day: string;
  ayahsRead: number;
  audioMinutes: number;
  readingGoalMet: boolean;
  listeningGoalMet: boolean;
  active: boolean;
}

export interface WeeklyProgress {
  days: WeekDay[];
  current: WeekTotals;
  previous: WeekTotals;
  /** Percentage change in ayahs read from the week before, or null when there was nothing to compare with. */
  ayahsChange: number | null;
  minutesChange: number | null;
}

function weekOf(activity: Record<string, DailyActivityInput>, lastDay: string, readingTarget: number, listeningMinutes: number) {
  const days: WeekDay[] = [];
  const totals: WeekTotals = {
    ayahsRead: 0,
    audioMinutes: 0,
    activeDays: 0,
    readingGoalDays: 0,
    listeningGoalDays: 0,
    hifzReviewed: 0,
    tafsirViewed: 0,
  };
  for (let offset = 6; offset >= 0; offset--) {
    const day = addDays(lastDay, -offset);
    const a = activity[day] ?? {};
    const ayahsRead = Math.max(0, a.ayahsRead ?? 0);
    const audioMinutes = Math.floor(Math.max(0, a.audioSeconds ?? 0) / 60);
    const hifz = Math.max(0, a.hifzReviewed ?? 0);
    const tafsir = Math.max(0, a.tafsirViewed ?? 0);
    const active = ayahsRead > 0 || audioMinutes > 0 || hifz > 0 || tafsir > 0 || (a.aiExplained ?? 0) > 0;
    const readingGoalMet = readingTarget > 0 && ayahsRead >= readingTarget;
    const listeningGoalMet = listeningMinutes > 0 && audioMinutes >= listeningMinutes;
    days.push({
      day,
      ayahsRead,
      audioMinutes,
      readingGoalMet,
      listeningGoalMet,
      active,
    });
    totals.ayahsRead += ayahsRead;
    totals.audioMinutes += audioMinutes;
    totals.activeDays += active ? 1 : 0;
    totals.readingGoalDays += readingGoalMet ? 1 : 0;
    totals.listeningGoalDays += listeningGoalMet ? 1 : 0;
    totals.hifzReviewed += hifz;
    totals.tafsirViewed += tafsir;
  }
  return { days, totals };
}

const change = (now: number, before: number) => (before > 0 ? Math.round(((now - before) / before) * 100) : null);

/** The seven days ending today, against the seven before them. */
export function weeklyProgress(
  activity: Record<string, DailyActivityInput> = {},
  today: string,
  readingTarget: number,
  listeningMinutes: number,
): WeeklyProgress {
  const current = weekOf(activity, today, readingTarget, listeningMinutes);
  const previous = weekOf(activity, addDays(today, -7), readingTarget, listeningMinutes);
  return {
    days: current.days,
    current: current.totals,
    previous: previous.totals,
    ayahsChange: change(current.totals.ayahsRead, previous.totals.ayahsRead),
    minutesChange: change(current.totals.audioMinutes, previous.totals.audioMinutes),
  };
}

// Milestones.

export type MilestoneGroup = 'reading' | 'khatam' | 'listening' | 'streak' | 'reflection' | 'hifz';

export interface MilestoneDef {
  id: string;
  group: MilestoneGroup;
  target: number;
}

export const MILESTONES: MilestoneDef[] = [
  { id: 'first-ayah', group: 'reading', target: 1 },
  { id: 'ayahs-100', group: 'reading', target: 100 },
  { id: 'first-surah', group: 'reading', target: 1 },
  { id: 'juz-amma', group: 'reading', target: 564 },
  { id: 'al-baqarah', group: 'reading', target: 286 },
  { id: 'ayahs-1000', group: 'reading', target: 1000 },
  { id: 'juz-5', group: 'reading', target: 5 },
  { id: 'half-quran', group: 'reading', target: 3118 },
  { id: 'whole-quran', group: 'reading', target: TOTAL_AYAHS },
  { id: 'khatam-1', group: 'khatam', target: 1 },
  { id: 'khatam-3', group: 'khatam', target: 3 },
  { id: 'listen-1h', group: 'listening', target: 60 },
  { id: 'listen-10h', group: 'listening', target: 600 },
  { id: 'listen-50h', group: 'listening', target: 3000 },
  { id: 'streak-7', group: 'streak', target: 7 },
  { id: 'streak-30', group: 'streak', target: 30 },
  { id: 'streak-100', group: 'streak', target: 100 },
  { id: 'reflection-1', group: 'reflection', target: 1 },
  { id: 'reflection-10', group: 'reflection', target: 10 },
  { id: 'reflection-50', group: 'reflection', target: 50 },
  { id: 'hifz-1', group: 'hifz', target: 1 },
  { id: 'hifz-100', group: 'hifz', target: 100 },
];

export interface MilestoneInput {
  reading: ReadingProgress;
  longestStreak: number;
  totalAudioSeconds: number;
  reflections: number;
  khatamsCompleted: number;
  hifzMastered: number;
  /** Streak milestones are left out when the reader has turned streaks off. */
  streaksEnabled: boolean;
}

export interface MilestoneProgress extends MilestoneDef {
  current: number;
  achieved: boolean;
}

export function evaluateMilestones(input: MilestoneInput): MilestoneProgress[] {
  const { reading } = input;
  const juzAmma = reading.juzs[29]?.readAyahs ?? 0;
  const current: Record<string, number> = {
    'first-ayah': reading.readAyahs,
    'ayahs-100': reading.readAyahs,
    'first-surah': reading.surahsCompleted,
    'juz-amma': juzAmma,
    'al-baqarah': reading.surahs[1]?.readAyahs ?? 0,
    'ayahs-1000': reading.readAyahs,
    'juz-5': reading.juzCompleted,
    'half-quran': reading.readAyahs,
    'whole-quran': reading.readAyahs,
    'khatam-1': input.khatamsCompleted,
    'khatam-3': input.khatamsCompleted,
    'listen-1h': Math.floor(input.totalAudioSeconds / 60),
    'listen-10h': Math.floor(input.totalAudioSeconds / 60),
    'listen-50h': Math.floor(input.totalAudioSeconds / 60),
    'streak-7': input.longestStreak,
    'streak-30': input.longestStreak,
    'streak-100': input.longestStreak,
    'reflection-1': input.reflections,
    'reflection-10': input.reflections,
    'reflection-50': input.reflections,
    'hifz-1': input.hifzMastered,
    'hifz-100': input.hifzMastered,
  };
  return MILESTONES.filter((m) => input.streaksEnabled || m.group !== 'streak').map((m) => {
    const value = Math.max(0, current[m.id] ?? 0);
    return {
      ...m,
      current: Math.min(value, m.target),
      achieved: value >= m.target,
    };
  });
}

// Reflections and their sync with the account's notes.

export interface Reflection {
  id: string;
  surah: number;
  ayah: number;
  text: string;
  createdAt: number;
  updatedAt: number;
  /** Changed on this device since the server last agreed. */
  dirty: boolean;
  /** The server's updatedAt when the two last agreed; null if never on the server. */
  remoteAt: number | null;
}

export interface RemoteNote {
  id: string;
  surahNumber: number;
  ayahNumber: number;
  note: string;
  createdAt: number;
  updatedAt: number;
}

export interface ReflectionPlan {
  upload: Reflection[];
  update: Reflection[];
  deleteRemote: string[];
  removeLocal: string[];
  pull: RemoteNote[];
}

/**
 * What to do to bring the device and the account together. An edit on this device wins over one made
 * elsewhere since the last sync; a deletion on either side wins over an unchanged copy on the other.
 */
export function planReflections(local: readonly Reflection[], remote: readonly RemoteNote[], deleted: readonly string[]): ReflectionPlan {
  const remoteById = new Map(remote.map((r) => [r.id, r]));
  const localIds = new Set(local.map((l) => l.id));
  const tombstones = new Set(deleted);
  const plan: ReflectionPlan = {
    upload: [],
    update: [],
    deleteRemote: [],
    removeLocal: [],
    pull: [],
  };
  for (const l of local) {
    const r = remoteById.get(l.id);
    if (!r) {
      if (l.remoteAt !== null && !l.dirty) plan.removeLocal.push(l.id);
      else plan.upload.push(l);
    } else if (l.dirty) {
      if (l.text !== r.note) plan.update.push(l);
      else plan.pull.push(r);
    } else if (r.updatedAt > (l.remoteAt ?? 0)) {
      plan.pull.push(r);
    }
  }
  for (const r of remote) {
    if (localIds.has(r.id)) continue;
    if (tombstones.has(r.id)) plan.deleteRemote.push(r.id);
    else plan.pull.push(r);
  }
  return plan;
}
