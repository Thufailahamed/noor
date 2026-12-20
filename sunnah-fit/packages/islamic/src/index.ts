import {
  addDays,
  calculateFastingProgress,
  formatHijriDate,
  localTimeZone,
  minutesToTime,
  parseISODate,
  parseTimeToMinutes,
  toISODate,
  type FastingLog,
  type FastingPreferences,
  type FastingStatus,
  type FastingType,
  type ISODate,
  type PrayerName,
  type PrayerSchedule,
  type PrayerTime,
  type RamadanOverview,
  type RamadanPreferences,
} from '@sunnahfit/shared';

/**
 * Sample prayer schedule. Clearly marked as sample throughout the UI.
 * A future PrayerTimeProvider will replace these values with calculated times.
 */
export const SAMPLE_PRAYER_TIMES: Array<{ name: PrayerName; label: string; time: string }> = [
  { name: 'fajr', label: 'Fajr', time: '05:42' },
  { name: 'dhuhr', label: 'Dhuhr', time: '12:18' },
  { name: 'asr', label: 'Asr', time: '15:34' },
  { name: 'maghrib', label: 'Maghrib', time: '18:12' },
  { name: 'isha', label: 'Isha', time: '19:32' },
];

export const PRAYER_CALCULATION_METHODS = [
  { value: 'muslim_world_league', label: 'Muslim World League' },
  { value: 'isna', label: 'Islamic Society of North America (ISNA)' },
  { value: 'umm_al_qura', label: 'Umm al-Qura University, Makkah' },
  { value: 'karachi', label: 'University of Islamic Sciences, Karachi' },
  { value: 'egypt', label: 'Egyptian General Authority of Survey' },
] as const;

export interface PrayerTimeProvider {
  getSchedule(input: {
    date: ISODate;
    timezone: string;
    latitude?: number;
    longitude?: number;
    method?: string;
  }): Promise<PrayerSchedule>;
}

/** Phase 1 provider: deterministic sample times, never presented as calculated. */
export class SamplePrayerTimeProvider implements PrayerTimeProvider {
  async getSchedule(input: {
    date: ISODate;
    timezone?: string;
    latitude?: number;
    longitude?: number;
    method?: string;
  }): Promise<PrayerSchedule> {
    return getSamplePrayerSchedule(input.date, input.timezone ?? localTimeZone());
  }
}

export function getSamplePrayerSchedule(
  date: ISODate = toISODate(new Date()),
  timezone: string = localTimeZone(),
): PrayerSchedule {
  return {
    date,
    timezone,
    times: SAMPLE_PRAYER_TIMES.map((prayer) => ({
      ...prayer,
      minutes: parseTimeToMinutes(prayer.time) ?? 0,
    })),
    isSample: true,
    sourceNote:
      'Sample prayer times for demonstration only. Confirm times with your local mosque or trusted calculation authority.',
  };
}

export function findNextPrayer(
  schedule: PrayerSchedule,
  now: Date = new Date(),
): { prayer: PrayerTime; daysOffset: number; minutesRemaining: number } | undefined {
  const currentMinutes = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  for (const prayer of schedule.times) {
    if (prayer.minutes > currentMinutes) {
      return {
        prayer,
        daysOffset: 0,
        minutesRemaining: Math.max(0, Math.ceil(prayer.minutes - currentMinutes)),
      };
    }
  }
  const first = schedule.times[0];
  if (!first) return undefined;
  return {
    prayer: first,
    daysOffset: 1,
    minutesRemaining: Math.max(0, Math.ceil(1440 - currentMinutes + first.minutes)),
  };
}

export function getNextPrayer(schedule: PrayerSchedule, now: Date = new Date()): PrayerTime | undefined {
  return findNextPrayer(schedule, now)?.prayer;
}

export function minutesUntilPrayer(prayerTime: string, now: Date = new Date()): number {
  const target = parseTimeToMinutes(prayerTime);
  if (target == null) return 0;
  const current = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  return target > current ? Math.ceil(target - current) : Math.ceil(1440 - current + target);
}

// ── Ramadan / fasting helpers ───────────────────────────────────────────────

export const SAMPLE_SUHOOR_END = '05:10';
export const SAMPLE_IFTAR = '18:12';

export function getSampleRamadanPreferences(
  today: ISODate = toISODate(new Date()),
  timezone: string = localTimeZone(),
): RamadanPreferences {
  const ramadanDay = 12;
  return {
    year: parseISODate(today).getFullYear(),
    ramadanDay,
    totalDays: 30,
    startDate: addDays(today, -(ramadanDay - 1)),
    suhoorEndTime: SAMPLE_SUHOOR_END,
    iftarTime: SAMPLE_IFTAR,
    timezone,
    isSample: true,
  };
}

export interface FastingClock {
  nextEvent: 'suhoor' | 'iftar';
  nextEventTime: string;
  remainingMinutes: number;
  progress: number;
  eatingWindow: string;
  isEatingWindow: boolean;
}

/** Timezone-safe countdown using local clock minutes; after iftar, points to next suhoor. */
export function getFastingClock(
  now: Date,
  suhoorEndTime: string = SAMPLE_SUHOOR_END,
  iftarTime: string = SAMPLE_IFTAR,
): FastingClock {
  const suhoor = parseTimeToMinutes(suhoorEndTime) ?? 310;
  const iftar = parseTimeToMinutes(iftarTime) ?? 1092;
  const current = now.getHours() * 60 + now.getMinutes() + now.getSeconds() / 60;
  const progress = calculateFastingProgress(now, suhoorEndTime, iftarTime);
  const eatingWindow = `${iftarTime} – ${suhoorEndTime}`;
  if (current < suhoor) {
    return {
      nextEvent: 'suhoor',
      nextEventTime: suhoorEndTime,
      remainingMinutes: Math.ceil(suhoor - current),
      progress,
      eatingWindow,
      isEatingWindow: true,
    };
  }
  if (current < iftar) {
    return {
      nextEvent: 'iftar',
      nextEventTime: iftarTime,
      remainingMinutes: Math.ceil(iftar - current),
      progress,
      eatingWindow,
      isEatingWindow: false,
    };
  }
  return {
    nextEvent: 'suhoor',
    nextEventTime: suhoorEndTime,
    remainingMinutes: Math.ceil(1440 - current + suhoor),
    progress,
    eatingWindow,
    isEatingWindow: true,
  };
}

export function getRamadanOverview(input: {
  now?: Date;
  preferences?: RamadanPreferences;
  hijriOffsetDays?: number;
  hydrationMl: number;
  hydrationTargetMl: number;
  challengeCompleted: number;
  challengeTotal: number;
}): RamadanOverview {
  const now = input.now ?? new Date();
  const preferences = input.preferences ?? getSampleRamadanPreferences(toISODate(now));
  const clock = getFastingClock(now, preferences.suhoorEndTime, preferences.iftarTime);
  return {
    preferences,
    hijriDate: formatHijriDate(now, input.hijriOffsetDays ?? 0),
    dayNumber: preferences.ramadanDay,
    totalDays: preferences.totalDays,
    fastingProgress: clock.progress,
    nextEvent: clock.nextEvent,
    nextEventTime: clock.nextEventTime,
    remainingMinutes: clock.remainingMinutes,
    eatingWindow: clock.eatingWindow,
    hydrationMl: input.hydrationMl,
    hydrationTargetMl: input.hydrationTargetMl,
    challengeCompleted: input.challengeCompleted,
    challengeTotal: input.challengeTotal,
    isSample: true,
  };
}

/** Pure helper used by settings + tests: switching Ramadan mode never touches other prefs. */
export function setRamadanMode(
  preferences: FastingPreferences,
  enabled: boolean,
): FastingPreferences {
  return { ...preferences, ramadanModeEnabled: enabled };
}

export interface FastingCalendarDay {
  day: number;
  date: ISODate;
  status: 'fasted' | 'planned' | 'rest' | 'upcoming';
  isToday: boolean;
}

/** Sample calendar around today, with a non-fasting rest day shown without penalty. */
export function getSampleFastingCalendar(
  today: ISODate = toISODate(new Date()),
  preferences?: RamadanPreferences,
): FastingCalendarDay[] {
  const prefs = preferences ?? getSampleRamadanPreferences(today);
  return Array.from({ length: prefs.totalDays }, (_, index) => {
    const day = index + 1;
    const date = addDays(prefs.startDate, index);
    let status: FastingCalendarDay['status'];
    if (date < today) status = day % 7 === 0 ? 'rest' : 'fasted';
    else if (date === today) status = 'planned';
    else status = 'upcoming';
    return { day, date, status, isToday: date === today };
  });
}

export function getFastingStatusLabel(status: FastingStatus): string {
  switch (status) {
    case 'fasted':
      return 'Fasted';
    case 'not_fasted':
      return 'Rest day — no penalty';
    case 'excused':
      return 'Excused';
    default:
      return 'Planned';
  }
}

export function summarizeFastingLogs(logs: FastingLog[]): {
  fasted: number;
  restDays: number;
  excused: number;
  planned: number;
} {
  return logs.reduce(
    (totals, log) => {
      if (log.status === 'fasted') totals.fasted += 1;
      else if (log.status === 'not_fasted') totals.restDays += 1;
      else if (log.status === 'excused') totals.excused += 1;
      else totals.planned += 1;
      return totals;
    },
    { fasted: 0, restDays: 0, excused: 0, planned: 0 },
  );
}

export function buildFastingCalendarFromLogs(
  startDate: ISODate,
  totalDays: number,
  logs: FastingLog[],
  today: ISODate = toISODate(new Date()),
): Array<{ day: number; date: ISODate; status: FastingStatus | 'upcoming'; isToday: boolean }> {
  const byDate = new Map(logs.map((log) => [log.localDate, log.status]));
  return Array.from({ length: totalDays }, (_, index) => {
    const date = addDays(startDate, index);
    const logged = byDate.get(date);
    return {
      day: index + 1,
      date,
      status: logged ?? (date < today ? 'not_fasted' : 'planned'),
      isToday: date === today,
    };
  });
}

export const FASTING_TYPE_DETAILS: Array<{
  type: FastingType;
  title: string;
  description: string;
  note: string;
}> = [
  { type: 'ramadan', title: 'Ramadan', description: 'The month of fasting from dawn to sunset.', note: 'Sample dates only.' },
  { type: 'monday_thursday', title: 'Mondays & Thursdays', description: 'Voluntary weekly fasts.', note: 'Choose your own rhythm.' },
  { type: 'white_days', title: 'White days', description: '13th, 14th and 15th of the Hijri month.', note: 'Hijri dates are samples.' },
  { type: 'shawwal', title: 'Shawwal', description: 'Six days after Eid al-Fitr.', note: 'Confirm dates locally.' },
  { type: 'arafah', title: 'Day of Arafah', description: 'Voluntary fast for non-pilgrims.', note: 'Not intended for pilgrims.' },
  { type: 'ashura', title: 'Ashura', description: '10th of Muharram.', note: 'Confirm dates locally.' },
  { type: 'makeup', title: 'Makeup fasts', description: 'Make up missed Ramadan days.', note: 'Private to you.' },
  { type: 'custom', title: 'Custom fast', description: 'Your own chosen days.', note: 'No streaks or penalties.' },
];

export function formatMinutesUntil(minutes: number): string {
  const safe = Math.max(0, Math.round(minutes));
  const hours = Math.floor(safe / 60);
  const rest = safe % 60;
  if (hours === 0) return `${rest} min`;
  return `${hours}h ${rest}m`;
}

export function eatingWindowLabel(preferences: RamadanPreferences): string {
  return `${preferences.iftarTime} – ${minutesToTime((parseTimeToMinutes(preferences.suhoorEndTime) ?? 0) + 1440)}`;
}
