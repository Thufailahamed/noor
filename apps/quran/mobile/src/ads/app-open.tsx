import { localDay } from '@noor/quran-content';
import { usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { AdEventType, AppOpenAd } from 'react-native-google-mobile-ads';
import { suppressSubscriptionAds } from '../billing';
import { hasRecitationFocus } from '../recitation-focus';
import { AD_UNITS } from './config';
import { POLICY, canShowAppOpen } from './policy';
import { adsReady, lastAdActivity, markAdActivity, startAds } from './service';
import { useAdState } from './state';

/**
 * App open ad: a full screen ad over the app as it opens, and when the reader comes back to it.
 *
 * Paced by `canShowAppOpen` (grace, ad free time, gap, day cap). Never shown over Quran reading, the adhan,
 * onboarding, NOOR Wave or the subscription screen; never when the reader left the app because of an ad (a click, or a
 * full screen ad that sent them out). At launch it is shown only if it is ready within a few seconds, so a slow
 * network never leaves an ad popping over a reader who has already started; otherwise it waits for the next
 * return. Development builds skip the first-day grace; they only ever serve Google's test ads.
 */
const QUIET = [/^\/immersive/, /^\/surah/, /^\/mushaf/, /^\/hifz/, /^\/quran$/, /^\/life\/adhan/, /^\/onboarding/, /^\/account/, /^\/subscription/, /^\/share/, /^\/wave/];
/** How long after launch a newly loaded ad may still be shown. */
const LAUNCH_WAIT_MS = 4000;

let ad: AppOpenAd | null = null;
let loadedAt = 0;
let loading = false;
let showing = false;
let onLoaded: (() => void) | null = null;

/** An app open ad covers the screen right now. */
export const isAppOpenShowing = () => showing;

const canRequest = () => (adsReady() || __DEV__) && !suppressSubscriptionAds();
const fresh = () => ad !== null && Date.now() - loadedAt < POLICY.appOpenTtlMs;

function load() {
  if (loading || fresh() || !canRequest()) return;
  loading = true;
  const next = AppOpenAd.createForAdRequest(AD_UNITS.appOpen);
  next.addAdEventListener(AdEventType.LOADED, () => {
    loading = false;
    ad = next;
    loadedAt = Date.now();
    const done = onLoaded;
    onLoaded = null;
    done?.();
  });
  next.addAdEventListener(AdEventType.ERROR, () => {
    loading = false;
    if (ad === next) ad = null;
  });
  next.addAdEventListener(AdEventType.CLOSED, () => {
    showing = false;
    ad = null;
    markAdActivity();
    // The next one is fetched now, so it is ready for the next return.
    load();
  });
  next.load();
}

function tryShow(awayMs: number, path: string): boolean {
  if (showing || hasRecitationFocus() || suppressSubscriptionAds() || QUIET.some((rule) => rule.test(path))) return false;
  const now = Date.now();
  if (!canShowAppOpen(useAdState.getState(), now, localDay(new Date(now)), awayMs, __DEV__)) return false;
  if (!ad || !fresh()) {
    load();
    return false;
  }
  const current = ad;
  showing = true;
  markAdActivity();
  useAdState.getState().recordAppOpen(now);
  current.show().catch(() => {
    showing = false;
  });
  return true;
}

/** Mount once, near the root. Shows the app open ad at launch and on each return, as the rules allow. */
export function AppOpenAds({ enabled }: { enabled: boolean }) {
  const path = usePathname();
  const pathRef = useRef(path);
  pathRef.current = path;
  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const launchedAt = Date.now();
    void startAds().then(() => {
      if (!live) return;
      onLoaded = () => {
        if (live && Date.now() - launchedAt < LAUNCH_WAIT_MS) tryShow(Infinity, pathRef.current);
      };
      if (fresh()) onLoaded();
      else load();
    });
    let awayAt = 0;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        // Leaving because of an ad (a click, or an ad's own screen) is not a fresh visit.
        awayAt = showing || Date.now() - lastAdActivity() < 5000 ? 0 : Date.now();
        return;
      }
      if (state !== 'active' || !awayAt) return;
      const away = Date.now() - awayAt;
      awayAt = 0;
      tryShow(away, pathRef.current);
    });
    return () => {
      live = false;
      onLoaded = null;
      sub.remove();
    };
  }, [enabled]);
  return null;
}
