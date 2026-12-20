/** Builds today's list from fixed rules. Pure: no AI and no network. */
import { weekday, type DayTimes, type Salah } from '@noor/lifestyle';
import { countOn, isDone, isDue, type Habit, type HabitLog } from '../habits/engine';
import type { SalahLog } from '../salah/tracker';

export type Block = 'morning' | 'day' | 'evening' | 'bedtime';
export const BLOCKS: Block[] = ['morning', 'day', 'evening', 'bedtime'];

export type Activity =
  | { id: string; block: Block; done: boolean; type: 'prayer'; prayer: Salah; at: Date | null }
  | { id: string; block: Block; done: boolean; type: 'habit'; habit: Habit; count: number }
  | { id: string; block: Block; done: boolean; type: 'link'; key: LinkKey };

export type LinkKey = 'morningAdhkar' | 'readQuran' | 'reviewHifz' | 'kahf' | 'learnDua' | 'eveningAdhkar' | 'reflect' | 'sleepAdhkar';

export interface JourneyInput {
  day: string;
  times: DayTimes | null;
  habits: Habit[];
  habitLog: HabitLog;
  salahLog: SalahLog;
  ayahsReadToday: number;
  dailyTarget: number;
  hifzDue: number;
  /** Ids ticked by the reader for link activities. */
  ticked: string[];
}

const PRAYER_BLOCK: Record<Salah, Block> = { fajr: 'morning', dhuhr: 'day', asr: 'day', maghrib: 'evening', isha: 'bedtime' };
const CATEGORY_BLOCK: Partial<Record<Habit['category'], Block>> = { morning: 'morning', evening: 'evening', sleep: 'bedtime' };

export function buildJourney(input: JourneyInput): Activity[] {
  const { day, times, habits, habitLog, salahLog, ticked } = input;
  const out: Activity[] = [];
  const link = (key: LinkKey, block: Block, done = ticked.includes(key)) => out.push({ id: key, block, done, type: 'link', key });
  const prayer = (name: Salah) => {
    const status = salahLog[day]?.[name];
    out.push({ id: name, block: PRAYER_BLOCK[name], done: status === 'done' || status === 'exempt', type: 'prayer', prayer: name, at: times?.[name] ?? null });
  };

  prayer('fajr');
  link('morningAdhkar', 'morning');
  if (input.dailyTarget > 0) link('readQuran', 'day', input.ayahsReadToday >= input.dailyTarget);
  if (input.hifzDue > 0) link('reviewHifz', 'day');
  if (weekday(day) === 5) link('kahf', 'day');
  prayer('dhuhr');
  link('learnDua', 'day');
  prayer('asr');
  prayer('maghrib');
  link('eveningAdhkar', 'evening');
  link('reflect', 'evening');
  prayer('isha');
  link('sleepAdhkar', 'bedtime');
  for (const habit of habits) {
    if (!isDue(habit, day)) continue;
    out.push({ id: habit.id, block: CATEGORY_BLOCK[habit.category] ?? 'day', done: isDone(habit, habitLog, day), type: 'habit', habit, count: countOn(habitLog, habit.id, day) });
  }
  return BLOCKS.flatMap((block) => out.filter((a) => a.block === block));
}
