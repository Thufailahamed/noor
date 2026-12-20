/**
 * The events NOOR Wave may ever send, as a contract only. Nothing here is sent: the server accepts a fixed list of
 * names and refuses a whole batch that holds an unknown one, so these must first be added there and to the privacy
 * policy. See docs/wave/PRIVACY.md.
 *
 * Never allowed as a property: which wave, when, for how long, a place or region, or anything written. Together
 * with an account those would describe someone's worship.
 */
export interface WaveEvents {
  wave_opened: { from: 'tab' | 'reader' | 'notification' | 'link' };
  wave_settings_changed: { setting: 'theme' | 'quality' | 'motion' | 'reminders' };
  wave_error: { service: 'presence' | 'snapshots' | 'duas' | 'circles' | 'invitations'; reason: string };
}

export const FORBIDDEN_PROPERTIES = ['waveId', 'wave', 'startedAt', 'duration', 'region', 'latitude', 'longitude', 'city', 'text', 'reflection', 'intention', 'surah', 'ayah', 'circle', 'name'] as const;
