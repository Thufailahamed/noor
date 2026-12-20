/** Domain models for NOOR Wave. Plain data only: no React, no storage, no network. */
import type { AdhkarCategory, Salah } from '@noor/lifestyle';
import type { StringKey } from '../i18n';
import type { IconName } from '../ui';

// ---------------------------------------------------------------- waves

export type WaveCategory = 'daily' | 'quran' | 'night' | 'seasonal' | 'always';

/** The look of a wave: see IDENTITY in tokens.ts. */
export type WaveIdentity =
  | 'fajr'
  | 'salah'
  | 'quran'
  | 'kahf'
  | 'tahajjud'
  | 'morning'
  | 'evening'
  | 'dhikr'
  | 'ramadan'
  | 'sanctuary';

/**
 * When a wave gathers. These are app gathering windows, worked out from the reader's own prayer times. They are
 * not rulings on when an act of worship is valid.
 */
export type WaveSchedule =
  | { kind: 'always' }
  /** From a prayer's time, for up to `minutes`, and never past the next prayer. */
  | { kind: 'salah'; prayer: Salah; minutes: number }
  /** After each of the five prayers. */
  | { kind: 'after-salah'; delay: number; minutes: number }
  | { kind: 'fajr-to-sunrise' }
  | { kind: 'asr-to-maghrib' }
  /** The Islamic Friday: Thursday's Maghrib to Friday's Maghrib. */
  | { kind: 'friday' }
  /** From Isha to Fajr, or only the last third of the night. */
  | { kind: 'night'; part: 'whole' | 'last-third' }
  /** Days of a Hijri month, counted with the reader's own calendar and moon sighting offset. */
  | { kind: 'hijri'; month: number; from: number; to: number; window: SeasonWindow };

export type SeasonWindow = 'day' | 'suhoor' | 'iftar' | 'taraweeh' | 'night' | 'fajr-to-maghrib';

/** Session lengths in minutes; null is open ended. These are app options, never a prescribed amount of worship. */
export type DurationOption = 3 | 5 | 10 | 15 | 30 | null;

/** Where a session leads. Every target is an existing NOOR screen. */
export type WaveContent =
  | { kind: 'surah'; surah: number }
  | { kind: 'reader' }
  | { kind: 'listen' }
  | { kind: 'mushaf' }
  | { kind: 'adhkar'; category: AdhkarCategory }
  | { kind: 'duas' }
  | { kind: 'tasbih' }
  | { kind: 'prayer' }
  | { kind: 'none' };

export interface WaveDefinition {
  id: WaveId;
  category: WaveCategory;
  identity: WaveIdentity;
  icon: IconName;
  name: StringKey;
  summary: StringKey;
  about: StringKey;
  schedule: WaveSchedule;
  durations: readonly DurationOption[];
  defaultDuration: DurationOption;
  content: WaveContent;
  /** The label of the content entry point. */
  contentLabel: StringKey;
  /** Pausing suits reading and reflection; it is left out of prayer gatherings. */
  pausable: boolean;
  /** Minutes before the start a reminder is sent; null when the wave has no start. */
  remindBefore: number | null;
}

export type WaveId =
  | 'fajr-awakening'
  | 'dhuhr'
  | 'asr'
  | 'maghrib'
  | 'isha'
  | 'morning-adhkar'
  | 'evening-adhkar'
  | 'post-salah-dhikr'
  | 'global-quran'
  | 'friday-kahf'
  | 'quran-listening'
  | 'physical-mushaf'
  | 'tahajjud'
  | 'qiyam-reflection'
  | 'night-dua'
  | 'ramadan'
  | 'suhoor'
  | 'iftar'
  | 'taraweeh'
  | 'last-ten-nights'
  | 'dhul-hijjah'
  | 'arafah'
  | 'silent-sanctuary'
  | 'private-dua'
  | 'quiet-reflection';

export interface WaveOccurrence {
  start: Date;
  end: Date;
}

export type WaveAvailability =
  | { state: 'always' }
  | { state: 'open'; start: Date; end: Date }
  | { state: 'upcoming'; start: Date; end: Date }
  /** Timed by the sun, and no place has been chosen yet. */
  | { state: 'needs-place' }
  /** No start could be worked out, for example at extreme latitudes. */
  | { state: 'unknown' };

// ------------------------------------------------------------- sessions

export type WaveSessionStatus = 'active' | 'paused' | 'elapsed' | 'ended' | 'expired';

export interface WaveSession {
  id: string;
  waveId: WaveId;
  startedAt: number;
  /** Chosen length, or null when open ended. */
  durationMs: number | null;
  pausedAt: number | null;
  pausedTotalMs: number;
  endedAt: number | null;
  /** How the end came: the person ended it, the chosen time passed, or it was left open too long. */
  endedBy: 'person' | 'time' | 'expiry' | null;
  /** True while a session stays on this device. Phase 1 sessions are always private. */
  private: boolean;
}

/** What history keeps, and only when the person turned history on. Never what was read, felt or prayed. */
export interface SessionRecord {
  id: string;
  waveId: WaveId;
  startedAt: number;
  /** Time the session was open in the app. It does not measure or verify worship. */
  openMs: number;
}

// ------------------------------------------------------------- presence

/** Coarse parts of the world. The finest place NOOR Wave may ever share. */
export type RegionBucket =
  | 'north-america'
  | 'latin-america'
  | 'western-europe'
  | 'eastern-europe'
  | 'north-africa'
  | 'west-africa'
  | 'east-africa'
  | 'southern-africa'
  | 'middle-east'
  | 'central-asia'
  | 'south-asia'
  | 'southeast-asia'
  | 'east-asia'
  | 'oceania';

export interface RegionalPresence {
  region: RegionBucket;
  /** Rounded by the server. Regions below the privacy threshold are left out, never shown as small numbers. */
  approximate: number;
}

export interface PresenceSnapshot {
  waveId: WaveId | null;
  approximateTotal: number;
  regions: RegionalPresence[];
  /** When the server made it. Old snapshots are not shown as live. */
  asOf: number;
}

export interface PrayerWindow {
  prayer: Salah;
  start: Date;
  end: Date;
}

// ----------------------------------------------------------------- dua

export type DuaTemplateId = 'accept' | 'peace' | 'ease' | 'steadfast' | 'forgive';

export interface DuaTemplate {
  id: DuaTemplateId;
  text: StringKey;
  /**
   * 'wish' is an ordinary good wish in NOOR's own words. 'sourced' is a supplication from the Quran or Sunnah and
   * must carry its source. The two are always labelled differently.
   */
  kind: 'wish' | 'sourced';
  source?: string;
  review: ReviewStatus;
}

export type ReviewStatus = 'awaiting-review' | 'reviewed';

/** One anonymous dua travelling between regions. It has no sender, no recipient and no text of its own. */
export interface DuaRipple {
  id: string;
  template: DuaTemplateId;
  from: RegionBucket | null;
  receivedAt: number;
  acknowledged: boolean;
}

// -------------------------------------------------------------- circles

export type CircleType = 'family-fajr' | 'friends-quran' | 'couples' | 'tahajjud' | 'ramadan-family' | 'custom';

export type LanternState = 'available' | 'together' | 'private' | 'offline';

export interface CirclePreferences {
  /** Let the circle see a lit lantern while a shared session is open. */
  shareSessions: boolean;
  /** Members may send one gentle Fajr nudge. */
  fajrNudge: boolean;
  /** "HH:MM" the nudge may not arrive before. */
  nudgeNotBefore: string;
  muted: boolean;
  hidden: boolean;
}

export interface LanternCircle {
  id: string;
  name: string;
  type: CircleType;
  intention: string;
  createdAt: number;
  /** 'draft' circles exist only on this device. */
  status: 'draft' | 'live';
  role: 'owner' | 'member';
  members: CircleMember[];
  preferences: CirclePreferences;
}

export interface CircleMember {
  id: string;
  /** Chosen by the member for this circle only. */
  name: string;
  lantern: LanternState;
  isMe: boolean;
  role: 'owner' | 'member';
}

export interface CircleInvitation {
  id: string;
  circleId: string;
  code: string;
  expiresAt: number;
}

// -------------------------------------------------------------- seasons

export type SeasonId =
  | 'ramadan'
  | 'suhoor'
  | 'iftar'
  | 'taraweeh'
  | 'ramadan-quran'
  | 'last-ten'
  | 'eid'
  | 'dhul-hijjah'
  | 'arafah';

export interface SeasonalEvent {
  id: SeasonId;
  /** First and last civil day under the reader's calendar settings. */
  from: string;
  to: string;
  inDays: number;
  ongoing: boolean;
  hijri: { year: number; month: number; day: number };
}

// --------------------------------------------------------------- themes

export type GlobeThemeId = 'natural' | 'night-gold' | 'emerald-nebula' | 'tahajjud-sky' | 'fajr-horizon' | 'silent-ivory' | 'ramadan-crescent';

export interface GlobeTheme {
  id: GlobeThemeId;
  name: StringKey;
  about: StringKey;
  entitlement: 'free' | 'premium';
  /** Screen background behind the globe, top to bottom. */
  background: readonly [string, string, string];
  /** Soft colour beyond the limb. */
  atmosphere: { color: string; strength: number };
  /** Colour laid over the surface, as #RRGGBBAA. */
  surfaceTint: string;
  beacon: { prayer: string; quran: string; dua: string };
  light: { exposure: number };
  stars: { color: string; density: number };
  accent: string;
  /** Whether text on this background keeps WCAG AA. Checked in tests. */
  accessible: boolean;
}

// ----------------------------------------------------------- preferences

export type RenderingQuality = 'auto' | 'high' | 'balanced' | 'low' | 'still';

export interface RenderingPreferences {
  theme: GlobeThemeId;
  quality: RenderingQuality;
  clouds?: boolean;
  cloudMotion?: boolean;
  cityLights?: boolean;
  labels?: boolean;
  rotationSpeed?: number;
  autoRotate: boolean;
  atmosphere: boolean;
  stars: boolean;
  /** Follows the system setting, or is always reduced. */
  reduceMotion: 'system' | 'always';
}

export interface WavePrivacyPreferences {
  /** Join the anonymous count. Off until someone chooses it, and has no effect until presence exists. */
  anonymousParticipation: boolean;
  shareRegion: boolean;
  receiveDuas: boolean;
  /** Keep a private list of sessions on this device. */
  saveHistory: boolean;
  /** A region picked by hand. Null follows the country of the prayer place. */
  region: RegionBucket | null;
}

export interface WaveNotificationPreferences {
  /** Waves with a local reminder. */
  waves: Partial<Record<WaveId, true>>;
  /** A quiet notification when a timed session's time has passed. */
  sessionEnd: boolean;
  quietHours: { enabled: boolean; from: string; to: string };
}

export type JournalKind = 'reflection' | 'intention';

/** Private writing. Stays on this device and is never part of analytics or sync. */
export interface PersonalReflection {
  id: string;
  kind: JournalKind;
  text: string;
  createdAt: number;
  updatedAt: number;
}

export interface SubscriptionEntitlement {
  premium: boolean;
  source: 'existing-subscription' | 'none';
}

// ------------------------------------------------------- global prayer view

/** What the globe shows of the calculated prayer times. 'auto' lets the app choose; 'none' is the natural Earth. */
export type PrayerLayerChoice =
  | 'auto'
  | 'all'
  | 'fajr'
  | 'sunrise'
  | 'dhuhr'
  | 'asr'
  | 'maghrib'
  | 'isha'
  | 'lastThird'
  | 'morning'
  | 'evening'
  | 'suhoor'
  | 'iftar'
  | 'none';

/** The calculation profile of the global picture. Kept apart from the person's own prayer settings. */
export interface GlobalProfilePreference {
  /** 'reference': one profile for the whole Earth (Muslim World League). 'mine': the person's own method. 'chosen': another method. */
  mode: 'reference' | 'mine' | 'chosen';
  method: import('@noor/lifestyle').GlobalProfile['method'];
  madhab: import('@noor/lifestyle').Madhhab;
  highLatitude: import('@noor/lifestyle').HighLatitude;
}

export interface GlobalPrayerPreferences {
  layer: PrayerLayerChoice;
  /** 0.2 to 1. */
  intensity: number;
  /** Lines where a prayer time has just begun. */
  boundaries: boolean;
  /** Coloured regions inside a window. */
  regions: boolean;
  /** Shade regions whose prayer time is approaching. */
  upcoming: boolean;
  /** Turn the Earth to the selected prayer's boundary. */
  autoFocus: boolean;
  /** Minutes before a prayer time that count as approaching. */
  approachMinutes: 10 | 15 | 20 | 30;
  profile: GlobalProfilePreference;
}

/** Cities kept for the prayer explorer, by world city id. Stays on the device. */
export interface ExplorerCities {
  favorites: string[];
  recent: string[];
}
