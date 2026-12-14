import { describe, expect, it } from 'vitest';
import { EMPTY_AD_STATE, POLICY, canShowAppOpen, canShowFullscreen, canShowInline, grantAdFree, type AdState } from '../src/ads/policy';

const H = 60 * 60 * 1000;
const day = '2026-12-09';
const seasoned = (over: Partial<AdState> = {}): AdState => ({
  ...EMPTY_AD_STATE,
  firstOpenAt: 0,
  sessions: 5,
  day,
  breaks: 2,
  ...over,
});
const now = 48 * H;

describe('ad policy', () => {
  it('shows nothing in the first day or first sessions', () => {
    expect(canShowInline(seasoned({ firstOpenAt: now - H }), now)).toBe(false);
    expect(canShowInline(seasoned({ sessions: 2 }), now)).toBe(false);
    expect(canShowInline(EMPTY_AD_STATE, now)).toBe(false);
    expect(canShowInline(seasoned(), now)).toBe(true);
  });

  it('hides everything during ad free time', () => {
    const s = seasoned({ adFreeUntil: now + H });
    expect(canShowInline(s, now)).toBe(false);
    expect(canShowFullscreen(s, now, day)).toBe(false);
    expect(canShowInline(s, now + H + 1)).toBe(true);
  });

  it('puts a full screen ad on every second break only', () => {
    expect(canShowFullscreen(seasoned({ breaks: 1 }), now, day)).toBe(false);
    expect(canShowFullscreen(seasoned({ breaks: 2 }), now, day)).toBe(true);
    expect(canShowFullscreen(seasoned({ breaks: 3 }), now, day)).toBe(false);
    expect(canShowFullscreen(seasoned({ breaks: 0 }), now, day)).toBe(false);
  });

  it('spaces full screen ads and caps them per day', () => {
    expect(canShowFullscreen(seasoned({ lastFullscreenAt: now - 60_000 }), now, day)).toBe(false);
    expect(canShowFullscreen(seasoned({ lastFullscreenAt: now - POLICY.minGapMs }), now, day)).toBe(true);
    expect(canShowFullscreen(seasoned({ fullscreenToday: POLICY.maxFullscreenPerDay }), now, day)).toBe(false);
    // A new day resets the count.
    expect(canShowFullscreen(seasoned({ fullscreenToday: POLICY.maxFullscreenPerDay }), now, '2026-12-10')).toBe(true);
  });

  it('stacks rewards up to a limit', () => {
    const once = grantAdFree(seasoned(), now);
    expect(once).toBe(now + POLICY.rewardedFreeMs);
    let until = now;
    for (let i = 0; i < 10; i++) until = grantAdFree(seasoned({ adFreeUntil: until }), now);
    expect(until).toBe(now + POLICY.rewardedMaxFreeMs);
  });

  it('paces app open ads', () => {
    const s = seasoned();
    expect(canShowAppOpen(s, now, day, Infinity)).toBe(true);
    expect(canShowAppOpen(s, now, day, POLICY.appOpenMinAwayMs - 1)).toBe(false);
    expect(canShowAppOpen(seasoned({ lastAppOpenAt: now - 60_000 }), now, day, Infinity)).toBe(false);
    expect(canShowAppOpen(seasoned({ appOpenToday: POLICY.appOpenMaxPerDay }), now, day, Infinity)).toBe(false);
    expect(canShowAppOpen(seasoned({ appOpenToday: POLICY.appOpenMaxPerDay, day: '2026-12-08' }), now, day, Infinity)).toBe(true);
    expect(canShowAppOpen(seasoned({ lastFullscreenAt: now - 10_000 }), now, day, Infinity)).toBe(false);
    expect(canShowAppOpen(seasoned({ adFreeUntil: now + 1 }), now, day, Infinity)).toBe(false);
    expect(canShowAppOpen(seasoned({ sessions: 1 }), now, day, Infinity)).toBe(false);
    expect(canShowAppOpen(seasoned({ sessions: 1 }), now, day, Infinity, true)).toBe(true);
  });
});
