import { describe, expect, it } from 'vitest';
import { toISODate, addDays, type FastingPreferences } from '@sunnahfit/shared';
import {
  buildFastingCalendarFromLogs,
  findNextPrayer,
  getFastingClock,
  getNextPrayer,
  getRamadanOverview,
  getSampleFastingCalendar,
  getSamplePrayerSchedule,
  getSampleRamadanPreferences,
  minutesUntilPrayer,
  SamplePrayerTimeProvider,
  setRamadanMode,
  summarizeFastingLogs,
} from '../src';

describe('sample prayer times', () => {
  it('returns five clearly marked sample prayers', () => {
    const schedule = getSamplePrayerSchedule('2026-12-18', 'Asia/Colombo');
    expect(schedule.isSample).toBe(true);
    expect(schedule.times).toHaveLength(5);
    expect(schedule.times.map((prayer) => prayer.name)).toEqual(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']);
    expect(schedule.sourceNote.toLowerCase()).toContain('sample');
    expect(schedule.timezone).toBe('Asia/Colombo');
  });

  it('finds the next prayer before and after the day schedule', () => {
    const schedule = getSamplePrayerSchedule('2026-12-18', 'UTC');
    const morning = findNextPrayer(schedule, new Date(2026, 11, 18, 6, 0, 0));
    expect(morning?.prayer.name).toBe('dhuhr');
    expect(morning?.daysOffset).toBe(0);
    const late = findNextPrayer(schedule, new Date(2026, 11, 18, 23, 0, 0));
    expect(late?.prayer.name).toBe('fajr');
    expect(late?.daysOffset).toBe(1);
    expect(late?.minutesRemaining).toBeGreaterThan(0);
    expect(getNextPrayer(schedule, new Date(2026, 11, 18, 13, 0, 0))?.name).toBe('asr');
  });

  it('computes minutes until a prayer including tomorrow wrap', () => {
    expect(minutesUntilPrayer('12:18', new Date(2026, 11, 18, 12, 0, 0))).toBe(18);
    expect(minutesUntilPrayer('05:42', new Date(2026, 11, 18, 23, 42, 0))).toBe(360);
  });

  it('async provider returns the same sample schedule', async () => {
    const provider = new SamplePrayerTimeProvider();
    const schedule = await provider.getSchedule({ date: '2026-12-18', timezone: 'UTC' });
    expect(schedule.isSample).toBe(true);
    expect(schedule.times).toHaveLength(5);
  });
});

describe('Ramadan and fasting clock', () => {
  it('points to iftar during the fasting day and tracks progress', () => {
    const clock = getFastingClock(new Date(2026, 11, 18, 12, 0, 0), '05:10', '18:12');
    expect(clock.nextEvent).toBe('iftar');
    expect(clock.nextEventTime).toBe('18:12');
    expect(clock.isEatingWindow).toBe(false);
    expect(clock.progress).toBeGreaterThan(0.5);
    expect(clock.remainingMinutes).toBe(Math.ceil(6 * 60 + 12));
  });

  it('points to suhoor before dawn and after iftar', () => {
    const beforeDawn = getFastingClock(new Date(2026, 11, 18, 4, 0, 0), '05:10', '18:12');
    expect(beforeDawn.nextEvent).toBe('suhoor');
    expect(beforeDawn.remainingMinutes).toBe(70);
    expect(beforeDawn.isEatingWindow).toBe(true);
    const afterIftar = getFastingClock(new Date(2026, 11, 18, 20, 0, 0), '05:10', '18:12');
    expect(afterIftar.nextEvent).toBe('suhoor');
    expect(afterIftar.remainingMinutes).toBe(Math.ceil(9 * 60 + 10));
    expect(afterIftar.progress).toBe(1);
  });

  it('builds a clearly marked sample Ramadan overview', () => {
    const now = new Date(2026, 11, 18, 12, 0, 0);
    const overview = getRamadanOverview({
      now,
      hijriOffsetDays: 0,
      hydrationMl: 1250,
      hydrationTargetMl: 2500,
      challengeCompleted: 4,
      challengeTotal: 6,
    });
    expect(overview.isSample).toBe(true);
    expect(overview.dayNumber).toBe(12);
    expect(overview.totalDays).toBe(30);
    expect(overview.nextEvent).toBe('iftar');
    expect(overview.hydrationMl).toBe(1250);
    expect(overview.challengeCompleted).toBe(4);
    expect(overview.hijriDate.length).toBeGreaterThan(0);
    expect(overview.eatingWindow).toContain('18:12');
  });

  it('switches Ramadan mode without mutating other preferences', () => {
    const prefs: FastingPreferences = {
      ramadanModeEnabled: false,
      preferredFastingDays: ['ramadan', 'monday_thursday'],
      showNonFastingDays: true,
      showSuhoorReminder: true,
      showIftarReminder: true,
    };
    const enabled = setRamadanMode(prefs, true);
    expect(enabled.ramadanModeEnabled).toBe(true);
    expect(prefs.ramadanModeEnabled).toBe(false);
    expect(enabled.preferredFastingDays).toEqual(prefs.preferredFastingDays);
    expect(enabled.showNonFastingDays).toBe(true);
    expect(setRamadanMode(enabled, false).ramadanModeEnabled).toBe(false);
  });

  it('shows rest days neutrally in the sample calendar and never penalises them', () => {
    const today = '2026-12-18';
    const prefs = getSampleRamadanPreferences(today, 'UTC');
    const calendar = getSampleFastingCalendar(today, prefs);
    expect(calendar).toHaveLength(30);
    expect(calendar.find((day) => day.isToday)?.status).toBe('planned');
    expect(calendar.some((day) => day.status === 'rest')).toBe(true);
    expect(calendar.some((day) => day.status === 'fasted')).toBe(true);
    expect(calendar.every((day) => ['fasted', 'planned', 'rest', 'upcoming'].includes(day.status))).toBe(true);
  });

  it('builds a calendar from local logs and summarises without judgement', () => {
    const logs = [
      { id: '1', userId: 'u', localDate: '2026-12-16', timezone: 'UTC', fastingType: 'ramadan' as const, status: 'fasted' as const, suhoorLogged: true, iftarLogged: true },
      { id: '2', userId: 'u', localDate: '2026-12-17', timezone: 'UTC', fastingType: 'ramadan' as const, status: 'not_fasted' as const, suhoorLogged: false, iftarLogged: false },
      { id: '3', userId: 'u', localDate: '2026-12-18', timezone: 'UTC', fastingType: 'ramadan' as const, status: 'excused' as const, suhoorLogged: false, iftarLogged: false },
    ];
    const calendar = buildFastingCalendarFromLogs('2026-12-16', 4, logs, '2026-12-18');
    expect(calendar[0]!.status).toBe('fasted');
    expect(calendar[1]!.status).toBe('not_fasted');
    expect(calendar[2]!.status).toBe('excused');
    expect(calendar[3]!.status).toBe('planned');
    const summary = summarizeFastingLogs(logs);
    expect(summary).toEqual({ fasted: 1, restDays: 1, excused: 1, planned: 0 });
    expect(addDays(toISODate(new Date(2026, 11, 18)), 1)).toBe('2026-12-19');
  });
});
