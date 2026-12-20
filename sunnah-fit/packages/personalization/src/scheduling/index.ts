import { addDays, parseISODate } from '@sunnahfit/shared';
import type { PersonalizationContext } from '../types';
import { getRamadanConfiguration, getWorkoutAvailability } from '../rules';

export { getWorkoutAvailability, getRamadanConfiguration };

/** Returns the next local calendar date matching one of the user's preferred training days. */
export function nextAvailableWorkoutDate(context: PersonalizationContext, fromDate?: string): string {
  const availability = getWorkoutAvailability(context);
  const start = fromDate ?? context.localDate;
  const days = availability.days.length > 0 ? new Set(availability.days) : new Set([1, 3, 5]);
  for (let offset = 0; offset < 14; offset += 1) {
    const date = addDays(start, offset);
    if (days.has(parseISODate(date).getDay())) return date;
  }
  return start;
}

/** True when a proposed local time overlaps a prayer window when prayer-aware scheduling is on. */
export function scheduleConflictsWithPrayer(
  context: PersonalizationContext,
  startTime: string,
  durationMinutes: number,
  prayerWindows: Array<{ time: string; name: string }> = [],
): boolean {
  if (!context.profile.prayer.enabled || !context.profile.prayer.schedulingAware) return false;
  if (prayerWindows.length === 0) return false;
  const toMinutes = (value: string) => {
    const [h, m] = value.split(':').map(Number);
    return h != null && m != null ? h * 60 + m : null;
  };
  const start = toMinutes(startTime);
  if (start == null) return false;
  const end = start + Math.max(1, durationMinutes);
  return prayerWindows.some((window) => {
    const prayer = toMinutes(window.time);
    if (prayer == null) return false;
    // Keep a 15-minute buffer around prayer times.
    return start < prayer + 15 && end > prayer - 15;
  });
}
