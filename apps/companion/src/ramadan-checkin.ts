/**
 * The daily Ramadan check-in: four small things ticked each day. Pure, so it is tested without the app.
 * The ticks stay on the device. A Ramadan circle is told only that the day was checked in.
 */

export const RAMADAN_ITEMS = ['quran', 'fast', 'qiyam', 'dua'] as const;
export type RamadanItem = (typeof RAMADAN_ITEMS)[number];
export type RamadanCheckin = Partial<Record<RamadanItem, boolean>>;

/**
 * The day's ticks, with fasting taken from the fasting log, so the tracker and the check-in always agree
 * (a fast logged in the tracker counts here, and the other way round).
 */
export function mergeFast(
  checkins: Record<string, RamadanCheckin>,
  fasts: Record<string, { kind: string; status: string } | undefined>,
): Record<string, RamadanCheckin> {
  const out: Record<string, RamadanCheckin> = {};
  for (const day of new Set([...Object.keys(checkins), ...Object.keys(fasts)])) {
    const fast = fasts[day];
    const entry = { ...checkins[day], fast: fast?.kind === 'ramadan' && fast.status === 'fasted' ? true : undefined };
    if (RAMADAN_ITEMS.some((k) => entry[k])) out[day] = entry;
  }
  return out;
}

export const tickCount = (entry: RamadanCheckin | undefined) => RAMADAN_ITEMS.filter((k) => entry?.[k]).length;

export const isCheckedIn = (entry: RamadanCheckin | undefined) => tickCount(entry) > 0;

export interface CheckinDay {
  day: string;
  /** Day of Ramadan, 1 to 30. */
  night: number;
  ticks: number;
  future: boolean;
  today: boolean;
}

/** One cell per day of Ramadan for the month grid. */
export function checkinMonth(
  days: readonly { night: number; day: string }[],
  checkins: Record<string, RamadanCheckin>,
  today: string,
): CheckinDay[] {
  return days.map(({ night, day }) => ({
    day,
    night,
    ticks: tickCount(checkins[day]),
    future: day > today,
    today: day === today,
  }));
}

/**
 * Days checked in so far this Ramadan, and the run of days ending today (or yesterday, when today has not
 * been checked in yet, so the run does not look broken first thing in the morning).
 */
export function checkinSummary(days: readonly { day: string }[], checkins: Record<string, RamadanCheckin>, today: string) {
  const past = days.filter((d) => d.day <= today);
  const checked = past.filter((d) => isCheckedIn(checkins[d.day])).length;
  let run = 0;
  let i = past.length - 1;
  if (i >= 0 && past[i]!.day === today && !isCheckedIn(checkins[today])) i -= 1;
  for (; i >= 0 && isCheckedIn(checkins[past[i]!.day]); i--) run += 1;
  return { checked, elapsed: past.length, run };
}
