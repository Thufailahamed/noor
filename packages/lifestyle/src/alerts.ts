/**
 * Prayer alerts: which notifications to raise around each prayer, worked out from the day's prayer times
 * and the user's choices. Pure, so the app can schedule the result and tests can check it.
 */
import { weekday } from './days';
import { SALAH, type DayTimes, type Salah } from './prayer';

/**
 * How a prayer is announced at its time.
 * off: nothing. silent: a banner with no sound. notify: the system sound. adhan: the chosen adhan sound.
 */
export const ALERT_STYLES = ['off', 'silent', 'notify', 'adhan'] as const;
export type AlertStyle = (typeof ALERT_STYLES)[number];

/** Minutes before a prayer that an early reminder may be set to; 0 is no reminder. */
export const BEFORE_MINUTES = [0, 5, 10, 15, 20, 30, 45, 60] as const;
/** Minutes before Friday's Dhuhr that the Jumu'ah reminder may be set to. */
export const JUMUAH_MINUTES = [30, 45, 60, 90, 120] as const;

export interface PrayerAlert {
  style: AlertStyle;
  /** Minutes before the prayer for an early reminder; 0 for none. */
  before: number;
}

export interface PrayerAlertSettings {
  prayers: Record<Salah, PrayerAlert>;
  /** Alert at sunrise, when the time for Fajr ends. */
  sunrise: boolean;
  /** A reminder before Friday's Dhuhr to get ready for Jumu'ah. */
  jumuah: { enabled: boolean; before: number };
}

export const DEFAULT_PRAYER_ALERTS: PrayerAlertSettings = {
  prayers: {
    fajr: { style: 'off', before: 0 },
    dhuhr: { style: 'off', before: 0 },
    asr: { style: 'off', before: 0 },
    maghrib: { style: 'off', before: 0 },
    isha: { style: 'off', before: 0 },
  },
  sunrise: false,
  jumuah: { enabled: false, before: 60 },
};

/** One alert to schedule. */
export interface PlannedPrayerAlert {
  /** adhan: at the prayer's time. before: an early reminder. sunrise: Fajr ends. jumuah: Friday reminder. */
  kind: 'adhan' | 'before' | 'sunrise' | 'jumuah';
  prayer: Salah | 'sunrise';
  /** The day the prayer belongs to, YYYY-MM-DD. */
  day: string;
  /** When the alert fires. */
  at: Date;
  /** The prayer's own time. */
  prayerTime: Date;
  /** How the alert sounds. Early, sunrise and Jumu'ah reminders follow the prayer's style, but never the adhan. */
  style: Exclude<AlertStyle, 'off'>;
  /** For early and Jumu'ah reminders, how many minutes before the prayer. */
  minutes?: number;
  /** Friday's Dhuhr is Jumu'ah. */
  jumuah?: boolean;
}

export function anyPrayerAlert(settings: PrayerAlertSettings): boolean {
  return SALAH.some((p) => settings.prayers[p].style !== 'off' || settings.prayers[p].before > 0) || settings.sunrise || settings.jumuah.enabled;
}

const minutes = (n: number) => n * 60_000;

/**
 * Alerts for the given days, after `now`, soonest first.
 * `days` are the prayer times for consecutive days starting today; missing days (polar nights) are skipped.
 */
export function planPrayerAlerts(days: (DayTimes | null)[], settings: PrayerAlertSettings, now: Date): PlannedPrayerAlert[] {
  const out: PlannedPrayerAlert[] = [];
  for (const times of days) {
    if (!times) continue;
    const friday = weekday(times.day) === 5;
    for (const prayer of SALAH) {
      const choice = settings.prayers[prayer];
      const prayerTime = times[prayer];
      const jumuah = friday && prayer === 'dhuhr';
      if (choice.style !== 'off') {
        out.push({ kind: 'adhan', prayer, day: times.day, at: prayerTime, prayerTime, style: choice.style, jumuah });
      }
      if (choice.before > 0) {
        out.push({
          kind: 'before',
          prayer,
          day: times.day,
          at: new Date(prayerTime.getTime() - minutes(choice.before)),
          prayerTime,
          style: reminderStyle(choice.style),
          minutes: choice.before,
          jumuah,
        });
      }
    }
    if (settings.sunrise) {
      out.push({
        kind: 'sunrise',
        prayer: 'sunrise',
        day: times.day,
        at: times.sunrise,
        prayerTime: times.sunrise,
        style: reminderStyle(settings.prayers.fajr.style),
      });
    }
    if (friday && settings.jumuah.enabled) {
      out.push({
        kind: 'jumuah',
        prayer: 'dhuhr',
        day: times.day,
        at: new Date(times.dhuhr.getTime() - minutes(settings.jumuah.before)),
        prayerTime: times.dhuhr,
        style: 'notify',
        minutes: settings.jumuah.before,
        jumuah: true,
      });
    }
  }
  return out.filter((a) => a.at.getTime() > now.getTime()).sort((a, b) => a.at.getTime() - b.at.getTime() || order(a) - order(b));
}

/** Reminders around a prayer never play the full adhan; a silent prayer keeps its reminders silent too. */
function reminderStyle(style: AlertStyle): Exclude<AlertStyle, 'off' | 'adhan'> {
  return style === 'silent' ? 'silent' : 'notify';
}

const KIND_ORDER: Record<PlannedPrayerAlert['kind'], number> = { jumuah: 0, before: 1, adhan: 2, sunrise: 3 };
const order = (a: PlannedPrayerAlert) => KIND_ORDER[a.kind];
