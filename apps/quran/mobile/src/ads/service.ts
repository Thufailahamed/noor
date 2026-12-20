import { hasRecitationFocus } from '../recitation-focus';
import { useEffect, useState } from 'react';
import mobileAds, {
  AdEventType,
  AdsConsent,
  InterstitialAd,
  MaxAdContentRating,
  RewardedAd,
  RewardedAdEventType,
} from 'react-native-google-mobile-ads';
import { localDay } from '@noor/quran-content';
import { suppressSubscriptionAds, useSuppressSubscriptionAds } from '../billing';
import { AD_UNITS } from './config';
import { canShowFullscreen, canShowInline, pastGrace } from './policy';
import { useAdState } from './state';

/**
 * Ads are best effort: every failure (no fill, offline, consent refused, SDK missing) leaves the app exactly
 * as it was. Nothing here ever throws into a screen.
 */
let started: Promise<boolean> | null = null;
let canRequest = false;

/** Asks for consent where the law requires it, then starts the SDK. Safe to call more than once. Counts no session: see `countSession`. */
export function startAds(): Promise<boolean> {
  // Nothing starts, and no consent form is shown, until ads are allowed at all: a new reader meets the app
  // first, and the form only when the first ad could appear.
  if (suppressSubscriptionAds()) return Promise.resolve(false);
  if (!started && !pastGrace(useAdState.getState(), Date.now())) return Promise.resolve(false);
  started ??= (async () => {
    try {
      // Consent first (GDPR, US states). A reader who refuses still gets non personalised or no ads, per Google's rules.
      await AdsConsent.gatherConsent();
      const info = await AdsConsent.getConsentInfo();
      canRequest = info.canRequestAds;
      if (!canRequest) return false;
      await mobileAds().setRequestConfiguration({
        // Content for everyone: general audience only, and never treated as aimed at children.
        maxAdContentRating: MaxAdContentRating.G,
        tagForChildDirectedTreatment: false,
        tagForUnderAgeOfConsent: false,
      });
      await mobileAds().initialize();
      preloadInterstitial();
      return true;
    } catch {
      return false;
    }
  })();
  return started.then((ready) => {
    if (ready) preloadInterstitial();
    return ready;
  });
}

let adActivityAt = 0;
/** Notes that an ad just took the reader's attention (shown full screen, or clicked), for app open pacing. */
export const markAdActivity = () => {
  adActivityAt = Date.now();
};
export const lastAdActivity = () => adActivityAt;

/** True when ad requests are allowed (consent given or not needed, SDK started). */
export const adsReady = () => canRequest;

/** Re-renders when ad free time starts or ends, so inline slots disappear and come back by themselves. */
export function useInlineAds(): boolean {
  const state = useAdState();
  const suppressed = useSuppressSubscriptionAds();
  const [ready, setReady] = useState(canRequest);
  useEffect(() => {
    let live = true;
    void startAds().then((ok) => live && setReady(ok));
    return () => {
      live = false;
    };
  }, [suppressed]);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (state.adFreeUntil <= Date.now()) return;
    const timer = setTimeout(() => setNow(Date.now()), state.adFreeUntil - Date.now() + 500);
    return () => clearTimeout(timer);
  }, [state.adFreeUntil]);
  return !suppressed && ready && canShowInline(state, Math.max(now, Date.now()));
}

// ── Interstitial: one kept loaded, shown only at a natural break ────────────────────────────────────────────
let interstitial: InterstitialAd | null = null;
let interstitialLoaded = false;

function preloadInterstitial() {
  if (!canRequest || interstitial || suppressSubscriptionAds()) return;
  const ad = InterstitialAd.createForAdRequest(AD_UNITS.interstitial);
  interstitial = ad;
  interstitialLoaded = false;
  ad.addAdEventListener(AdEventType.LOADED, () => {
    interstitialLoaded = true;
  });
  const reset = () => {
    interstitial = null;
    interstitialLoaded = false;
    // A little later, so a failing unit is not hammered.
    setTimeout(preloadInterstitial, 30_000);
  };
  ad.addAdEventListener(AdEventType.CLOSED, reset);
  ad.addAdEventListener(AdEventType.ERROR, reset);
  ad.load();
}

/**
 * Call when the reader finishes something: a review session, a reflection, a day of the khatam plan.
 * Shows a full screen ad only if the pacing rules allow it and one is ready. Returns whether one was shown.
 */
export function naturalBreak(): boolean {
  if (hasRecitationFocus() || suppressSubscriptionAds()) return false;
  const store = useAdState.getState();
  store.recordBreak();
  const now = Date.now();
  const state = useAdState.getState();
  if (!canRequest || !interstitial || !interstitialLoaded) return false;
  if (!canShowFullscreen(state, now, localDay(new Date(now)))) return false;
  try {
    markAdActivity();
    void interstitial.show();
    useAdState.getState().recordFullscreen(now);
    return true;
  } catch {
    return false;
  }
}

// ── Rewarded: always the reader's choice ────────────────────────────────────────────────────────────────────
/** Result of offering a rewarded ad. */
export type RewardResult = 'rewarded' | 'closed' | 'unavailable';

/** Loads and shows one rewarded ad. On reward the reader gets ad free time. */
export function watchForAdFree(): Promise<RewardResult> {
  return new Promise((resolve) => {
    if (!canRequest || suppressSubscriptionAds()) return resolve('unavailable');
    let earned = false;
    let settled = false;
    const done = (result: RewardResult) => {
      if (settled) return;
      settled = true;
      resolve(result);
    };
    const ad = RewardedAd.createForAdRequest(AD_UNITS.rewarded);
    // A request that never answers must not leave a spinner up. Stops counting once the ad has loaded, so a
    // long video is never cut short.
    const loadTimer = setTimeout(() => done('unavailable'), 15_000);
    ad.addAdEventListener(RewardedAdEventType.LOADED, () => {
      clearTimeout(loadTimer);
      if (suppressSubscriptionAds()) return done('unavailable');
      try {
        markAdActivity();
        void ad.show();
      } catch {
        done('unavailable');
      }
    });
    ad.addAdEventListener(RewardedAdEventType.EARNED_REWARD, () => {
      earned = true;
      useAdState.getState().rewardAdFree(Date.now());
    });
    ad.addAdEventListener(AdEventType.CLOSED, () => done(earned ? 'rewarded' : 'closed'));
    ad.addAdEventListener(AdEventType.ERROR, () => {
      clearTimeout(loadTimer);
      done('unavailable');
    });
    ad.load();
  });
}

/** Counts one app launch for the pacing rules. Call once per launch, after saved data is read. */
export function countSession() {
  useAdState.getState().openSession(Date.now());
}
