/**
 * Sounds a prayer alert can play. A notification can only play a sound bundled in the app (listed in the
 * expo-notifications plugin in app.json), up to 30 seconds on iOS. The adhan screen plays the same file in
 * the app. To add a recorded adhan: put a licensed recording under assets/sounds, list it in app.json, add an
 * entry here and its id to AdhanSoundId in store.ts.
 */
/* eslint-disable @typescript-eslint/no-require-imports */
import type { StringKey } from './i18n';
import type { AdhanSoundId } from './store';

export interface AdhanSound {
  id: AdhanSoundId;
  label: StringKey;
  /** File name in the app bundle; null for the system's notification sound. */
  file: string | null;
  /** The same file for playing inside the app. */
  asset: number | null;
  /** A longer version for the adhan screen, when the notification clip is cut short. */
  full?: number;
}

export const ADHAN_SOUNDS: AdhanSound[] = [
  // "Azan" by Andrewler, CC BY-SA 4.0, https://commons.wikimedia.org/wiki/File:Azan.ogg — see assets/sounds/CREDITS.md.
  {
    id: 'azan',
    label: 'soundAzan',
    file: 'noor_adhan.wav',
    asset: require('../assets/sounds/noor_adhan.wav') as number,
    full: require('../assets/sounds/adhan_full.m4a') as number,
  },
  // Synthesised by scripts/synth-sounds.py.
  { id: 'chime', label: 'soundChime', file: 'noor_chime.wav', asset: require('../assets/sounds/noor_chime.wav') as number },
  { id: 'bells', label: 'soundBells', file: 'noor_bells.wav', asset: require('../assets/sounds/noor_bells.wav') as number },
  { id: 'system', label: 'soundSystem', file: null, asset: null },
];

export const soundById = (id: AdhanSoundId): AdhanSound => ADHAN_SOUNDS.find((s) => s.id === id) ?? ADHAN_SOUNDS[0]!;

/** Android ties a sound to a notification channel, so each sound has its own. */
export const channelFor = (id: AdhanSoundId) => `adhan-${id}`;
