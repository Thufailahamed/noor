import { describe, expect, it } from 'vitest';
import { DEFAULT_PRAYER_ALERTS, DEFAULT_PRAYER_SETTINGS, addDays, anyPrayerAlert, planPrayerAlerts, prayerTimes, type PrayerAlertSettings } from '../src';

const MAKKAH = { latitude: 21.4225, longitude: 39.8262 };
// 2026-12-04 is a Friday.
const FRIDAY = '2026-12-04';
const days = (from: string, n: number) => Array.from({ length: n }, (_, i) => prayerTimes(MAKKAH, addDays(from, i), DEFAULT_PRAYER_SETTINGS));

const withPrayers = (patch: Partial<PrayerAlertSettings>): PrayerAlertSettings => ({ ...DEFAULT_PRAYER_ALERTS, ...patch });
const all = (style: 'silent' | 'notify' | 'adhan', before = 0) =>
  withPrayers({
    prayers: {
      fajr: { style, before },
      dhuhr: { style, before },
      asr: { style, before },
      maghrib: { style, before },
      isha: { style, before },
    },
  });

describe('prayer alerts', () => {
  it('plans nothing by default', () => {
    expect(anyPrayerAlert(DEFAULT_PRAYER_ALERTS)).toBe(false);
    expect(planPrayerAlerts(days(FRIDAY, 2), DEFAULT_PRAYER_ALERTS, new Date(0))).toEqual([]);
  });

  it('raises one alert per chosen prayer at its time, soonest first', () => {
    const times = days(FRIDAY, 1)[0]!;
    const plan = planPrayerAlerts([times], all('adhan'), new Date(0));
    expect(plan.map((a) => a.prayer)).toEqual(['fajr', 'dhuhr', 'asr', 'maghrib', 'isha']);
    expect(plan.every((a) => a.kind === 'adhan' && a.style === 'adhan')).toBe(true);
    expect(plan[1]!.at).toEqual(times.dhuhr);
    expect(plan[1]!.jumuah).toBe(true);
    expect(plan[0]!.jumuah).toBe(false);
  });

  it('only includes the prayers that are switched on', () => {
    const settings = withPrayers({ prayers: { ...DEFAULT_PRAYER_ALERTS.prayers, maghrib: { style: 'notify', before: 0 } } });
    const plan = planPrayerAlerts(days(FRIDAY, 3), settings, new Date(0));
    expect(plan).toHaveLength(3);
    expect(plan.every((a) => a.prayer === 'maghrib')).toBe(true);
  });

  it('adds early reminders that never play the adhan', () => {
    const times = days(FRIDAY, 1)[0]!;
    const plan = planPrayerAlerts([times], all('adhan', 15), new Date(0));
    const early = plan.filter((a) => a.kind === 'before');
    expect(early).toHaveLength(5);
    expect(early.every((a) => a.style === 'notify' && a.minutes === 15)).toBe(true);
    expect(early[0]!.at.getTime()).toBe(times.fajr.getTime() - 15 * 60_000);
    // Each early reminder comes just before its prayer.
    expect(plan.slice(0, 2).map((a) => a.kind)).toEqual(['before', 'adhan']);
  });

  it('keeps reminders silent for a silent prayer, and allows a reminder with no alert at the time', () => {
    const silent = planPrayerAlerts(days(FRIDAY, 1), all('silent', 10), new Date(0));
    expect(silent.every((a) => a.style === 'silent')).toBe(true);
    const onlyEarly = withPrayers({ prayers: { ...DEFAULT_PRAYER_ALERTS.prayers, asr: { style: 'off', before: 20 } } });
    const plan = planPrayerAlerts(days(FRIDAY, 1), onlyEarly, new Date(0));
    expect(plan.map((a) => a.kind)).toEqual(['before']);
    expect(anyPrayerAlert(onlyEarly)).toBe(true);
  });

  it('adds sunrise and a Jumuah reminder on Fridays only', () => {
    const settings = withPrayers({ sunrise: true, jumuah: { enabled: true, before: 60 } });
    const plan = planPrayerAlerts(days(FRIDAY, 7), settings, new Date(0));
    expect(plan.filter((a) => a.kind === 'sunrise')).toHaveLength(7);
    const jumuah = plan.filter((a) => a.kind === 'jumuah');
    expect(jumuah).toHaveLength(1);
    expect(jumuah[0]!.day).toBe(FRIDAY);
    const friday = days(FRIDAY, 1)[0]!;
    expect(jumuah[0]!.at.getTime()).toBe(friday.dhuhr.getTime() - 60 * 60_000);
  });

  it('drops alerts that are already past and skips days without times', () => {
    const [today, tomorrow] = days(FRIDAY, 2);
    const now = new Date(today!.asr.getTime() + 1000);
    const plan = planPrayerAlerts([today!, null, tomorrow!], all('notify'), now);
    expect(plan[0]!.prayer).toBe('maghrib');
    expect(plan[0]!.day).toBe(FRIDAY);
    expect(plan).toHaveLength(2 + 5);
  });
});
