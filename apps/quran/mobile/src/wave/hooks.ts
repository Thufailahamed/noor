/** Hooks shared by the Wave screens. */
import { useQuery } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { I18nManager } from 'react-native';
import { usePremium } from '../billing';
import { fill } from '../i18n-life';
import type { StringKey } from '../i18n';
import { hijriConverter, placeDay, useFormatTime, useNow } from '../life';
import { countdownText } from '../life-ui';
import { useStore, useT } from '../store';
import { flagState } from './flags';
import { useReduceMotion } from '../immersive/backdrop';
import { useConnectionQuality } from '../immersive/device';
import { createScheduler } from './schedule';
import { clock, viewSession } from './session';
import { withRetry, type CallOptions, type FailureReason, type Result } from './services';
import { useWave } from './store';
import { usableTheme } from './themes';
import type { SeasonalEvent, WaveAvailability } from './types';

/**
 * Right to left layout. React Native mirrors rows by itself once the app has restarted in Arabic; until then, and
 * after switching back to English, Wave mirrors them here. So a row is mirrored exactly once either way.
 */
export function directionOf(arabic: boolean, nativeRTL: boolean) {
  const flip = arabic !== nativeRTL;
  return { rtl: arabic, row: flip ? ('row-reverse' as const) : ('row' as const), align: flip ? ('right' as const) : ('left' as const) };
}
export function useWaveDirection() {
  const arabic = useStore((s) => s.language === 'ar');
  return useMemo(() => directionOf(arabic, I18nManager.isRTL), [arabic]);
}

/** Translates and fills in one go. */
export function useFill() {
  const t = useT();
  return useCallback((key: StringKey, values: Record<string, string | number>) => fill(t(key), values), [t]);
}

/** Every digit in the interface language's own numerals. */
export function useNumber() {
  const arabic = useStore((s) => s.language === 'ar');
  return useMemo(() => {
    const format = new Intl.NumberFormat(arabic ? 'ar-EG' : 'en-GB');
    return (n: number) => format.format(n);
  }, [arabic]);
}

export const digits = (text: string, arabic: boolean) => (arabic ? text.replace(/\d/g, (d) => '٠١٢٣٤٥٦٧٨٩'[Number(d)]!) : text);

export function useScheduler() {
  const place = useStore((s) => s.place);
  const prayer = useStore((s) => s.prayer);
  const offset = useStore((s) => s.hijriOffset);
  return useMemo(() => createScheduler({ place, prayer, convert: hijriConverter(offset), dayOf: (d) => placeDay(place, d) }), [place, prayer, offset]);
}

/** Says when a wave is open, in words. `live` counts down the last hour. */
export function useAvailabilityText() {
  const t = useT();
  const say = useFill();
  const arabic = useStore((s) => s.language === 'ar');
  const place = useStore((s) => s.place);
  const time = useFormatTime();
  return useCallback(
    (a: WaveAvailability, now: Date, live = false): string => {
      switch (a.state) {
        case 'always':
          return t('waveAnyTime');
        case 'needs-place':
          return t('waveNeedsPlace');
        case 'unknown':
          return t('waveUnknownTime');
        default: {
          const at = a.state === 'open' ? a.end : a.start;
          if (live && a.state === 'upcoming' && at.getTime() - now.getTime() < 3_600_000) return say('waveBeginsIn', { time: digits(countdownText(now, at), arabic) });
          const days = Math.round((Date.parse(placeDay(place, at)) - Date.parse(placeDay(place, now))) / 86_400_000);
          const clockTime = time(at);
          const when =
            days <= 0
              ? a.state === 'open'
                ? clockTime
                : say('waveToday', { time: clockTime })
              : days === 1
                ? say('waveTomorrow', { time: clockTime })
                : new Intl.DateTimeFormat(arabic ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'long', timeZone: place?.tz }).format(at);
          return say(a.state === 'open' ? 'waveOpenUntil' : 'waveBegins', { time: when });
        }
      }
    },
    [t, say, arabic, place, time],
  );
}

/** "12:05" in the interface language's numerals. */
export function useClock() {
  const arabic = useStore((s) => s.language === 'ar');
  return useCallback((ms: number) => digits(clock(ms), arabic), [arabic]);
}

/** The saved session and where it stands now. Settles it when its time passes. */
export function useSessionView(everyMs = 1000) {
  const session = useWave((s) => s.session);
  const now = useNow(everyMs).getTime();
  const view = session ? viewSession(session, Math.max(now, session.startedAt)) : null;
  const over = Boolean(session && session.endedAt === null && view && view.status !== 'active' && view.status !== 'paused');
  useEffect(() => {
    if (over) useWave.getState().settle();
  }, [over]);
  return { session, view };
}

export function useOffline() {
  return useConnectionQuality() === 'offline';
}

export function useGlobeTheme() {
  const id = useWave((s) => s.rendering.theme);
  return usableTheme(id, usePremium(), flagState('premiumThemes') === 'on');
}

/** Rendering choices as they may be used now: a premium theme that is no longer allowed falls back. */
export function useRendering() {
  const prefs = useWave((s) => s.rendering);
  const theme = useGlobeTheme();
  return { prefs: useMemo(() => ({ ...prefs, theme: theme.id }), [prefs, theme.id]), theme };
}

export function useStillness() {
  const system = useReduceMotion();
  return useWave((s) => s.rendering.reduceMotion) === 'always' || system;
}

export function useWaveHydrated() {
  const [ready, setReady] = useState(useWave.persist.hasHydrated());
  useEffect(() => {
    setReady(useWave.persist.hasHydrated());
    return useWave.persist.onFinishHydration(() => setReady(true));
  }, []);
  return ready;
}

export type Remote<T> = { state: 'loading' } | { state: 'ready'; data: T } | { state: 'failed'; reason: FailureReason; retry: () => void };

/** A read from a Wave service: cancelled on unmount, retried when safe, and never thrown. */
export function useRemote<T>(key: readonly unknown[], call: (options: CallOptions) => Promise<Result<T>>): Remote<T> {
  const query = useQuery({
    queryKey: ['wave', ...key],
    queryFn: ({ signal }) => withRetry(call, { signal }),
    retry: false,
    staleTime: 20_000,
    // "Unavailable" is an answer of its own and needs no network.
    networkMode: 'always',
  });
  const retry = () => void query.refetch();
  if (query.isPending) return { state: 'loading' };
  if (query.isError) return { state: 'failed', reason: 'failed', retry };
  return query.data.ok ? { state: 'ready', data: query.data.data } : { state: 'failed', reason: query.data.reason, retry };
}

/** A season's countdown and dates in words. */
export function useSeasonText() {
  const t = useT();
  const say = useFill();
  const number = useNumber();
  const arabic = useStore((s) => s.language === 'ar');
  return useMemo(() => {
    // Civil days carry no zone, so they are read and written in UTC.
    const format = new Intl.DateTimeFormat(arabic ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
    const short = new Intl.DateTimeFormat(arabic ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' });
    const day = (d: string) => format.format(new Date(`${d}T00:00:00Z`));
    // The year is written once when both ends share it.
    const start = (from: string, to: string) => (from.slice(0, 4) === to.slice(0, 4) ? short.format(new Date(`${from}T00:00:00Z`)) : day(from));
    const range = (from: string, to: string) => (from === to ? day(from) : say('waveSeasonDates', { from: start(from, to), to: day(to) }));
    return {
      range,
      countdown: (e: SeasonalEvent) => (e.ongoing ? t('waveSeasonNow') : e.inDays === 1 ? t('waveSeasonTomorrow') : say('waveSeasonInDays', { count: number(e.inDays) })),
      dates: (e: SeasonalEvent) => range(e.from, e.to),
    };
  }, [t, say, number, arabic]);
}

/** Day and time of something that happened. */
export function useWhen() {
  const arabic = useStore((s) => s.language === 'ar');
  const zone = useStore((s) => s.place?.tz);
  return useMemo(() => {
    const format = new Intl.DateTimeFormat(arabic ? 'ar-EG' : 'en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: zone });
    return (ms: number) => format.format(new Date(ms));
  }, [arabic, zone]);
}
