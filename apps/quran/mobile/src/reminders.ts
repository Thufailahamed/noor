/**
 * Local reminders. Nothing is sent to a server: notifications are scheduled on the device for the next few
 * days, and rescheduled whenever the app opens or something they depend on changes. That lets a reading
 * reminder skip a day whose goal is already met, and keeps prayer times right after travel.
 */
import { addDays, anyPrayerAlert, fastingStatus, formatTime, planPrayerAlerts, weekday, type PlannedPrayerAlert } from '@noor/lifestyle';
import { track } from './analytics/service';
import { localDay, planSchedule, refAtIndex, type KhatamPlan } from '@noor/quran-content';
import * as Notifications from 'expo-notifications';
import { router, type Href } from 'expo-router';
import { AppState, Platform } from 'react-native';
import { ADHAN_SOUNDS, channelFor, soundById } from './adhan-sounds';
import { fill } from './i18n-life';
import { strings, type StringKey } from './i18n';
import { isDone, isDue } from './habits/engine';
import { HABIT_LIBRARY } from './habits/library';
import { deviceZone, hijriConverter, prayerLabel, timesFor } from './life';
import { dedupeReminders, planWorshipReminders, type WorshipReminder } from './worship-reminders';
import { inQuietHours } from './wave/schedule';
import { useStore } from './store';
import { anyWaveReminder, waveReminderSignature, waveReminders } from './wave/reminders';
import { useWave } from './wave/store';

Notifications.setNotificationHandler({
  handleNotification: async (notification) => {
    // With the app open at prayer time, the adhan screen takes over and plays the sound itself.
    const inApp = notification.request.content.data?.kind === 'adhan' && useStore.getState().adhan.inApp;
    return {
      shouldShowBanner: !inApp,
      shouldShowList: true,
      shouldPlaySound: !inApp,
      shouldSetBadge: false,
    };
  },
});

/** Identifiers of one-off alerts (snoozes, tests) that a reschedule must keep. */
const KEEP_PREFIX = 'keep-';
const SNOOZE_MINUTES = 10;

/** iOS keeps at most 64 pending local notifications per app. */
const LIMIT = 60;

export type PermissionState = 'granted' | 'denied' | 'undetermined';

export async function permissionState(): Promise<PermissionState> {
  try {
    const p = await Notifications.getPermissionsAsync();
    return p.granted || p.ios?.status === Notifications.IosAuthorizationStatus.PROVISIONAL
      ? 'granted'
      : p.canAskAgain
        ? 'undetermined'
        : 'denied';
  } catch {
    return 'denied';
  }
}

export async function askPermission(): Promise<PermissionState> {
  const current = await permissionState();
  if (current !== 'undetermined') return current;
  try {
    const p = await Notifications.requestPermissionsAsync({
      ios: { allowAlert: true, allowSound: true, allowBadge: false },
    });
    return p.granted ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}

async function ensureChannels() {
  const t = (key: StringKey) => strings[useStore.getState().language][key];
  // The snooze button on prayer alerts.
  await Notifications.setNotificationCategoryAsync('prayer', [
    { identifier: 'snooze', buttonTitle: fill(t('notifSnooze'), { minutes: SNOOZE_MINUTES }), options: { opensAppToForeground: false } },
  ]);
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('reading', {
    name: 'Reading',
    importance: Notifications.AndroidImportance.DEFAULT,
  });
  await Notifications.setNotificationChannelAsync('prayer', {
    name: 'Prayer times',
    importance: Notifications.AndroidImportance.HIGH,
  });
  await Notifications.setNotificationChannelAsync('prayer-silent', {
    name: 'Prayer times (silent)',
    importance: Notifications.AndroidImportance.DEFAULT,
    sound: null,
    vibrationPattern: [0],
  });
  for (const sound of ADHAN_SOUNDS) {
    if (!sound.file) continue;
    await Notifications.setNotificationChannelAsync(channelFor(sound.id), {
      name: `Adhan (${strings.en[sound.label]})`,
      importance: Notifications.AndroidImportance.MAX,
      sound: sound.file,
      audioAttributes: { usage: Notifications.AndroidAudioUsage.ALARM, contentType: Notifications.AndroidAudioContentType.SONIFICATION },
    });
  }
}

interface Planned {
  date: Date;
  title: string;
  body: string;
  url: string;
  channel: string;
  /** true for the system sound, false for none, or a bundled file name. */
  sound?: boolean | string;
  category?: 'prayer';
  kind?: 'adhan';
}

type Translate = (key: StringKey) => string;

/** The notification for one prayer alert. */
export function prayerNotification(a: PlannedPrayerAlert, t: Translate, time: (d: Date) => string): Planned {
  const s = useStore.getState().adhan;
  const label = a.prayer === 'sunrise' ? t('sunrise') : t(prayerLabel(a.prayer, a.day));
  const base = { date: a.at, category: 'prayer' as const };
  const quiet = a.style === 'silent';
  const plain = { sound: !quiet, channel: quiet ? 'prayer-silent' : 'prayer' };
  switch (a.kind) {
    case 'adhan': {
      const sound = soundById(a.prayer === 'fajr' ? s.fajrSound : s.sound);
      const adhan = a.style === 'adhan' && sound.file ? { sound: sound.file, channel: channelFor(sound.id) } : plain;
      return {
        ...base,
        ...adhan,
        title: fill(t('notifPrayerTitle'), { prayer: label }),
        body: `${fill(t('notifPrayerBody'), { prayer: label })} ${time(a.prayerTime)}`,
        url: `/life/adhan?prayer=${a.prayer}&day=${a.day}`,
        kind: 'adhan',
      };
    }
    case 'before':
      return {
        ...base,
        ...plain,
        title: fill(t('notifBeforeTitle'), { prayer: label, minutes: a.minutes ?? 0 }),
        body: fill(t('notifBeforeBody'), { prayer: label, time: time(a.prayerTime) }),
        url: '/life/prayer',
      };
    case 'sunrise':
      return { ...base, ...plain, title: t('notifSunriseTitle'), body: fill(t('notifSunriseBody'), { time: time(a.prayerTime) }), url: '/life/prayer' };
    case 'jumuah':
      return {
        ...base,
        sound: true,
        channel: 'prayer',
        title: t('notifJumuahTitle'),
        body: fill(t('notifJumuahBody'), { time: time(a.prayerTime) }),
        url: '/surah/18',
      };
  }
}

/** The notification for a worship reminder that follows prayer times. */
export function worshipNotification(w: WorshipReminder, t: Translate, time: (d: Date) => string): Planned {
  const base = { date: w.date, url: w.url, channel: w.channel };
  switch (w.kind) {
    case 'adhkar-morning':
      return { ...base, title: t('notifMorningTitle'), body: t('notifAdhkarBody') };
    case 'adhkar-evening':
      return { ...base, title: t('notifEveningTitle'), body: t('notifAdhkarBody') };
    case 'last-third':
      return { ...base, title: t('notifLastThirdTitle'), body: t('notifLastThirdBody') };
    case 'kahf':
      return { ...base, title: t('notifKahfTitle'), body: t('notifKahfBody') };
    case 'post-salah':
      return { ...base, title: fill(t('notifPostSalahTitle'), { prayer: t((w.prayer ?? 'dhuhr') as StringKey) }), body: t('notifPostSalahBody') };
    case 'suhoor-precaution':
      return { ...base, title: t('notifPrecautionTitle'), body: fill(t('notifPrecautionBody'), { time: w.time ? time(w.time) : '' }) };
  }
}

/** Prayer alerts from now, soonest first, for the next few days. */
export function upcomingPrayerAlerts(now = new Date(), days = 4): PlannedPrayerAlert[] {
  const s = useStore.getState();
  if (!s.place) return [];
  const convert = hijriConverter(s.hijriOffset);
  const today = localDay(now);
  const times = Array.from({ length: days }, (_, i) => timesFor(s.place!, addDays(today, i), convert));
  return planPrayerAlerts(times, s.adhan, now);
}

const at = (day: string, hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  const [y, mo, d] = day.split('-').map(Number) as [number, number, number];
  return new Date(y, mo - 1, d, h, m, 0);
};

function portionText(plan: KhatamPlan, day: string, surahName: (n: number) => string): string | null {
  const portion = planSchedule(plan, PAGE_STARTS.current).find((p) => p.date === day);
  if (!portion || portion.done) return null;
  const from = refAtIndex(portion.fromIndex);
  const to = refAtIndex(portion.toIndex - 1);
  return `${surahName(from.surah)} ${from.surah}:${from.ayah} – ${surahName(to.surah)} ${to.surah}:${to.ayah}`;
}

/** Page starts from the verified metadata, set once the Quran has loaded. Without them plans split by ayah. */
export const PAGE_STARTS: {
  current: { index: number; surah: number; ayah: number }[];
  names: string[];
} = { current: [], names: [] };

/** Everything that should be scheduled from now, soonest first. */
export function plannedReminders(now = new Date(), limit = LIMIT): Planned[] {
  const s = useStore.getState();
  const t = (key: StringKey) => strings[s.language][key];
  const today = localDay(now);
  const convert = hijriConverter(s.hijriOffset);
  const locale = s.language === 'ar' ? 'ar-EG' : 'en-GB';
  const time = (d: Date) => formatTime(d, locale, s.place?.tz);
  const out: Planned[] = [];
  const r = s.reminders;
  const surahName = (n: number) => PAGE_STARTS.names[n - 1] ?? `${n}`;

  if (r.reading.enabled) {
    const active = s.plans.find((p) => !p.completedDay);
    const goalMet = s.dailyTarget > 0 && (s.dailyActivity[today]?.ayahsRead ?? 0) >= s.dailyTarget;
    for (let i = 0; i < 7; i++) {
      const day = addDays(today, i);
      if (!r.reading.days.includes(weekday(day))) continue;
      if (i === 0 && r.reading.skipWhenDone && goalMet) continue;
      const portion = active ? portionText(active, day, surahName) : null;
      for (const hhmm of [r.reading.time, r.reading.second]) {
        if (!hhmm) continue;
        out.push({
          date: at(day, hhmm),
          title: t('notifReadTitle'),
          body: portion ? fill(t('notifKhatamBody'), { portion }) : t('notifReadBody'),
          url: active ? '/journey/khatam' : '/journey',
          channel: 'reading',
        });
      }
    }
  }

  if (s.place) {
    for (const alert of upcomingPrayerAlerts(now)) out.push(prayerNotification(alert, t, time));
    for (let i = 0; i < 7; i++) {
      const day = addDays(today, i);
      const times = timesFor(s.place, day, convert);
      if (!times) continue;
      if (convert(day).month === 9) {
        if (r.suhoor) {
          out.push({
            date: new Date(times.fajr.getTime() - 45 * 60_000),
            title: t('notifSuhoorTitle'),
            body: fill(t('notifSuhoorBody'), { time: time(times.fajr) }),
            url: '/life/ramadan',
            channel: 'prayer',
          });
        }
        if (r.iftar) {
          out.push({
            date: times.maghrib,
            title: t('notifIftarTitle'),
            body: t('notifIftarBody'),
            url: '/life/adhkar/fasting',
            channel: 'prayer',
          });
        }
      }
    }
    // Adhkar windows, the last third of the night, Al-Kahf, after-prayer and the Ramadan pre-Fajr reminder.
    const quiet = useWave.getState().notifications.quietHours;
    const place = s.place;
    for (const w of planWorshipReminders(
      {
        today,
        timesOf: (day) => timesFor(place, day, convert),
        isRamadan: (day) => convert(day).month === 9,
        tz: place.tz,
        adhkar: r.adhkar,
        adhkarTimes: r.adhkarTimes,
        lastThird: r.lastThird,
        kahf: r.kahf,
        postSalah: r.postSalah,
        suhoorPrecaution: r.suhoorPrecaution,
        inQuiet: quiet.enabled ? (d) => inQuietHours(d.getHours() * 60 + d.getMinutes(), quiet.from, quiet.to) : undefined,
      },
      now,
    ))
      out.push(worshipNotification(w, t, time));
  }

  if (r.fasting) {
    for (let i = 0; i < 7; i++) {
      const eve = addDays(today, i);
      const day = addDays(eve, 1);
      if (fastingStatus(day, convert(day)).recommended.length === 0) continue;
      out.push({
        date: at(eve, '20:30'),
        title: t('notifFastTitle'),
        body: t('notifFastBody'),
        url: '/life/fasting',
        channel: 'reading',
      });
    }
  }

  for (const habit of s.habits) {
    if (!habit.reminder) continue;
    const name = HABIT_LIBRARY.find((h) => h.id === habit.libraryId)?.[s.language] ?? habit.title;
    for (let i = 0; i < 7; i++) {
      const day = addDays(today, i);
      if (!isDue(habit, day) || (i === 0 && isDone(habit, s.habitLog, day))) continue;
      out.push({
        date: at(day, habit.reminder),
        title: t('habitNotifTitle'),
        body: name,
        url: `/habits/${habit.id}`,
        channel: 'reading',
      });
    }
  }

  const soon = now.getTime() + 5_000;
  const next = (list: Planned[], count: number) =>
    list
      .filter((p) => p.date.getTime() > soon)
      .sort((a, b) => a.date.getTime() - b.date.getTime())
      .slice(0, count);
  // NOOR Wave only uses the room that is left, so it can never push out an adhan or a reading reminder.
  const own = next(dedupeReminders(next(out, out.length)), limit);
  return next(dedupeReminders([...own, ...next(waveReminders(now, t), limit - own.length)]), limit);
}

export const anyReminderOn = () => {
  const s = useStore.getState();
  const r = s.reminders;
  return (
    s.habits.some((h) => h.reminder && !h.archived) ||
    r.reading.enabled ||
    anyPrayerAlert(s.adhan) ||
    r.suhoor ||
    r.iftar ||
    r.adhkar ||
    r.fasting ||
    r.lastThird.enabled ||
    r.kahf.enabled ||
    r.postSalah.enabled ||
    r.suhoorPrecaution > 0 ||
    anyWaveReminder()
  );
};

function content(p: Omit<Planned, 'date'>): Notifications.NotificationContentInput {
  return {
    title: p.title,
    body: p.body,
    data: { url: p.url, channel: p.channel, sound: p.sound ?? true, ...(p.kind ? { kind: p.kind } : {}) },
    sound: p.sound ?? true,
    ...(p.category ? { categoryIdentifier: p.category } : {}),
    interruptionLevel: p.kind === 'adhan' ? 'timeSensitive' : 'active',
  };
}

function schedule(p: Omit<Planned, 'date'>, trigger: Notifications.NotificationTriggerInput, identifier?: string) {
  return Notifications.scheduleNotificationAsync({ content: content(p), trigger, ...(identifier ? { identifier } : {}) });
}

/** Sends a prayer alert a few seconds from now, exactly as it would come at prayer time. */
export async function testPrayerAlert(prayer: PlannedPrayerAlert['prayer'], style: PlannedPrayerAlert['style']): Promise<boolean> {
  if ((await askPermission()) !== 'granted') return false;
  await ensureChannels();
  const s = useStore.getState();
  const t: Translate = (key) => strings[s.language][key];
  const locale = s.language === 'ar' ? 'ar-EG' : 'en-GB';
  const now = new Date();
  const alert: PlannedPrayerAlert = { kind: prayer === 'sunrise' ? 'sunrise' : 'adhan', prayer, day: localDay(now), at: now, prayerTime: now, style };
  const p = prayerNotification(alert, t, (d) => formatTime(d, locale, s.place?.tz));
  if (p.kind === 'adhan') p.url += '&test=1';
  await schedule(
    p,
    { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: 5, channelId: p.channel },
    `${KEEP_PREFIX}test-${Date.now()}`,
  );
  return true;
}

/** Repeats a prayer alert in a few minutes, from its snooze button. */
async function snooze(request: Notifications.NotificationRequest) {
  const c = request.content;
  const data = (c.data ?? {}) as { url?: string; channel?: string; sound?: boolean | string; kind?: 'adhan' };
  await schedule(
    {
      title: c.title ?? '',
      body: c.body ?? '',
      url: data.url ?? '/life/prayer',
      channel: data.channel ?? 'prayer',
      sound: data.sound ?? true,
      category: 'prayer',
      kind: data.kind,
    },
    { type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL, seconds: SNOOZE_MINUTES * 60, channelId: data.channel ?? 'prayer' },
    `${KEEP_PREFIX}snooze-${Date.now()}`,
  );
}

let running: Promise<number> | null = null;

/** Replaces every scheduled reminder. Returns how many were scheduled. */
export function rescheduleReminders(): Promise<number> {
  const next = (async () => {
    if (running) await running.catch(() => 0);
    try {
      // Snoozed and test alerts survive a reschedule; everything else is planned afresh.
      const scheduled = await Notifications.getAllScheduledNotificationsAsync();
      const kept = scheduled.filter((n) => n.identifier.startsWith(KEEP_PREFIX)).length;
      await Promise.all(
        scheduled.filter((n) => !n.identifier.startsWith(KEEP_PREFIX)).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)),
      );
      if (!anyReminderOn() || (await permissionState()) !== 'granted') return 0;
      await ensureChannels();
      const planned = plannedReminders(new Date(), Math.max(0, LIMIT - kept));
      for (const p of planned) await schedule(p, { type: Notifications.SchedulableTriggerInputTypes.DATE, date: p.date, channelId: p.channel });
      return planned.length;
    } catch {
      return 0;
    }
  })();
  running = next;
  return next;
}

/** What reminders depend on; a change reschedules them. */
function signature(): string {
  const s = useStore.getState();
  const today = localDay(new Date());
  const active = s.plans.find((p) => !p.completedDay);
  return JSON.stringify([
    today,
    s.reminders,
    s.adhan,
    s.place,
    s.prayer,
    s.hijriOffset,
    s.language,
    s.dailyTarget,
    s.dailyTarget > 0 && (s.dailyActivity[today]?.ayahsRead ?? 0) >= s.dailyTarget,
    active ? [active.id, active.endDay] : null,
    s.habits,
    s.habitLog[today],
    waveReminderSignature(),
    // A new device zone (travel, or a daylight-saving change) moves every local time.
    deviceZone(),
    new Date().getTimezoneOffset(),
  ]);
}

/** Keeps reminders scheduled while the app runs, and opens the screen a tapped reminder points to. */
export function watchReminders(): () => void {
  let last = '';
  let timer: ReturnType<typeof setTimeout> | undefined;
  const run = () => {
    const sig = signature();
    if (sig === last) return;
    last = sig;
    void rescheduleReminders();
  };
  run();
  const app = AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      last = '';
      run();
    }
  });
  const later = () => {
    clearTimeout(timer);
    timer = setTimeout(run, 1500);
  };
  const unsubscribe = useStore.subscribe(later);
  const unsubscribeWave = useWave.subscribe(later);
  const open = (response: Notifications.NotificationResponse | null) => {
    if (!response) return;
    if (response.actionIdentifier === 'snooze') {
      void snooze(response.notification.request);
      return;
    }
    const url = response.notification.request.content.data?.url;
    if (typeof url === 'string' && url.startsWith('/')) {
      track('notification_opened', { kind: notificationKind(response.notification.request.content.data?.kind, url) });
      router.push(url as Href);
    }
  };
  const tapped = Notifications.addNotificationResponseReceivedListener(open);
  // At prayer time with the app open, show the adhan screen instead of a banner.
  const received = Notifications.addNotificationReceivedListener((notification) => {
    const data = notification.request.content.data;
    if (data?.kind === 'adhan' && useStore.getState().adhan.inApp && typeof data.url === 'string') router.push(data.url as Href);
  });
  void Notifications.getLastNotificationResponseAsync()
    .then((response) => {
      open(response);
      return Notifications.clearLastNotificationResponseAsync?.();
    })
    .catch(() => {});
  return () => {
    clearTimeout(timer);
    app.remove();
    unsubscribe();
    unsubscribeWave();
    tapped.remove();
    received.remove();
  };
}

/** A short code for analytics: the alert's kind, or the screen it opens without numbers ("/surah/18" is "surah"). */
export function notificationKind(kind: unknown, url: string): string {
  if (typeof kind === 'string' && /^[a-z0-9_-]{1,40}$/i.test(kind)) return kind;
  const path = (url.split('?')[0] ?? '')
    .split('/')
    .filter((part) => /^[a-z_-]+$/i.test(part))
    .join('.');
  return path.slice(0, 40) || 'home';
}
