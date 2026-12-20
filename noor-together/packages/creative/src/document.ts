/**
 * Unified NOOR Creative Document model (schema v2).
 *
 * One structured document powers scrapbooks, collages, cards, invitations, posters, film storyboards,
 * wedding books, travel journals, printable books and social exports. Coordinates are normalised
 * (0..1) against each page, so layouts are independent of device screen size and export resolution.
 * Typography sizes are expressed in canvas design units (the same units as `canvas.width`/`canvas.height`);
 * renderers scale by `outputWidthPx / canvas.width` so preview and export remain proportional.
 *
 * The model is pure data. Rendering, animation, media, collaboration and export engines live in
 * separate modules and consume this model. Legacy scrapbook v1 documents convert losslessly through
 * `fromScrapbookDocument` / `toScrapbookDocument`.
 */
import type { PageDocument as LegacyPageDocument, PageElement as LegacyPageElement } from '@noor-together/memories';

export const CREATIVE_SCHEMA_VERSION = 2 as const;
export const MAX_CREATIVE_PAGES = 200;
export const MAX_LAYERS_PER_PAGE = 250;
export const MAX_GROUP_DEPTH = 4;
export const MAX_TEXT_LENGTH = 6000;

export type CreativeDocumentKind =
  | 'scrapbook' | 'collage' | 'card' | 'invitation' | 'poster' | 'film' | 'memory_book'
  | 'wedding_book' | 'travel_journal' | 'printable' | 'social' | 'gift' | 'timeline_poster';

export type CreativeAspectKey = '9:16' | '16:9' | '1:1' | '4:5' | '3:2' | '4:3' | 'a4' | 'letter' | 'custom';

export interface CanvasPreset {
  key: string;
  label: string;
  aspect: CreativeAspectKey;
  width: number;
  height: number;
  printWidthMm?: number;
  printHeightMm?: number;
}

/** Canvas dimensions are design units at 72 DPI for print presets and 360-base units for screen presets. */
export const CANVAS_PRESETS: Record<string, CanvasPreset> = {
  story: { key: 'story', label: 'Story · 9:16', aspect: '9:16', width: 360, height: 640 },
  landscape: { key: 'landscape', label: 'Landscape · 16:9', aspect: '16:9', width: 640, height: 360 },
  square: { key: 'square', label: 'Square · 1:1', aspect: '1:1', width: 360, height: 360 },
  portrait: { key: 'portrait', label: 'Portrait · 4:5', aspect: '4:5', width: 360, height: 450 },
  photo: { key: 'photo', label: 'Photograph · 3:2', aspect: '3:2', width: 540, height: 360 },
  traditional: { key: 'traditional', label: 'Traditional · 4:3', aspect: '4:3', width: 480, height: 360 },
  scrapbook: { key: 'scrapbook', label: 'Scrapbook page', aspect: 'custom', width: 360, height: 480 },
  a4: { key: 'a4', label: 'A4 printable', aspect: 'a4', width: 595.28, height: 841.89, printWidthMm: 210, printHeightMm: 297 },
  letter: { key: 'letter', label: 'US Letter printable', aspect: 'letter', width: 612, height: 792, printWidthMm: 215.9, printHeightMm: 279.4 },
  postcard: { key: 'postcard', label: 'Postcard', aspect: '3:2', width: 420, height: 280 },
  invitation: { key: 'invitation', label: 'Invitation · 4:5', aspect: '4:5', width: 360, height: 450 },
  film_landscape: { key: 'film_landscape', label: 'Film · 16:9', aspect: '16:9', width: 640, height: 360 },
  film_vertical: { key: 'film_vertical', label: 'Film · 9:16', aspect: '9:16', width: 360, height: 640 },
  film_square: { key: 'film_square', label: 'Film · 1:1', aspect: '1:1', width: 360, height: 360 },
};

export const MIN_CANVAS_SIDE = 64;
export const MAX_CANVAS_SIDE = 20000;

export interface CreativeBackground {
  type: 'paper' | 'solid' | 'gradient' | 'pattern' | 'image';
  color: string;
  secondaryColor?: string | null;
  paperKey?: string | null;
  textureKey?: string | null;
  patternKey?: string | null;
  patternPalette?: string[];
  imageMediaId?: string | null;
  overlayOpacity?: number;
}

export interface CreativeShadow {
  color: string;
  blur: number;
  offsetX: number;
  offsetY: number;
  opacity: number;
}

export interface CreativeStroke {
  color: string;
  width: number;
}

export interface CreativeBorder {
  color: string;
  width: number;
  style: 'solid' | 'double' | 'dashed' | 'inset';
  inset?: number;
}

export interface CreativeTransform {
  /** Normalised position and size relative to page (0..1). */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Degrees, -360..360. */
  rotation: number;
  flipX: boolean;
  flipY: boolean;
}

export type CreativeEasing = 'linear' | 'ease_in' | 'ease_out' | 'ease_in_out' | 'gentle' | 'cinematic';

export type CreativeAnimationType =
  | 'none' | 'fade' | 'slide' | 'zoom' | 'ken_burns' | 'pan' | 'page_turn' | 'unfold'
  | 'envelope_open' | 'handwriting' | 'floral_sway' | 'paper_float' | 'particle_glow'
  | 'parallax' | 'flip' | 'pulse' | 'reveal' | 'paper_unfold' | 'slow_zoom_in' | 'slow_zoom_out';

export interface CreativeAnimation {
  type: CreativeAnimationType;
  durationMs: number;
  delayMs: number;
  easing: CreativeEasing;
  direction: 'normal' | 'reverse' | 'alternate';
  repeat: number | 'infinite';
  trigger: 'page_enter' | 'tap' | 'auto' | 'scroll';
  presetKey?: string | null;
}

export interface ImageAdjustments {
  exposure: number;
  brightness: number;
  contrast: number;
  saturation: number;
  warmth: number;
  tint: number;
  highlights: number;
  shadows: number;
  sharpness: number;
  vignette: number;
  blur: number;
  opacity: number;
}

export interface ImageCrop {
  /** Normalised focal offsets and zoom factor. */
  x: number;
  y: number;
  scale: number;
}

export interface FocalPoint {
  x: number;
  y: number;
}

export interface CreativeTextStyle {
  fontKey: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: 'regular' | 'medium' | 'semibold' | 'bold';
  fontStyle: 'normal' | 'italic';
  color: string;
  align: 'left' | 'center' | 'right' | 'justify';
  verticalAlign: 'top' | 'middle' | 'bottom';
  letterSpacing: number;
  lineHeight: number;
  textTransform: 'none' | 'uppercase' | 'lowercase' | 'capitalize';
  direction: 'auto' | 'ltr' | 'rtl';
  background: string | null;
  padding: number;
  cornerRadius: number;
  shadow: CreativeShadow | null;
  strokeColor: string | null;
  strokeWidth: number;
  curved: { arcDegrees: number } | null;
  presetKey?: string | null;
}

export interface CreativePhotoElement {
  type: 'photo';
  transform: CreativeTransform;
  mediaId: string | null;
  mediaKind: 'image' | 'video';
  caption: string | null;
  alt: string | null;
  crop: ImageCrop | null;
  focalPoint: FocalPoint | null;
  adjustments: ImageAdjustments;
  filterKey: string | null;
  maskKey: string;
  frameKey: string | null;
  fit: 'cover' | 'contain';
  cornerRadius: number;
  border: CreativeBorder | null;
  shadow: CreativeShadow | null;
  rotationAdjust?: number;
  flipHorizontal?: boolean;
  flipVertical?: boolean;
  memoryId: string | null;
  voiceMediaId: string | null;
  interactive?: boolean;
  animation: CreativeAnimation | null;
  lockedAdjustments?: boolean;
}

export interface CreativeTextElement {
  type: 'text';
  transform: CreativeTransform;
  text: string;
  style: CreativeTextStyle;
  memoryId: string | null;
  animation: CreativeAnimation | null;
}

export type CreativeShapeKind =
  | 'rect' | 'rounded_rect' | 'circle' | 'oval' | 'arch' | 'heart' | 'line' | 'triangle'
  | 'star' | 'diamond' | 'banner' | 'wave' | 'torn_paper';

export interface CreativeShapeElement {
  type: 'shape';
  transform: CreativeTransform;
  shape: CreativeShapeKind;
  fill: string | null;
  stroke: CreativeStroke | null;
  cornerRadius: number;
  shadow: CreativeShadow | null;
  animation: CreativeAnimation | null;
}

export interface CreativeStickerElement {
  type: 'sticker';
  transform: CreativeTransform;
  assetKey: string;
  tint: string | null;
  opacity: number;
  animation: CreativeAnimation | null;
}

export interface CreativeTapeElement {
  type: 'tape';
  transform: CreativeTransform;
  assetKey: string;
  color: string | null;
  animation: CreativeAnimation | null;
}

export interface CreativeFrameElement {
  type: 'frame';
  transform: CreativeTransform;
  frameKey: string;
  mediaId: string | null;
  fit: 'cover' | 'contain';
  cornerRadius: number;
  animation: CreativeAnimation | null;
}

export interface CreativeVectorElement {
  type: 'vector';
  transform: CreativeTransform;
  /** Bounded SVG path data (M/L/C/Q/Z and numeric coordinates) — never raw markup. */
  path: string;
  fill: string | null;
  stroke: CreativeStroke | null;
  animation: CreativeAnimation | null;
}

export type InteractiveObjectType =
  | 'envelope' | 'expandable_photo' | 'film_frame' | 'voice_note' | 'postcard'
  | 'memory_ticket' | 'decorative_flower' | 'timeline_marker' | 'sealed_capsule';

export interface CreativeInteractiveElement {
  type: 'interactive';
  transform: CreativeTransform;
  interactiveType: InteractiveObjectType;
  title: string;
  accessibilityLabel: string;
  artworkKey: string;
  /** Authorized content references only. Sealed capsules never embed their contents in document metadata. */
  refs: {
    mediaId?: string | null;
    voiceMediaId?: string | null;
    memoryId?: string | null;
    milestoneId?: string | null;
    capsuleId?: string | null;
    letterId?: string | null;
  };
  /** Short user-authored reveal text for envelopes/postcards; never used for sealed capsules. */
  revealText: string | null;
  animation: CreativeAnimation | null;
}

export interface CreativeVideoElement {
  type: 'video';
  transform: CreativeTransform;
  mediaId: string | null;
  posterMediaId: string | null;
  memoryId: string | null;
  controls: boolean;
  autoplay: boolean;
  loop: boolean;
  muted: boolean;
  durationMs: number | null;
  caption: string | null;
  animation: CreativeAnimation | null;
}

export interface CreativeAudioElement {
  type: 'audio';
  transform: CreativeTransform;
  mediaId: string | null;
  memoryId: string | null;
  label: string;
  durationMs: number | null;
  waveformSeed: number;
  autoplay: boolean;
  animation: CreativeAnimation | null;
}

export type CreativeElement =
  | CreativePhotoElement | CreativeTextElement | CreativeShapeElement | CreativeStickerElement | CreativeTapeElement
  | CreativeFrameElement | CreativeVectorElement | CreativeInteractiveElement | CreativeVideoElement | CreativeAudioElement;

export type CreativeElementType = CreativeElement['type'];

export interface CreativeLayer {
  id: string;
  name: string;
  kind: 'element' | 'group';
  visible: boolean;
  locked: boolean;
  opacity: number;
  blendMode: 'normal' | 'multiply' | 'screen' | 'overlay' | 'soft_light';
  element: CreativeElement | null;
  children: CreativeLayer[];
}

export interface CreativePage {
  id: string;
  name: string;
  index: number;
  background: CreativeBackground;
  layers: CreativeLayer[];
  transitionKey: string | null;
  bookmarked: boolean;
  /** Interactive pages can stay static when reduced motion is enabled. */
  interactive: boolean;
}

export interface CreativeTemplateRef {
  key: string;
  version: number;
  category: string | null;
}

export interface CreativeSourceRef {
  type: 'blank' | 'template' | 'photos' | 'memory' | 'album' | 'milestone' | 'scrapbook' | 'project';
  id: string | null;
}

export interface CreativeDocumentMetadata {
  createdAt: number;
  updatedAt: number;
  description: string | null;
  language: string;
  rtl: boolean;
  tags: string[];
  template: CreativeTemplateRef | null;
  source: CreativeSourceRef | null;
}

export interface CreativeExportSettings {
  formats: Array<'pdf' | 'png' | 'jpeg' | 'mp4' | 'json'>;
  defaultFormat: 'pdf' | 'png' | 'jpeg' | 'mp4' | 'json';
  aspect: CreativeAspectKey;
  resolution: '720p' | '1080p' | '4k' | 'print';
  dpi: number;
  quality: number;
  includeBleed: boolean;
  includeSafeArea: boolean;
  transparentBackground: boolean;
}

export interface CreativeCanvas {
  presetKey: string;
  aspect: CreativeAspectKey;
  width: number;
  height: number;
  unit: 'pt';
  background: CreativeBackground;
}

export interface CreativeDocument {
  schemaVersion: typeof CREATIVE_SCHEMA_VERSION;
  id: string;
  kind: CreativeDocumentKind;
  title: string;
  metadata: CreativeDocumentMetadata;
  canvas: CreativeCanvas;
  pages: CreativePage[];
  exportSettings: CreativeExportSettings;
  version: number;
}

/* ------------------------------------------------------------------------------------------------------------
 * Normalisation helpers
 * ---------------------------------------------------------------------------------------------------------- */

const KIND_VALUES: CreativeDocumentKind[] = [
  'scrapbook', 'collage', 'card', 'invitation', 'poster', 'film', 'memory_book',
  'wedding_book', 'travel_journal', 'printable', 'social', 'gift', 'timeline_poster',
];
const ASPECT_VALUES: CreativeAspectKey[] = ['9:16', '16:9', '1:1', '4:5', '3:2', '4:3', 'a4', 'letter', 'custom'];
const ANIMATION_TYPES: CreativeAnimationType[] = [
  'none', 'fade', 'slide', 'zoom', 'ken_burns', 'pan', 'page_turn', 'unfold', 'envelope_open', 'handwriting',
  'floral_sway', 'paper_float', 'particle_glow', 'parallax', 'flip', 'pulse', 'reveal', 'paper_unfold', 'slow_zoom_in', 'slow_zoom_out',
];
const INTERACTIVE_TYPES: InteractiveObjectType[] = [
  'envelope', 'expandable_photo', 'film_frame', 'voice_note', 'postcard', 'memory_ticket', 'decorative_flower', 'timeline_marker', 'sealed_capsule',
];

const clamp = (n: number, min: number, max: number) => (Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min);
const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const str = (v: unknown, max: number, fallback = '') => (typeof v === 'string' ? v.slice(0, max) : fallback);
const bool = (v: unknown, fallback = false) => (typeof v === 'boolean' ? v : fallback);
const rec = (v: unknown): Record<string, unknown> => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

const COLOR_RE = /^(#[0-9a-fA-F]{3,8}|rgba?\(\s*\d{1,3}%?\s*,\s*\d{1,3}%?\s*,\s*\d{1,3}%?(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\))$/;
export function safeColor(value: unknown, fallback = '#FAF3EA'): string {
  return typeof value === 'string' && COLOR_RE.test(value.trim()) ? value.trim().slice(0, 32) : fallback;
}
export const safeHex = (value: unknown, fallback = '#FAF3EA') => {
  if (typeof value !== 'string') return fallback;
  const v = value.trim();
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(v) ? v : fallback;
};

export function newCreativeId(prefix = 'cr'): string {
  const uuid = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
  return `${prefix}_${uuid.replaceAll('-', '').slice(0, 16)}`;
}

const ID_RE = /^[a-zA-Z0-9._:-]{1,100}$/;
const safeRef = (value: unknown): string | null => (typeof value === 'string' && ID_RE.test(value) ? value : null);
const safeKey = (value: unknown, max = 80, fallback: string | null = null): string | null => {
  if (typeof value === 'string' && /^[a-z0-9][a-z0-9._:-]{0,79}$/i.test(value)) return value.slice(0, max);
  return fallback;
};

export function defaultImageAdjustments(): ImageAdjustments {
  return { exposure: 0, brightness: 0, contrast: 0, saturation: 0, warmth: 0, tint: 0, highlights: 0, shadows: 0, sharpness: 0, vignette: 0, blur: 0, opacity: 1 };
}

export function normalizeImageAdjustments(raw: unknown): ImageAdjustments {
  const r = rec(raw);
  const base = defaultImageAdjustments();
  return {
    exposure: clamp(num(r.exposure, base.exposure), -100, 100),
    brightness: clamp(num(r.brightness, base.brightness), -100, 100),
    contrast: clamp(num(r.contrast, base.contrast), -100, 100),
    saturation: clamp(num(r.saturation, base.saturation), -100, 100),
    warmth: clamp(num(r.warmth, base.warmth), -100, 100),
    tint: clamp(num(r.tint, base.tint), -100, 100),
    highlights: clamp(num(r.highlights, base.highlights), -100, 100),
    shadows: clamp(num(r.shadows, base.shadows), -100, 100),
    sharpness: clamp(num(r.sharpness, base.sharpness), 0, 100),
    vignette: clamp(num(r.vignette, base.vignette), 0, 100),
    blur: clamp(num(r.blur, base.blur), 0, 100),
    opacity: clamp(num(r.opacity, base.opacity), 0, 1),
  };
}

export function normalizeTransform(raw: unknown, fallback = { x: 0.1, y: 0.1, width: 0.3, height: 0.2 }): CreativeTransform {
  const r = rec(raw);
  const width = clamp(num(r.width ?? r.w, fallback.width), 0.005, 1);
  const height = clamp(num(r.height ?? r.h, fallback.height), 0.005, 1);
  const x = clamp(num(r.x, fallback.x), 0, 1 - width);
  const y = clamp(num(r.y, fallback.y), 0, 1 - height);
  return {
    x, y, width, height,
    rotation: clamp(num(r.rotation, 0), -360, 360),
    flipX: bool(r.flipX ?? r.flipHorizontal),
    flipY: bool(r.flipY ?? r.flipVertical),
  };
}

export function normalizeShadow(raw: unknown): CreativeShadow | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = rec(raw);
  return {
    color: safeColor(r.color, '#25252C'),
    blur: clamp(num(r.blur, 12), 0, 100),
    offsetX: clamp(num(r.offsetX, 0), -50, 50),
    offsetY: clamp(num(r.offsetY, 4), -50, 50),
    opacity: clamp(num(r.opacity, 0.25), 0, 1),
  };
}

export function normalizeBorder(raw: unknown): CreativeBorder | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = rec(raw);
  return {
    color: safeColor(r.color, '#FAF3EA'),
    width: clamp(num(r.width, 8), 0, 120),
    style: (['solid', 'double', 'dashed', 'inset'] as const).includes(r.style as never) ? (r.style as CreativeBorder['style']) : 'solid',
    inset: clamp(num(r.inset, 0), 0, 60),
  };
}

export function normalizeAnimation(raw: unknown): CreativeAnimation | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = rec(raw);
  const type = ANIMATION_TYPES.includes(r.type as CreativeAnimationType) ? (r.type as CreativeAnimationType) : 'fade';
  if (type === 'none') return null;
  const repeatRaw = r.repeat;
  const repeat = repeatRaw === 'infinite' ? 'infinite' : clamp(Math.round(num(repeatRaw, 1)), 0, 20);
  return {
    type,
    durationMs: clamp(Math.round(num(r.durationMs, 600)), 80, 120_000),
    delayMs: clamp(Math.round(num(r.delayMs, 0)), 0, 60_000),
    easing: (['linear', 'ease_in', 'ease_out', 'ease_in_out', 'gentle', 'cinematic'] as const).includes(r.easing as never) ? (r.easing as CreativeEasing) : 'ease_out',
    direction: (['normal', 'reverse', 'alternate'] as const).includes(r.direction as never) ? (r.direction as CreativeAnimation['direction']) : 'normal',
    repeat,
    trigger: (['page_enter', 'tap', 'auto', 'scroll'] as const).includes(r.trigger as never) ? (r.trigger as CreativeAnimation['trigger']) : 'page_enter',
    presetKey: safeKey(r.presetKey, 80),
  };
}

export function defaultTextStyle(overrides: Partial<CreativeTextStyle> = {}): CreativeTextStyle {
  return {
    fontKey: 'cormorant', fontFamily: 'CormorantGaramond_600SemiBold', fontSize: 22, fontWeight: 'semibold', fontStyle: 'normal',
    color: '#392330', align: 'left', verticalAlign: 'top', letterSpacing: 0, lineHeight: 1.25,
    textTransform: 'none', direction: 'auto', background: null, padding: 0, cornerRadius: 0,
    shadow: null, strokeColor: null, strokeWidth: 0, curved: null, presetKey: null, ...overrides,
  };
}

export function normalizeTextStyle(raw: unknown, fallbackSize = 22): CreativeTextStyle {
  const r = rec(raw);
  const base = defaultTextStyle({ fontSize: fallbackSize });
  const fontKey = safeKey(r.fontKey, 40, base.fontKey)!;
  const curvedRaw = r.curved && typeof r.curved === 'object' ? rec(r.curved) : null;
  return {
    fontKey,
    fontFamily: str(r.fontFamily, 80, base.fontFamily) || base.fontFamily,
    fontSize: clamp(num(r.fontSize, base.fontSize), 4, 480),
    fontWeight: (['regular', 'medium', 'semibold', 'bold'] as const).includes(r.fontWeight as never) ? (r.fontWeight as CreativeTextStyle['fontWeight']) : base.fontWeight,
    fontStyle: r.fontStyle === 'italic' ? 'italic' : 'normal',
    color: safeColor(r.color, '#392330'),
    align: (['left', 'center', 'right', 'justify'] as const).includes(r.align as never) ? (r.align as CreativeTextStyle['align']) : 'left',
    verticalAlign: (['top', 'middle', 'bottom'] as const).includes(r.verticalAlign as never) ? (r.verticalAlign as CreativeTextStyle['verticalAlign']) : 'top',
    letterSpacing: clamp(num(r.letterSpacing, 0), -20, 80),
    lineHeight: clamp(num(r.lineHeight ?? r.lineSpacing, base.lineHeight), 0.7, 4),
    textTransform: (['none', 'uppercase', 'lowercase', 'capitalize'] as const).includes(r.textTransform as never) ? (r.textTransform as CreativeTextStyle['textTransform']) : 'none',
    direction: (['auto', 'ltr', 'rtl'] as const).includes(r.direction as never) ? (r.direction as CreativeTextStyle['direction']) : 'auto',
    background: r.background ? safeColor(r.background, '#FAF3EA') : null,
    padding: clamp(num(r.padding, 0), 0, 120),
    cornerRadius: clamp(num(r.cornerRadius, 0), 0, 120),
    shadow: normalizeShadow(r.shadow),
    strokeColor: r.strokeColor ? safeColor(r.strokeColor, '#C4A16D') : null,
    strokeWidth: clamp(num(r.strokeWidth, 0), 0, 20),
    curved: curvedRaw ? { arcDegrees: clamp(num(curvedRaw.arcDegrees, 60), -330, 330) } : null,
    presetKey: safeKey(r.presetKey, 80),
  };
}

export function normalizeBackground(raw: unknown, fallbackColor = '#FAF3EA'): CreativeBackground {
  const r = rec(raw);
  const type = (['paper', 'solid', 'gradient', 'pattern', 'image'] as const).includes(r.type as never) ? (r.type as CreativeBackground['type']) : 'paper';
  return {
    type,
    color: safeColor(r.color, fallbackColor),
    secondaryColor: r.secondaryColor ? safeColor(r.secondaryColor, '#FFFFFF') : null,
    paperKey: safeKey(r.paperKey, 80),
    textureKey: safeKey(r.textureKey, 80),
    patternKey: safeKey(r.patternKey, 80),
    patternPalette: Array.isArray(r.patternPalette) ? r.patternPalette.slice(0, 8).map((c) => safeColor(c, '#C4A16D')) : [],
    imageMediaId: safeRef(r.imageMediaId),
    overlayOpacity: clamp(num(r.overlayOpacity, 0.25), 0, 1),
  };
}

function normalizeInteractiveRefs(raw: unknown, interactiveType: InteractiveObjectType) {
  const r = rec(raw);
  const refs: CreativeInteractiveElement['refs'] = {
    mediaId: safeRef(r.mediaId), voiceMediaId: safeRef(r.voiceMediaId), memoryId: safeRef(r.memoryId),
    milestoneId: safeRef(r.milestoneId), capsuleId: safeRef(r.capsuleId), letterId: safeRef(r.letterId),
  };
  // Sealed capsules carry only an authorized capsule reference; anything else is stripped from document metadata.
  if (interactiveType === 'sealed_capsule') {
    return { capsuleId: refs.capsuleId, mediaId: null, voiceMediaId: null, memoryId: null, milestoneId: null, letterId: null };
  }
  return refs;
}

const SAFE_PATH_RE = /^[MLCQZmlcqz0-9eE.,+\-\s]{1,4000}$/;

export function normalizeElement(raw: unknown, issues?: string[]): { element: CreativeElement; transform: CreativeTransform } | null {
  const r = rec(raw);
  const type = r.type;
  if (typeof type !== 'string' || !['photo', 'text', 'shape', 'sticker', 'tape', 'frame', 'vector', 'interactive', 'video', 'audio'].includes(type)) {
    issues?.push(`Unsupported element type: ${String(type).slice(0, 24)}`);
    return null;
  }
  const transform = normalizeTransform(r.transform ?? r);
  const common = { type } as { type: string };
  switch (type) {
    case 'photo': {
      const cropRaw = r.crop && typeof r.crop === 'object' ? rec(r.crop) : null;
      const focalRaw = r.focalPoint && typeof r.focalPoint === 'object' ? rec(r.focalPoint) : null;
      const element: CreativePhotoElement = {
        type: 'photo', transform,
        mediaId: safeRef(r.mediaId), mediaKind: r.mediaKind === 'video' ? 'video' : 'image',
        caption: r.caption ? str(r.caption, 300) : null, alt: r.alt ? str(r.alt, 300) : null,
        crop: cropRaw ? { x: clamp(num(cropRaw.x, 0), -1, 1), y: clamp(num(cropRaw.y, 0), -1, 1), scale: clamp(num(cropRaw.scale, 1), 1, 6) } : null,
        focalPoint: focalRaw ? { x: clamp(num(focalRaw.x, 0.5), 0, 1), y: clamp(num(focalRaw.y, 0.5), 0, 1) } : null,
        adjustments: normalizeImageAdjustments(r.adjustments),
        filterKey: safeKey(r.filterKey, 80), maskKey: safeKey(r.maskKey, 80, 'rectangle')!,
        frameKey: safeKey(r.frameKey, 80), fit: r.fit === 'contain' ? 'contain' : 'cover',
        cornerRadius: clamp(num(r.cornerRadius, 0), 0, 200), border: normalizeBorder(r.border), shadow: normalizeShadow(r.shadow),
        rotationAdjust: clamp(num(r.rotationAdjust, 0), -360, 360), flipHorizontal: bool(r.flipHorizontal), flipVertical: bool(r.flipVertical),
        memoryId: safeRef(r.memoryId), voiceMediaId: safeRef(r.voiceMediaId), interactive: bool(r.interactive),
        animation: normalizeAnimation(r.animation), lockedAdjustments: bool(r.lockedAdjustments),
      };
      return { element, transform };
    }
    case 'text': {
      const style = normalizeTextStyle(r.style ?? r, num(r.fontSize, 22));
      const element: CreativeTextElement = {
        type: 'text', transform, text: str(r.text, MAX_TEXT_LENGTH), style,
        memoryId: safeRef(r.memoryId), animation: normalizeAnimation(r.animation),
      };
      return { element, transform };
    }
    case 'shape': {
      const shape = (['rect', 'rounded_rect', 'circle', 'oval', 'arch', 'heart', 'line', 'triangle', 'star', 'diamond', 'banner', 'wave', 'torn_paper'] as const).includes(r.shape as never) ? (r.shape as CreativeShapeKind) : 'rect';
      const strokeRaw = r.stroke && typeof r.stroke === 'object' ? rec(r.stroke) : null;
      const element: CreativeShapeElement = {
        type: 'shape', transform, shape, fill: r.fill === null ? null : safeColor(r.fill ?? r.color, '#C4A16D'),
        stroke: strokeRaw ? { color: safeColor(strokeRaw.color, '#624B43'), width: clamp(num(strokeRaw.width, 1), 0, 80) } : null,
        cornerRadius: clamp(num(r.cornerRadius, 0), 0, 300), shadow: normalizeShadow(r.shadow), animation: normalizeAnimation(r.animation),
      };
      return { element, transform };
    }
    case 'sticker':
      return { element: {
        type: 'sticker', transform, assetKey: safeKey(r.assetKey, 80, 'sticker-botanical-sprig')!, tint: r.tint ? safeColor(r.tint, '#B77D79') : null,
        opacity: clamp(num(r.opacity, 1), 0, 1), animation: normalizeAnimation(r.animation),
      }, transform };
    case 'tape':
      return { element: {
        type: 'tape', transform, assetKey: safeKey(r.assetKey, 80, 'tape-linen')!, color: r.color ? safeColor(r.color, '#D9B4A0') : null,
        animation: normalizeAnimation(r.animation),
      }, transform };
    case 'frame':
      return { element: {
        type: 'frame', transform, frameKey: safeKey(r.frameKey, 80, 'frame-champagne')!, mediaId: safeRef(r.mediaId),
        fit: r.fit === 'contain' ? 'contain' : 'cover', cornerRadius: clamp(num(r.cornerRadius, 0), 0, 200), animation: normalizeAnimation(r.animation),
      }, transform };
    case 'vector': {
      const path = typeof r.path === 'string' && SAFE_PATH_RE.test(r.path) ? r.path : '';
      if (!path) { issues?.push('Vector element dropped: invalid path'); return null; }
      const strokeRaw = r.stroke && typeof r.stroke === 'object' ? rec(r.stroke) : null;
      return { element: {
        type: 'vector', transform, path, fill: r.fill === null ? null : safeColor(r.fill ?? '#C4A16D', '#C4A16D'),
        stroke: strokeRaw ? { color: safeColor(strokeRaw.color, '#624B43'), width: clamp(num(strokeRaw.width, 1), 0, 80) } : null,
        animation: normalizeAnimation(r.animation),
      }, transform };
    }
    case 'interactive': {
      const interactiveType = INTERACTIVE_TYPES.includes(r.interactiveType as InteractiveObjectType) ? (r.interactiveType as InteractiveObjectType) : 'postcard';
      const title = str(r.title, 160, 'A little surprise');
      const revealText = interactiveType === 'sealed_capsule' ? null : (r.revealText ? str(r.revealText, 4000) : null);
      return { element: {
        type: 'interactive', transform, interactiveType, title: title || 'A little surprise',
        accessibilityLabel: str(r.accessibilityLabel, 240, title || 'Interactive keepsake'),
        artworkKey: safeKey(r.artworkKey, 80, `interactive-${interactiveType}`)!,
        refs: normalizeInteractiveRefs(r.refs, interactiveType), revealText, animation: normalizeAnimation(r.animation),
      }, transform };
    }
    case 'video':
      return { element: {
        type: 'video', transform, mediaId: safeRef(r.mediaId), posterMediaId: safeRef(r.posterMediaId), memoryId: safeRef(r.memoryId),
        controls: bool(r.controls, true), autoplay: bool(r.autoplay), loop: bool(r.loop), muted: bool(r.muted),
        durationMs: r.durationMs === null || r.durationMs === undefined ? null : clamp(num(r.durationMs, 0), 0, 3_600_000),
        caption: r.caption ? str(r.caption, 300) : null, animation: normalizeAnimation(r.animation),
      }, transform };
    case 'audio':
      return { element: {
        type: 'audio', transform, mediaId: safeRef(r.mediaId ?? r.voiceMediaId), memoryId: safeRef(r.memoryId),
        label: str(r.label, 160, 'Voice memory'), durationMs: r.durationMs === null || r.durationMs === undefined ? null : clamp(num(r.durationMs, 0), 0, 3_600_000),
        waveformSeed: Math.round(clamp(num(r.waveformSeed, 1), 0, 9999)), autoplay: bool(r.autoplay), animation: normalizeAnimation(r.animation),
      }, transform };
    default:
      void common;
      return null;
  }
}

export function normalizeLayer(raw: unknown, index: number, depth: number, issues: string[], seen: Set<string>): CreativeLayer | null {
  const r = rec(raw);
  if (depth > MAX_GROUP_DEPTH) { issues.push('Group depth exceeded; nested group flattened'); return null; }
  let id = typeof r.id === 'string' && ID_RE.test(r.id) ? r.id : newCreativeId('ly');
  if (seen.has(id)) id = newCreativeId('ly');
  seen.add(id);
  const kind = r.kind === 'group' || (Array.isArray(r.children) && r.children.length > 0) ? 'group' : 'element';
  const visible = bool(r.visible, true);
  const locked = bool(r.locked);
  const opacity = clamp(num(r.opacity, 1), 0, 1);
  const blendMode = (['normal', 'multiply', 'screen', 'overlay', 'soft_light'] as const).includes(r.blendMode as never) ? (r.blendMode as CreativeLayer['blendMode']) : 'normal';
  if (kind === 'group') {
    const childrenRaw = Array.isArray(r.children) ? r.children : [];
    const children: CreativeLayer[] = [];
    for (let i = 0; i < Math.min(childrenRaw.length, MAX_LAYERS_PER_PAGE); i++) {
      const child = normalizeLayer(childrenRaw[i], i, depth + 1, issues, seen);
      if (child) children.push(child);
    }
    if (!children.length) return null;
    return { id, name: str(r.name, 80, `Group ${index + 1}`) || `Group ${index + 1}`, kind: 'group', visible, locked, opacity, blendMode, element: null, children };
  }
  const normalized = normalizeElement(r.element ?? r, issues);
  if (!normalized) return null;
  const defaultName = normalized.element.type[0]!.toUpperCase() + normalized.element.type.slice(1);
  return {
    id, name: str(r.name, 80, defaultName) || defaultName, kind: 'element', visible, locked, opacity, blendMode,
    element: normalized.element, children: [],
  };
}

export function countLayers(layers: CreativeLayer[]): number {
  return layers.reduce((sum, layer) => sum + 1 + countLayers(layer.children), 0);
}

export function normalizeCreativeDocument(raw: unknown, options: { id?: string; title?: string; kind?: CreativeDocumentKind } = {}): { document: CreativeDocument; issues: string[] } {
  const issues: string[] = [];
  const source = rec(raw);
  const kind = KIND_VALUES.includes(source.kind as CreativeDocumentKind) ? (source.kind as CreativeDocumentKind) : (options.kind ?? 'scrapbook');
  const canvasRaw = rec(source.canvas);
  const preset = CANVAS_PRESETS[String(canvasRaw.presetKey ?? '')] ?? null;
  const aspect = ASPECT_VALUES.includes(canvasRaw.aspect as CreativeAspectKey) ? (canvasRaw.aspect as CreativeAspectKey) : (preset?.aspect ?? 'custom');
  const width = clamp(num(canvasRaw.width, preset?.width ?? 360), MIN_CANVAS_SIDE, MAX_CANVAS_SIDE);
  const height = clamp(num(canvasRaw.height, preset?.height ?? 480), MIN_CANVAS_SIDE, MAX_CANVAS_SIDE);
  const canvasBackground = normalizeBackground(source.canvas ? canvasRaw.background : null, '#FAF3EA');
  const canvas: CreativeCanvas = { presetKey: str(canvasRaw.presetKey, 40, preset?.key ?? 'custom'), aspect, width, height, unit: 'pt', background: canvasBackground };

  const pagesRaw = Array.isArray(source.pages) ? source.pages : [];
  if (pagesRaw.length === 0) issues.push('Document had no pages; created an empty page');
  if (pagesRaw.length > MAX_CREATIVE_PAGES) issues.push(`Pages truncated to ${MAX_CREATIVE_PAGES}`);
  const pageIds = new Set<string>();
  const pages: CreativePage[] = [];
  for (let i = 0; i < Math.min(pagesRaw.length, MAX_CREATIVE_PAGES); i++) {
    const pr = rec(pagesRaw[i]);
    let pageId = typeof pr.id === 'string' && ID_RE.test(pr.id) ? pr.id : newCreativeId('pg');
    if (pageIds.has(pageId)) pageId = newCreativeId('pg');
    pageIds.add(pageId);
    const layersRaw = Array.isArray(pr.layers) ? pr.layers : [];
    if (layersRaw.length > MAX_LAYERS_PER_PAGE) issues.push(`Page ${i + 1} truncated to ${MAX_LAYERS_PER_PAGE} layers`);
    const seen = new Set<string>();
    const layers: CreativeLayer[] = [];
    for (let li = 0; li < Math.min(layersRaw.length, MAX_LAYERS_PER_PAGE); li++) {
      const layer = normalizeLayer(layersRaw[li], li, 0, issues, seen);
      if (layer) layers.push(layer);
    }
    pages.push({
      id: pageId, name: str(pr.name, 80, `Page ${i + 1}`) || `Page ${i + 1}`, index: i,
      background: normalizeBackground(pr.background, canvasBackground.color), layers,
      transitionKey: safeKey(pr.transitionKey, 80), bookmarked: bool(pr.bookmarked), interactive: bool(pr.interactive),
    });
  }
  if (!pages.length) {
    pages.push({ id: newCreativeId('pg'), name: 'Page 1', index: 0, background: canvasBackground, layers: [], transitionKey: null, bookmarked: false, interactive: false });
  }
  pages.forEach((p, i) => { p.index = i; });
  if (countLayers(pages.flatMap((p) => p.layers)) > MAX_LAYERS_PER_PAGE) issues.push('Document layer count exceeds recommended page budget');

  const metaRaw = rec(source.metadata);
  const tplRaw = metaRaw.template && typeof metaRaw.template === 'object' ? rec(metaRaw.template) : null;
  const srcRaw = metaRaw.source && typeof metaRaw.source === 'object' ? rec(metaRaw.source) : null;
  const metadata: CreativeDocumentMetadata = {
    createdAt: Math.round(num(metaRaw.createdAt, Date.now())),
    updatedAt: Math.round(num(metaRaw.updatedAt, Date.now())),
    description: metaRaw.description ? str(metaRaw.description, 2000) : null,
    language: str(metaRaw.language, 12, 'en') || 'en',
    rtl: bool(metaRaw.rtl),
    tags: Array.isArray(metaRaw.tags) ? metaRaw.tags.filter((t) => typeof t === 'string').slice(0, 30).map((t) => String(t).slice(0, 40)) : [],
    template: tplRaw && safeKey(tplRaw.key) ? { key: String(tplRaw.key), version: Math.max(1, Math.round(num(tplRaw.version, 1))), category: safeKey(tplRaw.category, 80) } : null,
    source: srcRaw ? {
      type: (['blank', 'template', 'photos', 'memory', 'album', 'milestone', 'scrapbook', 'project'] as const).includes(srcRaw.type as never) ? (srcRaw.type as CreativeSourceRef['type']) : 'blank',
      id: safeRef(srcRaw.id),
    } : null,
  };
  const exportRaw = rec(source.exportSettings);
  const formatsAllowed = ['pdf', 'png', 'jpeg', 'mp4', 'json'] as const;
  type ExportFormat = CreativeExportSettings['formats'][number];
  const formats: ExportFormat[] = Array.isArray(exportRaw.formats)
    ? exportRaw.formats.filter((f): f is ExportFormat => formatsAllowed.includes(f as never)).slice(0, 5)
    : ['pdf', 'png', 'jpeg'];
  const defaultFormat = formatsAllowed.includes(exportRaw.defaultFormat as never) ? (exportRaw.defaultFormat as CreativeExportSettings['defaultFormat']) : 'pdf';
  const exportSettings: CreativeExportSettings = {
    formats: formats.length ? [...new Set(formats)] : ['pdf', 'png', 'jpeg'],
    defaultFormat: formats.includes(defaultFormat) ? defaultFormat : (formats[0] ?? 'pdf'),
    aspect: ASPECT_VALUES.includes(exportRaw.aspect as CreativeAspectKey) ? (exportRaw.aspect as CreativeAspectKey) : aspect,
    resolution: (['720p', '1080p', '4k', 'print'] as const).includes(exportRaw.resolution as never) ? (exportRaw.resolution as CreativeExportSettings['resolution']) : (kind === 'film' ? '1080p' : 'print'),
    dpi: Math.round(clamp(num(exportRaw.dpi, kind === 'film' ? 72 : 300), 72, 600)),
    quality: clamp(num(exportRaw.quality, 0.92), 0.3, 1),
    includeBleed: bool(exportRaw.includeBleed), includeSafeArea: bool(exportRaw.includeSafeArea, true), transparentBackground: bool(exportRaw.transparentBackground),
  };

  const document: CreativeDocument = {
    schemaVersion: CREATIVE_SCHEMA_VERSION,
    id: typeof source.id === 'string' && ID_RE.test(source.id) ? source.id : (options.id ?? newCreativeId('cd')),
    kind, title: str(source.title, 160, options.title ?? 'Untitled design') || options.title || 'Untitled design',
    metadata, canvas, pages, exportSettings, version: Math.max(1, Math.round(num(source.version, 1))),
  };
  return { document, issues };
}

export function assertValidCreativeDocument(raw: unknown): CreativeDocument {
  if (!raw || typeof raw !== 'object') throw new Error('Creative document must be an object');
  return normalizeCreativeDocument(raw).document;
}

export function createBlankLayer(element: CreativeElement, name?: string): CreativeLayer {
  return {
    id: newCreativeId('ly'), name: name ?? (element.type[0]!.toUpperCase() + element.type.slice(1)), kind: 'element',
    visible: true, locked: false, opacity: 1, blendMode: 'normal', element, children: [],
  };
}

export function createTextElement(text: string, overrides: Partial<Omit<CreativeTextElement, 'type' | 'style' | 'transform'>> & { style?: Partial<CreativeTextStyle>; transform?: Partial<CreativeTransform> } = {}): CreativeTextElement {
  const { style, transform, ...rest } = overrides;
  return {
    type: 'text', transform: normalizeTransform(transform ?? { x: 0.12, y: 0.36, width: 0.76, height: 0.16 }),
    text: text.slice(0, MAX_TEXT_LENGTH), style: defaultTextStyle(style ?? {}), memoryId: rest.memoryId ?? null,
    animation: rest.animation ?? null,
  };
}

export function createPhotoElement(mediaId: string | null, overrides: Partial<Omit<CreativePhotoElement, 'type' | 'transform'>> & { transform?: Partial<CreativeTransform> } = {}): CreativePhotoElement {
  return {
    type: 'photo', transform: normalizeTransform(overrides.transform ?? { x: 0.08, y: 0.08, width: 0.84, height: 0.56 }),
    mediaId, mediaKind: overrides.mediaKind ?? 'image', caption: overrides.caption ?? null, alt: overrides.alt ?? null,
    crop: overrides.crop ?? null, focalPoint: overrides.focalPoint ?? { x: 0.5, y: 0.5 },
    adjustments: normalizeImageAdjustments(overrides.adjustments), filterKey: overrides.filterKey ?? null,
    maskKey: overrides.maskKey ?? 'rectangle', frameKey: overrides.frameKey ?? null, fit: overrides.fit ?? 'cover',
    cornerRadius: overrides.cornerRadius ?? 0, border: overrides.border ?? null, shadow: overrides.shadow ?? null,
    rotationAdjust: overrides.rotationAdjust ?? 0, flipHorizontal: overrides.flipHorizontal ?? false, flipVertical: overrides.flipVertical ?? false,
    memoryId: overrides.memoryId ?? null, voiceMediaId: overrides.voiceMediaId ?? null, interactive: overrides.interactive ?? false,
    animation: overrides.animation ?? null, lockedAdjustments: overrides.lockedAdjustments ?? false,
  };
}

export function createBlankCreativeDocument(input: {
  id?: string; kind?: CreativeDocumentKind; title?: string; presetKey?: string; width?: number; height?: number;
  aspect?: CreativeAspectKey; background?: Partial<CreativeBackground>; template?: CreativeTemplateRef | null;
  source?: CreativeSourceRef | null; rtl?: boolean;
} = {}): CreativeDocument {
  const preset = CANVAS_PRESETS[input.presetKey ?? 'scrapbook'] ?? CANVAS_PRESETS.scrapbook!;
  const width = clamp(input.width ?? preset.width, MIN_CANVAS_SIDE, MAX_CANVAS_SIDE);
  const height = clamp(input.height ?? preset.height, MIN_CANVAS_SIDE, MAX_CANVAS_SIDE);
  const now = Date.now();
  const background = normalizeBackground({ type: 'paper', color: '#FAF3EA', paperKey: 'paper-ivory', ...input.background });
  const page: CreativePage = { id: newCreativeId('pg'), name: 'Page 1', index: 0, background, layers: [], transitionKey: null, bookmarked: false, interactive: false };
  return {
    schemaVersion: CREATIVE_SCHEMA_VERSION, id: input.id ?? newCreativeId('cd'), kind: input.kind ?? 'scrapbook', title: input.title ?? 'Untitled design',
    metadata: {
      createdAt: now, updatedAt: now, description: null, language: input.rtl ? 'ar' : 'en', rtl: Boolean(input.rtl), tags: [],
      template: input.template ?? null, source: input.source ?? { type: 'blank', id: null },
    },
    canvas: { presetKey: input.presetKey ?? 'scrapbook', aspect: input.aspect ?? preset.aspect, width, height, unit: 'pt', background },
    pages: [page],
    exportSettings: {
      formats: ['pdf', 'png', 'jpeg'], defaultFormat: 'pdf', aspect: input.aspect ?? preset.aspect,
      resolution: 'print', dpi: 300, quality: 0.92, includeBleed: false, includeSafeArea: true, transparentBackground: false,
    },
    version: 1,
  };
}

/* ------------------------------------------------------------------------------------------------------------
 * Legacy scrapbook v1 interoperability
 * ---------------------------------------------------------------------------------------------------------- */

export function fromScrapbookDocument(legacy: Partial<LegacyPageDocument> | null | undefined, options: { id?: string; title?: string; kind?: CreativeDocumentKind; pageSize?: { width: number; height: number }; template?: CreativeTemplateRef | null } = {}): CreativeDocument {
  const raw = legacy && typeof legacy === 'object' ? legacy : {};
  const legacyElements = Array.isArray(raw.elements) ? raw.elements : [];
  const width = options.pageSize?.width ?? 360;
  const height = options.pageSize?.height ?? 480;
  const layers: CreativeLayer[] = [];
  const orderedLegacy = [...legacyElements].sort((a, b) => Number((a as unknown as Record<string, unknown>).z ?? 0) - Number((b as unknown as Record<string, unknown>).z ?? 0));
  for (const el of orderedLegacy) {
    if (!el || typeof el !== 'object') continue;
    const e = el as LegacyPageElement & Record<string, unknown>;
    const transform = normalizeTransform({ x: e.x, y: e.y, width: e.w, height: e.h, rotation: e.rotation });
    let normalized: { element: CreativeElement } | null = null;
    if (e.type === 'text') {
      const family = e.fontFamily === 'sans' ? 'jakarta' : e.fontFamily === 'hand' ? 'cormorant' : 'cormorant';
      const element = createTextElement(e.text ?? '', {
        transform,
        style: {
          fontKey: family, fontFamily: family === 'jakarta' ? 'PlusJakartaSans_500Medium' : 'CormorantGaramond_600SemiBold',
          fontSize: e.fontSize ?? 18, fontWeight: e.fontWeight ?? 'regular', fontStyle: e.fontStyle === 'italic' ? 'italic' : 'normal',
          color: safeColor(e.color, '#4C3B32'), align: e.align ?? 'left', lineHeight: e.lineSpacing ?? 1.25,
          background: e.background ?? null, cornerRadius: e.cornerRadius ?? 0,
        },
      });
      normalized = { element };
    } else if (e.type === 'photo') {
      const rawNormalized = normalizeElement({
        type: 'photo', transform, mediaId: e.mediaId ?? null, mediaKind: e.mediaKind ?? 'image', caption: e.caption ?? null,
        alt: e.alt ?? null, crop: e.crop ?? null, frameKey: e.frameKey ?? null, memoryId: e.memoryId ?? null,
        voiceMediaId: e.voiceMediaId ?? null, maskKey: 'rectangle', cornerRadius: e.cornerRadius ?? 0,
      });
      normalized = rawNormalized;
    } else if (e.type === 'sticker') {
      normalized = normalizeElement({ type: 'sticker', transform, assetKey: e.assetKey ?? 'sticker-botanical-sprig' });
    } else if (e.type === 'tape') {
      normalized = normalizeElement({ type: 'tape', transform, assetKey: e.assetKey ?? 'tape-linen' });
    } else if (e.type === 'frame') {
      normalized = normalizeElement({ type: 'frame', transform, frameKey: e.frameKey ?? 'frame-champagne', mediaId: e.mediaId ?? null });
    } else if (e.type === 'shape' || e.type === 'line') {
      const shape = e.type === 'line' ? 'line' : (['rect', 'rounded_rect', 'circle', 'oval', 'arch', 'heart', 'line', 'triangle', 'star', 'diamond'].includes(String(e.shape)) ? e.shape : 'rect');
      normalized = normalizeElement({ type: 'shape', transform, shape, fill: e.type === 'line' ? null : (e.color ?? '#C4A16D'), stroke: e.type === 'line' ? { color: e.color ?? '#C4A16D', width: Math.max(1, (e.h ?? 0.01) * 100) } : null, cornerRadius: e.cornerRadius ?? 0 });
    }
    if (!normalized) continue;
    const layer = createBlankLayer(normalized.element, e.alt ?? e.caption ?? undefined);
    layer.id = typeof e.id === 'string' && ID_RE.test(e.id) ? e.id : newCreativeId('ly');
    layer.opacity = clamp(num(e.opacity, 1), 0, 1);
    layer.locked = bool(e.locked);
    layers.push(layer);
  }
  const background = normalizeBackground({ type: 'paper', color: '#FAF3EA', paperKey: String(raw.backgroundKey ?? 'paper-ivory'), ...(raw.backgroundTint ? { color: raw.backgroundTint } : {}) });
  const doc = createBlankCreativeDocument({
    id: options.id, kind: options.kind ?? 'scrapbook', title: options.title ?? 'Scrapbook', width, height,
    aspect: width === height ? '1:1' : width > height ? '4:3' : 'custom',
    background, template: options.template ?? null,
  });
  doc.pages[0]!.background = background;
  doc.pages[0]!.layers = layers;
  return normalizeCreativeDocument(doc).document;
}

export function toScrapbookDocument(document: CreativeDocument, pageIndex = 0): LegacyPageDocument {
  const page = document.pages[pageIndex] ?? document.pages[0];
  const elements: LegacyPageElement[] = [];
  const walk = (layers: CreativeLayer[]) => {
    for (const layer of layers) {
      if (!layer.visible) continue;
      if (layer.kind === 'group') { walk(layer.children); continue; }
      const el = layer.element;
      if (!el) continue;
      const t = 'transform' in el ? el.transform : null;
      if (!t) continue;
      const base = { id: layer.id.slice(0, 48), x: t.x, y: t.y, w: t.width, h: t.height, rotation: t.rotation, z: elements.length, opacity: layer.opacity, locked: layer.locked };
      if (el.type === 'photo') {
        elements.push({ ...base, type: 'photo', mediaId: el.mediaId, mediaKind: el.mediaKind, caption: el.caption, alt: el.alt, crop: el.crop, frameKey: el.frameKey, memoryId: el.memoryId, voiceMediaId: el.voiceMediaId, cornerRadius: el.cornerRadius, decorative: false });
      } else if (el.type === 'text') {
        elements.push({ ...base, type: 'text', text: el.text, fontFamily: el.style.fontKey === 'jakarta' ? 'sans' : el.style.fontKey === 'cormorant' ? 'serif' : 'hand', fontSize: el.style.fontSize, fontWeight: el.style.fontWeight, fontStyle: el.style.fontStyle, lineSpacing: el.style.lineHeight, color: el.style.color, align: el.style.align === 'justify' ? 'left' : el.style.align, background: el.style.background, cornerRadius: el.style.cornerRadius });
      } else if (el.type === 'sticker') elements.push({ ...base, type: 'sticker', assetKey: el.assetKey, decorative: true });
      else if (el.type === 'tape') elements.push({ ...base, type: 'tape', assetKey: el.assetKey, decorative: true });
      else if (el.type === 'frame') elements.push({ ...base, type: 'frame', frameKey: el.frameKey, mediaId: el.mediaId });
      else if (el.type === 'shape') elements.push({ ...base, type: el.shape === 'line' ? 'line' : 'shape', shape: el.shape === 'rounded_rect' ? 'rect' : el.shape === 'line' ? 'line' : el.shape === 'triangle' || el.shape === 'star' || el.shape === 'diamond' || el.shape === 'banner' || el.shape === 'wave' || el.shape === 'torn_paper' ? 'rect' : el.shape, color: el.fill ?? el.stroke?.color ?? '#C4A16D', cornerRadius: el.cornerRadius });
    }
  };
  walk(page?.layers ?? []);
  return { schemaVersion: 1, backgroundKey: String(page?.background.paperKey ?? 'paper-default'), backgroundTint: page?.background.color && /^#[0-9a-f]{6}$/i.test(page.background.color) ? page.background.color : null, elements };
}

/* ------------------------------------------------------------------------------------------------------------
 * Layer editing operations (immutable)
 * ---------------------------------------------------------------------------------------------------------- */

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

function walkLayers(layers: CreativeLayer[], visitor: (layer: CreativeLayer, parent: CreativeLayer[], index: number) => boolean | void): void {
  for (let i = 0; i < layers.length; i++) {
    const layer = layers[i]!;
    const stop = visitor(layer, layers, i) === false;
    if (!stop && layer.children.length) walkLayers(layer.children, visitor);
  }
}

export function allLayers(layers: CreativeLayer[]): CreativeLayer[] {
  const out: CreativeLayer[] = [];
  walkLayers(layers, (layer) => { out.push(layer); });
  return out;
}

export function findLayer(document: CreativeDocument, pageId: string, layerId: string): CreativeLayer | null {
  const page = document.pages.find((p) => p.id === pageId);
  if (!page) return null;
  let found: CreativeLayer | null = null;
  walkLayers(page.layers, (layer) => { if (layer.id === layerId) { found = layer; return false; } });
  return found;
}

export function getPage(document: CreativeDocument, pageId: string): CreativePage | null {
  return document.pages.find((p) => p.id === pageId) ?? null;
}

export function withUpdatedPage(document: CreativeDocument, pageId: string, updater: (page: CreativePage) => CreativePage): CreativeDocument {
  return { ...document, pages: document.pages.map((page) => (page.id === pageId ? updater(clone(page)) : page)) };
}

/** Applies an updater to a layer (searching nested groups) and returns a new document. */
export function updateLayer(document: CreativeDocument, pageId: string, layerId: string, updater: (layer: CreativeLayer) => CreativeLayer): CreativeDocument {
  return withUpdatedPage(document, pageId, (page) => {
    const visit = (layers: CreativeLayer[]): CreativeLayer[] => layers.map((layer) => {
      if (layer.id === layerId) return updater(layer);
      if (layer.children.length) return { ...layer, children: visit(layer.children) };
      return layer;
    });
    return { ...page, layers: visit(page.layers) };
  });
}

export function addLayer(document: CreativeDocument, pageId: string, layer: CreativeLayer, target: 'front' | 'back' = 'front'): CreativeDocument {
  return withUpdatedPage(document, pageId, (page) => ({
    ...page, layers: target === 'front' ? [...page.layers, layer] : [layer, ...page.layers],
  }));
}

export function removeLayers(document: CreativeDocument, pageId: string, layerIds: string[]): CreativeDocument {
  const remove = new Set(layerIds);
  return withUpdatedPage(document, pageId, (page) => ({
    ...page,
    layers: (function prune(layers: CreativeLayer[]): CreativeLayer[] {
      return layers.filter((l) => !remove.has(l.id)).map((l) => ({ ...l, children: prune(l.children) }));
    })(page.layers),
  }));
}

export function duplicateLayers(document: CreativeDocument, pageId: string, layerIds: string[], offset = 0.03): { document: CreativeDocument; newIds: string[] } {
  const keep = new Set(layerIds);
  const newIds: string[] = [];
  const regen = (layer: CreativeLayer): CreativeLayer => {
    const id = newCreativeId('ly');
    newIds.push(id);
    if (layer.kind === 'group') return { ...clone(layer), id, children: layer.children.map(regen) };
    const el = clone(layer.element!);
    const t = el.transform;
    t.x = clamp(t.x + offset, 0, 1 - t.width);
    t.y = clamp(t.y + offset, 0, 1 - t.height);
    return { ...clone(layer), id, element: el };
  };
  const inserted: CreativeLayer[] = [];
  const visit = (layers: CreativeLayer[]): CreativeLayer[] => {
    const next: CreativeLayer[] = [];
    for (const layer of layers) {
      if (keep.has(layer.id)) {
        next.push(layer);
        const copy = regen(layer);
        next.push(copy);
        inserted.push(copy);
      } else {
        next.push(layer.children.length ? { ...layer, children: visit(layer.children) } : layer);
      }
    }
    return next;
  };
  const next = withUpdatedPage(document, pageId, (page) => ({ ...page, layers: visit(page.layers) }));
  return { document: next, newIds };
}

export function reorderLayer(document: CreativeDocument, pageId: string, layerId: string, direction: 'front' | 'back' | 'forward' | 'backward'): CreativeDocument {
  return withUpdatedPage(document, pageId, (page) => {
    const move = (layers: CreativeLayer[]): { layers: CreativeLayer[]; moved: boolean } => {
      const index = layers.findIndex((l) => l.id === layerId);
      if (index >= 0) {
        const list = [...layers];
        const [item] = list.splice(index, 1);
        const target = direction === 'front' ? list.length : direction === 'back' ? 0 : direction === 'forward' ? Math.min(list.length, index + 1) : Math.max(0, index - 1);
        list.splice(target, 0, item!);
        return { layers: list, moved: true };
      }
      for (let i = 0; i < layers.length; i++) {
        if (!layers[i]!.children.length) continue;
        const result = move(layers[i]!.children);
        if (result.moved) return { layers: layers.map((l, idx) => (idx === i ? { ...l, children: result.layers } : l)), moved: true };
      }
      return { layers, moved: false };
    };
    return { ...page, layers: move(page.layers).layers };
  });
}

export function setLayerLocked(document: CreativeDocument, pageId: string, layerId: string, locked: boolean): CreativeDocument {
  return updateLayer(document, pageId, layerId, (layer) => ({ ...layer, locked }));
}

export function setLayerVisible(document: CreativeDocument, pageId: string, layerId: string, visible: boolean): CreativeDocument {
  return updateLayer(document, pageId, layerId, (layer) => ({ ...layer, visible }));
}

export function renameLayer(document: CreativeDocument, pageId: string, layerId: string, name: string): CreativeDocument {
  return updateLayer(document, pageId, layerId, (layer) => ({ ...layer, name: name.trim().slice(0, 80) || layer.name }));
}

/** Groups layers that share a parent; children keep page-normalised coordinates. */
export function groupLayers(document: CreativeDocument, pageId: string, layerIds: string[], name = 'Group'): { document: CreativeDocument; groupId: string | null } {
  const keep = new Set(layerIds);
  if (keep.size < 1) return { document, groupId: null };
  let groupId: string | null = null;
  const group = (layers: CreativeLayer[]): { layers: CreativeLayer[]; done: boolean } => {
    const matching = layers.filter((l) => keep.has(l.id));
    if (matching.length === keep.size && matching.length > 0) {
      groupId = newCreativeId('grp');
      const index = layers.findIndex((l) => keep.has(l.id));
      const remaining = layers.filter((l) => !keep.has(l.id));
      const node: CreativeLayer = { id: groupId, name: name.slice(0, 80) || 'Group', kind: 'group', visible: true, locked: false, opacity: 1, blendMode: 'normal', element: null, children: matching };
      remaining.splice(Math.max(0, index), 0, node);
      return { layers: remaining, done: true };
    }
    let done = false;
    const next = layers.map((layer) => {
      if (done || !layer.children.length) return layer;
      const result = group(layer.children);
      if (result.done) { done = true; return { ...layer, children: result.layers }; }
      return layer;
    });
    return { layers: next, done };
  };
  const result = group([...document.pages.find((p) => p.id === pageId)?.layers ?? []]);
  if (!result.done) return { document, groupId: null };
  return { document: withUpdatedPage(document, pageId, (page) => ({ ...page, layers: result.layers })), groupId };
}

export function ungroupLayer(document: CreativeDocument, pageId: string, groupId: string): CreativeDocument {
  return withUpdatedPage(document, pageId, (page) => {
    const visit = (layers: CreativeLayer[]): CreativeLayer[] => layers.flatMap((layer) => {
      if (layer.id === groupId && layer.kind === 'group') return layer.children;
      return [{ ...layer, children: layer.children.length ? visit(layer.children) : layer.children }];
    });
    return { ...page, layers: visit(page.layers) };
  });
}

/** Translates a layer or group by normalised delta, clamped to the page. */
export function translateLayerComplex(layer: CreativeLayer, dx: number, dy: number): CreativeLayer {
  if (layer.kind === 'group') return { ...layer, children: layer.children.map((c) => translateLayerComplex(c, dx, dy)) };
  const el = clone(layer.element!);
  const t = el.transform;
  t.x = clamp(t.x + dx, 0, 1 - t.width);
  t.y = clamp(t.y + dy, 0, 1 - t.height);
  return { ...layer, element: el };
}

export function updateLayerTransform(document: CreativeDocument, pageId: string, layerId: string, patch: Partial<CreativeTransform>): CreativeDocument {
  return updateLayer(document, pageId, layerId, (layer) => {
    if (layer.kind === 'group') {
      const bounds = layerBounds(layer);
      if (!bounds) return layer;
      const next = normalizeTransform({ ...bounds, ...patch });
      const sx = bounds.width > 0 ? next.width / bounds.width : 1;
      const sy = bounds.height > 0 ? next.height / bounds.height : 1;
      const scaleLayer = (child: CreativeLayer): CreativeLayer => {
        if (child.kind === 'group') return { ...child, children: child.children.map(scaleLayer) };
        const el = clone(child.element!);
        const t = el.transform;
        t.x = clamp(next.x + (t.x - bounds.x) * sx, 0, 1 - t.width * sx);
        t.y = clamp(next.y + (t.y - bounds.y) * sy, 0, 1 - t.height * sy);
        t.width = clamp(t.width * sx, 0.005, 1);
        t.height = clamp(t.height * sy, 0.005, 1);
        return { ...child, element: el };
      };
      return { ...layer, children: layer.children.map(scaleLayer) };
    }
    const el = clone(layer.element!);
    el.transform = normalizeTransform({ ...el.transform, ...patch, width: patch.width ?? el.transform.width, height: patch.height ?? el.transform.height });
    return { ...layer, element: el };
  });
}

/* ------------------------------------------------------------------------------------------------------------
 * Geometry, hit testing and snapping
 * ---------------------------------------------------------------------------------------------------------- */

export function layerBounds(layer: CreativeLayer): { x: number; y: number; width: number; height: number } | null {
  if (layer.kind === 'element') {
    if (!layer.element) return null;
    const t = layer.element.transform;
    return { x: t.x, y: t.y, width: t.width, height: t.height };
  }
  const boxes = layer.children.map((c) => layerBounds(c)).filter((b): b is NonNullable<typeof b> => Boolean(b));
  if (!boxes.length) return null;
  const minX = Math.min(...boxes.map((b) => b.x));
  const minY = Math.min(...boxes.map((b) => b.y));
  const maxX = Math.max(...boxes.map((b) => b.x + b.width));
  const maxY = Math.max(...boxes.map((b) => b.y + b.height));
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

export interface EffectiveLayer { layer: CreativeLayer; path: string[]; visible: boolean; locked: boolean; hiddenByAncestor: boolean; lockedByAncestor: boolean; z: number }

/** Flattens layers with inherited visibility/locking and paint order (bottom → top). */
export function flattenEffectiveLayers(layers: CreativeLayer[], parentVisible = true, parentLocked = false, path: string[] = []): EffectiveLayer[] {
  const out: EffectiveLayer[] = [];
  let z = 0;
  const visit = (list: CreativeLayer[], visible: boolean, locked: boolean, trail: string[]) => {
    for (const layer of list) {
      const ownVisible = visible && layer.visible;
      const ownLocked = locked || layer.locked;
      out.push({ layer, path: trail, visible: ownVisible, locked: ownLocked, hiddenByAncestor: visible !== layer.visible && !visible, lockedByAncestor: locked !== layer.locked && locked, z: z++ });
      if (layer.children.length) visit(layer.children, ownVisible, ownLocked, [...trail, layer.id]);
    }
  };
  visit(layers, parentVisible, parentLocked, path);
  return out;
}

export function hitTestPage(page: CreativePage, point: { x: number; y: number }, canvas: { width: number; height: number }, options: { includeHidden?: boolean; includeLocked?: boolean; includeGroups?: boolean } = {}): { layer: CreativeLayer; path: string[] } | null {
  const effective = flattenEffectiveLayers(page.layers);
  // Topmost first.
  for (let i = effective.length - 1; i >= 0; i--) {
    const item = effective[i]!;
    if (!item.layer.visible && !options.includeHidden) continue;
    if (item.layer.kind === 'group') {
      if (!options.includeGroups) continue;
      const b = layerBounds(item.layer);
      if (!b) continue;
      if (point.x >= b.x && point.x <= b.x + b.width && point.y >= b.y && point.y <= b.y + b.height) return { layer: item.layer, path: item.path };
      continue;
    }
    const el = item.layer.element;
    if (!el) continue;
    const t = el.transform;
    // Convert to page-design pixel space so rotation is accurate for non-square pages.
    const W = canvas.width; const H = canvas.height;
    const cx = (t.x + t.width / 2) * W; const cy = (t.y + t.height / 2) * H;
    const px = point.x * W; const py = point.y * H;
    const angle = (-t.rotation * Math.PI) / 180;
    const dx = px - cx; const dy = py - cy;
    const rx = dx * Math.cos(angle) - dy * Math.sin(angle);
    const ry = dx * Math.sin(angle) + dy * Math.cos(angle);
    if (Math.abs(rx) <= (t.width * W) / 2 && Math.abs(ry) <= (t.height * H) / 2) return { layer: item.layer, path: item.path };
  }
  return null;
}

export interface SnapGuide { axis: 'x' | 'y'; at: number; kind: 'edge' | 'center' | 'page'; sourceId: string | null }

export function snapTransform(page: CreativePage, movingLayerId: string, proposed: CreativeTransform, threshold = 0.012): { transform: CreativeTransform; guides: SnapGuide[] } {
  const transform = { ...proposed };
  const myXs = [transform.x, transform.x + transform.width / 2, transform.x + transform.width];
  const myYs = [transform.y, transform.y + transform.height / 2, transform.y + transform.height];
  const xTargets: { at: number; kind: SnapGuide['kind']; sourceId: string | null }[] = [
    { at: 0, kind: 'page', sourceId: null }, { at: 0.5, kind: 'page', sourceId: null }, { at: 1, kind: 'page', sourceId: null },
  ];
  const yTargets: typeof xTargets = [
    { at: 0, kind: 'page', sourceId: null }, { at: 0.5, kind: 'page', sourceId: null }, { at: 1, kind: 'page', sourceId: null },
  ];
  for (const item of flattenEffectiveLayers(page.layers)) {
    if (item.layer.id === movingLayerId || item.layer.kind === 'group' || item.path.includes(movingLayerId)) continue;
    const b = layerBounds(item.layer);
    if (!b) continue;
    xTargets.push({ at: b.x, kind: 'edge', sourceId: item.layer.id }, { at: b.x + b.width / 2, kind: 'center', sourceId: item.layer.id }, { at: b.x + b.width, kind: 'edge', sourceId: item.layer.id });
    yTargets.push({ at: b.y, kind: 'edge', sourceId: item.layer.id }, { at: b.y + b.height / 2, kind: 'center', sourceId: item.layer.id }, { at: b.y + b.height, kind: 'edge', sourceId: item.layer.id });
  }
  const guides: SnapGuide[] = [];
  const snapAxis = (axis: 'x' | 'y', values: number[], targets: typeof xTargets, apply: (delta: number) => void) => {
    let best: { delta: number; at: number; kind: SnapGuide['kind']; sourceId: string | null } | null = null;
    for (const target of targets) {
      for (const value of values) {
        const delta = target.at - value;
        if (Math.abs(delta) <= threshold && (!best || Math.abs(delta) < Math.abs(best.delta))) best = { delta, ...target };
      }
    }
    if (!best) return;
    apply(best.delta);
    const existing = guides.find((g) => g.axis === axis && g.at === best!.at);
    if (!existing) guides.push({ axis, at: best.at, kind: best.kind, sourceId: best.sourceId });
  };
  snapAxis('x', myXs, xTargets, (delta) => { transform.x = clamp(transform.x + delta, 0, 1 - transform.width); });
  snapAxis('y', myYs, yTargets, (delta) => { transform.y = clamp(transform.y + delta, 0, 1 - transform.height); });
  return { transform, guides };
}

export function alignLayers(document: CreativeDocument, pageId: string, layerIds: string[], alignment: 'left' | 'center' | 'right' | 'top' | 'middle' | 'bottom'): CreativeDocument {
  const page = getPage(document, pageId);
  if (!page) return document;
  const bounds = layerIds.map((id) => ({ id, bounds: layerBounds(findLayer(document, pageId, id) ?? { kind: 'element', id: '', name: '', visible: true, locked: false, opacity: 1, blendMode: 'normal', element: null, children: [] }) })).filter((x) => x.bounds);
  if (bounds.length < 2) return document;
  const minX = Math.min(...bounds.map((b) => b.bounds!.x)); const maxX = Math.max(...bounds.map((b) => b.bounds!.x + b.bounds!.width));
  const minY = Math.min(...bounds.map((b) => b.bounds!.y)); const maxY = Math.max(...bounds.map((b) => b.bounds!.y + b.bounds!.height));
  let next = document;
  for (const { id, bounds: b } of bounds) {
    const box = b!;
    const dx = alignment === 'left' ? minX - box.x : alignment === 'center' ? (minX + maxX) / 2 - (box.x + box.width / 2) : alignment === 'right' ? maxX - (box.x + box.width) : 0;
    const dy = alignment === 'top' ? minY - box.y : alignment === 'middle' ? (minY + maxY) / 2 - (box.y + box.height / 2) : alignment === 'bottom' ? maxY - (box.y + box.height) : 0;
    next = updateLayer(next, pageId, id, (layer) => translateLayerComplex(layer, dx, dy));
  }
  return next;
}

export function distributeLayers(document: CreativeDocument, pageId: string, layerIds: string[], axis: 'horizontal' | 'vertical'): CreativeDocument {
  const entries = layerIds.map((id) => ({ id, bounds: layerBounds(findLayer(document, pageId, id) ?? { kind: 'element', id: '', name: '', visible: true, locked: false, opacity: 1, blendMode: 'normal', element: null, children: [] }) }))
    .filter((x): x is { id: string; bounds: { x: number; y: number; width: number; height: number } } => Boolean(x.bounds));
  if (entries.length < 3) return document;
  entries.sort((a, b) => (axis === 'horizontal' ? a.bounds.x - b.bounds.x : a.bounds.y - b.bounds.y));
  const first = entries[0]!; const last = entries[entries.length - 1]!;
  const spanStart = axis === 'horizontal' ? first.bounds.x + first.bounds.width : first.bounds.y + first.bounds.height;
  const spanEnd = axis === 'horizontal' ? last.bounds.x : last.bounds.y;
  const totalSize = entries.slice(1, -1).reduce((sum, e) => sum + (axis === 'horizontal' ? e.bounds.width : e.bounds.height), 0);
  const gap = (spanEnd - spanStart - totalSize) / (entries.length - 1);
  let cursor = spanStart + gap;
  let next = document;
  for (const entry of entries.slice(1, -1)) {
    const delta = cursor - (axis === 'horizontal' ? entry.bounds.x : entry.bounds.y);
    next = updateLayer(next, pageId, entry.id, (layer) => translateLayerComplex(layer, axis === 'horizontal' ? delta : 0, axis === 'vertical' ? delta : 0));
    cursor += (axis === 'horizontal' ? entry.bounds.width : entry.bounds.height) + gap;
  }
  return next;
}

/* ------------------------------------------------------------------------------------------------------------
 * Clipboard, aspect adaptation, references, revision and diff
 * ---------------------------------------------------------------------------------------------------------- */

export function serializeLayers(layers: CreativeLayer[]): string {
  return JSON.stringify(layers);
}

export function deserializeLayers(serialized: string, offset = 0.02): CreativeLayer[] {
  try {
    const raw = JSON.parse(serialized) as unknown;
    if (!Array.isArray(raw)) return [];
    const out: CreativeLayer[] = [];
    for (let i = 0; i < raw.length; i++) {
      const layer = normalizeLayer(raw[i], i, 0, [], new Set());
      if (!layer) continue;
      const regen = (l: CreativeLayer): CreativeLayer => {
        const id = newCreativeId('ly');
        if (l.kind === 'group') return { ...l, id, children: l.children.map(regen) };
        const el = clone(l.element!);
        el.transform.x = clamp(el.transform.x + offset, 0, 1 - el.transform.width);
        el.transform.y = clamp(el.transform.y + offset, 0, 1 - el.transform.height);
        return { ...l, id, element: el };
      };
      out.push(regen(layer));
    }
    return out;
  } catch { return []; }
}

export function changeCanvas(document: CreativeDocument, input: { presetKey?: string; width?: number; height?: number; aspect?: CreativeAspectKey }): { document: CreativeDocument; warnings: string[] } {
  const preset = input.presetKey ? CANVAS_PRESETS[input.presetKey] : null;
  const width = clamp(input.width ?? preset?.width ?? document.canvas.width, MIN_CANVAS_SIDE, MAX_CANVAS_SIDE);
  const height = clamp(input.height ?? preset?.height ?? document.canvas.height, MIN_CANVAS_SIDE, MAX_CANVAS_SIDE);
  const aspect = input.aspect ?? preset?.aspect ?? 'custom';
  const next = clone(document);
  next.canvas = { ...next.canvas, presetKey: input.presetKey ?? (input.width || input.height ? 'custom' : next.canvas.presetKey), width, height, aspect };
  next.exportSettings = { ...next.exportSettings, aspect };
  const warnings: string[] = [];
  if (width !== document.canvas.width || height !== document.canvas.height) {
    warnings.push('Canvas contents keep proportional placement. Review text wrapping and photo crops at the new size.');
  }
  return { document: normalizeCreativeDocument(next).document, warnings };
}

/** Adapts a document to a new aspect ratio without stretching: layers are scaled uniformly and re-centred. */
export function adaptDocumentToAspect(document: CreativeDocument, width: number, height: number, mode: 'contain' | 'cover' = 'contain'): { document: CreativeDocument; warnings: string[] } {
  const targetW = clamp(width, MIN_CANVAS_SIDE, MAX_CANVAS_SIDE);
  const targetH = clamp(height, MIN_CANVAS_SIDE, MAX_CANVAS_SIDE);
  const oldW = document.canvas.width; const oldH = document.canvas.height;
  const scale = mode === 'contain' ? Math.min(targetW / oldW, targetH / oldH) : Math.max(targetW / oldW, targetH / oldH);
  const offsetXPx = (targetW - oldW * scale) / 2;
  const offsetYPx = (targetH - oldH * scale) / 2;
  const warnings: string[] = [];
  const adaptLayer = (layer: CreativeLayer): CreativeLayer => {
    if (layer.kind === 'group') return { ...layer, children: layer.children.map(adaptLayer) };
    const el = clone(layer.element!);
    const t = el.transform;
    const leftPx = t.x * oldW * scale + offsetXPx;
    const topPx = t.y * oldH * scale + offsetYPx;
    const widthPx = t.width * oldW * scale;
    const heightPx = t.height * oldH * scale;
    t.x = clamp(leftPx / targetW, 0, 0.999);
    t.y = clamp(topPx / targetH, 0, 0.999);
    t.width = clamp(widthPx / targetW, 0.005, 1 - t.x);
    t.height = clamp(heightPx / targetH, 0.005, 1 - t.y);
    if (el.type === 'text') {
      // Keep physical typographic scale relative to the previous page width, then fit within bounds.
      const fontSize = el.style.fontSize * ((oldW * scale) / oldW) * (oldW / Math.max(oldW, targetW)) * 1;
      el.style.fontSize = clamp(fontSize, 4, 480);
      if (t.width < 0.1) warnings.push(`Text layer "${layer.name}" may need repositioning after the aspect change.`);
    }
    return { ...layer, element: el };
  };
  const next = clone(document);
  next.canvas = { ...next.canvas, width: targetW, height: targetH, aspect: 'custom', presetKey: 'custom' };
  next.pages = next.pages.map((page) => ({ ...page, background: page.background, layers: page.layers.map(adaptLayer) }));
  next.exportSettings = { ...next.exportSettings, aspect: 'custom' };
  const normalized = normalizeCreativeDocument(next, { id: document.id, title: document.title, kind: document.kind });
  return { document: { ...normalized.document, version: document.version }, warnings: [...warnings, ...normalized.issues] };
}

export interface MediaReferenceSet {
  mediaIds: string[];
  memoryIds: string[];
  interactiveRefs: Array<{ type: InteractiveObjectType; refs: CreativeInteractiveElement['refs'] }>;
}

export function extractMediaReferences(document: CreativeDocument): MediaReferenceSet {
  const media = new Set<string>(); const memories = new Set<string>();
  const interactiveRefs: MediaReferenceSet['interactiveRefs'] = [];
  for (const page of document.pages) {
    if (page.background.imageMediaId) media.add(page.background.imageMediaId);
    for (const item of flattenEffectiveLayers(page.layers)) {
      const el = item.layer.element;
      if (!el) continue;
      if (el.type === 'photo') {
        if (el.mediaId) media.add(el.mediaId);
        if (el.voiceMediaId) media.add(el.voiceMediaId);
        if (el.memoryId) memories.add(el.memoryId);
      } else if (el.type === 'frame' || el.type === 'video') {
        if (el.mediaId) media.add(el.mediaId);
        if (el.type === 'video' && el.posterMediaId) media.add(el.posterMediaId);
        if ('memoryId' in el && el.memoryId) memories.add(el.memoryId);
      } else if (el.type === 'audio') {
        if (el.mediaId) media.add(el.mediaId);
        if (el.memoryId) memories.add(el.memoryId);
      } else if (el.type === 'interactive') {
        interactiveRefs.push({ type: el.interactiveType, refs: el.refs });
        if (el.refs.mediaId) media.add(el.refs.mediaId);
        if (el.refs.voiceMediaId) media.add(el.refs.voiceMediaId);
        if (el.refs.memoryId) memories.add(el.refs.memoryId);
      } else if (el.type === 'text' && el.memoryId) memories.add(el.memoryId);
    }
  }
  return { mediaIds: [...media], memoryIds: [...memories], interactiveRefs };
}

/** Stable revision fingerprint of the meaningful document content (ignores timestamps). */
export function documentFingerprint(document: CreativeDocument): string {
  const canonical = JSON.stringify({
    kind: document.kind, title: document.title, canvas: document.canvas, pages: document.pages,
    metadata: { ...document.metadata, updatedAt: 0 },
  });
  let hash = 2166136261;
  for (let i = 0; i < canonical.length; i++) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return `${hash.toString(16).padStart(8, '0')}-${canonical.length.toString(16)}`;
}

export function documentsEqual(a: CreativeDocument, b: CreativeDocument): boolean {
  return documentFingerprint(a) === documentFingerprint(b);
}

export function diffSummary(before: CreativeDocument, after: CreativeDocument): { pagesAdded: number; pagesRemoved: number; layersAdded: number; layersRemoved: number; layersChanged: number; titleChanged: boolean; canvasChanged: boolean } {
  const beforePages = new Map(before.pages.map((p) => [p.id, p]));
  const afterPages = new Map(after.pages.map((p) => [p.id, p]));
  let pagesAdded = 0; let pagesRemoved = 0; let layersAdded = 0; let layersRemoved = 0; let layersChanged = 0;
  for (const [id] of afterPages) if (!beforePages.has(id)) pagesAdded++;
  for (const [id] of beforePages) if (!afterPages.has(id)) pagesRemoved++;
  for (const [id, page] of afterPages) {
    const prev = beforePages.get(id);
    if (!prev) { layersAdded += countLayers(page.layers); continue; }
    const prevMap = new Map<string, string>();
    for (const l of allLayers(prev.layers)) prevMap.set(l.id, JSON.stringify(l));
    const nextMap = new Map<string, string>();
    for (const l of allLayers(page.layers)) {
      nextMap.set(l.id, JSON.stringify(l));
      if (!prevMap.has(l.id)) layersAdded++;
      else if (prevMap.get(l.id) !== nextMap.get(l.id)) layersChanged++;
    }
    for (const l of allLayers(prev.layers)) if (!nextMap.has(l.id)) layersRemoved++;
  }
  return {
    pagesAdded, pagesRemoved, layersAdded, layersRemoved, layersChanged,
    titleChanged: before.title !== after.title,
    canvasChanged: before.canvas.width !== after.canvas.width || before.canvas.height !== after.canvas.height || before.canvas.aspect !== after.canvas.aspect,
  };
}

/* ------------------------------------------------------------------------------------------------------------
 * Undo/redo history (bounded, pure)
 * ---------------------------------------------------------------------------------------------------------- */

export interface HistoryState { past: CreativeDocument[]; present: CreativeDocument; future: CreativeDocument[]; max: number; labels: string[] }

export function createHistory(initial: CreativeDocument, max = 50): HistoryState {
  return { past: [], present: initial, future: [], max, labels: [] };
}

export function commitHistory(state: HistoryState, next: CreativeDocument, label = 'Edit'): HistoryState {
  if (documentsEqual(state.present, next)) return state;
  const past = [...state.past, state.present].slice(-state.max);
  const labels = [...state.labels, label].slice(-state.max);
  return { past, present: next, future: [], max: state.max, labels };
}

export function undoHistory(state: HistoryState): HistoryState {
  if (!state.past.length) return state;
  const previous = state.past[state.past.length - 1]!;
  return { past: state.past.slice(0, -1), present: previous, future: [state.present, ...state.future].slice(0, state.max), max: state.max, labels: state.labels.slice(0, -1) };
}

export function redoHistory(state: HistoryState): HistoryState {
  if (!state.future.length) return state;
  const [next, ...rest] = state.future;
  return { past: [...state.past, state.present].slice(-state.max), present: next!, future: rest, max: state.max, labels: [...state.labels, 'Redo'].slice(-state.max) };
}

/* ------------------------------------------------------------------------------------------------------------
 * Page operations
 * ---------------------------------------------------------------------------------------------------------- */

export function addPage(document: CreativeDocument, input: { name?: string; background?: Partial<CreativeBackground>; afterPageId?: string; templateKey?: string | null } = {}): { document: CreativeDocument; pageId: string } {
  if (document.pages.length >= MAX_CREATIVE_PAGES) return { document, pageId: document.pages[document.pages.length - 1]!.id };
  const id = newCreativeId('pg');
  const page: CreativePage = {
    id, name: input.name ?? `Page ${document.pages.length + 1}`, index: document.pages.length,
    background: normalizeBackground({ ...document.canvas.background, ...input.background }),
    layers: [], transitionKey: null, bookmarked: false, interactive: false,
  };
  const pages = [...document.pages];
  const idx = input.afterPageId ? pages.findIndex((p) => p.id === input.afterPageId) : -1;
  pages.splice(idx >= 0 ? idx + 1 : pages.length, 0, page);
  pages.forEach((p, i) => { p.index = i; });
  return { document: { ...document, pages }, pageId: id };
}

export function removePage(document: CreativeDocument, pageId: string): CreativeDocument {
  if (document.pages.length <= 1) return document;
  const pages = document.pages.filter((p) => p.id !== pageId).map((p, i) => ({ ...p, index: i }));
  return { ...document, pages };
}

export function duplicatePage(document: CreativeDocument, pageId: string): { document: CreativeDocument; pageId: string | null } {
  const index = document.pages.findIndex((p) => p.id === pageId);
  if (index < 0 || document.pages.length >= MAX_CREATIVE_PAGES) return { document, pageId: null };
  const source = document.pages[index]!;
  const clonePage = clone(source);
  const regen = (layer: CreativeLayer): CreativeLayer => {
    const id = newCreativeId('ly');
    if (layer.kind === 'group') return { ...clone(layer), id, children: layer.children.map(regen) };
    return { ...clone(layer), id };
  };
  const newId = newCreativeId('pg');
  const copy: CreativePage = { ...clonePage, id: newId, name: `${source.name} copy`, layers: source.layers.map(regen) };
  const pages = [...document.pages];
  pages.splice(index + 1, 0, copy);
  pages.forEach((p, i) => { p.index = i; });
  return { document: { ...document, pages }, pageId: newId };
}

export function reorderPages(document: CreativeDocument, pageIds: string[]): CreativeDocument {
  const map = new Map(document.pages.map((p) => [p.id, p]));
  const ordered = pageIds.map((id) => map.get(id)).filter((p): p is CreativePage => Boolean(p));
  for (const p of document.pages) if (!ordered.includes(p)) ordered.push(p);
  ordered.forEach((p, i) => { p.index = i; });
  return { ...document, pages: ordered };
}

export function documentMediaReferencesFromLegacy(legacy: LegacyPageDocument | null | undefined): string[] {
  if (!legacy) return [];
  const ids = new Set<string>();
  for (const e of legacy.elements ?? []) {
    if (e.mediaId) ids.add(e.mediaId);
    if (e.voiceMediaId) ids.add(e.voiceMediaId);
  }
  return [...ids];
}
