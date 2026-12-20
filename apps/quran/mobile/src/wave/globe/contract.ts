/**
 * What a globe must do, whoever draws it. Screens know only this file and ./index, so the Phase 2 renderer replaces
 * the preview without touching them. See docs/wave/PHASE_2_RENDERER.md.
 */
import type { Geo } from './geo';
import type { Salah } from '@noor/lifestyle';
import type { DuaRipple, GlobeTheme, RegionBucket, RegionalPresence, RenderingQuality } from '../types';

export type GlobeLayer =
  | 'surface'
  | 'day-night'
  | 'clouds'
  | 'atmosphere'
  | 'city-lights'
  | 'stars'
  | 'prayer-bands'
  | 'prayer-field'
  | 'beacons'
  | 'dua-arcs';

/** What one renderer can draw. The interface offers a layer only when it is here. */
export interface GlobeCapabilities {
  layers: readonly GlobeLayer[];
  zoom: boolean;
  /** Whether the light matches the real position of the sun. The preview's does not. */
  liveDaylight: boolean;
}

export interface GlobeCamera {
  longitude: number;
  latitude: number;
  /** 1 fits the Earth to its frame. */
  zoom: number;
}

/** One prayer's window passing over the Earth, as longitudes at the equator. Phase 3 fills it. */
export interface PrayerBand {
  prayer: Salah;
  west: number;
  east: number;
}

export interface DuaArc {
  id: DuaRipple['id'];
  from: RegionBucket;
  to: RegionBucket;
  kind?: 'send' | 'receive' | 'ameen' | 'regional' | 'lantern' | 'seasonal';
  start: number;
  duration?: number;
  height?: number;
  color?: string;
}

/** Data laid over the Earth. Regions only: a coordinate of a person must never reach a renderer. */
export interface PrayerGeometry {
  kind: Salah | 'sunrise' | 'sunset' | 'lastThird' | 'tahajjud' | 'morning' | 'evening' | 'suhoor' | 'iftar';
  path: readonly Geo[];
  shape: 'curve' | 'band' | 'polygon';
  width?: number;
  color?: string;
  opacity?: number;
  start?: number;
  end?: number;
  travelSeconds?: number;
}
export interface Beacon extends RegionalPresence {
  category?: 'salah' | 'fajr' | 'quran' | 'kahf' | 'tahajjud' | 'morning' | 'evening' | 'ramadan' | 'silent';
  city?: string;
  size?: number;
  color?: string;
  opacity?: number;
  period?: number;
  visible?: boolean;
  animated?: boolean;
}
/**
 * Calculated prayer conditions over the whole Earth, as an equirectangular colour image: column 0 at 180° W,
 * row 0 at the north pole, premultiplied RGBA. The renderer drapes it over the surface and fades between
 * versions. It carries no person and no position of a person.
 */
export interface PrayerFieldTexture {
  width: number;
  height: number;
  pixels: Uint8Array;
  /** Changes whenever the pixels do. */
  version: number;
  /** 0 hides it. */
  strength: number;
}

export interface GlobeData {
  /** Calculated prayer regions. Separate from `beacons`, which are anonymous participation (Phase 4). */
  field?: PrayerFieldTexture;
  overlays?: readonly PrayerGeometry[];
  windows?: readonly (import('../types').PrayerWindow & { region: RegionBucket })[];
  threshold?: number;
  expiresAt?: number;
  beacons?: readonly Beacon[];
  prayerBands?: readonly PrayerBand[];
  duaArcs?: readonly DuaArc[];
}

export interface GlobeHandle {
  recenter(): void;
  focus?(point: Geo, zoom?: number): void;
  reset?(): void;
  camera?(): GlobeCamera;
  /** Frees decoders and GPU memory while keeping the last picture. */
  suspend(): void;
  resume(): void;
}

export interface GlobeRendererProps {
  size: number;
  theme: GlobeTheme;
  quality: RenderingQuality;
  /** Turns by itself. Already false under reduced motion and low power. */
  rotating: boolean;
  /** False while hidden or in the background: the renderer must stop all work. */
  active: boolean;
  data?: GlobeData;
  onReady?(): void;
  /** The host then keeps the still picture. */
  onFail?(reason?:string): void;
}

/** Makkah: where the globe starts and returns to. */
export const HOME_LONGITUDE = 39.8;

export const EARTH_CAPABILITIES: GlobeCapabilities = {
  layers: ['surface', 'day-night', 'clouds', 'atmosphere', 'city-lights', 'stars', 'prayer-bands', 'prayer-field', 'beacons', 'dua-arcs'],
  zoom: true,
  liveDaylight: true,
};
export const PREVIEW_CAPABILITIES: GlobeCapabilities = {
  layers: ['surface', 'atmosphere', 'stars'],
  zoom: false,
  liveDaylight: false,
};

/** The preview clip: one full turn, beginning at HOME_LONGITUDE, with the longitude falling as it plays. */
export const PREVIEW_TURN_SECONDS = 48;

const wrap = (v: number, by: number) => ((v % by) + by) % by;

export const longitudeAt = (seconds: number) => wrap(HOME_LONGITUDE - (seconds / PREVIEW_TURN_SECONDS) * 360 + 180, 360) - 180;

/** Where a sideways drag leaves the clip. Dragging right brings the west into view, as a hand on a globe would. */
export const dragTime = (start: number, dx: number, size: number) =>
  wrap(start + (size > 0 ? dx / size : 0) * (PREVIEW_TURN_SECONDS / 2), PREVIEW_TURN_SECONDS);
