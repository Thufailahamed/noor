/**
 * Events read from changes to the saved guest data, so the store itself knows nothing about analytics.
 * Pure, for tests. Only counts and short codes come out, never ayahs or text.
 */
import type { AnalyticsEventName } from '@noor/validation';

export interface Watched {
  onboarded: boolean;
  goal: string;
  dailyTarget: number;
  account: { email: string } | null;
  bookmarks: readonly unknown[];
  reflections: readonly { id: string }[];
  hifz: Record<string, unknown>;
  plans: readonly { id: string; kind: string; startDay: string; endDay: string; completedDay?: string }[];
  milestonesAt: Record<string, string>;
  totalTafsirViewed: number;
  totalAiExplained: number;
  readToday: { day: string; keys: readonly string[] } | null;
}

export type Found = [AnalyticsEventName, Record<string, string | number | boolean>?];

const dayCount = (start: string, end: string) =>
  Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000) + 1;

export function eventsFromChange(prev: Watched, next: Watched): Found[] {
  const out: Found[] = [];
  if (!prev.onboarded && next.onboarded) out.push(['onboarding_completed', { goal: next.goal, target: next.dailyTarget }]);
  if (!prev.account && next.account) out.push(['signed_in']);
  if (next.bookmarks.length > prev.bookmarks.length) out.push(['bookmark_added']);

  const before = new Set(prev.reflections.map((r) => r.id));
  if (next.reflections.some((r) => !before.has(r.id))) out.push(['reflection_saved']);

  const added = Object.keys(next.hifz).length - Object.keys(prev.hifz).length;
  if (added > 0) out.push(['hifz_added', { ayahs: added }]);

  const oldPlans = new Map(prev.plans.map((p) => [p.id, p]));
  for (const plan of next.plans) {
    const old = oldPlans.get(plan.id);
    if (!old) out.push(['khatam_started', { kind: plan.kind, days: dayCount(plan.startDay, plan.endDay) }]);
    else if (!old.completedDay && plan.completedDay) out.push(['khatam_completed', { kind: plan.kind, days: dayCount(plan.startDay, plan.completedDay) }]);
  }

  for (const id of Object.keys(next.milestonesAt)) if (!prev.milestonesAt[id]) out.push(['milestone_reached', { id }]);
  if (next.totalTafsirViewed > prev.totalTafsirViewed) out.push(['tafsir_opened']);
  if (next.totalAiExplained > prev.totalAiExplained) out.push(['ai_explained']);

  // The day's goal is met the moment today's count reaches the target, once a day.
  const today = next.readToday;
  if (today && next.dailyTarget > 0) {
    const was = prev.readToday?.day === today.day ? prev.readToday.keys.length : 0;
    if (was < next.dailyTarget && today.keys.length >= next.dailyTarget) out.push(['daily_goal_met', { target: next.dailyTarget }]);
  }
  return out;
}
