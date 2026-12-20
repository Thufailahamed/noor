/**
 * When ads may appear. Pure rules, no SDK, so they are tested on their own.
 *
 * Principles: the Quran text, recitation and adhan screens never carry ads in their content. The prayer tab
 * carries one native card between today's times and its tools, plus the docked banner, which the Quran tab never
 * shows. Full screen ads appear only
 * at the end of something the reader finished, never during it, and rarely. Reach comes from many gentle,
 * well placed slots and from rewarded ads the reader chooses, not from interruptions.
 */
export const POLICY = {
  /** No ads at all for the first day after install. */
  graceMs: 24 * 60 * 60 * 1000,
  /** Nor before the third time the app is opened. */
  minSessions: 3,
  /** Least time between two full screen ads. */
  minGapMs: 5 * 60 * 1000,
  /** Most full screen ads (interstitial or rewarded-interstitial) in one local day. */
  maxFullscreenPerDay: 4,
  /** A full screen ad follows every Nth natural break. */
  everyNthBreak: 2,
  /** Ad free time earned by watching one rewarded ad. */
  rewardedFreeMs: 2 * 60 * 60 * 1000,
  /** Ad free time never stacks past this, so rewards cannot be farmed into a permanent removal. */
  rewardedMaxFreeMs: 6 * 60 * 60 * 1000,
  /** App open ad: shown at launch or on return only after the app was away at least this long. */
  appOpenMinAwayMs: 30 * 1000,
  /** Least time between two app open ads. */
  appOpenMinGapMs: 4 * 60 * 1000,
  /** Most app open ads in one local day. Counted apart from the other full screen ads. */
  appOpenMaxPerDay: 6,
  /** A loaded app open ad goes stale after this (Google's limit is 4 hours). */
  appOpenTtlMs: 4 * 60 * 60 * 1000,
} as const;

export interface AdState {
  firstOpenAt: number | null;
  sessions: number;
  /** Ads are off until this time, in ms. */
  adFreeUntil: number;
  /** Local day (YYYY-MM-DD) the counters below belong to. */
  day: string;
  fullscreenToday: number;
  lastFullscreenAt: number;
  appOpenToday: number;
  lastAppOpenAt: number;
  /** Natural breaks seen, ever. */
  breaks: number;
}

export const EMPTY_AD_STATE: AdState = {
  firstOpenAt: null,
  sessions: 0,
  adFreeUntil: 0,
  day: '',
  fullscreenToday: 0,
  lastFullscreenAt: 0,
  appOpenToday: 0,
  lastAppOpenAt: 0,
  breaks: 0,
};

/** True once the grace period and the minimum number of sessions have passed. */
export function pastGrace(s: AdState, now: number): boolean {
  return s.firstOpenAt !== null && now - s.firstOpenAt >= POLICY.graceMs && s.sessions >= POLICY.minSessions;
}

/** Banners and in feed slots: allowed when the reader is past the grace and has no ad free time left. */
export function canShowInline(s: AdState, now: number): boolean {
  return pastGrace(s, now) && now >= s.adFreeUntil;
}

/** Counts used by the day cap, rolled to `day`. */
export function rollDay(s: AdState, day: string): AdState {
  return s.day === day ? s : { ...s, day, fullscreenToday: 0, appOpenToday: 0 };
}

/**
 * Whether the break at hand (the `s.breaks`-th, already counted) may carry a full screen ad.
 * Respects ad free time, grace, spacing, the day cap and the every-Nth rule.
 */
export function canShowFullscreen(s: AdState, now: number, day: string): boolean {
  if (!canShowInline(s, now)) return false;
  const today = rollDay(s, day);
  if (today.fullscreenToday >= POLICY.maxFullscreenPerDay) return false;
  if (now - s.lastFullscreenAt < POLICY.minGapMs) return false;
  return s.breaks > 0 && s.breaks % POLICY.everyNthBreak === 0;
}

/** Ad free time after a reward, stacking up to the limit. */
export function grantAdFree(s: AdState, now: number): number {
  const base = Math.max(s.adFreeUntil, now);
  return Math.min(base + POLICY.rewardedFreeMs, now + POLICY.rewardedMaxFreeMs);
}

/**
 * Whether an app open ad may show now: at launch (`awayMs` Infinity) or on return after `awayMs` in the
 * background. Respects ad free time and grace (unless `skipGrace`, for development builds), the day cap and
 * the gap between app open ads, and never follows another full screen ad within a minute.
 */
export function canShowAppOpen(s: AdState, now: number, day: string, awayMs: number, skipGrace = false): boolean {
  if (now < s.adFreeUntil) return false;
  if (!skipGrace && !pastGrace(s, now)) return false;
  if (awayMs < POLICY.appOpenMinAwayMs) return false;
  const today = rollDay(s, day);
  if (today.appOpenToday >= POLICY.appOpenMaxPerDay) return false;
  if (now - s.lastAppOpenAt < POLICY.appOpenMinGapMs) return false;
  return now - s.lastFullscreenAt >= 60 * 1000;
}
