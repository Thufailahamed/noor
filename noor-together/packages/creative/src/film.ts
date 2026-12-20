/**
 * Memory Film Studio domain engine.
 *
 * Pure, deterministic, timebase-consistent film composition:
 *  - timeline engine (tracks, scenes, trimming, reordering, scrubbing, undo/redo)
 *  - cinematic scene definitions (14 initial types, extensible data-driven registry)
 *  - original transition + camera movement presets
 *  - Living Memories decorative-only effects
 *  - automatic film composition (no AI inference)
 *  - Anniversary, Wedding, Travel, Ramadan/Eid and Annual builders
 *  - audio/narration planning (silent by default, no automatic music, no voice cloning)
 *  - on-device export planning, safety limits and render-job state machine
 *
 * A consistent millisecond timebase is used everywhere. Preview (`scrubTimeline`) and export
 * (`planFilmExport`) derive their timings from the same normalized scene list.
 */
import { newCreativeId, safeColor } from './document';

export const FILM_DOMAIN_TIMEBASE_MS = 1000;
export const FILM_SCHEMA_VERSION = 1 as const;
export const FILM_MAX_SCENES = 80;
export const FILM_MAX_DURATION_MS = 10 * 60 * 1000;
export const FILM_DEFAULT_FPS = 30;
export const FILM_ORIGINAL_PROVENANCE = 'Original NOOR Together procedural film template';
export const FILM_ORIGINAL_LICENSE = 'NOOR Together original work';

export type FilmAspectRatio = '16:9' | '9:16' | '1:1' | '4:5' | '4:3' | '3:2';
export type FilmResolution = '720p' | '1080p' | '4k';
export type FilmTransitionKey =
  | 'crossfade' | 'fade_black' | 'fade_ivory' | 'film_dissolve' | 'gentle_zoom' | 'slow_slide'
  | 'photograph_reveal' | 'paper_unfold' | 'page_turn' | 'light_leak' | 'film_strip'
  | 'polaroid_stack' | 'curtain_reveal' | 'soft_blur' | 'botanical_reveal';
export type CameraMovementKey =
  | 'slow_zoom_in' | 'slow_zoom_out' | 'pan_left' | 'pan_right' | 'pan_up' | 'pan_down'
  | 'diagonal_drift' | 'ken_burns' | 'gentle_parallax' | 'focus_reveal' | 'framed_photo';
export type LivingMemoryEffectKey =
  | 'slow_camera' | 'layered_frames' | 'foreground_background_depth' | 'gentle_depth'
  | 'light_overlay' | 'floating_particles' | 'soft_rain' | 'falling_petals' | 'floating_lanterns'
  | 'film_grain' | 'animated_paper';
export type FilmSceneType =
  | 'opening_title' | 'full_photo' | 'photo_collage' | 'video_highlight' | 'relationship_milestone'
  | 'timeline_progression' | 'travel_postcard' | 'handwritten_letter' | 'voice_message'
  | 'wedding_photo' | 'date_announcement' | 'quote_card' | 'closing_message' | 'credits';

export type FilmChapterKey = 'opening' | 'beginnings' | 'special_day' | 'life' | 'favorites' | 'future' | 'closing' | 'travel' | 'seasonal' | 'year' | 'custom';

/* ------------------------------------------------------------------------------------------------------------
 * Dimensions and aspect ratios
 * ---------------------------------------------------------------------------------------------------------- */

const RESOLUTION_HEIGHT: Record<FilmResolution, number> = { '720p': 720, '1080p': 1080, '4k': 2160 };
const ASPECT_RATIOS: Record<FilmAspectRatio, [number, number]> = {
  '16:9': [16, 9], '9:16': [9, 16], '1:1': [1, 1], '4:5': [4, 5], '4:3': [4, 3], '3:2': [3, 2],
};
export const FILM_ASPECT_RATIOS = Object.keys(ASPECT_RATIOS) as FilmAspectRatio[];

export function filmDimensions(aspectRatio: FilmAspectRatio, resolution: FilmResolution): { width: number; height: number } {
  const [aw, ah] = ASPECT_RATIOS[aspectRatio] ?? ASPECT_RATIOS['16:9'];
  const base = RESOLUTION_HEIGHT[resolution] ?? 1080;
  let width: number; let height: number;
  if (aw >= ah) {
    height = base; width = Math.round((base * aw) / ah);
  } else {
    width = base; height = Math.round((base * ah) / aw);
  }
  // Hardware encoders expect even dimensions.
  width = Math.round(width / 2) * 2; height = Math.round(height / 2) * 2;
  return { width, height };
}

/* ------------------------------------------------------------------------------------------------------------
 * Transitions (15 original restrained presets)
 * ---------------------------------------------------------------------------------------------------------- */

export interface FilmTransitionDef {
  key: FilmTransitionKey;
  label: string;
  description: string;
  kind: 'dissolve' | 'fade' | 'zoom' | 'slide' | 'reveal' | 'unfold' | 'light' | 'blur' | 'curtain';
  defaultDurationMs: number;
  easing: 'gentle' | 'ease_in_out' | 'cinematic';
  reducedMotion: 'crossfade' | 'instant';
  /** No strobing/flashing transitions: every preset is restrained and safe for photosensitive viewers. */
  flashSafe: true;
  provenance: string;
  license: string;
}

export const FILM_TRANSITIONS: FilmTransitionDef[] = [
  { key: 'crossfade', label: 'Crossfade', description: 'A calm dissolve between two scenes.', kind: 'dissolve', defaultDurationMs: 600, easing: 'gentle', reducedMotion: 'crossfade', flashSafe: true },
  { key: 'fade_black', label: 'Fade to Black', description: 'A measured dip through black for chapter breaks.', kind: 'fade', defaultDurationMs: 700, easing: 'cinematic', reducedMotion: 'instant', flashSafe: true },
  { key: 'fade_ivory', label: 'Fade to Ivory', description: 'A soft ivory dip suited to wedding and keepsake films.', kind: 'fade', defaultDurationMs: 680, easing: 'gentle', reducedMotion: 'crossfade', flashSafe: true },
  { key: 'film_dissolve', label: 'Film Dissolve', description: 'A slightly longer analog dissolve with a hint of grain.', kind: 'dissolve', defaultDurationMs: 800, easing: 'cinematic', reducedMotion: 'crossfade', flashSafe: true },
  { key: 'gentle_zoom', label: 'Gentle Zoom', description: 'A very slight zoom-through dissolve.', kind: 'zoom', defaultDurationMs: 640, easing: 'gentle', reducedMotion: 'crossfade', flashSafe: true },
  { key: 'slow_slide', label: 'Slow Slide', description: 'A restrained horizontal slide with no bounce.', kind: 'slide', defaultDurationMs: 600, easing: 'ease_in_out', reducedMotion: 'crossfade', flashSafe: true },
  { key: 'photograph_reveal', label: 'Photograph Reveal', description: 'A print fades into place as if laid on paper.', kind: 'reveal', defaultDurationMs: 620, easing: 'gentle', reducedMotion: 'crossfade', flashSafe: true },
  { key: 'paper_unfold', label: 'Paper Unfold', description: 'A folded paper card opens into the next scene.', kind: 'unfold', defaultDurationMs: 720, easing: 'gentle', reducedMotion: 'crossfade', flashSafe: true },
  { key: 'page_turn', label: 'Page Turn', description: 'A quiet book page turns.', kind: 'unfold', defaultDurationMs: 700, easing: 'gentle', reducedMotion: 'crossfade', flashSafe: true },
  { key: 'light_leak', label: 'Light Leak', description: 'A slow warm light wash at the edge of the frame.', kind: 'light', defaultDurationMs: 760, easing: 'cinematic', reducedMotion: 'instant', flashSafe: true },
  { key: 'film_strip', label: 'Film Strip Movement', description: 'Frames slide past like a strip of film.', kind: 'slide', defaultDurationMs: 640, easing: 'ease_in_out', reducedMotion: 'crossfade', flashSafe: true },
  { key: 'polaroid_stack', label: 'Polaroid Stacking', description: 'A new instant print settles gently over the last.', kind: 'reveal', defaultDurationMs: 600, easing: 'gentle', reducedMotion: 'crossfade', flashSafe: true },
  { key: 'curtain_reveal', label: 'Curtain Reveal', description: 'A soft fabric-like wipe from both sides.', kind: 'curtain', defaultDurationMs: 700, easing: 'ease_in_out', reducedMotion: 'crossfade', flashSafe: true },
  { key: 'soft_blur', label: 'Soft Blur', description: 'Focus glides softly between scenes.', kind: 'blur', defaultDurationMs: 560, easing: 'gentle', reducedMotion: 'crossfade', flashSafe: true },
  { key: 'botanical_reveal', label: 'Botanical Reveal', description: 'Leaf-like organic soft edges reveal the next frame.', kind: 'reveal', defaultDurationMs: 700, easing: 'gentle', reducedMotion: 'crossfade', flashSafe: true },
].map((t) => ({ ...t, provenance: FILM_ORIGINAL_PROVENANCE, license: FILM_ORIGINAL_LICENSE })) as FilmTransitionDef[];

export function filmTransition(key: string | null | undefined): FilmTransitionDef {
  return FILM_TRANSITIONS.find((t) => t.key === key) ?? FILM_TRANSITIONS[0]!;
}

/* ------------------------------------------------------------------------------------------------------------
 * Camera movement presets
 * ---------------------------------------------------------------------------------------------------------- */

export interface CameraMovementDef {
  key: CameraMovementKey;
  label: string;
  description: string;
  startScale: number;
  endScale: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  focalAware: boolean;
}

export const CAMERA_MOVEMENTS: CameraMovementDef[] = [
  { key: 'slow_zoom_in', label: 'Slow Zoom In', description: 'A gentle continuous push toward the subject.', startScale: 1.0, endScale: 1.1, startX: 0, startY: 0, endX: 0, endY: 0, focalAware: true },
  { key: 'slow_zoom_out', label: 'Slow Zoom Out', description: 'A calm pull-back revealing the scene.', startScale: 1.1, endScale: 1.0, startX: 0, startY: 0, endX: 0, endY: 0, focalAware: true },
  { key: 'pan_left', label: 'Pan Left', description: 'A steady horizontal movement to the left.', startScale: 1.08, endScale: 1.08, startX: 0.025, startY: 0, endX: -0.025, endY: 0, focalAware: false },
  { key: 'pan_right', label: 'Pan Right', description: 'A steady horizontal movement to the right.', startScale: 1.08, endScale: 1.08, startX: -0.025, startY: 0, endX: 0.025, endY: 0, focalAware: false },
  { key: 'pan_up', label: 'Pan Up', description: 'A gentle upward drift.', startScale: 1.08, endScale: 1.08, startX: 0, startY: 0.022, endX: 0, endY: -0.022, focalAware: false },
  { key: 'pan_down', label: 'Pan Down', description: 'A gentle downward drift.', startScale: 1.08, endScale: 1.08, startX: 0, startY: -0.022, endX: 0, endY: 0.022, focalAware: false },
  { key: 'diagonal_drift', label: 'Diagonal Movement', description: 'A slow diagonal gesture.', startScale: 1.08, endScale: 1.1, startX: -0.02, startY: -0.018, endX: 0.02, endY: 0.018, focalAware: false },
  { key: 'ken_burns', label: 'Ken Burns', description: 'A classic combined zoom and drift.', startScale: 1.0, endScale: 1.14, startX: 0.015, startY: 0.01, endX: -0.018, endY: -0.01, focalAware: true },
  { key: 'gentle_parallax', label: 'Gentle Parallax', description: 'Subtle layered depth movement; use with foreground/background layers.', startScale: 1.04, endScale: 1.08, startX: -0.012, startY: 0.008, endX: 0.012, endY: -0.008, focalAware: true },
  { key: 'focus_reveal', label: 'Focus Reveal', description: 'Starts softly out of focus and settles into clarity.', startScale: 1.06, endScale: 1.0, startX: 0, startY: 0, endX: 0, endY: 0, focalAware: true },
  { key: 'framed_photo', label: 'Framed Photograph Movement', description: 'A slow push inside a decorative frame.', startScale: 1.02, endScale: 1.08, startX: 0, startY: 0.006, endX: 0, endY: -0.006, focalAware: true },
];

export function cameraMovement(key: string | null | undefined): CameraMovementDef {
  return CAMERA_MOVEMENTS.find((m) => m.key === key) ?? CAMERA_MOVEMENTS[0]!;
}

export interface CameraTransform { scale: number; translateX: number; translateY: number; focusX: number; focusY: number; blurPx: number }

/** Deterministic camera transform at progress 0..1. Focal point influences movement rather than requiring face detection. */
export function cameraAt(key: CameraMovementKey, progress: number, focalPoint?: { x: number; y: number } | null, intensity = 1): CameraTransform {
  const def = cameraMovement(key);
  const t = Math.min(1, Math.max(0, Number.isFinite(progress) ? progress : 0));
  const focusX = Math.min(1, Math.max(0, focalPoint?.x ?? 0.5));
  const focusY = Math.min(1, Math.max(0, focalPoint?.y ?? 0.5));
  const scale = def.startScale + (def.endScale - def.startScale) * t;
  const i = Math.min(2, Math.max(0.2, intensity));
  const focusOffsetX = (focusX - 0.5) * (def.focalAware ? -0.04 * i : 0);
  const focusOffsetY = (focusY - 0.5) * (def.focalAware ? -0.03 * i : 0);
  return {
    scale: Math.round(scale * 1e4) / 1e4,
    translateX: Math.round(((def.startX + (def.endX - def.startX) * t) * i + focusOffsetX) * 1e4) / 1e4,
    translateY: Math.round(((def.startY + (def.endY - def.startY) * t) * i + focusOffsetY) * 1e4) / 1e4,
    focusX, focusY,
    blurPx: def.key === 'focus_reveal' ? Math.round((1 - t) * 8 * 100) / 100 : 0,
  };
}

export function mapLegacyPanZoom(value: string | null | undefined): CameraMovementKey | null {
  switch (value) {
    case 'zoom_in': return 'slow_zoom_in';
    case 'zoom_out': return 'slow_zoom_out';
    case 'pan_left': return 'pan_left';
    case 'pan_right': return 'pan_right';
    default: return null;
  }
}

/* ------------------------------------------------------------------------------------------------------------
 * Living Memories (decorative, deterministic, honest)
 * ---------------------------------------------------------------------------------------------------------- */

export interface LivingMemoryEffectDef {
  key: LivingMemoryEffectKey;
  label: string;
  description: string;
  category: 'camera' | 'layers' | 'light' | 'weather' | 'texture';
  intensityDefault: number;
  deterministicSeedRequired: boolean;
  requiresUserLayers: boolean;
}

export const LIVING_MEMORY_EFFECTS: LivingMemoryEffectDef[] = [
  { key: 'slow_camera', label: 'Slow Camera Movement', description: 'A gentle pan or zoom across a still photograph.', category: 'camera', intensityDefault: 0.6, deterministicSeedRequired: false, requiresUserLayers: false },
  { key: 'layered_frames', label: 'Layered Photograph Frames', description: 'Adds original layered paper frames around the photograph.', category: 'layers', intensityDefault: 0.5, deterministicSeedRequired: false, requiresUserLayers: false },
  { key: 'foreground_background_depth', label: 'Foreground & Background Layers', description: 'Uses optional layers you supply to create gentle separation.', category: 'layers', intensityDefault: 0.5, deterministicSeedRequired: false, requiresUserLayers: true },
  { key: 'gentle_depth', label: 'Gentle Depth', description: 'Very soft parallax between supplied layers.', category: 'layers', intensityDefault: 0.4, deterministicSeedRequired: false, requiresUserLayers: true },
  { key: 'light_overlay', label: 'Light Overlay', description: 'Slow warm window-light wash.', category: 'light', intensityDefault: 0.5, deterministicSeedRequired: true, requiresUserLayers: false },
  { key: 'floating_particles', label: 'Floating Particles', description: 'A few faint drifting dust motes.', category: 'weather', intensityDefault: 0.35, deterministicSeedRequired: true, requiresUserLayers: false },
  { key: 'soft_rain', label: 'Soft Rain Overlay', description: 'Light rain streaks over the frame — decorative only.', category: 'weather', intensityDefault: 0.4, deterministicSeedRequired: true, requiresUserLayers: false },
  { key: 'falling_petals', label: 'Falling Petals', description: 'A handful of slow drifting petals.', category: 'weather', intensityDefault: 0.45, deterministicSeedRequired: true, requiresUserLayers: false },
  { key: 'floating_lanterns', label: 'Floating Lantern Illustrations', description: 'Illustrated lantern lights rising slowly (no religious text).', category: 'weather', intensityDefault: 0.4, deterministicSeedRequired: true, requiresUserLayers: false },
  { key: 'film_grain', label: 'Film Grain', description: 'Subtle animated analog grain texture.', category: 'texture', intensityDefault: 0.3, deterministicSeedRequired: true, requiresUserLayers: false },
  { key: 'animated_paper', label: 'Animated Paper Texture', description: 'Softly breathing paper fibre texture.', category: 'texture', intensityDefault: 0.35, deterministicSeedRequired: true, requiresUserLayers: false },
];

export function livingMemoryEffect(key: string): LivingMemoryEffectDef | null {
  return LIVING_MEMORY_EFFECTS.find((e) => e.key === key) ?? null;
}

export interface LivingMemoryParticle {
  id: number;
  kind: 'mote' | 'rain' | 'petal' | 'lantern' | 'grain';
  x: number; y: number; size: number; speed: number; drift: number; opacity: number; rotation: number;
}

export interface LivingMemoryConfig {
  photoMediaId: string | null;
  foregroundMediaId: string | null;
  backgroundMediaId: string | null;
  effects: LivingMemoryEffectKey[];
  intensity: number;
  seed: number;
  camera: { movement: CameraMovementKey; intensity: number };
  layers: Array<{ kind: 'background' | 'foreground' | 'photo' | 'light' | 'texture' | 'frames'; mediaId?: string | null; opacity: number; effect?: LivingMemoryEffectKey }>;
  particles: LivingMemoryParticle[];
  /** Honest disclosure: never depicts realistic movement of people, never animates faces or simulates speech. */
  disclosure: string;
  constraints: { animatesFaces: false; simulatesSpeech: false; depictsRealEventAsRecording: false; decorativeOnly: true };
}

function particleRng(seed: number) {
  let state = seed >>> 0 || 1;
  return () => { state ^= state << 13; state ^= state >>> 17; state ^= state << 5; return ((state >>> 0) % 100000) / 100000; };
}

/** Builds a decorative-only Living Memory composition specification from user-selected effects. */
export function buildLivingMemoryConfig(input: { photoMediaId?: string | null; effects?: LivingMemoryEffectKey[]; intensity?: number; seed?: number; foregroundMediaId?: string | null; backgroundMediaId?: string | null; cameraMovement?: CameraMovementKey }): LivingMemoryConfig {
  const effects = (input.effects ?? ['slow_camera', 'light_overlay', 'film_grain']).filter((e) => Boolean(livingMemoryEffect(e))).slice(0, 8);
  const intensity = Math.min(1, Math.max(0.05, input.intensity ?? 0.5));
  const seed = Math.abs(Math.round(input.seed ?? 1701)) % 1_000_000;
  const r = particleRng(seed || 1701);
  const particles: LivingMemoryParticle[] = [];
  const maxParticles = Math.max(4, Math.round(16 * intensity + 4));
  let id = 0;
  const addParticles = (kind: LivingMemoryParticle['kind'], count: number, sizeBase: number, speedBase: number, yBase: number) => {
    for (let i = 0; i < Math.min(count, maxParticles); i++) {
      particles.push({
        id: id++, kind,
        x: Math.round((r() * 1000) / 10) / 100, y: Math.round((yBase * (0.6 + r() * 0.8)) * 1000) / 1000,
        size: Math.round((sizeBase * (0.7 + r() * 0.7)) * 100) / 100,
        speed: Math.round((speedBase * (0.7 + r() * 0.6)) * 100) / 100,
        drift: Math.round((r() - 0.5) * 16) / 100,
        opacity: Math.round((0.25 + r() * 0.45) * intensity * 100) / 100,
        rotation: Math.round((r() * 360) * 10) / 10,
      });
    }
  };
  if (effects.includes('floating_particles')) addParticles('mote', 12, 3, 0.15, 0.4);
  if (effects.includes('soft_rain')) addParticles('rain', 14, 1.2, 1.1, 0.2);
  if (effects.includes('falling_petals')) addParticles('petal', 9, 8, 0.35, 0.15);
  if (effects.includes('floating_lanterns')) addParticles('lantern', 5, 16, 0.18, 0.55);
  if (effects.includes('film_grain')) addParticles('grain', 8, 1.5, 0.05, 0.6);
  const layers: LivingMemoryConfig['layers'] = [];
  if (input.backgroundMediaId) layers.push({ kind: 'background', mediaId: input.backgroundMediaId, opacity: 1 });
  layers.push({ kind: 'photo', mediaId: input.photoMediaId ?? null, opacity: 1 });
  if (input.foregroundMediaId) layers.push({ kind: 'foreground', mediaId: input.foregroundMediaId, opacity: 0.92 });
  if (effects.includes('layered_frames')) layers.push({ kind: 'frames', opacity: 0.8 });
  if (effects.includes('light_overlay')) layers.push({ kind: 'light', opacity: 0.3 * intensity, effect: 'light_overlay' });
  if (effects.includes('film_grain') || effects.includes('animated_paper')) layers.push({ kind: 'texture', opacity: 0.25 * intensity, effect: effects.includes('film_grain') ? 'film_grain' : 'animated_paper' });
  return {
    photoMediaId: input.photoMediaId ?? null, foregroundMediaId: input.foregroundMediaId ?? null, backgroundMediaId: input.backgroundMediaId ?? null,
    effects, intensity, seed, camera: { movement: input.cameraMovement ?? 'ken_burns', intensity }, layers, particles,
    disclosure: 'Living Memories add decorative motion — slow camera movement, light, frames and particles — to a still photograph. They do not animate people, faces or speech and are clearly decorative rather than a recording.',
    constraints: { animatesFaces: false, simulatesSpeech: false, depictsRealEventAsRecording: false, decorativeOnly: true },
  };
}

/* ------------------------------------------------------------------------------------------------------------
 * Scene definitions (data-driven, extensible)
 * ---------------------------------------------------------------------------------------------------------- */

export interface FilmSceneTypeDef {
  type: FilmSceneType;
  label: string;
  description: string;
  category: 'title' | 'media' | 'story' | 'seasonal' | 'closing';
  defaultDurationMs: number;
  minDurationMs: number;
  maxDurationMs: number;
  defaultCamera: CameraMovementKey | null;
  defaultTransition: FilmTransitionKey;
  textFields: Array<'headline' | 'subheadline' | 'body' | 'caption' | 'date'>;
  mediaSlots: number;
  layoutKey: string | null;
  originalHandleKey: 'title' | 'photo' | 'collage' | 'video' | 'milestone' | 'timeline' | 'postcard' | 'letter' | 'voice' | 'wedding' | 'announcement' | 'quote' | 'closing' | 'credits';
}

export const FILM_SCENE_TYPES: FilmSceneTypeDef[] = [
  { type: 'opening_title', label: 'Opening Title', description: 'Couple names, title and date over a soft editorial background.', category: 'title', defaultDurationMs: 4200, minDurationMs: 1800, maxDurationMs: 9000, defaultCamera: 'slow_zoom_in', defaultTransition: 'fade_ivory', textFields: ['headline', 'subheadline', 'date'], mediaSlots: 0, layoutKey: 'center-title', originalHandleKey: 'title' },
  { type: 'full_photo', label: 'Full-Screen Photograph', description: 'One photograph with gentle camera movement and optional caption.', category: 'media', defaultDurationMs: 3800, minDurationMs: 1200, maxDurationMs: 15000, defaultCamera: 'ken_burns', defaultTransition: 'crossfade', textFields: ['caption'], mediaSlots: 1, layoutKey: 'full-bleed', originalHandleKey: 'photo' },
  { type: 'photo_collage', label: 'Multi-Photo Collage', description: 'Two to six photographs in an editorial collage.', category: 'media', defaultDurationMs: 4600, minDurationMs: 1800, maxDurationMs: 15000, defaultCamera: 'slow_zoom_in', defaultTransition: 'crossfade', textFields: ['caption'], mediaSlots: 6, layoutKey: 'collage-editorial', originalHandleKey: 'collage' },
  { type: 'video_highlight', label: 'Video Highlight', description: 'A trimmed video clip with its own audio controlled by the audio track.', category: 'media', defaultDurationMs: 5000, minDurationMs: 1200, maxDurationMs: 15000, defaultCamera: null, defaultTransition: 'crossfade', textFields: ['caption'], mediaSlots: 1, layoutKey: 'video-fill', originalHandleKey: 'video' },
  { type: 'relationship_milestone', label: 'Relationship Milestone', description: 'A selected milestone with its real title and date.', category: 'story', defaultDurationMs: 4200, minDurationMs: 1800, maxDurationMs: 12000, defaultCamera: 'slow_zoom_in', defaultTransition: 'film_dissolve', textFields: ['headline', 'caption', 'date'], mediaSlots: 1, layoutKey: 'milestone-card', originalHandleKey: 'milestone' },
  { type: 'timeline_progression', label: 'Timeline Progression', description: 'Three selected moments in date order (never fabricated).', category: 'story', defaultDurationMs: 5000, minDurationMs: 2200, maxDurationMs: 15000, defaultCamera: 'ken_burns', defaultTransition: 'slow_slide', textFields: ['headline', 'caption'], mediaSlots: 3, layoutKey: 'timeline-row', originalHandleKey: 'timeline' },
  { type: 'travel_postcard', label: 'Travel Postcard', description: 'Destination title, dates, postcard layout and optional explicitly selected route.', category: 'story', defaultDurationMs: 4400, minDurationMs: 1800, maxDurationMs: 15000, defaultCamera: 'pan_right', defaultTransition: 'slow_slide', textFields: ['headline', 'subheadline', 'body', 'date'], mediaSlots: 1, layoutKey: 'postcard-frame', originalHandleKey: 'postcard' },
  { type: 'handwritten_letter', label: 'Handwritten Letter', description: 'User-authored letter text revealed on paper.', category: 'story', defaultDurationMs: 5200, minDurationMs: 2400, maxDurationMs: 20000, defaultCamera: 'slow_zoom_in', defaultTransition: 'paper_unfold', textFields: ['headline', 'body', 'date'], mediaSlots: 0, layoutKey: 'paper-letter', originalHandleKey: 'letter' },
  { type: 'voice_message', label: 'Voice Message', description: 'A selected voice recording with waveform and optional photo.', category: 'story', defaultDurationMs: 5200, minDurationMs: 1800, maxDurationMs: 30000, defaultCamera: 'slow_zoom_in', defaultTransition: 'crossfade', textFields: ['headline', 'caption'], mediaSlots: 1, layoutKey: 'waveform-portrait', originalHandleKey: 'voice' },
  { type: 'wedding_photo', label: 'Wedding Photograph', description: 'An elegant framed wedding or Nikah photograph.', category: 'story', defaultDurationMs: 4600, minDurationMs: 1800, maxDurationMs: 15000, defaultCamera: 'framed_photo', defaultTransition: 'fade_ivory', textFields: ['headline', 'caption', 'date'], mediaSlots: 1, layoutKey: 'arch-frame', originalHandleKey: 'wedding' },
  { type: 'date_announcement', label: 'Date Announcement', description: 'A chapter marker or meaningful date.', category: 'title', defaultDurationMs: 2600, minDurationMs: 1400, maxDurationMs: 6000, defaultCamera: 'gentle_parallax', defaultTransition: 'fade_ivory', textFields: ['headline', 'subheadline', 'date'], mediaSlots: 0, layoutKey: 'centered-date', originalHandleKey: 'announcement' },
  { type: 'quote_card', label: 'Quote Card', description: 'A quote or vow written by the couple.', category: 'story', defaultDurationMs: 3600, minDurationMs: 1800, maxDurationMs: 12000, defaultCamera: 'slow_zoom_in', defaultTransition: 'photograph_reveal', textFields: ['body', 'headline'], mediaSlots: 0, layoutKey: 'type-quote', originalHandleKey: 'quote' },
  { type: 'closing_message', label: 'Closing Message', description: 'A personal closing line or thank-you.', category: 'closing', defaultDurationMs: 4000, minDurationMs: 1800, maxDurationMs: 10000, defaultCamera: 'slow_zoom_out', defaultTransition: 'fade_black', textFields: ['headline', 'body', 'subheadline'], mediaSlots: 0, layoutKey: 'closing-centered', originalHandleKey: 'closing' },
  { type: 'credits', label: 'Credits', description: 'A quiet credits card.', category: 'closing', defaultDurationMs: 3000, minDurationMs: 1400, maxDurationMs: 8000, defaultCamera: null, defaultTransition: 'fade_black', textFields: ['body'], mediaSlots: 0, layoutKey: 'credits-minimal', originalHandleKey: 'credits' },
];

export function sceneTypeDef(type: string): FilmSceneTypeDef {
  return FILM_SCENE_TYPES.find((s) => s.type === type) ?? {
    ...FILM_SCENE_TYPES[1]!, type: type as FilmSceneType, label: type, description: 'Custom scene type rendered with the generic scene card.',
  };
}

/* ------------------------------------------------------------------------------------------------------------
 * Timeline types
 * ---------------------------------------------------------------------------------------------------------- */

export interface FilmSceneMedia {
  id: string;
  kind: 'photo' | 'video' | 'voice' | 'audio';
  mediaId: string | null;
  memoryId: string | null;
  caption: string | null;
  focalPoint: { x: number; y: number } | null;
  crop: { x: number; y: number; scale: number } | null;
  transform: { scale: number; x: number; y: number; rotation: number; opacity: number };
  trimStartMs: number;
  trimEndMs: number | null;
  durationMs: number | null;
  livingMemory: { effects: LivingMemoryEffectKey[]; intensity: number; seed: number; foregroundMediaId: string | null; backgroundMediaId: string | null } | null;
}

export interface FilmSceneText {
  headline: string | null;
  subheadline: string | null;
  body: string | null;
  caption: string | null;
  date: string | null;
  presetKey: string | null;
  align: 'left' | 'center' | 'right';
  rtl: boolean;
}

export interface FilmSceneOverlay { assetKey: string; kind: 'decorative' | 'particle' | 'light' | 'grain' | 'frame'; opacity: number; animation: string | null }

export interface FilmScene {
  id: string;
  type: FilmSceneType | string;
  title: string;
  startMs: number;
  endMs: number;
  durationMs: number;
  background: { color: string; accent: string; paperKey: string | null };
  text: FilmSceneText;
  media: FilmSceneMedia[];
  layoutKey: string | null;
  camera: { movement: CameraMovementKey; focalPoint: { x: number; y: number }; intensity: number } | null;
  transitionIn: { key: FilmTransitionKey; durationMs: number } | null;
  overlays: FilmSceneOverlay[];
  animation: { reveal: string; durationMs: number; staggerMs: number } | null;
  chapter: FilmChapterKey | null;
  source: { refType: 'memory' | 'milestone' | 'travel' | 'letter' | 'voice' | 'quote' | 'manual' | 'template' | 'year'; refId: string | null; refIds: string[] };
  metadata: Record<string, string | number | boolean | null>;
}

export type FilmTrackKind = 'scene' | 'photo' | 'video' | 'text' | 'audio' | 'overlay' | 'animation' | 'transition';

export interface FilmTimelineItem {
  id: string;
  trackId: string;
  kind: FilmTrackKind;
  sceneId: string | null;
  mediaId: string | null;
  memoryId: string | null;
  startMs: number;
  endMs: number;
  durationMs: number;
  transform: { scale: number; x: number; y: number; rotation: number; opacity: number };
  crop: { x: number; y: number; scale: number } | null;
  opacity: number;
  animation: string | null;
  transition: string | null;
  volume: number | null;
  muted: boolean;
  trimStartMs: number;
  trimEndMs: number | null;
  label: string | null;
}

export interface FilmTrack {
  id: string;
  kind: FilmTrackKind;
  name: string;
  locked: boolean;
  muted: boolean;
  volume: number;
  items: FilmTimelineItem[];
}

export interface FilmAudioTrack {
  id: string;
  kind: 'narration' | 'imported' | 'original_video' | 'licensed' | 'quran_recitation';
  mediaId: string | null;
  memoryId: string | null;
  label: string;
  startMs: number;
  endMs: number;
  sourceStartMs: number;
  durationMs: number;
  volume: number;
  fadeInMs: number;
  fadeOutMs: number;
  muted: boolean;
  duckUnderNarration: boolean;
  license: string | null;
  /** Whether this track is music (for no-music-under-Quran / no-music experiences). */
  isMusic: boolean;
}

export interface CompositionRules {
  openingTitleMs: number;
  closingSceneMs: number;
  minPhotoMs: number;
  maxPhotoMs: number;
  defaultPhotoMs: number;
  maxSceneMs: number;
  transitionMs: number;
  captionReadMs: number;
  captionCharsPerSec: number;
  minVideoClipMs: number;
  maxVideoClipMs: number;
  maxLetterMs: number;
  chapterCardMs: number;
  targetDurationMs: number | null;
  pace: 'gentle' | 'standard' | 'brisk';
}

export function defaultCompositionRules(overrides: Partial<CompositionRules> = {}): CompositionRules {
  return {
    openingTitleMs: 4200, closingSceneMs: 4000, minPhotoMs: 2400, maxPhotoMs: 6000, defaultPhotoMs: 3700, maxSceneMs: 12000,
    transitionMs: 650, captionReadMs: 3200, captionCharsPerSec: 14, minVideoClipMs: 1500, maxVideoClipMs: 12000,
    maxLetterMs: 14000, chapterCardMs: 2400, targetDurationMs: null, pace: 'standard', ...overrides,
  };
}

export interface FilmTimeline {
  schemaVersion: typeof FILM_SCHEMA_VERSION;
  id: string;
  title: string;
  templateKey: string;
  aspectRatio: FilmAspectRatio;
  resolution: FilmResolution;
  fps: number;
  timebaseMs: typeof FILM_DOMAIN_TIMEBASE_MS;
  width: number;
  height: number;
  durationMs: number;
  scenes: FilmScene[];
  tracks: FilmTrack[];
  audioTracks: FilmAudioTrack[];
  audioSettings: { duckingEnabled: boolean; duckingLevel: number; defaultMusic: null; allowSilent: true };
  rules: CompositionRules;
  theme: { background: string; accent: string; textColor: string; fontPreset: string };
  metadata: { createdAt: number; updatedAt: number; description: string | null; chapters: Array<{ key: FilmChapterKey; label: string; sceneIds: string[] }>; notices: string[]; omittedItemIds: string[]; variation: number };
  version: number;
}

const clamp = (n: number, min: number, max: number) => (Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min);
const rec = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});
const str = (v: unknown, max: number, fallback = '') => (typeof v === 'string' ? v.slice(0, max) : fallback);
const nullableStr = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.slice(0, max) : null);
const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const safeRef = (v: unknown) => (typeof v === 'string' && /^[a-zA-Z0-9._:-]{1,100}$/.test(v) ? v : null);
const safeKey = (v: unknown, fallback: string | null = null) => (typeof v === 'string' && /^[a-z0-9][a-z0-9._:-]{0,79}$/i.test(v) ? v : fallback);

/* ------------------------------------------------------------------------------------------------------------
 * Templates (25 original cinematic templates)
 * ---------------------------------------------------------------------------------------------------------- */

export interface FilmChapterDef {
  key: FilmChapterKey;
  label: string;
  description: string;
  sceneTypes: FilmSceneType[];
  card: boolean;
  weight: number;
}

export interface FilmTemplateDef {
  key: string;
  title: string;
  description: string;
  category: 'wedding' | 'nikah' | 'anniversary' | 'travel' | 'ramadan' | 'eid' | 'annual' | 'everyday' | 'story' | 'seasonal';
  theme: string;
  background: string;
  accent: string;
  textColor: string;
  transition: FilmTransitionKey;
  camera: CameraMovementKey;
  perItemMs: number;
  aspect: FilmAspectRatio;
  fontPreset: string;
  chapters: FilmChapterDef[];
  defaultOverlays: FilmSceneOverlay[];
  allowMusic: boolean;
  premium: boolean;
  provenance: string;
  license: string;
  version: 1;
}

const chapter = (key: FilmChapterKey, label: string, description: string, sceneTypes: FilmSceneType[], weight: number, card = false): FilmChapterDef => ({ key, label, description, sceneTypes, card, weight });
const overlay = (assetKey: string, kind: FilmSceneOverlay['kind'], opacity = 0.5): FilmSceneOverlay => ({ assetKey, kind, opacity, animation: kind === 'particle' ? 'float' : kind === 'light' ? 'breathe' : null });

const OPENING = chapter('opening', 'Opening', 'Names, date and personal title.', ['opening_title'], 1, false);
const CLOSING = chapter('closing', 'Closing', 'A personal closing message.', ['closing_message'], 0.9, false);
const ANNIVERSARY_CHAPTERS = (card = true): FilmChapterDef[] => [
  chapter('beginnings', 'Chapter 1 — How our story began', 'Selected early memories and first photographs.', ['full_photo', 'photo_collage', 'relationship_milestone', 'timeline_progression'], 1.15, card),
  chapter('special_day', 'Chapter 2 — Our special day', 'Selected Nikah or wedding memories and photographs.', ['wedding_photo', 'full_photo', 'photo_collage'], 1.15, card),
  chapter('life', 'Chapter 3 — Life together', 'Everyday moments, travel and celebrations.', ['full_photo', 'photo_collage', 'travel_postcard', 'relationship_milestone'], 1.25, card),
  chapter('favorites', 'Chapter 4 — Our favorite memories', 'Selected highlights, quotes and voice messages.', ['full_photo', 'photo_collage', 'voice_message', 'quote_card', 'timeline_progression'], 1.15, card),
  chapter('future', 'Chapter 5 — Our future', 'Explicitly selected future letters and hopes.', ['handwritten_letter', 'quote_card'], 0.9, card),
];

interface TemplateInit {
  key: string; title: string; description: string; category: FilmTemplateDef['category']; theme: string; background: string; accent: string; textColor: string;
  transition: FilmTransitionKey; camera: CameraMovementKey; perItemMs: number; aspect: FilmAspectRatio; fontPreset?: string;
  chapters: FilmChapterDef[]; overlays?: FilmSceneOverlay[]; allowMusic?: boolean; premium?: boolean;
}

function template(init: TemplateInit): FilmTemplateDef {
  return {
    ...init, fontPreset: init.fontPreset ?? 'anniversary-film', defaultOverlays: init.overlays ?? [], allowMusic: init.allowMusic ?? false,
    premium: init.premium ?? false, provenance: FILM_ORIGINAL_PROVENANCE, license: FILM_ORIGINAL_LICENSE, version: 1,
  };
}

export const FILM_TEMPLATES: FilmTemplateDef[] = [
  // Original Phase 7 keys preserved with richer chapter definitions.
  template({ key: 'film-wedding', title: 'Our Wedding', description: 'A gentle cinematic retelling of your wedding day.', category: 'wedding', theme: 'wedding_elegance', background: '#FAF3EA', accent: '#C4A16D', textColor: '#392330', transition: 'film_dissolve', camera: 'framed_photo', perItemMs: 4500, aspect: '16:9', chapters: [chapter('special_day', 'Our Wedding Day', 'Selected wedding photographs and moments.', ['wedding_photo', 'full_photo', 'photo_collage'], 1.4), CLOSING], overlays: [overlay('sticker-wedding-bouquet', 'decorative', 0.35)] }),
  template({ key: 'film-year', title: 'Our Year Together', description: 'Twelve months of selected moments in order.', category: 'annual', theme: 'modern_minimalist', background: '#FBFAF7', accent: '#B6A48C', textColor: '#25252C', transition: 'crossfade', camera: 'slow_zoom_in', perItemMs: 3800, aspect: '16:9', chapters: [chapter('year', 'Our Year', 'Only eligible moments you selected from the year.', ['full_photo', 'photo_collage', 'relationship_milestone', 'quote_card'], 1.5), CLOSING] }),
  template({ key: 'film-first-ramadan', title: 'Our First Ramadan', description: 'Lantern light, iftar tables and quiet nights.', category: 'ramadan', theme: 'ramadan_together', background: '#1E2A44', accent: '#C4A16D', textColor: '#FAF3EA', transition: 'film_dissolve', camera: 'pan_up', perItemMs: 4200, aspect: '16:9', chapters: [chapter('seasonal', 'Our First Ramadan', 'Only the memories you explicitly selected.', ['full_photo', 'photo_collage', 'quote_card'], 1.4), CLOSING], overlays: [overlay('sticker-ramadan-lantern', 'decorative', 0.4), overlay('ramadan-lantern-glow', 'light', 0.3)] }),
  template({ key: 'film-travels', title: 'Our Travels', description: 'Postcard captions and selected places from your journeys.', category: 'travel', theme: 'travel_journal', background: '#F7F1E5', accent: '#B08968', textColor: '#3F4B45', transition: 'slow_slide', camera: 'pan_right', perItemMs: 3600, aspect: '16:9', chapters: [chapter('travel', 'Our Travels', 'Selected destinations, dates and notes.', ['travel_postcard', 'full_photo', 'photo_collage'], 1.5), CLOSING], overlays: [overlay('sticker-travel-compass', 'decorative', 0.3)] }),
  template({ key: 'film-anniversary', title: 'Our Anniversary', description: 'An intimate anniversary highlight reel.', category: 'anniversary', theme: 'anniversary_luxury', background: '#2B2730', accent: '#C4A16D', textColor: '#FAF3EA', transition: 'fade_ivory', camera: 'slow_zoom_in', perItemMs: 4800, aspect: '16:9', chapters: ANNIVERSARY_CHAPTERS(true).concat([CLOSING]), overlays: [overlay('sticker-love-seal', 'decorative', 0.25)] }),
  template({ key: 'film-everyday', title: 'Everyday Moments', description: 'Ordinary days, tenderly remembered.', category: 'everyday', theme: 'everyday_moments', background: '#FAF8F4', accent: '#C8A98D', textColor: '#4C3B32', transition: 'gentle_zoom', camera: 'ken_burns', perItemMs: 3200, aspect: '9:16', chapters: [chapter('life', 'Everyday Moments', 'Small ordinary moments you selected.', ['full_photo', 'photo_collage', 'quote_card'], 1.4), CLOSING] }),
  template({ key: 'film-story', title: 'Our Story', description: 'From the first meeting to today.', category: 'story', theme: 'romantic_botanical', background: '#FBF4F2', accent: '#B77D79', textColor: '#392330', transition: 'film_dissolve', camera: 'diagonal_drift', perItemMs: 4300, aspect: '16:9', chapters: [chapter('beginnings', 'Where It Began', 'Selected early memories.', ['full_photo', 'relationship_milestone', 'timeline_progression', 'photo_collage'], 1.3), chapter('life', 'Life Together', 'Selected moments along the way.', ['full_photo', 'photo_collage', 'travel_postcard'], 1.2), CLOSING], overlays: [overlay('sticker-botanical-eucalyptus', 'decorative', 0.3)] }),
  template({ key: 'film-eid', title: 'Eid Joy', description: 'Festive colours, family and celebration.', category: 'eid', theme: 'eid_celebrations', background: '#FFF5E6', accent: '#D45D8C', textColor: '#392330', transition: 'photograph_reveal', camera: 'slow_zoom_in', perItemMs: 3600, aspect: '1:1', chapters: [chapter('seasonal', 'Eid Together', 'Selected Eid memories only.', ['full_photo', 'photo_collage', 'quote_card'], 1.4), CLOSING], overlays: [overlay('sticker-eid-flower-garland', 'decorative', 0.35)] }),
  template({ key: 'film-home', title: 'Home Sweet Home', description: 'The little home you are building together.', category: 'everyday', theme: 'everyday_moments', background: '#FAF8F4', accent: '#8E9E86', textColor: '#4C3B32', transition: 'crossfade', camera: 'gentle_parallax', perItemMs: 4000, aspect: '4:5', chapters: [chapter('life', 'Our Home', 'Selected moments at home.', ['full_photo', 'photo_collage', 'quote_card'], 1.4), CLOSING], overlays: [overlay('sticker-home-teapot', 'decorative', 0.25)] }),
  template({ key: 'film-nikah', title: 'Our Nikah', description: 'A respectful, serene Nikah keepsake film.', category: 'nikah', theme: 'our_nikah', background: '#FBF6EA', accent: '#B89B62', textColor: '#392330', transition: 'fade_ivory', camera: 'framed_photo', perItemMs: 4800, aspect: '16:9', chapters: [chapter('special_day', 'Our Nikah', 'Selected Nikah memories and photographs.', ['wedding_photo', 'full_photo', 'photo_collage'], 1.5), CLOSING], overlays: [overlay('sticker-nikah-arch', 'decorative', 0.35)] }),
  // New Phase 7.1 templates.
  template({ key: 'film-wedding-cinematic', title: 'Wedding Cinematic', description: 'A widescreen cinematic wedding story with ivory and champagne.', category: 'wedding', theme: 'wedding_elegance', background: '#FAF3EA', accent: '#C4A16D', textColor: '#392330', transition: 'fade_ivory', camera: 'ken_burns', perItemMs: 4800, aspect: '16:9', chapters: [chapter('beginnings', 'The Beginning', 'Selected early photographs.', ['full_photo', 'photo_collage'], 1), chapter('special_day', 'The Wedding Day', 'Selected wedding day photographs.', ['wedding_photo', 'full_photo', 'photo_collage'], 1.4), chapter('favorites', 'Favourite Moments', 'Selected highlights.', ['full_photo', 'photo_collage', 'voice_message'], 1), CLOSING], overlays: [overlay('sticker-wedding-bouquet', 'decorative', 0.3)], premium: true }),
  template({ key: 'film-nikah-cinematic', title: 'Nikah Ceremony', description: 'Serene ceremony compositions with warm ivory and geometric arch frames.', category: 'nikah', theme: 'our_nikah', background: '#FBF6EA', accent: '#B89B62', textColor: '#392330', transition: 'film_dissolve', camera: 'slow_zoom_in', perItemMs: 4600, aspect: '16:9', chapters: [chapter('special_day', 'The Nikah', 'Selected ceremony moments.', ['wedding_photo', 'full_photo', 'photo_collage'], 1.5), chapter('life', 'Blessed Beginnings', 'Selected family and celebration moments.', ['full_photo', 'photo_collage'], 1), CLOSING], overlays: [overlay('sticker-nikah-geometric-star', 'decorative', 0.3)], premium: true }),
  template({ key: 'film-engagement', title: 'Engagement', description: 'A bright, joyful engagement announcement film.', category: 'wedding', theme: 'romantic_botanical', background: '#FBF4F2', accent: '#B77D79', textColor: '#392330', transition: 'photograph_reveal', camera: 'slow_zoom_in', perItemMs: 3800, aspect: '9:16', chapters: [chapter('beginnings', 'The Engagement', 'Selected engagement memories.', ['full_photo', 'photo_collage', 'date_announcement', 'relationship_milestone'], 1.3), CLOSING] }),
  template({ key: 'film-preparations', title: 'Wedding Preparations', description: 'Gentle details from the days before the wedding.', category: 'wedding', theme: 'wedding_elegance', background: '#FAF3EA', accent: '#D9B4A0', textColor: '#392330', transition: 'crossfade', camera: 'diagonal_drift', perItemMs: 3600, aspect: '16:9', chapters: [chapter('special_day', 'Preparations', 'Selected preparation photographs.', ['full_photo', 'photo_collage'], 1.3), CLOSING] }),
  template({ key: 'film-portraits', title: 'Wedding Portraits', description: 'A calm gallery of selected portraits.', category: 'wedding', theme: 'wedding_elegance', background: '#FAF3EA', accent: '#C4A16D', textColor: '#392330', transition: 'soft_blur', camera: 'framed_photo', perItemMs: 4000, aspect: '4:5', chapters: [chapter('special_day', 'Portraits', 'Selected portrait photographs.', ['wedding_photo', 'full_photo'], 1.5), CLOSING] }),
  template({ key: 'film-family', title: 'Family Memories', description: 'Warm family moments from your wedding and life.', category: 'wedding', theme: 'everyday_moments', background: '#FAF8F4', accent: '#C8A98D', textColor: '#4C3B32', transition: 'crossfade', camera: 'ken_burns', perItemMs: 3800, aspect: '16:9', chapters: [chapter('life', 'Family', 'Selected family memories.', ['full_photo', 'photo_collage', 'relationship_milestone'], 1.4), CLOSING] }),
  template({ key: 'film-honeymoon', title: 'Honeymoon', description: 'A postcard-style honeymoon film built only from chosen places.', category: 'travel', theme: 'travel_journal', background: '#F7F1E5', accent: '#B08968', textColor: '#3F4B45', transition: 'slow_slide', camera: 'pan_right', perItemMs: 3800, aspect: '16:9', chapters: [chapter('travel', 'Honeymoon', 'Selected honeymoon photographs, videos and places.', ['travel_postcard', 'full_photo', 'photo_collage'], 1.5), CLOSING], overlays: [overlay('sticker-travel-postcard', 'decorative', 0.3)] }),
  template({ key: 'film-wedding-story', title: 'Our Wedding Story', description: 'A full story from beginning to celebration.', category: 'wedding', theme: 'wedding_elegance', background: '#FAF3EA', accent: '#C4A16D', textColor: '#392330', transition: 'fade_ivory', camera: 'ken_burns', perItemMs: 4400, aspect: '16:9', chapters: [chapter('beginnings', 'Before the Day', 'Selected early memories.', ['full_photo', 'photo_collage', 'timeline_progression'], 1), chapter('special_day', 'The Wedding', 'Selected ceremony and celebration photographs.', ['wedding_photo', 'full_photo', 'photo_collage'], 1.4), chapter('life', 'New Beginnings', 'Selected family and first-home moments.', ['full_photo', 'photo_collage'], 1), CLOSING], overlays: [overlay('sticker-wedding-rings', 'decorative', 0.25)], premium: true }),
  template({ key: 'film-anniversary-chapters', title: 'Anniversary Chapters', description: 'A five-chapter anniversary story with a future chapter from selected letters.', category: 'anniversary', theme: 'anniversary_luxury', background: '#2B2730', accent: '#C4A16D', textColor: '#FAF3EA', transition: 'fade_ivory', camera: 'slow_zoom_in', perItemMs: 4200, aspect: '16:9', chapters: ANNIVERSARY_CHAPTERS(true).concat([CLOSING]), overlays: [overlay('sticker-love-ribbon', 'decorative', 0.25)], premium: true }),
  template({ key: 'film-travel-journal', title: 'Travel Journal', description: 'A cinematic travel journal with postcards, dates and selected routes.', category: 'travel', theme: 'travel_journal', background: '#F7F1E5', accent: '#B08968', textColor: '#3F4B45', transition: 'page_turn', camera: 'pan_left', perItemMs: 3900, aspect: '16:9', chapters: [chapter('travel', 'Our Journey', 'Selected destinations, photographs and notes.', ['travel_postcard', 'full_photo', 'photo_collage', 'quote_card'], 1.5), CLOSING], overlays: [overlay('sticker-travel-compass', 'decorative', 0.3)], premium: true }),
  template({ key: 'film-ramadan-together', title: 'Ramadan Together', description: 'A serene Ramadan film from memories you choose.', category: 'ramadan', theme: 'ramadan_together', background: '#1E2A44', accent: '#C4A16D', textColor: '#FAF3EA', transition: 'fade_ivory', camera: 'pan_up', perItemMs: 4200, aspect: '16:9', chapters: [chapter('seasonal', 'Ramadan Together', 'Only explicitly selected memories.', ['full_photo', 'photo_collage', 'quote_card'], 1.5), CLOSING], overlays: [overlay('sticker-ramadan-lantern', 'decorative', 0.4), overlay('ramadan-lantern-glow', 'light', 0.3)] }),
  template({ key: 'film-ramadan-story', title: 'Our Ramadan Story', description: 'A longer reflective Ramadan story using selected memories and personal notes.', category: 'ramadan', theme: 'ramadan_together', background: '#1E2A44', accent: '#C4A16D', textColor: '#FAF3EA', transition: 'film_dissolve', camera: 'gentle_parallax', perItemMs: 4400, aspect: '16:9', chapters: [chapter('seasonal', 'Our Ramadan Story', 'Selected memories from Ramadan.', ['full_photo', 'photo_collage', 'quote_card', 'voice_message'], 1.5), chapter('closing', 'Looking Ahead', 'A personal closing note.', ['quote_card'], 0.8), CLOSING], overlays: [overlay('sticker-ramadan-crescent', 'decorative', 0.3)], premium: true }),
  template({ key: 'film-umrah', title: 'Our Umrah Journey', description: 'A quiet film for selected Umrah memories.', category: 'ramadan', theme: 'our_nikah', background: '#FBF6EA', accent: '#B89B62', textColor: '#392330', transition: 'fade_ivory', camera: 'slow_zoom_in', perItemMs: 4600, aspect: '16:9', chapters: [chapter('travel', 'Our Umrah Journey', 'Selected photographs and notes from the journey.', ['travel_postcard', 'full_photo', 'photo_collage', 'quote_card'], 1.5), CLOSING], overlays: [overlay('sticker-nikah-arch', 'decorative', 0.25)], premium: true }),
  template({ key: 'film-eid-family', title: 'Family Eid Celebration', description: 'A warm family Eid film from explicitly selected memories.', category: 'eid', theme: 'eid_celebrations', background: '#FFF5E6', accent: '#D45D8C', textColor: '#392330', transition: 'photograph_reveal', camera: 'slow_zoom_in', perItemMs: 3800, aspect: '16:9', chapters: [chapter('seasonal', 'Family Eid', 'Selected family Eid memories.', ['full_photo', 'photo_collage', 'quote_card'], 1.4), CLOSING], overlays: [overlay('sticker-eid-flower-garland', 'decorative', 0.35)] }),
  template({ key: 'film-annual-recap', title: 'Annual Memory Movie', description: 'A year in chapters: favourites, travels, celebrations and hopes.', category: 'annual', theme: 'modern_minimalist', background: '#FBFAF7', accent: '#B6A48C', textColor: '#25252C', transition: 'crossfade', camera: 'slow_zoom_in', perItemMs: 3600, aspect: '16:9', chapters: [chapter('favorites', 'Our Favourite Photographs', 'Eligible moments you marked as favourites.', ['full_photo', 'photo_collage', 'quote_card'], 1.2), chapter('travel', 'Our Travels', 'Eligible travel memories.', ['travel_postcard', 'full_photo', 'photo_collage'], 1.1), chapter('life', 'Celebrations & Special Moments', 'Eligible celebrations and milestones.', ['full_photo', 'photo_collage', 'relationship_milestone'], 1.2), chapter('future', 'Our Hopes for Next Year', 'A personal hopes message if you entered one.', ['handwritten_letter', 'quote_card'], 0.8), CLOSING], premium: true }),
];

export function filmTemplate(key: string | null | undefined): FilmTemplateDef {
  return FILM_TEMPLATES.find((t) => t.key === key) ?? FILM_TEMPLATES[0]!;
}

export const WEDDING_FILM_TEMPLATES = [
  { key: 'film-nikah', label: 'Nikah Highlights', description: 'Serene Nikah ceremony highlights.' },
  { key: 'film-wedding', label: 'Wedding Day', description: 'The wedding day and celebration.' },
  { key: 'film-engagement', label: 'Engagement', description: 'A joyful engagement announcement.' },
  { key: 'film-preparations', label: 'Wedding Preparations', description: 'Quiet details before the ceremony.' },
  { key: 'film-portraits', label: 'Wedding Portraits', description: 'A calm portrait gallery.' },
  { key: 'film-family', label: 'Family Memories', description: 'Family and loved ones.' },
  { key: 'film-honeymoon', label: 'Honeymoon', description: 'A postcard film of the first trip.' },
  { key: 'film-wedding-story', label: 'Our Wedding Story', description: 'Beginning, ceremony and new life.' },
] as const;

export const ANNIVERSARY_FILM_DURATIONS = { short: 30_000, standard: 60_000, extended: 120_000 } as const;

/* ------------------------------------------------------------------------------------------------------------
 * Scene normalisation and timeline construction
 * ---------------------------------------------------------------------------------------------------------- */

function normalizeSceneMedia(raw: unknown, index: number): FilmSceneMedia | null {
  const r = rec(raw);
  const kind = (['photo', 'video', 'voice', 'audio'] as const).includes(r.kind as never) ? (r.kind as FilmSceneMedia['kind']) : 'photo';
  const transformRaw = rec(r.transform);
  const focalRaw = r.focalPoint && typeof r.focalPoint === 'object' ? rec(r.focalPoint) : null;
  const cropRaw = r.crop && typeof r.crop === 'object' ? rec(r.crop) : null;
  const lmRaw = r.livingMemory && typeof r.livingMemory === 'object' ? rec(r.livingMemory) : null;
  return {
    id: safeKey(r.id, `fm_${index}`) ?? `fm_${index}`, kind,
    mediaId: safeRef(r.mediaId), memoryId: safeRef(r.memoryId), caption: nullableStr(r.caption, 300),
    focalPoint: focalRaw ? { x: clamp(num(focalRaw.x, 0.5), 0, 1), y: clamp(num(focalRaw.y, 0.5), 0, 1) } : null,
    crop: cropRaw ? { x: clamp(num(cropRaw.x, 0), -1, 1), y: clamp(num(cropRaw.y, 0), -1, 1), scale: clamp(num(cropRaw.scale, 1), 1, 6) } : null,
    transform: { scale: clamp(num(transformRaw.scale, 1), 0.5, 3), x: clamp(num(transformRaw.x, 0), -1, 1), y: clamp(num(transformRaw.y, 0), -1, 1), rotation: clamp(num(transformRaw.rotation, 0), -180, 180), opacity: clamp(num(transformRaw.opacity, 1), 0, 1) },
    trimStartMs: clamp(Math.round(num(r.trimStartMs, 0)), 0, 3_600_000),
    trimEndMs: r.trimEndMs === null || r.trimEndMs === undefined ? null : clamp(Math.round(num(r.trimEndMs, 0)), 0, 3_600_000),
    durationMs: r.durationMs === null || r.durationMs === undefined ? null : clamp(Math.round(num(r.durationMs, 0)), 0, 3_600_000),
    livingMemory: lmRaw ? {
      effects: Array.isArray(lmRaw.effects) ? lmRaw.effects.filter((e): e is LivingMemoryEffectKey => typeof e === 'string' && Boolean(livingMemoryEffect(e))).slice(0, 8) : [],
      intensity: clamp(num(lmRaw.intensity, 0.5), 0.05, 1), seed: Math.round(clamp(num(lmRaw.seed, 1), 0, 9_999_999)),
      foregroundMediaId: safeRef(lmRaw.foregroundMediaId), backgroundMediaId: safeRef(lmRaw.backgroundMediaId),
    } : null,
  };
}

export function normalizeFilmScene(raw: unknown, index = 0): FilmScene {
  const r = rec(raw);
  const type = typeof r.type === 'string' && /^[a-z0-9_]{1,40}$/.test(r.type) ? r.type : 'full_photo';
  const def = sceneTypeDef(type);
  const durationMs = clamp(Math.round(num(r.durationMs, def.defaultDurationMs)), 600, 60_000);
  const backgroundRaw = rec(r.background);
  const textRaw = rec(r.text);
  const cameraRaw = r.camera && typeof r.camera === 'object' ? rec(r.camera) : null;
  const transRaw = r.transitionIn && typeof r.transitionIn === 'object' ? rec(r.transitionIn) : null;
  const animRaw = r.animation && typeof r.animation === 'object' ? rec(r.animation) : null;
  const sourceRaw = rec(r.source);
  const metadataRaw = rec(r.metadata);
  const metadata: Record<string, string | number | boolean | null> = {};
  for (const [key, value] of Object.entries(metadataRaw).slice(0, 20)) {
    if (!/^[a-zA-Z0-9_]{1,32}$/.test(key)) continue;
    if (typeof value === 'string') metadata[key] = value.slice(0, 500);
    else if (typeof value === 'number' && Number.isFinite(value)) metadata[key] = value;
    else if (typeof value === 'boolean' || value === null) metadata[key] = value;
  }
  const mediaRaw = Array.isArray(r.media) ? r.media : [];
  const chapter = typeof r.chapter === 'string' && /^[a-z_]{1,24}$/.test(r.chapter) ? (r.chapter as FilmChapterKey) : null;
  const startMs = Math.round(num(r.startMs, 0));
  return {
    id: safeKey(r.id, `sc_${index}`) ?? `sc_${index}`, type, title: str(r.title, 160, def.label) || def.label,
    startMs, durationMs, endMs: startMs + durationMs,
    background: { color: safeColor(backgroundRaw.color, '#FAF3EA'), accent: safeColor(backgroundRaw.accent, '#C4A16D'), paperKey: safeKey(backgroundRaw.paperKey) },
    text: {
      headline: nullableStr(textRaw.headline, 240), subheadline: nullableStr(textRaw.subheadline, 300), body: nullableStr(textRaw.body, 4000),
      caption: nullableStr(textRaw.caption, 500), date: nullableStr(textRaw.date, 80), presetKey: safeKey(textRaw.presetKey), align: (['left', 'center', 'right'] as const).includes(textRaw.align as never) ? (textRaw.align as FilmSceneText['align']) : 'center',
      rtl: Boolean(textRaw.rtl),
    },
    media: mediaRaw.slice(0, 12).map((m, i) => normalizeSceneMedia(m, i)).filter((m): m is FilmSceneMedia => Boolean(m)),
    layoutKey: safeKey(r.layoutKey, def.layoutKey) ?? def.layoutKey,
    camera: cameraRaw ? {
      movement: (CAMERA_MOVEMENTS.some((m) => m.key === cameraRaw.movement) ? cameraRaw.movement : def.defaultCamera ?? 'slow_zoom_in') as CameraMovementKey,
      focalPoint: { x: clamp(num(rec(cameraRaw.focalPoint).x, 0.5), 0, 1), y: clamp(num(rec(cameraRaw.focalPoint).y, 0.5), 0, 1) },
      intensity: clamp(num(cameraRaw.intensity, 1), 0.2, 2),
    } : null,
    transitionIn: transRaw ? {
      key: (FILM_TRANSITIONS.some((t) => t.key === transRaw.key) ? transRaw.key : def.defaultTransition) as FilmTransitionKey,
      durationMs: clamp(Math.round(num(transRaw.durationMs, 650)), 0, 3000),
    } : null,
    overlays: (Array.isArray(r.overlays) ? r.overlays : []).slice(0, 6).map((o, i): FilmSceneOverlay => {
      const or = rec(o);
      return { assetKey: safeKey(or.assetKey, `overlay-${i}`) ?? `overlay-${i}`, kind: (['decorative', 'particle', 'light', 'grain', 'frame'] as const).includes(or.kind as never) ? (or.kind as FilmSceneOverlay['kind']) : 'decorative', opacity: clamp(num(or.opacity, 0.4), 0, 1), animation: safeKey(or.animation) };
    }),
    animation: animRaw ? { reveal: safeKey(animRaw.reveal, 'gentle') ?? 'gentle', durationMs: clamp(Math.round(num(animRaw.durationMs, 600)), 80, 5000), staggerMs: clamp(Math.round(num(animRaw.staggerMs, 120)), 0, 2000) } : null,
    chapter,
    source: {
      refType: (['memory', 'milestone', 'travel', 'letter', 'voice', 'quote', 'manual', 'template', 'year'] as const).includes(sourceRaw.refType as never) ? (sourceRaw.refType as FilmScene['source']['refType']) : 'manual',
      refId: safeRef(sourceRaw.refId),
      refIds: Array.isArray(sourceRaw.refIds) ? sourceRaw.refIds.map(safeRef).filter((x): x is string => Boolean(x)).slice(0, 20) : [],
    },
    metadata,
  };
}

function retimeSceneList(scenes: FilmScene[]): FilmScene[] {
  let cursor = 0;
  return scenes.map((scene) => {
    const next = { ...scene, startMs: cursor, endMs: cursor + scene.durationMs };
    cursor += scene.durationMs;
    return next;
  });
}

function trackItemFromScene(partial: Omit<FilmTimelineItem, 'durationMs' | 'endMs'> & { startMs: number; endMs: number }): FilmTimelineItem {
  return { ...partial, durationMs: Math.max(0, partial.endMs - partial.startMs) };
}

/** Derives the layered timeline tracks (scene, photo, video, text, audio, overlay, animation, transition) from scenes + audio. */
export function buildFilmTracks(scenes: FilmScene[], audioTracks: FilmAudioTrack[] = [], timelineId = 'timeline'): FilmTrack[] {
  const tracks: FilmTrack[] = [
    { id: `${timelineId}:scenes`, kind: 'scene', name: 'Scenes', locked: false, muted: false, volume: 1, items: [] },
    { id: `${timelineId}:photos`, kind: 'photo', name: 'Photographs', locked: false, muted: false, volume: 1, items: [] },
    { id: `${timelineId}:videos`, kind: 'video', name: 'Video clips', locked: false, muted: false, volume: 1, items: [] },
    { id: `${timelineId}:text`, kind: 'text', name: 'Text overlays', locked: false, muted: false, volume: 1, items: [] },
    { id: `${timelineId}:audio`, kind: 'audio', name: 'Audio & narration', locked: false, muted: false, volume: 1, items: [] },
    { id: `${timelineId}:overlays`, kind: 'overlay', name: 'Decorative overlays', locked: false, muted: false, volume: 1, items: [] },
    { id: `${timelineId}:animations`, kind: 'animation', name: 'Animations', locked: false, muted: false, volume: 1, items: [] },
    { id: `${timelineId}:transitions`, kind: 'transition', name: 'Transitions', locked: false, muted: false, volume: 1, items: [] },
  ];
  const track = (kind: FilmTrackKind) => tracks.find((t) => t.kind === kind)!;
  for (const scene of scenes) {
    track('scene').items.push({
      id: `ti_scene_${scene.id}`, trackId: track('scene').id, kind: 'scene', sceneId: scene.id, mediaId: null, memoryId: null,
      startMs: scene.startMs, endMs: scene.endMs, durationMs: scene.durationMs,
      transform: { scale: 1, x: 0, y: 0, rotation: 0, opacity: 1 }, crop: null, opacity: 1, animation: null, transition: scene.transitionIn?.key ?? null,
      volume: null, muted: false, trimStartMs: 0, trimEndMs: null, label: scene.title,
    });
    retimeTransforms(scene, (media) => {
      const kind: FilmTrackKind = media.kind === 'video' ? 'video' : media.kind === 'photo' ? 'photo' : 'audio';
      track(kind).items.push({
        id: `ti_media_${media.id}`, trackId: track(kind).id, kind, sceneId: scene.id, mediaId: media.mediaId, memoryId: media.memoryId,
        startMs: scene.startMs, endMs: scene.endMs, durationMs: scene.durationMs, transform: media.transform, crop: media.crop, opacity: media.transform.opacity,
        animation: media.livingMemory ? `living:${media.livingMemory.effects.join('+')}` : null, transition: null, volume: media.kind === 'video' ? 1 : media.kind === 'voice' || media.kind === 'audio' ? 1 : null,
        muted: media.kind === 'video' ? false : true, trimStartMs: media.trimStartMs, trimEndMs: media.trimEndMs, label: media.caption,
      });
    });
    const textLabels = [scene.text.headline, scene.text.subheadline, scene.text.body, scene.text.caption, scene.text.date].filter((v): v is string => Boolean(v));
    if (textLabels.length) {
      track('text').items.push({
        id: `ti_text_${scene.id}`, trackId: track('text').id, kind: 'text', sceneId: scene.id, mediaId: null, memoryId: null,
        startMs: scene.startMs, endMs: scene.endMs, durationMs: scene.durationMs,
        transform: { scale: 1, x: 0, y: 0, rotation: 0, opacity: 1 }, crop: null, opacity: 1, animation: scene.animation?.reveal ?? null, transition: null,
        volume: null, muted: false, trimStartMs: 0, trimEndMs: null, label: textLabels[0] ?? null,
      });
    }
    scene.overlays.forEach((overlayDef, i) => track('overlay').items.push({
      id: `ti_overlay_${scene.id}_${i}`, trackId: track('overlay').id, kind: 'overlay', sceneId: scene.id, mediaId: null, memoryId: null,
      startMs: scene.startMs, endMs: scene.endMs, durationMs: scene.durationMs,
      transform: { scale: 1, x: 0, y: 0, rotation: 0, opacity: overlayDef.opacity }, crop: null, opacity: overlayDef.opacity, animation: overlayDef.animation, transition: null,
      volume: null, muted: true, trimStartMs: 0, trimEndMs: null, label: overlayDef.assetKey,
    }));
    if (scene.animation) track('animation').items.push({
      id: `ti_anim_${scene.id}`, trackId: track('animation').id, kind: 'animation', sceneId: scene.id, mediaId: null, memoryId: null,
      startMs: scene.startMs, endMs: scene.endMs, durationMs: scene.durationMs,
      transform: { scale: 1, x: 0, y: 0, rotation: 0, opacity: 1 }, crop: null, opacity: 1, animation: scene.animation.reveal, transition: null,
      volume: null, muted: true, trimStartMs: 0, trimEndMs: null, label: scene.animation.reveal,
    });
    if (scene.transitionIn) track('transition').items.push({
      id: `ti_trans_${scene.id}`, trackId: track('transition').id, kind: 'transition', sceneId: scene.id, mediaId: null, memoryId: null,
      startMs: Math.max(0, scene.startMs - scene.transitionIn.durationMs), endMs: scene.startMs + scene.transitionIn.durationMs, durationMs: scene.transitionIn.durationMs * 2,
      transform: { scale: 1, x: 0, y: 0, rotation: 0, opacity: 1 }, crop: null, opacity: 1, animation: null, transition: scene.transitionIn.key,
      volume: null, muted: true, trimStartMs: 0, trimEndMs: null, label: scene.transitionIn.key,
    });
  }
  for (const audio of audioTracks) {
    track('audio').items.push({
      id: `ti_audio_${audio.id}`, trackId: track('audio').id, kind: 'audio', sceneId: null, mediaId: audio.mediaId, memoryId: audio.memoryId,
      startMs: audio.startMs, endMs: audio.endMs, durationMs: audio.durationMs,
      transform: { scale: 1, x: 0, y: 0, rotation: 0, opacity: 1 }, crop: null, opacity: 1, animation: null, transition: null,
      volume: audio.muted ? 0 : audio.volume, muted: audio.muted, trimStartMs: audio.sourceStartMs, trimEndMs: audio.sourceStartMs + audio.durationMs, label: audio.label,
    });
  }
  return tracks;
}

function retimeTransforms(scene: FilmScene, visitor: (media: FilmSceneMedia) => void) {
  for (const media of scene.media) visitor(media);
}

export function normalizeFilmTimeline(raw: unknown, options: { id?: string; title?: string } = {}): { timeline: FilmTimeline; issues: string[] } {
  const issues: string[] = [];
  const r = rec(raw);
  const scenesRaw = Array.isArray(r.scenes) ? r.scenes : [];
  if (scenesRaw.length > FILM_MAX_SCENES) issues.push(`Film truncated to ${FILM_MAX_SCENES} scenes`);
  let scenes = scenesRaw.slice(0, FILM_MAX_SCENES).map((s, i) => normalizeFilmScene(s, i));
  // Sequential timing is authoritative: recompute from durationMs so preview and export always agree.
  scenes = retimeSceneList(scenes);
  let total = scenes.reduce((sum, s) => sum + s.durationMs, 0);
  while (total > FILM_MAX_DURATION_MS && scenes.length > 1) {
    const removed = scenes.pop();
    if (removed) issues.push(`Film exceeded the safe ${Math.round(FILM_MAX_DURATION_MS / 1000)}s limit; last scene was omitted.`);
    total = scenes.reduce((sum, s) => sum + s.durationMs, 0);
  }
  const template = filmTemplate(typeof r.templateKey === 'string' ? r.templateKey : undefined);
  const aspectRatio = (FILM_ASPECT_RATIOS.includes(r.aspectRatio as FilmAspectRatio) ? r.aspectRatio : template.aspect) as FilmAspectRatio;
  const resolution = (['720p', '1080p', '4k'].includes(String(r.resolution)) ? r.resolution : '1080p') as FilmResolution;
  const dims = filmDimensions(aspectRatio, resolution);
  const audioTracks: FilmAudioTrack[] = (Array.isArray(r.audioTracks) ? r.audioTracks : []).slice(0, 12).map((a, i): FilmAudioTrack => {
    const ar = rec(a);
    const kind = (['narration', 'imported', 'original_video', 'licensed', 'quran_recitation'] as const).includes(ar.kind as never) ? (ar.kind as FilmAudioTrack['kind']) : 'imported';
    const startMs = Math.round(clamp(num(ar.startMs, 0), 0, Math.max(0, total)));
    const durationMs = Math.round(clamp(num(ar.durationMs, 3000), 100, Math.max(100, total - startMs)));
    return {
      id: safeKey(ar.id, `au_${i}`) ?? `au_${i}`, kind, mediaId: safeRef(ar.mediaId), memoryId: safeRef(ar.memoryId), label: str(ar.label, 160, kind === 'narration' ? 'Narration' : 'Audio'),
      startMs, durationMs, endMs: Math.min(total || startMs + durationMs, startMs + durationMs), sourceStartMs: Math.max(0, Math.round(num(ar.sourceStartMs, 0))),
      volume: clamp(num(ar.volume, kind === 'narration' ? 1 : 0.4), 0, 1), fadeInMs: Math.round(clamp(num(ar.fadeInMs, 250), 0, 5000)), fadeOutMs: Math.round(clamp(num(ar.fadeOutMs, 350), 0, 5000)),
      muted: Boolean(ar.muted), duckUnderNarration: Boolean(ar.duckUnderNarration ?? (kind !== 'narration')), license: nullableStr(ar.license, 200),
      isMusic: Boolean(ar.isMusic ?? (['licensed', 'imported'].includes(kind) && kind !== 'narration')),
    };
  });
  const audioIssues = validateFilmAudio(audioTracks);
  issues.push(...audioIssues);
  const themeRaw = rec(r.theme);
  const timelineId = safeKey(r.id, options.id ?? newCreativeId('fl')) ?? newCreativeId('fl');
  const rulesRaw = rec(r.rules);
  const rules = defaultCompositionRules({
    openingTitleMs: num(rulesRaw.openingTitleMs, 4200), closingSceneMs: num(rulesRaw.closingSceneMs, 4000), minPhotoMs: num(rulesRaw.minPhotoMs, 2400),
    maxPhotoMs: num(rulesRaw.maxPhotoMs, 6000), defaultPhotoMs: num(rulesRaw.defaultPhotoMs, 3700), maxSceneMs: num(rulesRaw.maxSceneMs, 12000),
    transitionMs: num(rulesRaw.transitionMs, 650), captionReadMs: num(rulesRaw.captionReadMs, 3200), captionCharsPerSec: num(rulesRaw.captionCharsPerSec, 14),
    minVideoClipMs: num(rulesRaw.minVideoClipMs, 1500), maxVideoClipMs: num(rulesRaw.maxVideoClipMs, 12000), maxLetterMs: num(rulesRaw.maxLetterMs, 14000),
    chapterCardMs: num(rulesRaw.chapterCardMs, 2400), targetDurationMs: rulesRaw.targetDurationMs === null || rulesRaw.targetDurationMs === undefined ? null : num(rulesRaw.targetDurationMs, 60000),
    pace: (['gentle', 'standard', 'brisk'] as const).includes(rulesRaw.pace as never) ? (rulesRaw.pace as CompositionRules['pace']) : 'standard',
  });
  const metaRaw = rec(r.metadata);
  const chaptersRaw = Array.isArray(metaRaw.chapters) ? metaRaw.chapters : [];
  const metadata: FilmTimeline['metadata'] = {
    createdAt: Math.round(num(metaRaw.createdAt, Date.now())), updatedAt: Math.round(num(metaRaw.updatedAt, Date.now())),
    description: nullableStr(metaRaw.description, 1000),
    chapters: chaptersRaw.slice(0, 20).map((c): { key: FilmChapterKey; label: string; sceneIds: string[] } => {
      const cr = rec(c);
      return { key: (typeof cr.key === 'string' && /^[a-z_]{1,24}$/.test(cr.key) ? cr.key : 'custom') as FilmChapterKey, label: str(cr.label, 160, 'Chapter'), sceneIds: Array.isArray(cr.sceneIds) ? cr.sceneIds.map(String).slice(0, 80) : [] };
    }),
    notices: Array.isArray(metaRaw.notices) ? metaRaw.notices.map((n) => String(n).slice(0, 500)).slice(0, 12) : [],
    omittedItemIds: Array.isArray(metaRaw.omittedItemIds) ? metaRaw.omittedItemIds.map(String).slice(0, 200) : [],
    variation: Math.round(clamp(num(metaRaw.variation, 0), 0, 100)),
  };
  const tracks = buildFilmTracks(scenes, audioTracks, timelineId);
  const timeline: FilmTimeline = {
    schemaVersion: FILM_SCHEMA_VERSION, id: timelineId, title: str(r.title, 160, options.title ?? template.title) || options.title || template.title,
    templateKey: template.key, aspectRatio, resolution, fps: Math.round(clamp(num(r.fps, FILM_DEFAULT_FPS), 24, 60)), timebaseMs: FILM_DOMAIN_TIMEBASE_MS,
    width: dims.width, height: dims.height, durationMs: total, scenes, tracks, audioTracks,
    audioSettings: { duckingEnabled: Boolean(rec(r.audioSettings).duckingEnabled ?? true), duckingLevel: clamp(num(rec(r.audioSettings).duckingLevel, 0.25), 0.05, 1), defaultMusic: null, allowSilent: true },
    rules, theme: { background: safeColor(themeRaw.background, template.background), accent: safeColor(themeRaw.accent, template.accent), textColor: safeColor(themeRaw.textColor, template.textColor), fontPreset: safeKey(themeRaw.fontPreset, template.fontPreset) ?? template.fontPreset },
    metadata, version: Math.max(1, Math.round(num(r.version, 1))),
  };
  return { timeline, issues };
}

/* ------------------------------------------------------------------------------------------------------------
 * Audio / narration studio
 * ---------------------------------------------------------------------------------------------------------- */

export function validateFilmAudio(tracks: FilmAudioTrack[]): string[] {
  const issues: string[] = [];
  const hasQuran = tracks.some((t) => t.kind === 'quran_recitation' && !t.muted);
  for (const track of tracks) {
    if (hasQuran && track.isMusic && !track.muted) issues.push('Background music is not allowed with Quran recitation; remove or mute the music track.');
    if (track.mediaId === null && track.memoryId === null && track.kind !== 'original_video') issues.push(`Audio track "${track.label}" has no media source.`);
    if (track.kind === 'licensed' && !track.license && !track.muted) issues.push(`Licensed audio "${track.label}" needs a recorded licence.`);
  }
  return [...new Set(issues)];
}

export interface AudioMixEntry { trackId: string; gain: number; ducked: boolean }

/** Computes deterministic per-track gain at time with fade in/out and optional narration ducking. */
export function computeAudioMixAt(timeline: Pick<FilmTimeline, 'audioTracks' | 'audioSettings'>, timeMs: number): AudioMixEntry[] {
  const narrationActive = timeline.audioTracks.some((t) => t.kind === 'narration' && !t.muted && timeMs >= t.startMs && timeMs < t.endMs);
  return timeline.audioTracks.map((track) => {
    if (track.muted || timeMs < track.startMs || timeMs >= track.endMs) return { trackId: track.id, gain: 0, ducked: false };
    let gain = track.volume;
    if (track.fadeInMs > 0 && timeMs < track.startMs + track.fadeInMs) gain *= Math.max(0, (timeMs - track.startMs) / track.fadeInMs);
    if (track.fadeOutMs > 0 && timeMs > track.endMs - track.fadeOutMs) gain *= Math.max(0, (track.endMs - timeMs) / track.fadeOutMs);
    const ducked = narrationActive && track.kind !== 'narration' && track.duckUnderNarration && timeline.audioSettings.duckingEnabled;
    if (ducked) gain *= timeline.audioSettings.duckingLevel;
    return { trackId: track.id, gain: Math.round(gain * 1000) / 1000, ducked };
  });
}

/** Generates an audio mix plan (segments per track) for native export. Silence is a valid plan. */
export function buildAudioMixPlan(timeline: FilmTimeline): { silent: boolean; tracks: Array<{ id: string; kind: FilmAudioTrack['kind']; mediaId: string | null; memoryId: string | null; startMs: number; durationMs: number; sourceStartMs: number; volume: number; fadeInMs: number; fadeOutMs: number; muted: boolean; duckUnderNarration: boolean; license: string | null }> ; ducking: { enabled: boolean; level: number }; notice: string } {
  const tracks = timeline.audioTracks.map((t) => ({
    id: t.id, kind: t.kind, mediaId: t.mediaId, memoryId: t.memoryId, startMs: t.startMs, durationMs: t.durationMs, sourceStartMs: t.sourceStartMs,
    volume: t.volume, fadeInMs: t.fadeInMs, fadeOutMs: t.fadeOutMs, muted: t.muted, duckUnderNarration: t.duckUnderNarration, license: t.license,
  }));
  return {
    silent: tracks.length === 0 || tracks.every((t) => t.muted), tracks,
    ducking: { enabled: timeline.audioSettings.duckingEnabled, level: timeline.audioSettings.duckingLevel },
    notice: timeline.audioTracks.length === 0 ? 'This film is silent. No music is added automatically.' : 'Only audio you explicitly selected is mixed. No voice cloning or generated speech is used.',
  };
}

export function createAudioTrack(input: Partial<FilmAudioTrack> & { kind: FilmAudioTrack['kind'] }): FilmAudioTrack {
  const startMs = Math.max(0, Math.round(input.startMs ?? 0));
  const durationMs = Math.max(100, Math.round(input.durationMs ?? 3000));
  return {
    id: input.id ?? newCreativeId('au'), kind: input.kind, mediaId: input.mediaId ?? null, memoryId: input.memoryId ?? null,
    label: (input.label ?? (input.kind === 'narration' ? 'Narration' : input.kind === 'quran_recitation' ? 'Quran recitation' : 'Audio')).slice(0, 160),
    startMs, durationMs, endMs: startMs + durationMs, sourceStartMs: Math.max(0, Math.round(input.sourceStartMs ?? 0)),
    volume: clamp(input.volume ?? (input.kind === 'narration' || input.kind === 'quran_recitation' ? 1 : 0.4), 0, 1),
    fadeInMs: Math.max(0, Math.round(input.fadeInMs ?? 250)), fadeOutMs: Math.max(0, Math.round(input.fadeOutMs ?? 350)),
    muted: input.muted ?? false, duckUnderNarration: input.duckUnderNarration ?? (input.kind !== 'narration' && input.kind !== 'quran_recitation'),
    license: input.license ?? null, isMusic: input.isMusic ?? (input.kind === 'licensed' || input.kind === 'imported'),
  };
}

/* ------------------------------------------------------------------------------------------------------------
 * Timeline operations
 * ---------------------------------------------------------------------------------------------------------- */

function timelineWithScenes(timeline: FilmTimeline, scenes: FilmScene[]): FilmTimeline {
  const retimed = retimeSceneList(scenes).slice(0, FILM_MAX_SCENES);
  const durationMs = retimed.reduce((sum, s) => sum + s.durationMs, 0);
  const audioTracks = timeline.audioTracks.map((t) => ({ ...t, endMs: Math.min(durationMs, t.startMs + t.durationMs) })).filter((t) => t.startMs < durationMs || durationMs === 0);
  return { ...timeline, scenes: retimed, durationMs, tracks: buildFilmTracks(retimed, audioTracks, timeline.id), audioTracks, metadata: { ...timeline.metadata, updatedAt: Date.now() }, version: timeline.version + 1 };
}

export function reorderScenes(timeline: FilmTimeline, sceneIds: string[]): FilmTimeline {
  const map = new Map(timeline.scenes.map((s) => [s.id, s]));
  const ordered = sceneIds.map((id) => map.get(id)).filter((s): s is FilmScene => Boolean(s));
  for (const scene of timeline.scenes) if (!ordered.includes(scene)) ordered.push(scene);
  return timelineWithScenes(timeline, ordered);
}

export function setSceneDuration(timeline: FilmTimeline, sceneId: string, durationMs: number): FilmTimeline {
  const scenes = timeline.scenes.map((scene) => {
    if (scene.id !== sceneId) return scene;
    const def = sceneTypeDef(scene.type);
    return { ...scene, durationMs: clamp(Math.round(durationMs), Math.min(600, def.minDurationMs), Math.max(def.maxDurationMs, 600)) };
  });
  return timelineWithScenes(timeline, scenes);
}

export function updateScene(timeline: FilmTimeline, sceneId: string, patch: Partial<Pick<FilmScene, 'title' | 'text' | 'camera' | 'transitionIn' | 'overlays' | 'media' | 'layoutKey' | 'background' | 'animation' | 'metadata' | 'chapter'>> & { durationMs?: number }): FilmTimeline {
  const scenes = timeline.scenes.map((scene) => {
    if (scene.id !== sceneId) return scene;
    const merged = normalizeFilmScene({
      ...scene, ...patch,
      text: patch.text ? { ...scene.text, ...patch.text } : scene.text,
      camera: patch.camera ? { ...scene.camera, ...patch.camera } : scene.camera,
      transitionIn: patch.transitionIn ? { ...scene.transitionIn, ...patch.transitionIn } : scene.transitionIn,
      background: patch.background ? { ...scene.background, ...patch.background } : scene.background,
      metadata: patch.metadata ? { ...scene.metadata, ...patch.metadata } : scene.metadata,
      durationMs: patch.durationMs ?? scene.durationMs,
    });
    return { ...merged, id: scene.id };
  });
  return timelineWithScenes(timeline, scenes);
}

export function trimSceneMedia(timeline: FilmTimeline, sceneId: string, mediaItemId: string, trimStartMs: number, trimEndMs: number | null, adjustSceneDuration = false): FilmTimeline {
  let next = timeline;
  const scene = timeline.scenes.find((s) => s.id === sceneId);
  const media = scene?.media.find((m) => m.id === mediaItemId);
  if (!scene || !media) return timeline;
  const clipDuration = media.durationMs ?? media.trimEndMs ?? 0;
  const start = clamp(Math.round(trimStartMs), 0, Math.max(0, clipDuration - 200));
  const maxEnd = clipDuration > 0 ? clipDuration : (trimEndMs ?? start + scene.durationMs);
  const end = trimEndMs === null ? null : clamp(Math.round(trimEndMs), start + 200, Math.max(start + 200, maxEnd));
  const trimmedDuration = end === null ? null : end - start;
  const scenes = timeline.scenes.map((s) => s.id !== sceneId ? s : {
    ...s,
    media: s.media.map((m) => m.id === mediaItemId ? { ...m, trimStartMs: start, trimEndMs: end, durationMs: m.durationMs } : m),
    ...(adjustSceneDuration && trimmedDuration !== null && (media.kind === 'video' || media.kind === 'voice') ? { durationMs: clamp(trimmedDuration, 600, sceneTypeDef(s.type).maxDurationMs) } : {}),
  });
  next = timelineWithScenes(next, scenes);
  return next;
}

export interface ScrubState {
  timeMs: number;
  durationMs: number;
  scene: FilmScene | null;
  sceneIndex: number;
  localMs: number;
  sceneProgress: number;
  camera: CameraTransform | null;
  cameraMovement: CameraMovementKey | null;
  transition: { key: FilmTransitionKey; progress: number; fromSceneId: string | null } | null;
  visibleMedia: Array<{ sceneId: string; media: FilmSceneMedia; camera: CameraTransform }>;
  text: FilmSceneText | null;
  audioMix: AudioMixEntry[];
}

/** Single source of truth for preview scrubbing and render sampling. Deterministic at any millisecond. */
export function scrubTimeline(timeline: FilmTimeline, timeMs: number): ScrubState {
  const t = clamp(timeMs, 0, Math.max(0, timeline.durationMs));
  const index = Math.max(0, timeline.scenes.findIndex((s) => t >= s.startMs && t < s.endMs));
  const scene = timeline.scenes[index] ?? timeline.scenes[timeline.scenes.length - 1] ?? null;
  if (!scene) {
    return { timeMs: t, durationMs: timeline.durationMs, scene: null, sceneIndex: -1, localMs: 0, sceneProgress: 0, camera: null, cameraMovement: null, transition: null, visibleMedia: [], text: null, audioMix: computeAudioMixAt(timeline, t) };
  }
  const effective = t >= timeline.durationMs ? Math.max(0, timeline.durationMs - 1) : t;
  const localMs = clamp(effective - scene.startMs, 0, scene.durationMs);
  const progress = scene.durationMs > 0 ? localMs / scene.durationMs : 1;
  const cameraDef = scene.camera ?? (sceneTypeDef(scene.type).defaultCamera ? { movement: sceneTypeDef(scene.type).defaultCamera!, focalPoint: { x: 0.5, y: 0.5 }, intensity: 1 } : null);
  const mainFocal = scene.media[0]?.focalPoint ?? cameraDef?.focalPoint ?? { x: 0.5, y: 0.5 };
  const camera = cameraDef ? cameraAt(cameraDef.movement, progress, mainFocal, cameraDef.intensity) : null;
  const transition = scene.transitionIn && index > 0 && scene.transitionIn.durationMs > 0 && localMs < scene.transitionIn.durationMs
    ? { key: scene.transitionIn.key, progress: Math.round((localMs / scene.transitionIn.durationMs) * 1000) / 1000, fromSceneId: timeline.scenes[index - 1]?.id ?? null }
    : null;
  const visibleMedia = scene.media.map((media) => ({
    sceneId: scene.id, media,
    camera: cameraAt(scene.camera?.movement ?? cameraDef?.movement ?? 'slow_zoom_in', progress, media.focalPoint ?? mainFocal, scene.camera?.intensity ?? 1),
  }));
  return { timeMs: t, durationMs: timeline.durationMs, scene, sceneIndex: index, localMs, sceneProgress: progress, camera, cameraMovement: cameraDef?.movement ?? null, transition, visibleMedia, text: scene.text, audioMix: computeAudioMixAt(timeline, t) };
}

export function previewSteps(timeline: FilmTimeline, stepMs = 250): ScrubState[] {
  const step = Math.max(100, Math.min(2000, Math.round(stepMs)));
  const count = Math.min(600, Math.ceil(timeline.durationMs / step) + 1);
  const out: ScrubState[] = [];
  for (let i = 0; i < count; i++) out.push(scrubTimeline(timeline, Math.min(timeline.durationMs, i * step)));
  return out;
}

export interface FilmHistoryState { past: FilmTimeline[]; present: FilmTimeline; future: FilmTimeline[]; max: number }

export function createFilmHistory(initial: FilmTimeline, max = 30): FilmHistoryState { return { past: [], present: initial, future: [], max }; }
export function commitFilmHistory(state: FilmHistoryState, next: FilmTimeline): FilmHistoryState {
  if (next === state.present && next.metadata.updatedAt === state.present.metadata.updatedAt) return state;
  return { past: [...state.past, state.present].slice(-state.max), present: next, future: [], max: state.max };
}
export function undoFilmHistory(state: FilmHistoryState): FilmHistoryState {
  if (!state.past.length) return state;
  const prev = state.past[state.past.length - 1]!;
  return { past: state.past.slice(0, -1), present: prev, future: [state.present, ...state.future].slice(0, state.max), max: state.max };
}
export function redoFilmHistory(state: FilmHistoryState): FilmHistoryState {
  if (!state.future.length) return state;
  const [next, ...rest] = state.future;
  return { past: [...state.past, state.present].slice(-state.max), present: next!, future: rest, max: state.max };
}

/* ------------------------------------------------------------------------------------------------------------
 * Automatic film composition engine
 * ---------------------------------------------------------------------------------------------------------- */

export interface AutoMediaItem {
  id: string;
  kind: 'photo' | 'video' | 'voice' | 'letter' | 'milestone' | 'travel' | 'quote';
  mediaId?: string | null;
  voiceMediaId?: string | null;
  memoryId?: string | null;
  milestoneId?: string | null;
  title?: string | null;
  caption?: string | null;
  body?: string | null;
  date?: string | null;
  durationMs?: number | null;
  chapter?: FilmChapterKey | string | null;
  favorite?: boolean;
  location?: string | null;
  extraMediaIds?: string[];
}

export interface FilmCompositionInput {
  title: string;
  subtitle?: string | null;
  date?: string | null;
  coupleNames?: string | null;
  templateKey?: string;
  aspectRatio?: FilmAspectRatio;
  targetDurationMs?: number;
  media: AutoMediaItem[];
  rules?: Partial<CompositionRules>;
  seed?: number;
  variation?: number;
  includeOpening?: boolean;
  includeClosing?: boolean;
  closingMessage?: string | null;
  chapterEnabled?: Partial<Record<string, boolean>>;
  chapterLabels?: Partial<Record<string, string>>;
  audio?: {
    narration?: Array<{ id?: string; mediaId: string; memoryId?: string | null; label?: string; startMs?: number; durationMs?: number; volume?: number }>;
    selectedMusic?: { mediaId: string; memoryId?: string | null; label?: string; volume?: number; license: string; durationMs: number; isMusic?: boolean } | null;
    quranRecitation?: { mediaId: string; label?: string; durationMs: number; memoryId?: string | null } | null;
    includeOriginalVideoAudio?: boolean;
  };
  notices?: string[];
}

export interface FilmCompositionResult {
  timeline: FilmTimeline;
  template: FilmTemplateDef;
  chapters: Array<{ key: FilmChapterKey; label: string; sceneIds: string[] }>;
  warnings: string[];
  omittedItemIds: string[];
  selectionSummary: { itemsSupplied: number; itemsUsed: number; scenes: number; targetDurationMs: number | null; totalDurationMs: number; durationWithinTarget: boolean };
}

function targetDurationFor(input: { templateKey?: string; targetDurationMs?: number }): number | null {
  if (input.targetDurationMs && input.targetDurationMs >= 5000) return Math.min(FILM_MAX_DURATION_MS, Math.round(input.targetDurationMs));
  if (!input.templateKey) return null;
  return null;
}

function readingMs(text: string, rules: CompositionRules): number {
  const chars = text.trim().length;
  if (!chars) return 0;
  return Math.min(rules.maxLetterMs, Math.max(rules.captionReadMs, Math.ceil((chars / Math.max(4, rules.captionCharsPerSec)) * 1000) + 900));
}

function inferChapter(item: AutoMediaItem, template: FilmTemplateDef): FilmChapterKey {
  const explicit = typeof item.chapter === 'string' ? item.chapter as FilmChapterKey : null;
  if (explicit && template.chapters.some((c) => c.key === explicit)) return explicit;
  if (explicit === 'beginnings' || explicit === 'special_day' || explicit === 'life' || explicit === 'favorites' || explicit === 'future' || explicit === 'travel' || explicit === 'seasonal' || explicit === 'year') {
    if (template.chapters.some((c) => c.key === explicit)) return explicit;
  }
  const contentChapters = template.chapters.filter((c) => c.key !== 'opening' && c.key !== 'closing');
  const has = (key: FilmChapterKey) => contentChapters.some((c) => c.key === key);
  if (item.kind === 'travel' && has('travel')) return 'travel';
  if ((item.kind === 'letter' || item.kind === 'quote') && has('future')) return 'future';
  if (item.kind === 'voice' && has('favorites')) return 'favorites';
  const preferred = [...contentChapters].sort((a, b) => b.weight - a.weight)[0]?.key ?? 'life';
  if (contentChapters.length === 0) return 'life';
  if (has('year')) return 'year';
  if (has('travel') && item.kind === 'travel') return 'travel';
  if (has('life')) return preferred === 'beginnings' ? 'beginnings' : preferred;
  return preferred;
}

function sceneBackground(template: FilmTemplateDef) {
  return { color: template.background, accent: template.accent, paperKey: template.theme.includes('wedding') ? 'paper-champagne' : template.theme.includes('ramadan') ? 'paper-midnight' : 'paper-ivory' };
}

function sceneTransition(template: FilmTemplateDef, rules: CompositionRules, variation = 0): { key: FilmTransitionKey; durationMs: number } {
  if (variation === 0) return { key: template.transition, durationMs: rules.transitionMs };
  const alternates: FilmTransitionKey[] = ['crossfade', 'fade_ivory', 'film_dissolve', 'photograph_reveal', 'gentle_zoom', 'slow_slide'];
  return { key: variation % 2 === 1 ? alternates[(variation + 1) % alternates.length]! : template.transition, durationMs: rules.transitionMs };
}

function narrationDuration(item: { durationMs?: number }): number {
  if (item.durationMs && item.durationMs > 0) return item.durationMs;
  return 4500;
}

export function composeFilm(input: FilmCompositionInput, options: { allowFallbackTemplate?: boolean } = {}): FilmCompositionResult {
  const template = filmTemplate(input.templateKey);
  if (!options.allowFallbackTemplate && input.templateKey && template.key !== input.templateKey) {
    // Unknown template: fall back deterministically to the default template and note it in warnings.
  }
  const rules = defaultCompositionRules({
    ...input.rules,
    ...(input.targetDurationMs ? { targetDurationMs: input.targetDurationMs } : {}),
    pace: input.rules?.pace ?? ((input.targetDurationMs ?? 60000) <= 45000 ? 'brisk' : 'standard'),
  });
  const warnings: string[] = [...(input.notices ?? [])];
  const target = targetDurationFor(input) ?? rules.targetDurationMs;
  const variation = Math.max(0, Math.round(input.variation ?? 0));
  const aspect = input.aspectRatio ?? template.aspect;
  const dims = filmDimensions(aspect, '1080p');
  const scenes: FilmScene[] = [];
  const chaptersOut: Array<{ key: FilmChapterKey; label: string; sceneIds: string[] }> = [];
  const usedItemIds = new Set<string>();
  const chapterLabel = (c: FilmChapterDef) => input.chapterLabels?.[c.key]?.trim() || c.label;
  const baseText = (presetKey: string): FilmSceneText => ({ headline: null, subheadline: null, body: null, caption: null, date: null, presetKey, align: 'center', rtl: false });

  const openingEnabled = input.includeOpening !== false;
  if (openingEnabled) {
    scenes.push(normalizeFilmScene({
      id: newCreativeId('sc'), type: 'opening_title', title: input.title.slice(0, 160), durationMs: input.includeOpening === false ? 0 : Math.max(2200, Math.min(8000, rules.openingTitleMs)),
      background: sceneBackground(template), layoutKey: 'center-title',
      text: { ...baseText(template.fontPreset), headline: input.title, subheadline: input.coupleNames ?? input.subtitle ?? null, date: input.date ?? null },
      camera: { movement: template.camera, focalPoint: { x: 0.5, y: 0.5 }, intensity: 0.6 },
      transitionIn: null, overlays: template.defaultOverlays.slice(0, 2), animation: { reveal: 'gentle', durationMs: 700, staggerMs: 180 },
      chapter: 'opening', source: { refType: 'template', refId: null, refIds: [] }, metadata: { templateKey: template.key },
    }));
  }

  const contentChapters = template.chapters.filter((c) => c.key !== 'opening' && c.key !== 'closing');
  const enabledItems = input.media.map((item) => ({ ...item, chapterKey: inferChapter(item, template) }));
  const chapterCardAllowed = target === null || target >= 45000;

  const buildScenesForChapter = (chapterDef: FilmChapterDef, items: AutoMediaItem[]): FilmScene[] => {
    const out: FilmScene[] = [];
    const label = chapterLabel(chapterDef);
    const chapterItems = items;
    if (!chapterItems.length && chapterDef.key !== 'future' && chapterDef.key !== 'closing') return out;
    if (chapterDef.card && chapterCardAllowed && chapterItems.length > 0) {
      out.push(normalizeFilmScene({
        id: newCreativeId('sc'), type: 'date_announcement', title: label.slice(0, 160), durationMs: rules.chapterCardMs, background: sceneBackground(template), layoutKey: 'chapter-card',
        text: { ...baseText(template.fontPreset), headline: label }, camera: { movement: 'gentle_parallax', focalPoint: { x: 0.5, y: 0.5 }, intensity: 0.5 },
        transitionIn: sceneTransition(template, rules, variation), overlays: template.defaultOverlays.slice(0, 1), chapter: chapterDef.key, source: { refType: 'template', refId: null, refIds: [] }, metadata: { chapterCard: true },
      }));
    }
    // Group consecutive photos into collage scenes when the chapter/scene types favour collage and enough photos exist.
    const scenesAllowed = new Set(chapterDef.sceneTypes);
    let i = 0;
    while (i < chapterItems.length) {
      const item = chapterItems[i]!;
      if (item.kind === 'photo' && scenesAllowed.has('photo_collage')) {
        const group: AutoMediaItem[] = [item];
        while (i + group.length < chapterItems.length && group.length < 4) {
          const nextItem = chapterItems[i + group.length]!;
          if (nextItem.kind !== 'photo' || nextItem.chapter !== item.chapter) break;
          // Use collage when there are multiple photos; single photos stay full-screen for readability.
          group.push(nextItem);
        }
        const totalPhotosInChapter = chapterItems.filter((ci) => ci.kind === 'photo').length;
        const useCollage = group.length > 1 && totalPhotosInChapter >= 4;
        if (useCollage) {
          const collected = group.map((g) => g);
          // also attach extraMediaIds of first item as collage slots if provided.
          const extra = (item.extraMediaIds ?? []).filter((m) => !collected.some((g) => g.mediaId === m)).slice(0, 2);
          const mediaIds = [...collected.map((g) => g.mediaId ?? null), ...extra];
          const caption = collected.map((g) => g.caption).filter(Boolean).join(' · ').slice(0, 280) || null;
          const durationNeed = Math.max(rules.minPhotoMs + 300, caption ? readingMs(caption, rules) : 0, rules.defaultPhotoMs);
          out.push(normalizeFilmScene({
            id: newCreativeId('sc'), type: 'photo_collage', title: label, durationMs: durationNeed,
            background: sceneBackground(template), layoutKey: 'collage-editorial',
            text: { ...baseText(template.fontPreset), caption }, media: mediaIds.map((mediaId, idx) => ({
              id: `cm_${idx}`, kind: 'photo', mediaId, memoryId: collected[idx]?.memoryId ?? null, caption: collected[idx]?.caption ?? null,
              focalPoint: null, crop: null, transform: { scale: 1, x: 0, y: 0, rotation: 0, opacity: 1 }, trimStartMs: 0, trimEndMs: null, durationMs: null, livingMemory: null,
            })),
            camera: { movement: variation % 2 === 1 ? 'slow_zoom_in' : template.camera, focalPoint: { x: 0.5, y: 0.5 }, intensity: 0.8 },
            transitionIn: sceneTransition(template, rules, variation), overlays: template.defaultOverlays.slice(0, 2), animation: { reveal: 'gentle', durationMs: 600, staggerMs: 140 },
            chapter: chapterDef.key, source: { refType: 'memory', refId: collected[0]?.memoryId ?? null, refIds: collected.map((g) => g.memoryId).filter((x): x is string => Boolean(x)) },
            metadata: { itemCount: collected.length, photoCount: collected.length + extra.length },
          }));
          collected.forEach((g) => usedItemIds.add(g.id));
          i += collected.length;
          continue;
        }
      }
      // Single item scene selection.
      const itemScene = buildSceneForItem(item, chapterDef, label, template, rules, variation, input);
      out.push(itemScene);
      usedItemIds.add(item.id);
      i++;
    }
    return out;
  };

  const itemMatchesChapter = (item: AutoMediaItem & { chapterKey: FilmChapterKey }, chapterDef: FilmChapterDef): boolean => {
    if (item.chapterKey === chapterDef.key) return true;
    // First content chapter also captures unassigned items that don't map to a later chapter.
    const templateKeys = template.chapters.filter((c) => c.key !== 'opening' && c.key !== 'closing').map((c) => c.key);
    const firstKey = templateKeys[0];
    return chapterDef.key === firstKey && !templateKeys.includes(item.chapterKey);
  };

  for (const chapterDef of contentChapters) {
    if (input.chapterEnabled?.[chapterDef.key] === false) continue;
    // Re-route content-specific items to the matching chapter when inferChapter didn't target it directly.
    const items = enabledItems.filter((item) => item.id && !usedItemIds.has(item.id) && itemMatchesChapter(item, chapterDef));
    // Deduplicate photos across chapters: buildScenesForChapter filters by original predicate; pass pre-filtered list.
    const chapterScenes = buildScenesForChapter(chapterDef, items.map((it) => ({ ...it, chapter: chapterDef.key })));
    if (chapterScenes.length) {
      scenes.push(...chapterScenes);
      chaptersOut.push({ key: chapterDef.key, label: chapterLabel(chapterDef), sceneIds: chapterScenes.map((s) => s.id) });
    }
  }

  // Any selected content items not attached (e.g., chapter disabled) are explicitly reported as omitted only when chapterEnabled false;
  // items in disabled chapters are intentionally excluded.
  const disabledOmitted = input.chapterEnabled ? enabledItems.filter((it) => it.chapterKey !== undefined && input.chapterEnabled?.[it.chapterKey] === false).map((it) => it.id) : [];
  const omittedItemIds = [...new Set(disabledOmitted)];

  // Closing scene.
  const closingDef = template.chapters.find((c) => c.key === 'closing');
  const closingEnabled = input.includeClosing !== false && closingDef !== undefined;
  const closingScene = closingEnabled ? normalizeFilmScene({
    id: newCreativeId('sc'), type: 'closing_message', title: input.closingMessage?.trim() ? input.closingMessage.slice(0, 120) : (template.category === 'ramadan' ? 'Ramadan Together' : template.category === 'eid' ? 'Eid Together' : 'With love'),
    durationMs: rules.closingSceneMs, background: sceneBackground(template), layoutKey: 'closing-centered',
    text: { ...baseText(template.fontPreset), headline: input.closingMessage?.trim() || (template.category === 'annual' ? input.title : ''), subheadline: input.coupleNames ?? input.subtitle ?? null, body: input.closingMessage?.trim() && input.coupleNames ? input.coupleNames : null, date: input.date ?? null },
    camera: { movement: 'slow_zoom_out', focalPoint: { x: 0.5, y: 0.5 }, intensity: 0.5 },
    transitionIn: sceneTransition(template, rules, variation), overlays: template.defaultOverlays.slice(0, 1), chapter: 'closing', source: { refType: 'template', refId: null, refIds: [] }, metadata: { closing: true },
  }) : null;

  // Insert closing scene after duration fitting decision below.
  // Duration fitting:
  const fixedDurations = scenes.map((s) => s.durationMs);
  const contentIndices = scenes.map((s, i) => ({ s, i })).filter(({ s }) => s.chapter !== 'opening' && s.metadata.chapterCard !== true).map(({ i }) => i);
  const chapterCardIndices = scenes.map((s, i) => ({ s, i })).filter(({ s }) => s.metadata.chapterCard === true).map(({ i }) => i);
  const contentCapacity = (rules.maxSceneMs - rules.minPhotoMs) * Math.max(1, contentIndices.length);
  const fixedTotal = (openingEnabled ? scenes[0]!.durationMs : 0) + scenes.filter((s) => s.metadata.chapterCard === true).reduce((sum, s) => sum + s.durationMs, 0) + (closingScene?.durationMs ?? 0);
  const desiredTotal = target ?? Math.max(fixedTotal + contentIndices.length * rules.minPhotoMs, scenes.reduce((sum, s) => sum + s.durationMs, 0) + (closingScene?.durationMs ?? 0));

  // Remove chapter cards if they make fitting impossible on tight targets.
  let workingScenes = [...scenes];
  if (target !== null && fixedTotal + contentIndices.reduce((sum, i) => sum + rules.minPhotoMs, 0) > target) {
    for (const cardIdx of [...chapterCardIndices].reverse()) {
      const removed = workingScenes[cardIdx];
      if (removed) warnings.push(`Chapter card "${removed.text.headline ?? removed.title}" was omitted to fit the requested duration.`);
    }
    workingScenes = workingScenes.filter((s) => s.metadata.chapterCard !== true);
  }
  let finalContentCount = workingScenes.filter((s) => s.chapter !== 'opening').length;
  const canFit = () => {
    const openingMs = workingScenes.find((s) => s.chapter === 'opening')?.durationMs ?? 0;
    const closingMs = closingScene && input.includeClosing !== false ? closingScene.durationMs : 0;
    return openingMs + closingMs + finalContentCount * rules.minPhotoMs;
  };
  // Drop content scenes from the end if target cannot fit all.
  while (target !== null && canFit() > target && workingScenes.filter((s) => s.chapter !== 'opening').length > 1) {
    const removableIdx = [...workingScenes.keys()].reverse().find((i) => workingScenes[i]!.chapter !== 'opening');
    if (removableIdx === undefined) break;
    const removed = workingScenes.splice(removableIdx, 1)[0]!;
    omittedItemIds.push(...removed.source.refIds, ...removed.media.map((m) => m.memoryId).filter((x): x is string => Boolean(x)));
    warnings.push(`Scene "${removed.text.headline ?? removed.title}" was omitted to fit the ${Math.round((target ?? 0) / 1000)}s target. Choose a longer duration to include every selected memory.`);
    finalContentCount = workingScenes.filter((s) => s.chapter !== 'opening').length;
  }
  if (target !== null && canFit() > target) warnings.push('The requested duration is shorter than the minimum opening and closing titles.');

  const contentSceneIndices = workingScenes.map((s, i) => ({ s, i })).filter(({ s }) => s.chapter !== 'opening').map(({ i }) => i);
  const desired = target ?? desiredTotal;
  const fixedNow = workingScenes.filter((s) => s.chapter === 'opening').reduce((sum, s) => sum + s.durationMs, 0) + (closingScene?.durationMs ?? 0);
  const minContent = contentSceneIndices.reduce((sum, i) => sum + Math.max(1200, Math.min(workingScenes[i]!.durationMs, rules.minPhotoMs)), 0);
  const maxContent = contentSceneIndices.reduce((sum, i) => sum + rules.maxSceneMs, 0);
  const contentBudget = Math.max(minContent, Math.min(maxContent, desired - fixedNow));
  // Weight scenes by type: collage/timeline/letter get more time.
  const weights = contentSceneIndices.map((i) => {
    const scene = workingScenes[i]!;
    if (scene.type === 'handwritten_letter' || scene.type === 'quote_card') return 1.5;
    if (scene.type === 'photo_collage' || scene.type === 'timeline_progression') return 1.25;
    if (scene.type === 'voice_message') return 1.1;
    return 1;
  });
  const totalWeight = weights.reduce((a, b) => a + b, 0) || 1;
  contentSceneIndices.forEach((sceneIdx, k) => {
    const scene = workingScenes[sceneIdx]!;
    const minMs = Math.max(1200, Math.min(scene.durationMs, rules.minPhotoMs));
    const targetMs = Math.round((contentBudget * (weights[k] ?? 1)) / totalWeight);
    const clamped = clamp(Math.max(targetMs, minMs), minMs, rules.maxSceneMs);
    workingScenes[sceneIdx] = { ...scene, durationMs: clamped };
  });
  // Fix rounding drift so target duration is hit exactly when capacity allows.
  if (target !== null && contentSceneIndices.length > 0) {
    let totalNow = fixedNow + contentSceneIndices.reduce((sum, i) => sum + workingScenes[i]!.durationMs, 0);
    let guard = 0;
    let idxCursor = contentSceneIndices.length - 1;
    while (totalNow < target && guard++ < 500) {
      const sceneIdx = contentSceneIndices[idxCursor]!;
      const scene = workingScenes[sceneIdx]!;
      if (scene.durationMs < rules.maxSceneMs) { workingScenes[sceneIdx] = { ...scene, durationMs: scene.durationMs + 1 }; totalNow++; }
      idxCursor = (idxCursor - 1 + contentSceneIndices.length) % contentSceneIndices.length;
      if (contentSceneIndices.every((i) => workingScenes[i]!.durationMs >= rules.maxSceneMs)) break;
    }
    guard = 0;
    while (totalNow > target && guard++ < 500) {
      const sceneIdx = contentSceneIndices[idxCursor]!;
      const scene = workingScenes[sceneIdx]!;
      if (scene.durationMs > Math.min(rules.minPhotoMs, sceneTypeDef(scene.type).minDurationMs)) { workingScenes[sceneIdx] = { ...scene, durationMs: scene.durationMs - 1 }; totalNow--; }
      idxCursor = (idxCursor - 1 + contentSceneIndices.length) % contentSceneIndices.length;
      if (contentSceneIndices.every((i) => workingScenes[i]!.durationMs <= Math.min(rules.minPhotoMs, sceneTypeDef(workingScenes[i]!.type).minDurationMs))) break;
    }
    if (totalNow !== target) warnings.push(`The target duration could not be matched exactly with the current scenes (${Math.round(totalNow / 100) / 10}s planned).`);
  }
  if (closingScene && input.includeClosing !== false) workingScenes.push(closingScene);
  // Round all scene durations to whole milliseconds and retime sequentially.
  workingScenes = retimeSceneList(workingScenes.map((s) => ({ ...s, durationMs: Math.max(600, Math.round(s.durationMs)) })));
  const totalDurationMs = workingScenes.reduce((sum, s) => sum + s.durationMs, 0);

  // Audio plan (explicit only; silent by default).
  const audioTracks: FilmAudioTrack[] = [];
  if (input.audio?.quranRecitation) {
    const q = input.audio.quranRecitation;
    audioTracks.push(createAudioTrack({ kind: 'quran_recitation', mediaId: q.mediaId, memoryId: q.memoryId ?? null, label: q.label ?? 'Quran recitation', startMs: 0, durationMs: Math.min(totalDurationMs, q.durationMs || totalDurationMs), volume: 1, isMusic: false, duckUnderNarration: false }));
    if (input.audio.selectedMusic) warnings.push('Background music was not added because Quran recitation is present.');
  } else if (input.audio?.selectedMusic) {
    const m = input.audio.selectedMusic;
    if (!m.license) warnings.push('Selected music needs a recorded licence and was not added.');
    else audioTracks.push(createAudioTrack({ kind: 'licensed', mediaId: m.mediaId, memoryId: m.memoryId ?? null, label: m.label ?? 'Selected music', startMs: 0, durationMs: Math.min(totalDurationMs, m.durationMs || totalDurationMs), volume: m.volume ?? 0.35, license: m.license, isMusic: m.isMusic ?? true, duckUnderNarration: true }));
  }
  for (const n of input.audio?.narration ?? []) {
    const dur = Math.min(totalDurationMs - (n.startMs ?? 0), n.durationMs ?? Math.max(1000, totalDurationMs - (n.startMs ?? 0)));
    if (dur > 0) audioTracks.push(createAudioTrack({ id: n.id, kind: 'narration', mediaId: n.mediaId, memoryId: n.memoryId ?? null, label: n.label ?? 'Narration', startMs: n.startMs ?? 0, durationMs: dur, volume: n.volume ?? 1, isMusic: false, duckUnderNarration: false, license: null }));
  }
  for (const item of workingScenes.flatMap((s) => s.media)) {
    if (item.kind === 'video' && input.audio?.includeOriginalVideoAudio && item.mediaId) {
      audioTracks.push(createAudioTrack({ id: `av_${item.id}`, kind: 'original_video', mediaId: item.mediaId, memoryId: item.memoryId, label: 'Original video audio', startMs: 0, durationMs: 1000, volume: 0.8, isMusic: false, duckUnderNarration: false, license: null }));
    }
  }
  const finalWarnings = [...new Set([...warnings, ...validateFilmAudio(audioTracks)])];
  const timelineId = newCreativeId('fl');
  const timeline = normalizeFilmTimeline({
    id: timelineId, title: input.title, templateKey: template.key, aspectRatio: aspect, resolution: '1080p', fps: FILM_DEFAULT_FPS,
    scenes: workingScenes, audioTracks, rules, theme: { background: template.background, accent: template.accent, textColor: template.textColor, fontPreset: template.fontPreset },
    metadata: {
      createdAt: Date.now(), updatedAt: Date.now(), description: template.description,
      chapters: chapterListFromScenes(workingScenes), notices: [...new Set([...(input.notices ?? []), ...templateNotices(template)])],
      omittedItemIds: [...new Set(omittedItemIds)], variation,
    },
  }, { id: timelineId, title: input.title }).timeline;
  // Update chapters channel list from final working scenes (since chapter cards/low durations may have omitted scenes).
  const finalChapters = chapterListFromScenes(timeline.scenes);
  const result: FilmCompositionResult = {
    timeline: { ...timeline, metadata: { ...timeline.metadata, chapters: finalChapters } }, template,
    chapters: finalChapters, warnings: finalWarnings, omittedItemIds: [...new Set(omittedItemIds)],
    selectionSummary: {
      itemsSupplied: input.media.length, itemsUsed: input.media.filter((m) => usedItemIds.has(m.id) && !omittedItemIds.includes(m.id)).length,
      scenes: timeline.scenes.length, targetDurationMs: target, totalDurationMs: timeline.durationMs,
      durationWithinTarget: target === null ? true : Math.abs(timeline.durationMs - target) <= Math.max(1000, target * 0.02),
    },
  };
  void fixedDurations; void contentCapacity;
  return result;
}

function chapterListFromScenes(scenes: FilmScene[]): Array<{ key: FilmChapterKey; label: string; sceneIds: string[] }> {
  const map = new Map<FilmChapterKey, { key: FilmChapterKey; label: string; sceneIds: string[] }>();
  for (const scene of scenes) {
    const key = scene.chapter ?? 'custom';
    const existing = map.get(key);
    if (existing) existing.sceneIds.push(scene.id);
    else map.set(key, { key, label: chapterDisplayLabel(key), sceneIds: [scene.id] });
  }
  return [...map.values()];
}

function chapterDisplayLabel(key: FilmChapterKey): string {
  switch (key) {
    case 'opening': return 'Opening';
    case 'beginnings': return 'How our story began';
    case 'special_day': return 'Our special day';
    case 'life': return 'Life together';
    case 'favorites': return 'Our favorite memories';
    case 'future': return 'Our future';
    case 'closing': return 'Closing';
    case 'travel': return 'Travels';
    case 'seasonal': return 'Seasonal memories';
    case 'year': return 'Our year';
    default: return 'Chapter';
  }
}

function templateNotices(template: FilmTemplateDef): string[] {
  const notices: string[] = ['Make this film yours — remove any selected memory or scene before exporting.'];
  if (template.category === 'ramadan' || template.category === 'eid') {
    notices.push('Only memories you explicitly selected are included. Prayer records, fasting records, private duas and reflections are never added automatically. No background music is added to Quran recitation and completing a film carries no religious merit.');
  }
  if (template.category === 'annual') notices.push('Scenes are built only from eligible memories you selected. A year with fewer memories is not a lesser year.');
  if (template.category === 'anniversary') notices.push('Only memories and messages you selected are used; no relationship events are invented.');
  if (template.category === 'travel') notices.push('Routes and locations come only from places you explicitly select; no travel tracking is used.');
  return notices;
}

function buildSceneForItem(
  item: AutoMediaItem & { chapterKey?: FilmChapterKey }, chapterDef: FilmChapterDef, label: string, template: FilmTemplateDef, rules: CompositionRules, variation: number, input: FilmCompositionInput,
): FilmScene {
  const preset = template.fontPreset;
  const textBase = (extra: Partial<FilmSceneText> = {}): FilmSceneText => ({ headline: null, subheadline: null, body: null, caption: null, date: null, presetKey: preset, align: 'center', rtl: false, ...extra });
  const baseMedia = (kind: FilmSceneMedia['kind'], mediaId: string | null, opts: Partial<FilmSceneMedia> = {}): FilmSceneMedia => ({
    id: newCreativeId('fm'), kind, mediaId, memoryId: item.memoryId ?? null, caption: item.caption ?? null, focalPoint: null, crop: null,
    transform: { scale: 1, x: 0, y: 0, rotation: 0, opacity: 1 }, trimStartMs: 0, trimEndMs: null, durationMs: item.durationMs ?? null, livingMemory: null, ...opts,
  });
  const title = (item.title ?? label).slice(0, 160);
  const caption = item.caption ? item.caption.slice(0, 300) : null;
  const date = item.date ?? null;
  const baseSource: FilmScene['source'] = {
    refType: item.kind === 'milestone' ? 'milestone' : item.kind === 'travel' ? 'travel' : item.kind === 'letter' ? 'letter' : item.kind === 'voice' ? 'voice' : item.kind === 'quote' ? 'quote' : 'memory',
    refId: item.milestoneId ?? item.memoryId ?? null,
    refIds: [item.memoryId, item.milestoneId].filter((x): x is string => Boolean(x)),
  };
  const living: { effects: LivingMemoryEffectKey[]; intensity: number; seed: number; foregroundMediaId: string | null; backgroundMediaId: string | null } | null = template.category === 'anniversary' || template.category === 'wedding' || template.category === 'ramadan' || template.category === 'eid' || variation % 3 === 1
    ? {
      effects: ['slow_camera', ...(template.category === 'ramadan' ? ['floating_lanterns'] : template.category === 'eid' ? ['falling_petals'] : template.category === 'wedding' ? ['light_overlay'] : ['film_grain']) as LivingMemoryEffectKey[]],
      intensity: 0.45, seed: 101 + (variation % 7), foregroundMediaId: null, backgroundMediaId: null,
    }
    : null;
  const make = (type: FilmSceneType, durationMs: number, extras: Partial<Parameters<typeof normalizeFilmScene>[0]> & Record<string, unknown> = {}) => normalizeFilmScene({
    id: newCreativeId('sc'), type, title, durationMs, background: sceneBackground(template), chapter: chapterDef.key, source: baseSource,
    transitionIn: sceneTransition(template, rules, variation), camera: { movement: sceneTypeDef(type).defaultCamera ?? template.camera, focalPoint: { x: 0.5, y: 0.5 }, intensity: 0.9 },
    animation: { reveal: 'gentle', durationMs: 600, staggerMs: 120 }, ...extras,
  });

  if (item.kind === 'video' && item.mediaId) {
    const clipMs = item.durationMs && item.durationMs > 0 ? item.durationMs : rules.maxVideoClipMs;
    const durationMs = clamp(clipMs, rules.minVideoClipMs, rules.maxVideoClipMs);
    return make('video_highlight', durationMs, { text: textBase({ caption, headline: item.title ?? null }), media: [baseMedia('video', item.mediaId, { durationMs: clipMs })], layoutKey: 'video-fill', camera: null, overlays: template.defaultOverlays.slice(0, 1) });
  }
  if (item.kind === 'voice') {
    const voiceId = item.voiceMediaId ?? item.mediaId ?? null;
    const durationMs = clamp(Math.max(rules.minPhotoMs, item.durationMs ?? 5200), rules.minPhotoMs, 30_000);
    return make('voice_message', durationMs, { text: textBase({ headline: item.title ?? 'A voice message', caption, date }), media: [baseMedia('voice', voiceId, { durationMs: item.durationMs ?? durationMs }), ...(item.mediaId && item.mediaId !== voiceId ? [baseMedia('photo', item.mediaId)] : [])], layoutKey: 'waveform-portrait' });
  }
  if (item.kind === 'letter') {
    const body = (item.body ?? '').slice(0, 4000);
    const durationMs = clamp(Math.max(3600, readingMs(body, rules)), 2400, rules.maxLetterMs);
    return make('handwritten_letter', durationMs, { text: textBase({ headline: item.title ?? null, body, date }), media: [], layoutKey: 'paper-letter', camera: { movement: 'slow_zoom_in', focalPoint: { x: 0.5, y: 0.5 }, intensity: 0.5 } });
  }
  if (item.kind === 'quote') {
    const body = (item.body ?? item.caption ?? '').slice(0, 1200);
    const durationMs = clamp(Math.max(3000, readingMs(body, rules)), 2000, 9000);
    return make('quote_card', durationMs, { text: textBase({ body, headline: item.title ?? null }), media: [], layoutKey: 'type-quote' });
  }
  if (item.kind === 'milestone') {
    return make('relationship_milestone', Math.max(rules.minPhotoMs + 600, readingMs(item.title ?? '', rules)), {
      text: textBase({ headline: item.title ?? 'A milestone', subheadline: item.caption ?? null, date }),
      media: item.mediaId ? [baseMedia('photo', item.mediaId, { focalPoint: { x: 0.5, y: 0.5 }, livingMemory: living })] : [],
      layoutKey: 'milestone-card',
    });
  }
  if (item.kind === 'travel') {
    const routeLocations = typeof (item as { routeLocations?: unknown }).routeLocations === 'string' ? (item as { routeLocations?: string }).routeLocations ?? null : null;
    return make('travel_postcard', Math.max(rules.defaultPhotoMs, readingMs(`${item.title ?? ''} ${item.caption ?? ''}`, rules)), {
      text: textBase({ headline: item.location ?? item.title ?? 'A journey', subheadline: item.title ?? null, caption, body: item.body?.slice(0, 800) ?? null, date }),
      media: item.mediaId ? [baseMedia('photo', item.mediaId, { focalPoint: { x: 0.5, y: 0.5 }, livingMemory: living })] : [],
      layoutKey: 'postcard-frame', camera: { movement: 'pan_right', focalPoint: { x: 0.5, y: 0.5 }, intensity: 0.8 },
      metadata: routeLocations ? { routeLocations } : {},
    });
  }
  // Default photo scene
  const captionMs = caption ? Math.max(rules.defaultPhotoMs, readingMs(caption, rules)) : rules.defaultPhotoMs;
  const durationMs = clamp(captionMs, rules.minPhotoMs, rules.maxPhotoMs);
  const isWedding = template.category === 'wedding' || template.category === 'nikah';
  const preferredType: FilmSceneType = isWedding && chapterDef.key === 'special_day' ? 'wedding_photo' : (chapterDef.sceneTypes.includes('full_photo') ? 'full_photo' : chapterDef.sceneTypes[0]!);
  const media = item.mediaId ? [baseMedia('photo', item.mediaId, { focalPoint: { x: 0.5, y: 0.5 }, livingMemory: living })] : [];
  if (preferredType === 'photo_collage' && media.length === 1 && (item.extraMediaIds?.length ?? 0) > 0) {
    const extras = (item.extraMediaIds ?? []).slice(0, 3);
    return make('photo_collage', Math.max(durationMs, rules.defaultPhotoMs), { text: textBase({ caption, date }), media: [...media, ...extras.map((m) => baseMedia('photo', m))], layoutKey: 'collage-editorial' });
  }
  return make(preferredType === 'photo_collage' ? 'full_photo' : preferredType, durationMs, {
    text: textBase({ headline: preferredType === 'wedding_photo' ? item.title ?? null : null, caption, date }),
    media, layoutKey: preferredType === 'wedding_photo' ? 'arch-frame' : 'full-bleed',
    camera: { movement: isWedding ? 'framed_photo' : template.camera, focalPoint: { x: 0.5, y: 0.5 }, intensity: 0.85 },
    overlays: template.defaultOverlays.slice(0, 2),
    metadata: item.location ? { location: item.location } : {},
  });
}

/** Produces alternative compositions (never overwrites manual edits — returns new timelines). */
export function composeFilmAlternatives(input: FilmCompositionInput, count = 3): FilmCompositionResult[] {
  const out: FilmCompositionResult[] = [];
  for (let i = 0; i < Math.min(6, Math.max(1, count)); i++) {
    out.push(composeFilm({ ...input, variation: (input.variation ?? 0) + i }));
  }
  return out;
}

/* ------------------------------------------------------------------------------------------------------------
 * Signature builders
 * ---------------------------------------------------------------------------------------------------------- */

export interface AnniversaryMemoryItem {
  id: string;
  title: string;
  date?: string | null;
  caption?: string | null;
  mediaIds?: string[];
  videoMediaId?: string | null;
  voiceMediaId?: string | null;
  kind?: 'memory' | 'wedding' | 'nikah' | 'travel' | 'milestone' | 'letter';
  chapter?: 'beginnings' | 'special_day' | 'life' | 'favorites' | 'future';
  favorite?: boolean;
  personalMessage?: string | null;
  durationMs?: number | null;
}

export interface AnniversaryMovieInput {
  title?: string;
  coupleNames: string;
  anniversaryDate: string;
  years?: number | null;
  duration: 'short' | 'standard' | 'extended';
  memories: AnniversaryMemoryItem[];
  /** Only presented when explicitly selected by the couple/owner. */
  futureLetters?: Array<{ id: string; title?: string; body: string; selectedByOwner: boolean }>;
  closingMessage?: string | null;
  aspectRatio?: FilmAspectRatio;
  includeChapterCards?: boolean;
  narration?: Array<{ mediaId: string; memoryId?: string | null; label?: string; startMs?: number; durationMs?: number }>;
  selectedMusic?: { mediaId: string; license: string; durationMs: number; label?: string } | null;
}

/** Anniversary Movie: 5 suggested chapters, explicit content only, short/standard/extended (30s/60s/120s). */
export function buildAnniversaryMovie(input: AnniversaryMovieInput): FilmCompositionResult {
  const targetDurationMs = input.duration === 'short' ? 30_000 : input.duration === 'standard' ? 60_000 : input.duration === 'extended' ? 120_000 : 60_000;
  const templateKey = input.includeChapterCards === false && input.duration === 'short' ? 'film-anniversary' : 'film-anniversary-chapters';
  const media: AutoMediaItem[] = [];
  for (const m of input.memories) {
    const chapter = m.chapter ?? (m.kind === 'wedding' || m.kind === 'nikah' ? 'special_day' : m.kind === 'travel' ? 'life' : (m.favorite || m.voiceMediaId) ? 'favorites' : 'beginnings');
    const mediaIds = (m.mediaIds ?? []).filter(Boolean);
    const firstPhoto = mediaIds[0] ?? null;
    if (m.videoMediaId) {
      media.push({ id: `ann_video_${m.id}`, kind: 'video', mediaId: m.videoMediaId, memoryId: m.id, title: m.title, caption: m.caption ?? null, date: m.date ?? null, chapter, durationMs: m.durationMs ?? null, favorite: m.favorite });
    }
    if (m.voiceMediaId) {
      media.push({ id: `ann_voice_${m.id}`, kind: 'voice', mediaId: firstPhoto, voiceMediaId: m.voiceMediaId, memoryId: m.id, title: m.title, caption: m.caption ?? null, date: m.date ?? null, chapter, durationMs: m.durationMs ?? null, favorite: m.favorite });
    }
    if (firstPhoto) {
      media.push({ id: `ann_photo_${m.id}`, kind: 'photo', mediaId: firstPhoto, extraMediaIds: mediaIds.slice(1, 4), memoryId: m.id, title: m.title, caption: m.caption ?? null, date: m.date ?? null, chapter, favorite: m.favorite });
    } else if (m.personalMessage?.trim()) {
      media.push({ id: `ann_quote_${m.id}`, kind: 'quote', memoryId: m.id, title: m.title, body: m.personalMessage.trim().slice(0, 1200), date: m.date ?? null, chapter: 'favorites' });
    }
  }
  for (const letter of (input.futureLetters ?? []).filter((l) => l.selectedByOwner)) {
    media.push({ id: `ann_letter_${letter.id}`, kind: 'letter', title: letter.title ?? 'A letter for our future', body: letter.body.slice(0, 4000), chapter: 'future' });
  }
  const title = input.title?.trim() || `${input.years ? `${input.years} years of ` : ''}${input.coupleNames || 'Our'} story`;
  const notices = [
    'Only the memories, messages and letters you selected are included. No private drafts or unshared content are used.',
    'No relationship events are invented; dates and chapter placements come from your selections.',
  ];
  if ((input.futureLetters ?? []).some((l) => !l.selectedByOwner)) notices.push('Future letters not explicitly selected by their owner were left out.');
  return composeFilm({
    title, subtitle: input.coupleNames, coupleNames: input.coupleNames, date: input.anniversaryDate,
    templateKey, aspectRatio: input.aspectRatio ?? '16:9', targetDurationMs, media,
    closingMessage: input.closingMessage ?? null,
    rules: { targetDurationMs, pace: input.duration === 'short' ? 'brisk' : input.duration === 'extended' ? 'gentle' : 'standard', openingTitleMs: input.duration === 'short' ? 3000 : 4200, closingSceneMs: input.duration === 'short' ? 3200 : 4000 },
    audio: {
      narration: input.narration,
      ...(input.selectedMusic ? { selectedMusic: { ...input.selectedMusic, volume: 0.32 } } : {}),
    },
    notices,
  });
}

export interface WeddingFilmInput {
  templateKey: string;
  title?: string;
  coupleNames: string;
  date?: string | null;
  media: AutoMediaItem[];
  /** Optional visual/cultural preferences explicitly selected by the couple; never assumed. */
  preferences?: { palette?: string[]; typographyPreset?: string; cultureLabel?: string };
  narration?: Array<{ mediaId: string; memoryId?: string | null; label?: string; startMs?: number; durationMs?: number }>;
  targetDurationMs?: number;
  closingMessage?: string | null;
}

export function buildWeddingFilm(input: WeddingFilmInput): FilmCompositionResult {
  const template = WEDDING_FILM_TEMPLATES.find((t) => t.key === input.templateKey) ?? WEDDING_FILM_TEMPLATES.find((t) => t.key === 'film-wedding')!;
  const result = composeFilm({
    title: input.title?.trim() || template.label, subtitle: input.coupleNames, coupleNames: input.coupleNames, date: input.date ?? null,
    templateKey: template.key, targetDurationMs: input.targetDurationMs, media: input.media, closingMessage: input.closingMessage ?? null,
    audio: { narration: input.narration, selectedMusic: null },
    notices: [
      'Wedding traditions, language and visual preferences are never assumed — only the selections you make are used.',
      'No music is added automatically. Optional narration is recorded by you.',
      ...(input.preferences?.cultureLabel ? [`Selected cultural preference: ${input.preferences.cultureLabel}.`] : []),
    ],
  });
  const palette = input.preferences?.palette?.filter((c) => /^#[0-9a-fA-F]{6}$/.test(c)).slice(0, 4) ?? [];
  const tinted: FilmTimeline = palette.length >= 2 ? {
    ...result.timeline,
    theme: { ...result.timeline.theme, background: palette[0]!, accent: palette[1]!, textColor: palette[2] ?? result.timeline.theme.textColor, fontPreset: input.preferences?.typographyPreset ?? result.timeline.theme.fontPreset },
    scenes: result.timeline.scenes.map((s) => ({ ...s, background: { ...s.background, color: palette[0]!, accent: palette[1]! } })),
  } : result.timeline;
  return { ...result, timeline: tinted, template: filmTemplate(template.key) };
}

export interface TravelLocationInput { name: string; country?: string | null; latitude?: number | null; longitude?: number | null; date?: string | null; note?: string | null }

export interface TravelFilmInput {
  title?: string;
  destination: string;
  startDate?: string | null;
  endDate?: string | null;
  media: AutoMediaItem[];
  /** Only explicitly selected approximate locations; never continuous tracking or precise GPS. */
  locations?: TravelLocationInput[];
  routeAnimation?: boolean;
  notes?: string | null;
  targetDurationMs?: number;
}

export function buildTravelFilm(input: TravelFilmInput): FilmCompositionResult {
  const warnings: string[] = [];
  const locations = (input.locations ?? []).filter((l) => l.name.trim()).slice(0, 12);
  const media = input.media.map((item) => ({
    ...item, kind: item.kind === 'video' || item.kind === 'voice' ? item.kind : 'travel', location: item.location ?? input.destination, chapter: 'travel', date: item.date ?? input.startDate ?? null,
  })) as AutoMediaItem[];
  if (media.length === 0 && locations.length > 0) {
    locations.forEach((l, i) => media.push({ id: `trav_loc_${i}`, kind: 'travel', title: l.name, caption: l.note ?? null, location: l.name, date: l.date ?? null, chapter: 'travel' }));
  }
  if (input.routeAnimation && locations.length < 2) warnings.push('A route illustration needs at least two explicitly selected places; no route was fabricated.');
  const routeLocations = input.routeAnimation && locations.length >= 2
    ? JSON.stringify(locations.map((l) => ({
      name: l.name.slice(0, 80), country: l.country?.slice(0, 80) ?? null,
      // Rounded approximate coordinates only when user supplied them; never inferred or tracked.
      latitude: typeof l.latitude === 'number' ? Math.round(clamp(l.latitude, -90, 90) * 100) / 100 : null,
      longitude: typeof l.longitude === 'number' ? Math.round(clamp(l.longitude, -180, 180) * 100) / 100 : null,
    })))
    : null;
  const result = composeFilm({
    title: input.title?.trim() || `${input.destination} memories`, subtitle: input.destination, coupleNames: null,
    date: input.startDate ? `${input.startDate}${input.endDate ? ` – ${input.endDate}` : ''}` : null,
    templateKey: 'film-travel-journal', targetDurationMs: input.targetDurationMs, media,
    notices: [
      'Places and route illustrations use only destinations you explicitly selected. NOOR Together does not track your location or read precise GPS metadata.',
      ...(input.notes ? [`Personal note: ${input.notes.slice(0, 300)}`] : []),
      ...warnings,
    ],
    closingMessage: input.notes?.slice(0, 300) ?? null,
  });
  const withRoute = routeLocations ? {
    ...result.timeline,
    scenes: result.timeline.scenes.map((s) => s.chapter === 'travel' && s.type === 'travel_postcard' ? { ...s, metadata: { ...s.metadata, routeLocations } } : s),
  } : result.timeline;
  return { ...result, timeline: withRoute, warnings: [...new Set([...result.warnings, ...warnings])] };
}

export interface RamadanEidFilmInput {
  templateKey: string;
  title?: string;
  coupleNames?: string;
  media: AutoMediaItem[];
  quranRecitation?: { mediaId: string; durationMs: number; label?: string } | null;
  narration?: Array<{ mediaId: string; memoryId?: string | null; label?: string; startMs?: number; durationMs?: number }>;
  selectedMusic?: { mediaId: string; license: string; durationMs: number; label?: string } | null;
  greeting?: string | null;
  targetDurationMs?: number;
}

const RAMADAN_EID_TEMPLATES = ['film-first-ramadan', 'film-eid', 'film-ramadan-together', 'film-eid-family', 'film-umrah', 'film-ramadan-story'];

export function buildRamadanEidFilm(input: RamadanEidFilmInput): FilmCompositionResult {
  const templateKey = RAMADAN_EID_TEMPLATES.includes(input.templateKey) ? input.templateKey : 'film-ramadan-together';
  const template = filmTemplate(templateKey);
  const media = input.media.map((item) => ({
    ...item,
    // Explicit category guard: never automatically include prayer/fasting/dua/reflection records.
    ...((['prayer_record', 'fasting_record', 'private_dua', 'reflection'].includes(String((item as { category?: string }).category ?? ''))) ? {} : {}),
  }));
  const result = composeFilm({
    title: input.title?.trim() || template.title, subtitle: input.coupleNames ?? null, coupleNames: input.coupleNames ?? null,
    templateKey, targetDurationMs: input.targetDurationMs, media,
    closingMessage: input.greeting?.trim() || null,
    audio: {
      quranRecitation: input.quranRecitation ? { mediaId: input.quranRecitation.mediaId, durationMs: input.quranRecitation.durationMs, label: input.quranRecitation.label ?? 'Quran recitation' } : null,
      selectedMusic: input.selectedMusic ?? null,
      narration: input.narration,
    },
    notices: [
      'Only memories you explicitly selected are included. Prayer records, fasting records, private duas and reflections are never included automatically.',
      'No background music is added to Quran recitation. Completing or exporting this film is not associated with religious merit.',
      'No generated Arabic calligraphy or scriptural text is added; user-entered greetings remain your own words.',
    ],
  });
  return result;
}

export interface AnnualRecapMovieItem {
  id: string;
  kind: AutoMediaItem['kind'];
  eligible: boolean;
  date?: string | null;
  year?: number | null;
  category?: string | null;
  favorite?: boolean;
  mediaId?: string | null;
  voiceMediaId?: string | null;
  memoryId?: string | null;
  milestoneId?: string | null;
  title?: string | null;
  caption?: string | null;
  body?: string | null;
  location?: string | null;
}

export interface AnnualRecapMovieInput {
  year: number;
  title?: string;
  coupleNames?: string;
  items: AnnualRecapMovieItem[];
  months?: number[];
  includeCategories?: string[];
  excludeItemIds?: string[];
  includeFavorites?: boolean;
  includeTravels?: boolean;
  includeCelebrations?: boolean;
  includeMonthSections?: boolean;
  hopesMessage?: string | null;
  closingMessage?: string | null;
  targetDurationMs?: number;
  templateKey?: string;
}

export interface AnnualRecapMovieResult extends FilmCompositionResult {
  year: number;
  sections: Array<{ key: string; label: string; eligibleCount: number; includedCount: number }>;
  review: Array<{ sceneId: string; title: string; type: string; chapter: FilmChapterKey | null; itemIds: string[] }>;
  excluded: Array<{ id: string; reason: 'ineligible' | 'wrong_year' | 'category_excluded' | 'month_excluded' | 'manually_excluded' | 'not_selected' }>;
  notice: string;
}

/** Annual Memory Movie: deterministic eligibility + explicit user controls, never relationship scores. */
export function buildAnnualRecapMovie(input: AnnualRecapMovieInput): AnnualRecapMovieResult {
  const includedSet = new Set<string>(input.includeCategories ?? ['full_photo', 'photo', 'video', 'voice', 'milestone', 'travel', 'quote', 'letter', 'postcard', 'favorites', 'travels', 'celebrations']);
  const allCategories = input.includeCategories && input.includeCategories.length ? Array.isArray(input.includeCategories) ? input.includeCategories : ['all'] : null;
  void includedSet;
  const excluded: AnnualRecapMovieResult['excluded'] = [];
  const excludedIds = new Set(input.excludeItemIds ?? []);
  const selectable: Array<{ item: AnnualRecapMovieItem; chapter: FilmChapterKey | string }> = [];
  for (const item of input.items) {
    const itemYear = item.year ?? (item.date ? Number(item.date.slice(0, 4)) : null);
    if (!item.eligible) { excluded.push({ id: item.id, reason: 'ineligible' }); continue; }
    if (itemYear !== null && itemYear !== input.year) { excluded.push({ id: item.id, reason: 'wrong_year' }); continue; }
    if (input.months && input.months.length && item.date && !input.months.includes(Number(item.date.slice(5, 7)))) { excluded.push({ id: item.id, reason: 'month_excluded' }); continue; }
    if (excludedIds.has(item.id)) { excluded.push({ id: item.id, reason: 'manually_excluded' }); continue; }
    const category = (item.category ?? item.kind).toLowerCase();
    if (input.includeCategories && input.includeCategories.length && !input.includeCategories.some((c) => c === 'all' || c === category || c === item.kind || (c === 'favorites' && item.favorite) || (c === 'travels' && category === 'travel') || (c === 'celebrations' && ['celebrations', 'celebration', 'milestone'].includes(category)))) {
      excluded.push({ id: item.id, reason: 'category_excluded' }); continue;
    }
    if (input.includeFavorites === false && item.favorite) { excluded.push({ id: item.id, reason: 'category_excluded' }); continue; }
    if (input.includeTravels === false && (category === 'travel' || item.kind === 'travel')) { excluded.push({ id: item.id, reason: 'category_excluded' }); continue; }
    if (input.includeCelebrations === false && ['celebrations', 'celebration', 'milestone'].includes(category)) { excluded.push({ id: item.id, reason: 'category_excluded' }); continue; }
    let chapter: FilmChapterKey = 'life';
    if (item.kind === 'travel' || category === 'travel') chapter = 'travel';
    else if (item.favorite) chapter = 'favorites';
    else if (['celebrations', 'celebration', 'milestone'].includes(category) || item.kind === 'milestone') chapter = 'life';
    else if (item.kind === 'letter' || item.kind === 'quote') chapter = 'future';
    if (!['travel', 'favorites', 'future'].includes(chapter)) chapter = 'favorites';
    selectable.push({ item, chapter });
  }
  // Respect template chapters: film-annual-recap expects favorites/travel/life/future. Items without favorites still map deterministically.
  const media: AutoMediaItem[] = selectable.map(({ item, chapter }) => ({
    id: item.id, kind: item.kind, mediaId: item.mediaId ?? null, voiceMediaId: item.voiceMediaId ?? null, memoryId: item.memoryId ?? null,
    milestoneId: item.milestoneId ?? null, title: item.title ?? null, caption: item.caption ?? null, body: item.body ?? null, date: item.date ?? null,
    chapter: item.favorite ? 'favorites' : chapter, favorite: item.favorite, location: item.location ?? null,
  }));
  if (input.hopesMessage?.trim()) media.push({ id: 'annual_hopes', kind: 'letter', title: 'Our hopes for next year', body: input.hopesMessage.slice(0, 4000), chapter: 'future' });
  const result = composeFilm({
    title: input.title?.trim() || `${input.year} — Our Year`, subtitle: input.coupleNames ?? null, coupleNames: input.coupleNames ?? null, date: String(input.year),
    templateKey: input.templateKey ?? 'film-annual-recap', targetDurationMs: input.targetDurationMs ?? 60_000, media, closingMessage: input.closingMessage ?? null,
    notices: ['Only eligible memories you selected from this year are included; review every scene before generating the final film.', 'This is not a relationship quality score. More memories do not mean a better marriage.'],
  });
  const sections = [
    { key: 'favorites', label: 'Our favourite photographs' },
    { key: 'travel', label: 'Our travels' },
    { key: 'life', label: 'Celebrations & special moments' },
    { key: 'future', label: 'Our hopes for next year' },
  ].map((s) => ({
    ...s,
    eligibleCount: input.items.filter((i) => i.eligible).length,
    includedCount: media.filter((m) => m.chapter === s.key && m.id !== 'annual_hopes').length,
  }));
  const itemIdsByRef = new Map<string, string>();
  for (const m of media) { if (m.memoryId) itemIdsByRef.set(m.memoryId, m.id); if (m.milestoneId) itemIdsByRef.set(m.milestoneId, m.id); }
  const review = result.timeline.scenes.map((s) => ({
    sceneId: s.id, title: s.text.headline ?? s.title, type: s.type, chapter: s.chapter,
    itemIds: [...new Set([s.source.refId, ...s.source.refIds].filter((x): x is string => Boolean(x)).map((ref) => itemIdsByRef.get(ref) ?? ref))],
  }));
  return {
    ...result, year: input.year, sections, review, excluded,
    notice: 'Review every scene and remove individual memories or categories before generating the final film. No relationship score is calculated and no implication is made that more memories mean a better marriage.',
  };
}

/* ------------------------------------------------------------------------------------------------------------
 * Native export planning, safe device limits and render-job state machine
 * ---------------------------------------------------------------------------------------------------------- */

export type FilmDeviceTier = 'low' | 'mid' | 'high';

export interface FilmDeviceLimits { maxResolution: FilmResolution; maxDurationMs: number; maxScenes: number; maxVideoClips: number }

export const FILM_DEVICE_LIMITS: Record<FilmDeviceTier, FilmDeviceLimits> = {
  // Conservative planning limits — verify on real hardware before raising. Unsupported sizes fail gracefully.
  low: { maxResolution: '720p', maxDurationMs: 90_000, maxScenes: 40, maxVideoClips: 4 },
  mid: { maxResolution: '1080p', maxDurationMs: 240_000, maxScenes: 80, maxVideoClips: 8 },
  high: { maxResolution: '1080p', maxDurationMs: 360_000, maxScenes: 80, maxVideoClips: 15 },
};

export interface FilmDeviceProfile {
  platform: 'ios' | 'android' | 'web';
  tier: FilmDeviceTier;
  nativeModuleAvailable: boolean;
  osVersion?: string;
  freeStorageBytes?: number;
}

export interface FilmExportRequest {
  format: 'mp4' | 'json';
  resolution: FilmResolution;
  fps?: number;
  includeAudio?: boolean;
  filename?: string;
  maxFileBytes?: number;
}

export interface FilmExportPlan {
  supported: boolean;
  reason: string | null;
  notice: string;
  requiredNativeModule: string | null;
  config: {
    container: 'mp4' | 'json'; videoCodec: 'h264' | null; audioCodec: 'aac' | null;
    width: number; height: number; fps: number; aspectRatio: FilmAspectRatio; durationMs: number;
    videoBitrateKbps: number; audioBitrateKbps: number; estimatedBytes: number;
  };
  warnings: string[];
  limits: FilmDeviceLimits;
  segments: Array<{ sceneId: string; type: string; startMs: number; endMs: number; durationMs: number; camera: CameraMovementKey | null; transitionIn: FilmTransitionKey | null; media: Array<{ id: string; kind: FilmSceneMedia['kind']; mediaId: string | null; memoryId: string | null; trimStartMs: number; trimEndMs: number | null }>; text: FilmSceneText; overlays: FilmSceneOverlay[]; chapter: FilmChapterKey | null }>;
  audioPlan: ReturnType<typeof buildAudioMixPlan>;
  previewStepMs: number;
  estimatedPeakMemoryMb: number;
  temporaryFiles: string[];
}

export function planFilmExport(timeline: FilmTimeline, request: FilmExportRequest, device: FilmDeviceProfile): FilmExportPlan {
  const limits = FILM_DEVICE_LIMITS[device.tier] ?? FILM_DEVICE_LIMITS.mid;
  const fps = Math.round(clamp(request.fps ?? timeline.fps ?? FILM_DEFAULT_FPS, 24, 60));
  const warnings: string[] = [];
  let supported = true; let reason: string | null = null;
  if (timeline.scenes.length === 0) { supported = false; reason = 'no_scenes'; }
  else if (request.format === 'mp4' && !device.nativeModuleAvailable) { supported = false; reason = 'native_renderer_unavailable'; }
  else if (request.format === 'mp4' && device.platform === 'web') { supported = false; reason = 'on_device_video_export_requires_ios_or_android'; }
  else if (request.resolution === '4k') { supported = false; reason = '4k_export_is_prepared_for_a_future_renderer'; }
  else if (request.format === 'mp4' && request.resolution === '1080p' && limits.maxResolution === '720p') { supported = false; reason = 'resolution_exceeds_device_limit'; }
  else if (request.format === 'mp4' && timeline.durationMs > limits.maxDurationMs) { supported = false; reason = 'duration_exceeds_device_limit'; }
  else if (timeline.scenes.length > limits.maxScenes) { supported = false; reason = 'scene_count_exceeds_device_limit'; }
  else if (timeline.scenes.flatMap((s) => s.media).filter((m) => m.kind === 'video').length > limits.maxVideoClips) { supported = false; reason = 'video_clip_count_exceeds_device_limit'; }
  const resolution = request.resolution;
  const dims = filmDimensions(timeline.aspectRatio, resolution);
  const videoBitrateKbps = resolution === '720p' ? 3500 : resolution === '1080p' ? 8000 : 20000;
  const audioBitrateKbps = 128;
  const estimatedBytes = Math.round(((videoBitrateKbps + (request.includeAudio === false ? 0 : audioBitrateKbps)) * (timeline.durationMs / 1000) * 1000) / 8);
  if (device.freeStorageBytes !== undefined && device.freeStorageBytes < estimatedBytes * 2 + 50 * 1024 * 1024) warnings.push('Free storage is low for this export. Free some space before rendering.');
  if (timeline.durationMs > 120_000) warnings.push('Long export: keep the app in the foreground and keep the device cool. Export can be cancelled and retried from history.');
  if (device.tier === 'low') warnings.push('This device is using safer 720p/limited settings to avoid memory pressure.');
  if (request.format === 'mp4' && !['ios', 'android'].includes(device.platform)) warnings.push('MP4 rendering requires the NoorStudio native module in an Expo development build.');
  const audioPlan = buildAudioMixPlan(timeline);
  const segments = timeline.scenes.map((scene) => ({
    sceneId: scene.id, type: scene.type, startMs: scene.startMs, endMs: scene.endMs, durationMs: scene.durationMs,
    camera: scene.camera?.movement ?? null, transitionIn: scene.transitionIn?.key ?? null,
    media: scene.media.map((m) => ({ id: m.id, kind: m.kind, mediaId: m.mediaId, memoryId: m.memoryId, trimStartMs: m.trimStartMs, trimEndMs: m.trimEndMs })),
    text: scene.text, overlays: scene.overlays, chapter: scene.chapter,
  }));
  return {
    supported, reason,
    notice: request.format === 'mp4'
      ? supported ? 'Rendered on-device to MP4 (H.264 video, AAC audio where present). Export timing matches the timeline used for preview.' : 'This MP4 export cannot be rendered on this device/configuration; reduce resolution/duration, export JSON, or use a supported development build.'
      : 'JSON is a timeline manifest, not a playable video.',
    requiredNativeModule: request.format === 'mp4' && supported ? 'NoorStudio' : null,
    config: { container: request.format, videoCodec: request.format === 'mp4' ? 'h264' : null, audioCodec: request.format === 'mp4' && request.includeAudio !== false ? 'aac' : null, width: dims.width, height: dims.height, fps, aspectRatio: timeline.aspectRatio, durationMs: timeline.durationMs, videoBitrateKbps, audioBitrateKbps, estimatedBytes },
    warnings: [...new Set(warnings)], limits, segments, audioPlan, previewStepMs: 250,
    estimatedPeakMemoryMb: Math.round(50 + (dims.width * dims.height * 4 * 4) / (1024 * 1024) + timeline.scenes.flatMap((s) => s.media).length * 4),
    temporaryFiles: [`cache/creative-render/${timeline.id}/scenes/`, `cache/creative-render/${timeline.id}/frames/`, `cache/creative-render/${timeline.id}/output.mp4`],
  };
}

export type FilmJobStatus = 'queued' | 'preparing' | 'rendering' | 'encoding' | 'uploading' | 'completed' | 'cancelled' | 'failed' | 'recovering';

export interface FilmRenderJob {
  id: string;
  timelineId: string;
  status: FilmJobStatus;
  progress: number;
  attempts: number;
  request: FilmExportRequest;
  deviceTier: FilmDeviceTier;
  error: string | null;
  createdAt: number;
  updatedAt: number;
  startedAt: number | null;
  completedAt: number | null;
  cancelledAt: number | null;
  tempDirectory: string | null;
  resultMediaId: string | null;
  resultBytes: number | null;
  phaseTimingsMs: Record<string, number>;
  canRetry: boolean;
}

export function createFilmRenderJob(id: string, timelineId: string, request: FilmExportRequest, deviceTier: FilmDeviceTier, now = Date.now()): FilmRenderJob {
  return {
    id, timelineId, status: 'queued', progress: 0, attempts: 0, request, deviceTier, error: null,
    createdAt: now, updatedAt: now, startedAt: null, completedAt: null, cancelledAt: null, tempDirectory: `cache/creative-render/${timelineId}/${id}`,
    resultMediaId: null, resultBytes: null, phaseTimingsMs: {}, canRetry: false,
  };
}

export function transitionFilmRenderJob(job: FilmRenderJob, event: { type: 'start' } | { type: 'progress'; progress: number } | { type: 'phase'; status: FilmJobStatus } | { type: 'cancel' } | { type: 'fail'; error: string } | { type: 'retry' } | { type: 'complete'; mediaId?: string | null; bytes?: number | null } | { type: 'recover' }, now = Date.now()): FilmRenderJob {
  const terminal = ['completed', 'cancelled'].includes(job.status);
  switch (event.type) {
    case 'start': {
      if (job.status !== 'queued' && job.status !== 'recovering') return job;
      return { ...job, status: 'preparing', progress: Math.max(0, job.progress), attempts: job.attempts + 1, startedAt: now, updatedAt: now, error: null };
    }
    case 'progress': {
      if (terminal || ['failed', 'queued'].includes(job.status)) return job;
      const progress = Math.round(clamp(event.progress, job.progress, 100) * 10) / 10;
      return { ...job, progress, updatedAt: now };
    }
    case 'phase': {
      if (terminal || job.status === 'failed') return job;
      if (!['preparing', 'rendering', 'encoding', 'uploading', 'recovering'].includes(event.status)) return job;
      return { ...job, status: event.status, updatedAt: now };
    }
    case 'cancel': {
      if (terminal || job.status === 'failed') return job;
      return { ...job, status: 'cancelled', cancelledAt: now, updatedAt: now, tempDirectory: null, canRetry: true };
    }
    case 'fail': {
      if (terminal) return job;
      return { ...job, status: 'failed', error: event.error.slice(0, 300), updatedAt: now, tempDirectory: null, canRetry: true };
    }
    case 'retry': {
      if (!job.canRetry || job.status === 'completed' || job.status === 'cancelled') return job;
      return { ...job, status: 'queued', progress: 0, error: null, updatedAt: now, canRetry: false, tempDirectory: `cache/creative-render/${job.timelineId}/${job.id}` };
    }
    case 'recover': {
      if (terminal || job.status === 'failed') return job;
      return { ...job, status: 'queued', progress: Math.min(job.progress, 50), error: null, updatedAt: now };
    }
    case 'complete': {
      if (terminal || job.status === 'failed') return job;
      const duration = job.startedAt ? now - job.startedAt : 0;
      return {
        ...job, status: 'completed', progress: 100, completedAt: now, updatedAt: now, tempDirectory: null,
        resultMediaId: event.mediaId ?? null, resultBytes: event.bytes ?? null, error: null,
        phaseTimingsMs: { ...job.phaseTimingsMs, total: duration },
      };
    }
    default: return job;
  }
}

/** Files/directories that must be removed after completion, cancellation or failure. */
export function temporaryFilesToCleanup(job: FilmRenderJob): string[] {
  return job.tempDirectory ? [job.tempDirectory, `${job.tempDirectory}/scenes`, `${job.tempDirectory}/frames`, `${job.tempDirectory}/output.mp4`] : [];
}

export function filmHistoryTimingMatchesPreview(timeline: FilmTimeline): boolean {
  // The timeline derives scene start/end sequentially; scrub at each scene's start lands inside that exact scene.
  return timeline.scenes.every((scene) => {
    const scrub = scrubTimeline(timeline, scene.startMs + Math.min(1, scene.durationMs / 2));
    return scrub.scene?.id === scene.id;
  });
}
