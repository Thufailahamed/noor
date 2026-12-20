/** Journey figures shared by the home, journey and progress screens, and the milestone watcher. */
import {
  computeHifzSummary,
  computeReadingProgress,
  computeStreakAndGoal,
  evaluateMilestones,
  firstUnmarked,
  localDay,
  planStatus,
  refAtIndex,
  weeklyProgress,
  type Start,
} from '@noor/quran-content';
import { useMemo } from 'react';
import { useStore } from './store';

export function milestoneInput(today: string) {
  const s = useStore.getState();
  const reading = computeReadingProgress(s.readAyahs);
  return {
    reading,
    longestStreak: computeStreakAndGoal(s.dailyActivity, s.dailyTarget, today).longestStreak,
    totalAudioSeconds: s.totalAudioSeconds,
    reflections: s.reflections.length,
    khatamsCompleted: s.plans.filter((p) => p.completedDay).length,
    hifzMastered: computeHifzSummary(s.hifz, today).mastered,
    streaksEnabled: s.streaksEnabled,
  };
}

export function useMilestones(today: string) {
  const readAyahs = useStore((s) => s.readAyahs);
  const activity = useStore((s) => s.dailyActivity);
  const audio = useStore((s) => s.totalAudioSeconds);
  const reflections = useStore((s) => s.reflections);
  const plans = useStore((s) => s.plans);
  const hifz = useStore((s) => s.hifz);
  const streaksEnabled = useStore((s) => s.streaksEnabled);
  const target = useStore((s) => s.dailyTarget);
  const milestonesAt = useStore((s) => s.milestonesAt);
  const list = useMemo(
    () => evaluateMilestones(milestoneInput(today)),
    // The inputs are read from the store; these are what they depend on.
    [today, readAyahs, activity, audio, reflections, plans, hifz, streaksEnabled, target],
  );
  return { list, milestonesAt };
}

export function useActivePlan(today: string, pages: readonly Start[] | undefined) {
  const plans = useStore((s) => s.plans);
  const active = plans.find((p) => !p.completedDay) ?? null;
  const status = useMemo(() => (active && pages ? planStatus(active, pages, today) : null), [active, pages, today]);
  return { active, status, completed: plans.filter((p) => p.completedDay) };
}

export function useWeek(today: string) {
  const activity = useStore((s) => s.dailyActivity);
  const target = useStore((s) => s.dailyTarget);
  const listening = useStore((s) => s.listeningTarget);
  return useMemo(() => weeklyProgress(activity, today, target, listening), [activity, today, target, listening]);
}

const SEEDED = '_seeded';

/** Records the day each milestone is first reached. Returns the cleanup. */
export function watchMilestones(): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const check = () => {
    const today = localDay(new Date());
    const reached = evaluateMilestones(milestoneInput(today))
      .filter((m) => m.achieved)
      .map((m) => m.id);
    // Milestones already reached when this feature first runs get no date, so they are not announced as new.
    const seeded = useStore.getState().milestonesAt[SEEDED] !== undefined;
    useStore.getState().recordMilestones(seeded ? reached : [...reached, SEEDED], seeded ? today : '');
  };
  check();
  const unsubscribe = useStore.subscribe((s, before) => {
    if (
      s.readAyahs === before.readAyahs &&
      s.plans === before.plans &&
      s.reflections === before.reflections &&
      s.totalAudioSeconds === before.totalAudioSeconds &&
      s.hifz === before.hifz &&
      s.dailyActivity === before.dailyActivity
    )
      return;
    clearTimeout(timer);
    timer = setTimeout(check, 2000);
  });
  return () => {
    clearTimeout(timer);
    unsubscribe();
  };
}

export interface SurahName {
  nameSimple: string;
}

/** "Al-Baqarah 142 – Aal-i-Imraan 14" for an ayah range [from, to). */
export function rangeLabel(fromIndex: number, toIndex: number, surahs: readonly SurahName[] | undefined): string {
  const from = refAtIndex(fromIndex);
  const to = refAtIndex(Math.max(fromIndex, toIndex - 1));
  const name = (n: number) => surahs?.[n - 1]?.nameSimple ?? `${n}`;
  return from.surah === to.surah
    ? `${name(from.surah)} ${from.ayah}–${to.ayah}`
    : `${name(from.surah)} ${from.ayah} – ${name(to.surah)} ${to.ayah}`;
}

/** Where to open the reader for a portion: its first unread ayah, or its start. */
export function portionStart(marks: string, fromIndex: number, toIndex: number) {
  const next = firstUnmarked(marks, fromIndex);
  return refAtIndex(next >= 0 && next < toIndex ? next : fromIndex);
}

export function formatDay(
  day: string,
  language: 'en' | 'ar',
  options: Intl.DateTimeFormatOptions = {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  },
) {
  const [y, m, d] = day.split('-').map(Number) as [number, number, number];
  try {
    return new Intl.DateTimeFormat(language === 'ar' ? 'ar-EG' : 'en-GB', options).format(new Date(y, m - 1, d, 12));
  } catch {
    return day;
  }
}
