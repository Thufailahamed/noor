/**
 * Feature flags for NOOR Wave, fixed at build time.
 *
 * - on:      works in this build.
 * - preview: the screens can be opened and say plainly what does not work yet.
 * - off:     hidden, and its routes lead away.
 *
 * EXPO_PUBLIC_WAVE=0 turns the whole module off: no tab, no routes, no reminders, no invitations in the reader.
 */
export type FlagState = 'on' | 'preview' | 'off';

export type WaveFlag =
  | 'wave'
  | 'advancedGlobe'
  | 'globalPrayer'
  | 'realtimePresence'
  | 'worshipWaves'
  | 'quranIntegration'
  | 'duaRipples'
  | 'lanternCircles'
  | 'liveActivities'
  | 'ongoingNotifications'
  | 'seasons'
  | 'journey'
  | 'premiumThemes'
  | 'subscription'
  | 'rewardedAds';

export const WAVE_FLAGS: Readonly<Record<WaveFlag, FlagState>> = {
  wave: 'on',
  advancedGlobe: 'on',
  globalPrayer: 'on', // Phase 3
  realtimePresence: 'on', // Phase 4; the server's config can still switch it off
  worshipWaves: 'on',
  quranIntegration: 'on',
  duaRipples: 'preview', // Phase 7
  lanternCircles: 'preview', // Phase 8
  liveActivities: 'off', // Phase 9
  ongoingNotifications: 'off', // Phase 9
  seasons: 'on',
  journey: 'on',
  premiumThemes: 'preview', // Phase 11
  subscription: 'off', // Phase 12
  rewardedAds: 'off', // Phase 12
};

export function resolveFlag(flag: WaveFlag, env: string | undefined, flags: Readonly<Record<WaveFlag, FlagState>> = WAVE_FLAGS): FlagState {
  if (env?.trim() === '0' || flags.wave === 'off') return 'off';
  return flags[flag];
}

/** Expo inlines EXPO_PUBLIC_ variables when the app is bundled. */
export const flagState = (flag: WaveFlag): FlagState => resolveFlag(flag, process.env.EXPO_PUBLIC_WAVE);

/** The feature can be opened. A preview counts: its screens explain themselves. */
export const waveEnabled = (flag: WaveFlag = 'wave'): boolean => flagState(flag) !== 'off';
