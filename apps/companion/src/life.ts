/** Prayer, place and calendar helpers shared by the lifestyle screens, the home screen and reminders. */
import {
  arithmeticHijri,
  dayInZone,
  formatHijri,
  formatTime,
  hasMoved,
  hijriDayAt,
  intlHijri,
  prayerTimes,
  prayerWindow,
  ramadanDates,
  ramadanYear,
  suggestedSettings,
  withOffset,
  type DayTimes,
  type HijriConverter,
  type PrayerName,
} from '@noor/lifestyle';
import { localDay } from '@noor/quran-content';
import * as Location from 'expo-location';
import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import type { StringKey } from './i18n';
import { useStore, type Place } from './store';

const umalqura = intlHijri();
const baseHijri: HijriConverter = umalqura ?? arithmeticHijri;
export const HIJRI_SOURCE: 'umm-al-qura' | 'arithmetic' = umalqura ? 'umm-al-qura' : 'arithmetic';

export const hijriConverter = (offset: number) => withOffset(baseHijri, offset);

export function useHijri(): HijriConverter {
  const offset = useStore((s) => s.hijriOffset);
  return useMemo(() => hijriConverter(offset), [offset]);
}

/** The current instant, refreshed every `ms` and when the app returns to the front or a screen is focused. */
export function useNow(ms = 1000): Date {
  const [now, setNow] = useState(() => new Date());
  const refresh = useCallback(() => setNow(new Date()), []);
  useFocusEffect(refresh);
  useEffect(() => {
    const timer = setInterval(refresh, ms);
    const sub = AppState.addEventListener('change', (state) => state === 'active' && refresh());
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [ms, refresh]);
  return now;
}

/** Today's local day, rolling over at midnight and when the app comes back. */
export function useToday(): string {
  const now = useNow(30_000);
  return localDay(now);
}

/** The place's calendar day for an instant: its own zone for a chosen city, otherwise the device's. */
export const placeDay = (place: Place | null, instant: Date) => (place?.tz ? dayInZone(instant, place.tz) : localDay(instant));

/** Today at the chosen place, for calendar facts such as Ramadan that the prayer screens also show. */
export function usePlaceToday(): string {
  const now = useNow(30_000);
  const place = useStore((s) => s.place);
  return placeDay(place, now);
}

export function useFormatTime() {
  const language = useStore((s) => s.language);
  const place = useStore((s) => s.place);
  return useCallback((date: Date) => formatTime(date, language === 'ar' ? 'ar-EG' : 'en-GB', place?.tz, undefined), [language, place?.tz]);
}

export function isRamadanDay(convert: HijriConverter, day: string) {
  return convert(day).month === 9;
}

export function timesFor(place: Place, day: string, convert: HijriConverter): DayTimes | null {
  const { prayer } = useStore.getState();
  return prayerTimes(place, day, prayer, {
    ramadan: isRamadanDay(convert, day),
  });
}

/** Prayer times for a day at the chosen place, or null without a place. */
export function usePrayerDay(day: string): DayTimes | null {
  const place = useStore((s) => s.place);
  const prayer = useStore((s) => s.prayer);
  const convert = useHijri();
  return useMemo(
    () =>
      place
        ? prayerTimes(place, day, prayer, {
            ramadan: isRamadanDay(convert, day),
          })
        : null,
    [place, day, prayer, convert],
  );
}

export function usePrayerWindow(now: Date) {
  const place = useStore((s) => s.place);
  const prayer = useStore((s) => s.prayer);
  const convert = useHijri();
  // Recomputed each minute, not each second.
  const minute = Math.floor(now.getTime() / 60_000);
  return useMemo(
    () =>
      place
        ? prayerWindow(
            place,
            new Date(minute * 60_000 + 1000),
            prayer,
            (d) => placeDay(place, d),
            (d) => isRamadanDay(convert, d),
          )
        : null,
    [place, prayer, convert, minute],
  );
}

export function useRamadan(today: string) {
  const convert = useHijri();
  return useMemo(() => ramadanDates(convert, ramadanYear(convert, today)), [convert, today]);
}

export function hijriLabel(convert: HijriConverter, day: string, language: 'en' | 'ar') {
  return formatHijri(convert(day), language);
}

export const PRAYER_LABEL: Record<PrayerName, StringKey> = {
  fajr: 'fajr',
  sunrise: 'sunrise',
  dhuhr: 'dhuhr',
  asr: 'asr',
  maghrib: 'maghrib',
  isha: 'isha',
};

/** Friday's Dhuhr is Jumu'ah. */
export function prayerLabel(name: PrayerName, day: string): StringKey {
  return name === 'dhuhr' && new Date(`${day}T00:00:00Z`).getUTCDay() === 5 ? 'jumuah' : PRAYER_LABEL[name];
}

export class LocateError extends Error {
  constructor(readonly reason: 'denied' | 'failed') {
    super(reason);
  }
}

/** The device's own time zone. */
export const deviceZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;

async function position(fresh: boolean) {
  const current = await Promise.race([
    Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }).catch(() => null),
    new Promise<null>((resolve) => setTimeout(() => resolve(null), 15_000)),
  ]);
  if (current || fresh) return current;
  return Location.getLastKnownPositionAsync().catch(() => null);
}

/** Names a position by reverse geocoding when that works, keeping the previous name when it is the same spot. */
async function describe(latitude: number, longitude: number, previous: Place | null): Promise<Place> {
  let name: string | undefined;
  let country: string | undefined;
  let cc: string | undefined;
  let tz: string | undefined;
  try {
    const [found] = await Location.reverseGeocodeAsync({ latitude, longitude });
    name = found?.city ?? found?.subregion ?? found?.region ?? undefined;
    country = found?.country ?? undefined;
    cc = found?.isoCountryCode ?? undefined;
    tz = found?.timezone ?? undefined;
  } catch {
    // Offline: keep what is known.
  }
  const same = previous?.source === 'gps' && !hasMoved(previous, { latitude, longitude }, 20);
  return {
    name: name ?? (same ? previous.name : `${latitude.toFixed(3)}, ${longitude.toFixed(3)}`),
    country: country ?? (same ? previous.country : undefined),
    cc: cc ?? (same ? previous.cc : undefined),
    latitude,
    longitude,
    // The geocoder knows the zone of the spot itself; without it (offline), the device's clock is the best guess.
    tz: tz ?? deviceZone(),
    source: 'gps',
  };
}

/** The device's position, asking for permission. Choosing it turns on following the device. */
export async function locate(): Promise<Place> {
  const permission = await Location.requestForegroundPermissionsAsync();
  if (permission.status !== 'granted') throw new LocateError('denied');
  const found = await position(false);
  if (!found) throw new LocateError('failed');
  return describe(found.coords.latitude, found.coords.longitude, useStore.getState().place);
}

/** Saves a place; while the method is automatic, it follows the place's country. A city stops following the device. */
export function setPlace(place: Place) {
  const { prayerAuto, prayer, update } = useStore.getState();
  const follow = { placeAuto: place.source === 'gps', placeCheckedAt: place.source === 'gps' ? Date.now() : null };
  update(prayerAuto ? { place, ...follow, prayer: { ...prayer, ...suggestedSettings(place.cc) } } : { place, ...follow });
}

/** How often the location is checked again when the app comes back. */
const RECHECK_MS = 10 * 60_000;
let checking: Promise<boolean> | null = null;

/**
 * Follows the device: if the place is automatic and location access was already given, takes a fresh fix and
 * saves it when it is a real move (or a new time zone). Prayer times, alerts, the qibla and the day all follow
 * the saved place. Never asks for permission unless `prompt` is set. Resolves true when the place changed.
 */
export function refreshLocation(options: { prompt?: boolean; force?: boolean } = {}): Promise<boolean> {
  if (checking) return checking;
  checking = (async () => {
    const state = useStore.getState();
    if (!state.placeAuto) return false;
    if (!options.force && state.place && state.placeCheckedAt && Date.now() - state.placeCheckedAt < RECHECK_MS) return false;
    let permission = await Location.getForegroundPermissionsAsync().catch(() => null);
    if (permission?.status !== 'granted' && options.prompt && permission?.canAskAgain !== false) {
      permission = await Location.requestForegroundPermissionsAsync().catch(() => null);
    }
    if (permission?.status !== 'granted') return false;
    const found = await position(true);
    if (!found) return false;
    const { latitude, longitude } = found.coords;
    const previous = useStore.getState().place;
    // A place saved before zones were kept is described again once, to gain its zone. A new zone always
    // comes with a move of more than a few kilometres, so distance alone decides.
    if (previous?.tz && !hasMoved(previous, { latitude, longitude })) {
      useStore.getState().update({ placeCheckedAt: Date.now() });
      return false;
    }
    setPlace(await describe(latitude, longitude, previous));
    return true;
  })().finally(() => {
    checking = null;
  });
  return checking;
}

/**
 * Keeps the place in step with the device while the app runs: on start, whenever the app comes back, and on
 * a move of a few kilometres while it is open. Returns a function that stops it.
 */
export function watchLocation(): () => void {
  void refreshLocation({ force: true });
  const app = AppState.addEventListener('change', (state) => state === 'active' && void refreshLocation());
  let watcher: Location.LocationSubscription | null = null;
  let stopped = false;
  const startWatching = async () => {
    const { placeAuto } = useStore.getState();
    const permission = await Location.getForegroundPermissionsAsync().catch(() => null);
    if (stopped || watcher || !placeAuto || permission?.status !== 'granted') return;
    watcher = await Location.watchPositionAsync(
      { accuracy: Location.Accuracy.Low, distanceInterval: 3000, timeInterval: 5 * 60_000 },
      () => void refreshLocation({ force: true }),
    ).catch(() => null);
    if (stopped) watcher?.remove();
  };
  void startWatching();
  const unsubscribe = useStore.subscribe((s, before) => {
    if (s.placeAuto === before.placeAuto && s.place === before.place) return;
    if (!s.placeAuto) {
      watcher?.remove();
      watcher = null;
    } else void startWatching();
  });
  return () => {
    stopped = true;
    app.remove();
    unsubscribe();
    watcher?.remove();
  };
}

/** The day whose Hijri date is current at the place: the Islamic day begins at Maghrib. */
export function useHijriToday(now: Date): string {
  const place = useStore((s) => s.place);
  const prayer = useStore((s) => s.prayer);
  const day = placeDay(place, now);
  const minute = Math.floor(now.getTime() / 60_000);
  return useMemo(() => {
    const maghrib = place ? prayerTimes(place, day, prayer)?.maghrib : null;
    return hijriDayAt(day, new Date(minute * 60_000), maghrib);
  }, [place, prayer, day, minute]);
}

/** Adhkar are counted per category, so a dhikr said in the morning and again at night counts twice. */
export const countKey = (category: string, id: string) => `${category}/${id}`;
