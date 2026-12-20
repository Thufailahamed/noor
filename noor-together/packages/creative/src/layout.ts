/**
 * Magic Layouts and Photo Collage Studio layout engine.
 *
 * Fully deterministic, local and explainable: it uses photograph count, source dimensions/aspect ratios,
 * optional focal points, canvas aspect, selected style and text availability. It never calls an LLM, vision
 * model or facial-recognition service and never inspects photograph pixels.
 */
import { CANVAS_PRESETS, createBlankLayer, defaultTextStyle, newCreativeId, normalizeTransform, safeColor, type CreativeDocument, type CreativeLayer, type CreativePage } from './document';
// Keep the page/collage document types available to consumers of this module.

export interface LayoutRect { x: number; y: number; width: number; height: number }

export type LayoutFamily =
  | 'gallery_grid' | 'masonry' | 'editorial' | 'polaroid_scatter' | 'film_strip' | 'heart'
  | 'wedding_elegance' | 'timeline' | 'travel_postcard' | 'freeform'
  | 'minimalist' | 'ramadan_lantern' | 'eid_festive' | 'anniversary_luxury' | 'botanical';

export type MagicStyle = LayoutFamily;
export type CollageFamily = 'grid' | 'masonry' | 'editorial' | 'polaroid' | 'film_strip' | 'heart' | 'wedding' | 'timeline' | 'travel' | 'freeform';

export const MAGIC_STYLES: Array<{ key: MagicStyle; label: string; description: string; backgroundKey: string; decorativeKeys: string[]; bestFor: string[] }> = [
  { key: 'editorial', label: 'Editorial', description: 'One hero photograph with calm supporting frames and generous white space.', backgroundKey: 'paper-ivory', decorativeKeys: ['sticker-stationery-tape'], bestFor: ['2–8 photos', 'stories'] },
  { key: 'gallery_grid', label: 'Gallery Grid', description: 'Balanced modern grid that expands the final row to stay tidy.', backgroundKey: 'paper-cotton-rag', decorativeKeys: ['sticker-stationery-paperclip'], bestFor: ['3–12 photos', 'everyday'] },
  { key: 'masonry', label: 'Masonry', description: 'Staggered columns that follow mixed portrait and landscape shapes.', backgroundKey: 'paper-linen', decorativeKeys: ['sticker-stationery-tape'], bestFor: ['4–12 photos', 'mixed orientations'] },
  { key: 'polaroid_scatter', label: 'Polaroid Scatter', description: 'Instant prints with gentle tilts on warm paper.', backgroundKey: 'paper-ivory', decorativeKeys: ['sticker-love-heart', 'tape-linen'], bestFor: ['2–8 photos', 'playful memories'] },
  { key: 'film_strip', label: 'Film Strip', description: 'Analog frames in horizontal or vertical strips.', backgroundKey: 'paper-espresso', decorativeKeys: ['sticker-home-frame'], bestFor: ['3–10 photos', 'travel & film'] },
  { key: 'heart', label: 'Heart Collage', description: 'Photographs arranged into a heart silhouette.', backgroundKey: 'paper-blush', decorativeKeys: ['sticker-love-heart'], bestFor: ['5–14 photos', 'love notes'] },
  { key: 'wedding_elegance', label: 'Wedding Elegance', description: 'Symmetrical frames with an arched centrepiece.', backgroundKey: 'paper-champagne', decorativeKeys: ['sticker-wedding-rings', 'sticker-wedding-bouquet'], bestFor: ['1–9 photos', 'Nikah & wedding'] },
  { key: 'anniversary_luxury', label: 'Anniversary Luxury', description: 'Dark ivory-on-espresso medallion layout with gold hairline.', backgroundKey: 'paper-espresso', decorativeKeys: ['sticker-love-seal', 'sticker-love-ribbon'], bestFor: ['1–8 photos', 'anniversaries'] },
  { key: 'travel_postcard', label: 'Travel Postcard', description: 'A large postcard view with smaller stamp-sized moments.', backgroundKey: 'paper-parchment', decorativeKeys: ['sticker-travel-stamp', 'sticker-travel-compass'], bestFor: ['2–8 photos', 'journeys'] },
  { key: 'timeline', label: 'Timeline Collage', description: 'Alternating cards along a central timeline rail.', backgroundKey: 'paper-ivory', decorativeKeys: ['sticker-stationery-tag'], bestFor: ['3–10 photos', 'Our Story'] },
  { key: 'ramadan_lantern', label: 'Ramadan Nights', description: 'Serene arched rows with lantern-light space.', backgroundKey: 'paper-midnight', decorativeKeys: ['sticker-ramadan-lantern', 'sticker-ramadan-crescent'], bestFor: ['1–8 photos', 'Ramadan'] },
  { key: 'eid_festive', label: 'Eid Celebration', description: 'Warm, playful scattered frames with ribbon accents.', backgroundKey: 'paper-champagne', decorativeKeys: ['sticker-eid-gift', 'sticker-eid-flower-garland'], bestFor: ['2–9 photos', 'Eid'] },
  { key: 'botanical', label: 'Botanical Journal', description: 'Organic asymmetric frames with pressed-flower whitespace.', backgroundKey: 'paper-sage', decorativeKeys: ['sticker-botanical-eucalyptus', 'sticker-botanical-rose'], bestFor: ['1–6 photos', 'everyday & garden'] },
  { key: 'minimalist', label: 'Minimalist', description: 'Wide margins, few photos and quiet typography.', backgroundKey: 'paper-ivory', decorativeKeys: [], bestFor: ['1–4 photos', 'portraits'] },
  { key: 'freeform', label: 'Freeform Scrapbook', description: 'Overlapping tilted prints for a handmade scrapbook feel.', backgroundKey: 'paper-kraft', decorativeKeys: ['tape-linen', 'sticker-stationery-stamp'], bestFor: ['3–10 photos', 'scrapbooks'] },
];

export const MAGIC_STYLE_KEYS = MAGIC_STYLES.map((s) => s.key);

export interface LayoutPhotoInput {
  id?: string;
  width?: number;
  height?: number;
  orientation?: 'portrait' | 'landscape' | 'square';
  focalPoint?: { x: number; y: number };
}

export interface LayoutSlot {
  id: string;
  photoIndex: number;
  rect: LayoutRect;
  rotation: number;
  z: number;
  maskKey: string;
  frameKey: string | null;
  role: 'hero' | 'support' | 'accent';
  focalPoint: { x: number; y: number };
  cropRisk: 'low' | 'medium' | 'high';
  fit: 'cover' | 'contain';
}

export interface LayoutTextSlot {
  id: string;
  role: 'title' | 'subtitle' | 'date' | 'caption';
  rect: LayoutRect;
  align: 'left' | 'center' | 'right';
  suggestedPreset: string;
  placeholder: string;
}

export interface GeneratedLayout {
  key: string;
  style: MagicStyle;
  family: string;
  title: string;
  count: number;
  aspect: string;
  canvas: { width: number; height: number };
  slots: LayoutSlot[];
  textSlots: LayoutTextSlot[];
  backgroundKey: string;
  decorativeKeys: string[];
  meta: { margin: number; gap: number; seed: number; algorithm: string; textAware: boolean; photoOrder: number[] };
}

export interface MagicLayoutOptions {
  count?: number;
  aspect?: string;
  style?: MagicStyle;
  photos?: LayoutPhotoInput[];
  text?: { title?: string; subtitle?: string; date?: string };
  includeText?: boolean;
  seed?: number;
  variant?: number;
}

const EPS = 1e-6;

function hashSeed(input: number | string): number {
  const str = String(input);
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}

function rng(seed: number): () => number {
  let state = seed >>> 0 || 1;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clampRect(rect: LayoutRect, margin = 0): LayoutRect {
  const width = Math.max(0.04, Math.min(1 - margin * 2, rect.width));
  const height = Math.max(0.04, Math.min(1 - margin * 2, rect.height));
  return {
    x: Math.max(margin, Math.min(1 - margin - width, rect.x)),
    y: Math.max(margin, Math.min(1 - margin - height, rect.y)),
    width: Math.min(width, 1 - margin * 2),
    height: Math.min(height, 1 - margin * 2),
  };
}

export function resolveLayoutAspect(aspect: string | undefined, photos?: LayoutPhotoInput[]): { key: string; width: number; height: number; ratio: number } {
  if (aspect && CANVAS_PRESETS[aspect]) {
    const p = CANVAS_PRESETS[aspect]!;
    return { key: aspect, width: p.width, height: p.height, ratio: p.width / p.height };
  }
  const trimmed = (aspect ?? '4:5').trim();
  if (/^\d+(?:\.\d+)?:\d+(?:\.\d+)?$/.test(trimmed)) {
    const [a, b] = trimmed.split(':').map(Number) as [number, number];
    if (a > 0 && b > 0 && a / b >= 0.2 && a / b <= 5) return { key: trimmed, width: 360, height: Math.round((360 * b) / a), ratio: a / b };
  }
  if (trimmed === 'a4') return { key: 'a4', width: CANVAS_PRESETS.a4!.width, height: CANVAS_PRESETS.a4!.height, ratio: CANVAS_PRESETS.a4!.width / CANVAS_PRESETS.a4!.height };
  if (trimmed === 'letter') return { key: 'letter', width: CANVAS_PRESETS.letter!.width, height: CANVAS_PRESETS.letter!.height, ratio: CANVAS_PRESETS.letter!.width / CANVAS_PRESETS.letter!.height };
  if (photos?.length) {
    // Choose a canvas orientation from the selected photographs when no aspect is provided.
    const landscape = photos.filter((p) => (p.width ?? 1) > (p.height ?? 1) * 1.1).length;
    return landscape > photos.length / 2 ? { key: 'landscape', width: 640, height: 360, ratio: 16 / 9 } : { key: 'portrait', width: 360, height: 450, ratio: 0.8 };
  }
  return { key: 'portrait', width: 360, height: 450, ratio: 0.8 };
}

function rowSlots(count: number, rows: number[], area: LayoutRect, gap: number, gapY = gap): LayoutRect[] {
  const totalRows = rows.reduce((a, b) => a + b, 0);
  void totalRows;
  const rowCount = rows.length;
  const rowHeight = (area.height - gapY * (rowCount - 1)) / rowCount;
  const out: LayoutRect[] = [];
  let cursor = area.y;
  rows.forEach((cols, rowIndex) => {
    const cellW = (area.width - gap * (cols - 1)) / cols;
    for (let c = 0; c < cols && out.length < count; c++) {
      out.push({ x: area.x + c * (cellW + gap), y: cursor, width: cellW, height: rowHeight });
    }
    cursor += rowHeight + gapY + (rowIndex === rowCount - 1 ? 0 : 0);
  });
  return out;
}

function splitArea(area: LayoutRect, gap: number, direction: 'row' | 'column', firstFraction: number): [LayoutRect, LayoutRect] {
  if (direction === 'row') {
    const w1 = (area.width - gap) * firstFraction; const w2 = area.width - gap - w1;
    return [{ ...area, width: w1 }, { ...area, x: area.x + w1 + gap, width: w2 }];
  }
  const h1 = (area.height - gap) * firstFraction; const h2 = area.height - gap - h1;
  return [{ ...area, height: h1 }, { ...area, y: area.y + h1 + gap, height: h2 }];
}

/** Balanced grid with a bottom row stretched to fill width. */
export function gridSlots(count: number, area: LayoutRect, gap: number, maxCols = 4): LayoutRect[] {
  if (count <= 0) return [];
  const cols = Math.max(1, Math.min(count, maxCols));
  const rows = Math.ceil(count / cols);
  const rowHeight = (area.height - gap * (rows - 1)) / rows;
  const slots: LayoutRect[] = [];
  for (let r = 0; r < rows; r++) {
    const remaining = count - r * cols;
    const inRow = Math.min(cols, remaining);
    const cellW = (area.width - gap * (inRow - 1)) / inRow;
    for (let c = 0; c < inRow; c++) {
      slots.push({ x: area.x + c * (cellW + gap), y: area.y + r * (rowHeight + gap), width: cellW, height: rowHeight });
    }
  }
  return slots;
}

function masonrySlots(count: number, area: LayoutRect, gap: number, columns: number, seed: number): LayoutRect[] {
  const r = rng(seed);
  const colWidth = (area.width - gap * (columns - 1)) / columns;
  const cols: LayoutRect[][] = Array.from({ length: columns }, () => []);
  const heights = Array.from({ length: columns }, () => area.y);
  const aspectBias = area.height / area.width;
  for (let i = 0; i < count; i++) {
    const targetCol = i < columns ? i : heights.indexOf(Math.min(...heights));
    const col = Math.max(0, targetCol);
    const remainingCount = count - i;
    const rowsLeft = Math.ceil(remainingCount / columns);
    const baseH = rowsLeft > 0 ? (area.height - gap * (rowsLeft - 1)) / rowsLeft : area.height;
    const variance = 0.78 + r() * 0.44 * aspectBias;
    const h = Math.max(0.07, Math.min(area.height * 0.56, baseH * variance));
    const remaining = area.y + area.height - heights[col]!;
    const actual = Math.min(h, Math.max(0.07, remaining - (i === count - 1 ? 0 : gap * 0.5)));
    const rect = { x: area.x + col * (colWidth + gap), y: heights[col]!, width: colWidth, height: Math.max(0.06, actual) };
    cols[col]!.push(rect);
    heights[col] = rect.y + rect.height + gap;
  }
  return cols.flat().slice(0, count);
}

function photoOrientation(photo: LayoutPhotoInput | undefined): 'portrait' | 'landscape' | 'square' {
  if (!photo) return 'landscape';
  if (photo.orientation) return photo.orientation;
  if (!photo.width || !photo.height) return 'landscape';
  const ratio = photo.width / photo.height;
  return ratio > 1.1 ? 'landscape' : ratio < 0.91 ? 'portrait' : 'square';
}

function cropRiskFor(photo: LayoutPhotoInput | undefined, rect: LayoutRect, canvasRatio: number): 'low' | 'medium' | 'high' {
  if (!photo?.width || !photo?.height) return 'low';
  const photoRatio = photo.width / photo.height;
  const slotRatio = (rect.width * canvasRatio) / Math.max(0.001, rect.height);
  const delta = Math.abs(photoRatio - slotRatio) / Math.max(photoRatio, slotRatio);
  return delta < 0.16 ? 'low' : delta < 0.48 ? 'medium' : 'high';
}

/** Deterministic heart silhouette arrangement. */
function heartSlots(count: number, area: LayoutRect): LayoutRect[] {
  const n = Math.max(1, count);
  // Row-based approximation of a heart: top lobes widen, middle widest, then taper to the point.
  const rowCounts: number[] = [];
  if (n <= 2) rowCounts.push(n);
  else if (n <= 4) rowCounts.push(1, n - 1);
  else if (n <= 6) rowCounts.push(2, n - 2);
  else if (n <= 8) rowCounts.push(2, 3, n - 5);
  else if (n <= 10) rowCounts.push(2, 3, 3, n - 8);
  else if (n <= 12) rowCounts.push(2, 3, 4, n - 9);
  else rowCounts.push(2, 3, 4, 4, n - 13);
  const rows = rowCounts.filter((c) => c > 0);
  const gap = Math.min(area.width, area.height) * 0.018;
  const rowHeight = (area.height - gap * (rows.length - 1)) / rows.length;
  const out: LayoutRect[] = [];
  const centerX = area.x + area.width / 2;
  rows.forEach((cols, rowIndex) => {
    const t = rows.length === 1 ? 0.5 : rowIndex / (rows.length - 1);
    // Heart width profile: narrow at lobes centre, broad in middle, point at bottom.
    const profile = rowIndex === 0 && rows.length > 2 ? 0.62 : rowIndex === rows.length - 1 ? 0.34 : Math.sin(Math.min(1, 0.35 + t * 0.8) * Math.PI) * 1.0;
    const totalW = area.width * Math.max(0.34, Math.min(0.86, profile));
    const cellW = (totalW - gap * (cols - 1)) / cols;
    const startX = centerX - totalW / 2;
    for (let c = 0; c < cols && out.length < count; c++) {
      out.push({ x: startX + c * (cellW + gap), y: area.y + rowIndex * (rowHeight + gap), width: cellW, height: rowHeight });
    }
  });
  return out;
}

function makeSlotsForAlgorithm(style: MagicStyle, count: number, ratio: number, seed: number, margin: number, gap: number, photos?: LayoutPhotoInput[]): { slots: LayoutRect[]; rotations?: number[]; masks?: string[]; frames?: Array<string | null>; algorithm: string; textArea?: 'top' | 'bottom' | 'side' | 'overlay' } {
  const area: LayoutRect = { x: margin, y: margin, width: 1 - margin * 2, height: 1 - margin * 2 };
  const portrait = ratio <= 1;
  const r = rng(seed);
  switch (style) {
    case 'gallery_grid': {
      const maxCols = count <= 2 ? 2 : count <= 4 ? 2 : count <= 9 ? 3 : count <= 12 ? 4 : 4;
      return { slots: gridSlots(count, area, gap, portrait ? Math.min(maxCols, 3) : maxCols), algorithm: 'balanced-grid-last-row-stretch' };
    }
    case 'minimalist': {
      const slim: LayoutRect = { x: 0.12, y: 0.13, width: 0.76, height: 0.66 };
      if (count === 1) return { slots: [slim], algorithm: 'single-gallery-mat', textArea: 'bottom' };
      const cols = count <= 2 ? count : count <= 4 ? 2 : 3;
      return { slots: gridSlots(count, slim, 0.045, cols), algorithm: 'minimal-centered-grid', textArea: 'bottom' };
    }
    case 'masonry':
      return { slots: masonrySlots(count, area, gap, count <= 3 ? count : portrait ? 2 : 3, seed), algorithm: 'staggered-columns' };
    case 'editorial': {
      if (count === 1) return { slots: [{ x: 0.08, y: 0.08, width: 0.84, height: 0.66 }], algorithm: 'single-hero', textArea: 'bottom' };
      if (count === 2) {
        const [a, b] = splitArea(area, gap, portrait ? 'column' : 'row', 0.6);
        return { slots: [a, { ...b, width: b.width * 0.9, height: b.height * 0.9, x: b.x + b.width * 0.1, y: b.y + b.height * 0.1 }], algorithm: 'asymmetric-diagonal-pair', textArea: portrait ? 'side' : 'bottom' };
      }
      if (count === 3) {
        const [hero, side] = splitArea(area, gap, portrait ? 'column' : 'row', 0.64);
        const sideSlots = splitArea(side, gap, 'column', 0.5);
        return { slots: [hero, ...sideSlots].slice(0, 3), algorithm: 'hero-plus-stacked-pair' };
      }
      if (count === 4) {
        const [hero, side] = splitArea(area, gap, portrait ? 'column' : 'row', 0.6);
        return { slots: [hero, ...gridSlots(3, side, gap, 1).slice(0, 3)], algorithm: 'hero-plus-column-triptych' };
      }
      if (count === 5) {
        const [left, right] = splitArea(area, gap, portrait ? 'column' : 'row', 0.58);
        if (portrait) {
          const [top, bottom] = splitArea(left, gap, 'row', 0.5);
          return { slots: [top, bottom, ...gridSlots(3, right, gap * 0.8, 1).slice(0, 3)], algorithm: 'feature-pair-plus-stack-triptych' };
        }
        const [heroTop, heroBottom] = splitArea(left, gap, 'column', 0.58);
        return { slots: [heroTop, heroBottom, ...gridSlots(3, right, gap * 0.8, 1).slice(0, 3)], algorithm: 'feature-pair-plus-stack-triptych' };
      }
      const [hero, rest] = splitArea(area, gap, portrait ? 'column' : 'row', 0.54);
      const cols = count - 1 <= 4 ? 2 : 3;
      return { slots: [hero, ...gridSlots(count - 1, rest, gap * 0.8, cols).slice(0, count - 1)], algorithm: 'hero-plus-support-grid' };
    }
    case 'polaroid_scatter': {
      const cols = count <= 2 ? 2 : count <= 6 ? 2 : 3;
      const rows = Math.ceil(count / cols);
      const cellW = (0.84 - gap * (cols - 1)) / cols;
      const cellH = (0.8 - gap * (rows - 1)) / rows;
      const slots: LayoutRect[] = [];
      const rotations: number[] = [];
      for (let i = 0; i < count; i++) {
        const col = i % cols; const row = Math.floor(i / cols);
        const jitterX = (r() - 0.5) * cellW * 0.12; const jitterY = (r() - 0.5) * cellH * 0.1;
        const w = cellW * 0.86; const h = Math.min(cellH * 0.86, w * 1.18);
        slots.push(clampRect({ x: 0.08 + col * (cellW + gap) + jitterX, y: 0.1 + row * (cellH + gap) + jitterY, width: w, height: h }, 0.035));
        rotations.push(Math.round(((r() - 0.5) * 10 + (i % 2 === 0 ? -2.5 : 2.5)) * 10) / 10);
      }
      return { slots, rotations, algorithm: 'jittered-instant-prints', masks: slots.map(() => 'polaroid'), frames: slots.map(() => 'frame-polaroid') };
    }
    case 'film_strip': {
      const maxPerStrip = portrait ? 4 : 4;
      const strips = Math.ceil(count / maxPerStrip);
      const stripGap = gap * 1.6;
      const stripH = (area.height - stripGap * (strips - 1)) / strips;
      const slots: LayoutRect[] = [];
      for (let s = 0; s < strips; s++) {
        const inStrip = Math.min(maxPerStrip, count - s * maxPerStrip);
        const frameW = (area.width - 0.035 * (inStrip + 1)) / inStrip;
        const frameH = Math.min(stripH * 0.74, frameW * (portrait ? 0.72 : 0.68));
        const offsetY = area.y + s * (stripH + stripGap) + (stripH - frameH) / 2;
        for (let i = 0; i < inStrip; i++) {
          slots.push({ x: area.x + 0.025 + i * (frameW + 0.01), y: offsetY, width: Math.min(frameW, area.width - 0.02), height: frameH });
        }
      }
      return { slots, algorithm: 'film-strip-rows', frames: slots.map(() => 'frame-film-strip') };
    }
    case 'heart': {
      const heartArea: LayoutRect = { x: 0.06, y: 0.08, width: 0.88, height: 0.84 };
      return { slots: heartSlots(count, heartArea), algorithm: 'heart-row-silhouette', masks: Array.from({ length: count }, () => 'heart') };
    }
    case 'wedding_elegance': {
      if (count === 1) return { slots: [{ x: 0.18, y: 0.1, width: 0.64, height: 0.66 }], algorithm: 'single-arch-portrait', masks: ['arch'], frames: ['frame-arch'], textArea: 'bottom' };
      if (count === 2) {
        const [l, rr] = splitArea({ x: 0.08, y: 0.12, width: 0.84, height: 0.68 }, gap, 'row', 0.5);
        return { slots: [{ ...l, width: l.width * 0.88 }, { ...rr, width: rr.width * 0.88, x: rr.x + rr.width * 0.12 }], algorithm: 'symmetric-double-arch', masks: ['arch', 'arch'], frames: ['frame-arch', 'frame-gold-leaf'], textArea: 'bottom' };
      }
      const heroRows = count <= 4 ? [1, count - 1] : count <= 6 ? [1, 2, count - 3] : [2, 3, count - 5];
      const inner: LayoutRect = { x: 0.09, y: 0.09, width: 0.82, height: 0.74 };
      // First row hero is narrower and centered.
      const rowH = (inner.height - gap * (heroRows.length - 1)) / heroRows.length;
      const slots: LayoutRect[] = [];
      let cursorY = inner.y;
      heroRows.forEach((cols, idx) => {
        const widthFactor = idx === 0 ? (cols === 1 ? 0.62 : 0.78) : 0.88;
        const totalW = inner.width * widthFactor;
        const cellW = (totalW - gap * (cols - 1)) / cols;
        const startX = inner.x + (inner.width - totalW) / 2;
        for (let c = 0; c < cols && slots.length < count; c++) slots.push({ x: startX + c * (cellW + gap), y: cursorY, width: cellW, height: rowH });
        cursorY += rowH + gap;
      });
      return { slots, algorithm: 'symmetric-ceremony-rows', frames: slots.map((_, i) => (i === 0 ? 'frame-arch' : 'frame-gold-leaf')), masks: slots.map((_, i) => (i === 0 ? 'arch' : 'rectangle')), textArea: 'bottom' };
    }
    case 'anniversary_luxury': {
      if (count === 1) return { slots: [{ x: 0.16, y: 0.13, width: 0.68, height: 0.64 }], algorithm: 'single-medallion', masks: ['arch'], frames: ['frame-gold-leaf'], textArea: 'bottom' };
      const heroSize = portrait ? { x: 0.25, y: 0.1, width: 0.5, height: 0.4 } : { x: 0.34, y: 0.12, width: 0.32, height: 0.58 };
      const slots: LayoutRect[] = [heroSize];
      const sideCount = count - 1;
      const sideCols = sideCount <= 2 ? sideCount : 2;
      const sideRows = Math.ceil(sideCount / sideCols);
      if (portrait) {
        const sideArea: LayoutRect = { x: 0.1, y: 0.56, width: 0.8, height: 0.32 };
        slots.push(...gridSlots(sideCount, sideArea, gap * 0.7, sideCols).slice(0, sideCount));
        void sideRows;
      } else {
        const left = gridSlots(Math.ceil(sideCount / 2), { x: 0.06, y: 0.14, width: 0.23, height: 0.58 }, gap * 0.6, 1);
        const right = gridSlots(Math.floor(sideCount / 2), { x: 0.71, y: 0.14, width: 0.23, height: 0.58 }, gap * 0.6, 1);
        slots.push(...left, ...right);
      }
      return { slots: slots.slice(0, count), algorithm: 'medallion-hero-with-flanks', frames: slots.map((_, i) => (i === 0 ? 'frame-gold-leaf' : 'frame-champagne')), masks: slots.map((_, i) => (i === 0 ? 'arch' : 'rectangle')), textArea: portrait ? 'overlay' : 'side' };
    }
    case 'travel_postcard': {
      if (count === 1) return { slots: [{ x: 0.08, y: 0.1, width: 0.84, height: 0.62 }], algorithm: 'single-postcard-view', frames: ['frame-postcard'], textArea: 'bottom' };
      const [hero, rest] = splitArea({ x: 0.08, y: 0.1, width: 0.84, height: 0.72 }, gap, portrait ? 'column' : 'row', 0.56);
      const restSlots = gridSlots(count - 1, rest, gap * 0.7, count - 1 <= 2 ? 1 : 2).slice(0, count - 1);
      const allSlots = [hero, ...restSlots];
      return { slots: allSlots, algorithm: 'postcard-hero-with-stamps', frames: allSlots.map((_, i) => (i === 0 ? 'frame-postcard' : 'frame-vintage')), textArea: 'bottom' };
    }
    case 'timeline': {
      const cols = 2;
      const rows = Math.ceil(count / cols);
      const railW = Math.max(0.025, gap * 0.6);
      const colW = (area.width - railW - gap * 2) / 2;
      const rowH = (area.height - gap * (rows - 1)) / rows;
      const slots: LayoutRect[] = [];
      for (let i = 0; i < count; i++) {
        const row = Math.floor(i / 2);
        const side = i % 2;
        const w = colW * 0.94;
        const x = side === 0 ? area.x + colW - w : area.x + colW + railW + gap;
        slots.push({ x, y: area.y + row * (rowH + gap) + rowH * 0.02, width: w, height: rowH * 0.94 });
      }
      return { slots, algorithm: 'alternating-timeline-rail', frames: slots.map(() => 'frame-ivory') };
    }
    case 'ramadan_lantern': {
      const patterns: number[][] = count <= 1 ? [[1]] : count === 2 ? [[1], [1]] : count === 3 ? [[1], [2]] : count === 4 ? [[1], [2], [1]] : count === 5 ? [[1], [2], [2]] : count === 6 ? [[1], [2], [2], [1]] : count === 7 ? [[1], [3], [3]] : count === 8 ? [[2], [3], [3]] : [[1], [3], [3], [count - 7]];
      const flat = patterns.flat().slice(0, count);
      if (flat.reduce((a, b) => a + b, 0) < count) flat[flat.length - 1] = (flat[flat.length - 1] ?? 0) + (count - flat.reduce((a, b) => a + b, 0));
      return { slots: rowSlots(count, flat, area, gap), algorithm: 'arched-symmetric-rows', masks: flat.map((_, i) => (i === 0 ? 'arch' : 'rounded_rectangle')), frames: flat.map(() => 'frame-lantern-glow') };
    }
    case 'eid_festive': {
      const cols = count <= 2 ? 2 : count <= 5 ? 2 : 3;
      const rows = Math.ceil(count / cols);
      const cellW = (area.width - gap * (cols - 1)) / cols;
      const cellH = (area.height - gap * (rows - 1)) / rows;
      const slots: LayoutRect[] = [];
      const rotations: number[] = [];
      for (let i = 0; i < count; i++) {
        const col = i % cols; const row = Math.floor(i / cols);
        const tilt = (i % 2 === 0 ? -1 : 1) * (2.5 + r() * 2.5);
        slots.push(clampRect({ x: area.x + col * (cellW + gap), y: area.y + row * (cellH + gap), width: cellW * 0.9, height: cellH * 0.86 }, 0.035));
        rotations.push(Math.round(tilt * 10) / 10);
      }
      return { slots, rotations, algorithm: 'festive-scattered-cards', frames: slots.map(() => 'frame-eid-festive') };
    }
    case 'botanical': {
      if (count === 1) return { slots: [{ x: 0.16, y: 0.14, width: 0.66, height: 0.62 }], algorithm: 'single-botanical-portrait', masks: ['botanical'], frames: ['frame-botanical-sprig'], textArea: 'bottom' };
      if (count === 2) {
        const [a, b] = splitArea({ x: 0.1, y: 0.12, width: 0.8, height: 0.68 }, gap, portrait ? 'column' : 'row', 0.58);
        return { slots: [{ ...a, x: a.x + 0.02, width: a.width - 0.04 }, { ...b, y: b.y + b.height * 0.08, height: b.height * 0.88 }], algorithm: 'botanical-offset-pair', masks: ['botanical', 'rounded_rectangle'], frames: ['frame-botanical-sprig', 'frame-botanical'] };
      }
      const main: LayoutRect = { x: 0.1, y: 0.1, width: 0.5, height: 0.56 };
      const rest = gridSlots(count - 1, { x: 0.63, y: 0.12, width: 0.28, height: 0.66 }, gap * 0.6, 1).slice(0, count - 1);
      const allSlots = [main, ...rest];
      return { slots: allSlots, algorithm: 'botanical-asymmetric-column', masks: allSlots.map((_, i) => (i === 0 ? 'botanical' : 'rounded_rectangle')), frames: allSlots.map(() => 'frame-botanical') };
    }
    case 'freeform':
    default: {
      const cols = count <= 3 ? (count === 3 ? 2 : count) : count <= 6 ? 3 : 3;
      const rows = Math.ceil(count / cols);
      const cellW = (area.width - gap * (cols - 1)) / cols;
      const cellH = (area.height - gap * (rows - 1)) / rows;
      const slots: LayoutRect[] = [];
      const rotations: number[] = [];
      for (let i = 0; i < count; i++) {
        const col = i % cols; const row = Math.floor(i / cols);
        const w = cellW * (0.84 + r() * 0.14); const h = cellH * (0.8 + r() * 0.16);
        const dx = (r() - 0.5) * 0.025; const dy = (r() - 0.5) * 0.02;
        slots.push(clampRect({ x: area.x + col * (cellW + gap) + dx, y: area.y + row * (cellH + gap) + dy, width: w, height: h }, 0.03));
        rotations.push(Math.round(((r() - 0.5) * 16) * 10) / 10);
      }
      return { slots, rotations, algorithm: 'overlapping-freeform-prints', frames: slots.map((_, i) => (i % 2 === 0 ? 'frame-ivory' : 'frame-champagne')) };
    }
  }
}

function textSlotsFor(count: number, area: 'top' | 'bottom' | 'side' | 'overlay', includeText: boolean, options: MagicLayoutOptions, seed: number): LayoutTextSlot[] {
  if (!includeText) return [];
  const text = options.text ?? {};
  const slots: LayoutTextSlot[] = [];
  const push = (role: LayoutTextSlot['role'], rect: LayoutRect, align: LayoutTextSlot['align'], suggestedPreset: string, placeholder: string, present: boolean) => {
    if (!present) return;
    slots.push({ id: `tx_${seed.toString(36)}_${role}`, role, rect: clampRect(rect, 0.05), align, suggestedPreset, placeholder });
  };
  void count;
  const vertical = area === 'bottom' || area === 'top';
  const titleRect: LayoutRect = vertical ? { x: 0.12, y: area === 'top' ? 0.06 : 0.78, width: 0.76, height: 0.085 } : { x: 0.07, y: 0.34, width: 0.36, height: 0.14 };
  const subtitleRect: LayoutRect = vertical ? { x: 0.14, y: area === 'top' ? 0.145 : 0.865, width: 0.72, height: 0.052 } : { x: 0.07, y: 0.49, width: 0.36, height: 0.08 };
  const dateRect: LayoutRect = vertical ? { x: 0.2, y: area === 'top' ? 0.2 : 0.92, width: 0.6, height: 0.036 } : { x: 0.07, y: 0.58, width: 0.36, height: 0.04 };
  const hasTitle = Boolean(text.title?.trim());
  const hasSubtitle = Boolean(text.subtitle?.trim());
  const hasDate = Boolean(text.date?.trim());
  push('title', titleRect, vertical ? 'center' : 'left', 'wedding-title', 'A title for this memory', hasTitle);
  push('subtitle', subtitleRect, vertical ? 'center' : 'left', 'romantic-letter', 'A few words', hasSubtitle);
  push('date', dateRect, vertical ? 'center' : 'left', 'anniversary-date', 'A date', hasDate);
  return slots;
}

export function buildMagicLayout(options: MagicLayoutOptions & { style: MagicStyle }): GeneratedLayout {
  const photos = options.photos ?? [];
  const count = Math.max(1, Math.min(20, options.count ?? photos.length ?? 4));
  const aspectInfo = resolveLayoutAspect(options.aspect, photos);
  const styleDef = MAGIC_STYLES.find((s) => s.key === options.style) ?? MAGIC_STYLES[0]!;
  const seed = hashSeed(`${options.style}:${aspectInfo.key}:${count}:${options.seed ?? 0}:${options.variant ?? 0}`);
  const margin = options.style === 'minimalist' ? 0.1 : options.style === 'film_strip' ? 0.055 : 0.06;
  const gap = options.style === 'minimalist' ? 0.035 : options.style === 'polaroid_scatter' ? 0.045 : 0.025;
  const built = makeSlotsForAlgorithm(options.style, count, aspectInfo.ratio, seed, margin, gap, photos);
  // Deterministic photo ordering: hero gets first photo selected by the couple; others follow input order.
  const photoOrder = Array.from({ length: count }, (_, i) => i);
  const slots: LayoutSlot[] = built.slots.slice(0, count).map((rect, i) => {
    const clamped = clampRect(rect, Math.min(margin, 0.035));
    const photo = photos[i];
    return {
      id: `sl_${seed.toString(36)}_${i}`,
      photoIndex: photoOrder[i] ?? i,
      rect: clamped,
      rotation: built.rotations?.[i] ?? 0,
      z: i,
      maskKey: built.masks?.[i] ?? 'rectangle',
      frameKey: built.frames?.[i] ?? null,
      role: i === 0 ? 'hero' : i < 3 ? 'support' : 'accent',
      focalPoint: { x: Math.min(1, Math.max(0, photo?.focalPoint?.x ?? 0.5)), y: Math.min(1, Math.max(0, photo?.focalPoint?.y ?? 0.5)) },
      cropRisk: cropRiskFor(photo, clamped, aspectInfo.ratio),
      fit: 'cover',
    };
  });
  const includeText = options.includeText ?? Boolean(options.text?.title || options.text?.subtitle || options.text?.date);
  const textSlots = textSlotsFor(count, built.textArea ?? 'bottom', includeText, options, seed);
  return {
    key: `magic-${options.style}-${aspectInfo.key.replace(/[^a-z0-9]/gi, '')}-${count}-${seed.toString(36).slice(0, 6)}`,
    style: options.style, family: options.style, title: styleDef.label, count, aspect: aspectInfo.key,
    canvas: { width: aspectInfo.width, height: aspectInfo.height },
    slots, textSlots, backgroundKey: styleDef.backgroundKey, decorativeKeys: [...styleDef.decorativeKeys],
    meta: { margin, gap, seed, algorithm: built.algorithm, textAware: includeText, photoOrder },
  };
}

/** Generates several distinct deterministic alternatives for the same photographs. */
export function generateMagicLayouts(options: MagicLayoutOptions = {}): GeneratedLayout[] {
  const photos = options.photos ?? [];
  const count = Math.max(1, Math.min(20, options.count ?? photos.length ?? 4));
  const styles: MagicStyle[] = options.style
    ? [options.style, ...MAGIC_STYLE_KEYS.filter((s) => s !== options.style && !['heart'].includes(s)).slice(0, 2) as MagicStyle[]]
    : suggestStyles(count, photos.length > 0 ? photos : Array.from({ length: count }, () => ({}))).slice(0, 6);
  const results: GeneratedLayout[] = [];
  const seen = new Set<string>();
  const baseSeed = options.seed ?? 0;
  for (let i = 0; i < styles.length && results.length < 6; i++) {
    const style = styles[i]!;
    const variant = i === 0 ? (options.variant ?? 0) : i;
    const layout = buildMagicLayout({ ...options, style, count, photos, variant, seed: baseSeed });
    const geometry = layoutSignatureGeometry(layout);
    if (seen.has(geometry) && results.length > 0) continue;
    seen.add(geometry);
    results.push(layout);
  }
  return results;
}

function layoutSignatureGeometry(layout: GeneratedLayout): string {
  return layout.slots.map((s) => `${s.rect.x.toFixed(3)},${s.rect.y.toFixed(3)},${s.rect.width.toFixed(3)},${s.rect.height.toFixed(3)},${s.rotation}`).join('|');
}

/** Deterministically suggests styles suited to photo count and orientations. */
export function suggestStyles(count: number, photos: LayoutPhotoInput[]): MagicStyle[] {
  const portraits = photos.filter((p) => photoOrientation(p) === 'portrait').length;
  const mixed = portraits > 0 && portraits < photos.length;
  const list: MagicStyle[] = [];
  if (count <= 1) list.push('minimalist', 'wedding_elegance', 'botanical', 'travel_postcard');
  else if (count <= 4) list.push('editorial', 'polaroid_scatter', 'gallery_grid', 'wedding_elegance', 'travel_postcard', 'minimalist');
  else if (count <= 8) list.push(mixed ? 'masonry' : 'editorial', 'gallery_grid', 'polaroid_scatter', 'timeline', 'freeform', 'botanical');
  else list.push('gallery_grid', 'masonry', 'heart', 'film_strip', 'timeline', 'freeform');
  return [...new Set(list)];
}

/** Converts a generated layout plus media ids into editable creative layers for a page. */
export function layoutToLayers(layout: GeneratedLayout, mediaIds: Array<string | null>, textValues?: { title?: string; subtitle?: string; date?: string }): CreativeLayer[] {
  const layers: CreativeLayer[] = [];
  for (const slot of layout.slots) {
    let mediaId = mediaIds[slot.photoIndex] ?? null;
    if (!mediaId) {
      // Reuse available media cyclically when fewer assets than slots were supplied.
      const available = mediaIds.filter(Boolean);
      mediaId = available.length ? (available[slot.photoIndex % available.length] ?? null) : null;
    }
    const transform = normalizeTransform({ x: slot.rect.x, y: slot.rect.y, width: slot.rect.width, height: slot.rect.height, rotation: slot.rotation });
    const layer = createBlankLayer({
      type: 'photo', transform, mediaId, mediaKind: 'image', caption: null, alt: null, crop: null, focalPoint: slot.focalPoint,
      adjustments: { exposure: 0, brightness: 0, contrast: 0, saturation: 0, warmth: 0, tint: 0, highlights: 0, shadows: 0, sharpness: 0, vignette: 0, blur: 0, opacity: 1 },
      filterKey: null, maskKey: slot.maskKey, frameKey: slot.frameKey, fit: slot.fit, cornerRadius: 0, border: null, shadow: null,
      rotationAdjust: 0, flipHorizontal: false, flipVertical: false, memoryId: null, voiceMediaId: null, interactive: false, animation: null, lockedAdjustments: false,
    }, `Photo ${slot.photoIndex + 1}`);
    layers.push(layer);
  }
  for (const slot of layout.textSlots) {
    const value = slot.role === 'title' ? textValues?.title : slot.role === 'subtitle' ? textValues?.subtitle : textValues?.date;
    const content = value?.trim() || slot.placeholder;
    const presetKey = slot.suggestedPreset;
    const layer = createBlankLayer({
      type: 'text', transform: normalizeTransform({ x: slot.rect.x, y: slot.rect.y, width: slot.rect.width, height: slot.rect.height }),
      text: content,
      style: defaultTextStyle({ presetKey, fontKey: presetKey.includes('date') ? 'jakarta' : presetKey === 'romantic-letter' ? 'cormorant_italic' : 'cormorant', align: slot.align, color: layout.backgroundKey.includes('espresso') || layout.backgroundKey.includes('midnight') ? '#FAF3EA' : presetKey.includes('date') ? '#9B7A44' : '#392330', fontSize: slot.role === 'title' ? 30 : slot.role === 'subtitle' ? 16 : 11, fontWeight: slot.role === 'date' ? 'medium' : 'semibold', letterSpacing: slot.role === 'date' ? 2.5 : 0.2, lineHeight: 1.18, fontFamily: '' }),
      memoryId: null, animation: null,
    }, slot.role[0]!.toUpperCase() + slot.role.slice(1));
    // Resolve family after style construction to keep exact renderer mapping.
    if (layer.element?.type === 'text') {
      layer.element.style.fontFamily = layer.element.style.fontKey === 'jakarta' ? 'PlusJakartaSans_500Medium' : layer.element.style.fontKey === 'cormorant_italic' ? 'CormorantGaramond_600SemiBold_Italic' : 'CormorantGaramond_600SemiBold';
    }
    layers.push(layer);
  }
  return layers;
}

/* ------------------------------------------------------------------------------------------------------------
 * Photo Collage Studio catalog — 100 distinct layouts across 10 families (30+ structural configs)
 * ---------------------------------------------------------------------------------------------------------- */

export interface CollageLayoutDef {
  key: string;
  name: string;
  family: CollageFamily;
  magicStyle: MagicStyle;
  photoCount: number;
  aspect: string;
  description: string;
  slots: Array<LayoutRect & { rotation: number; maskKey: string; frameKey: string | null }>;
  backgroundKey: string;
  decorativeKeys: string[];
  provenance: string;
  license: string;
  premium: boolean;
}

const COLLAGE_PROVENANCE = 'Original NOOR Together procedural layout';
const COLLAGE_LICENSE = 'NOOR Together original work';

const COLLAGE_FAMILIES: Array<{ key: CollageFamily; name: string; description: string; magicStyle: MagicStyle; counts: number[]; aspects: string[]; names: string[] }> = [
  { key: 'grid', name: 'Grid Collages', description: 'Clean architectural grids.', magicStyle: 'gallery_grid', counts: [2, 3, 4, 5, 6, 7, 8, 9, 10, 12], aspects: ['1:1', '4:5', '4:5', '1:1', '4:5', '1:1', '4:5', '1:1', '4:5', '1:1'], names: ['Duet Grid', 'Trio Grid', 'Four Corners', 'Five Frames', 'Six Windows', 'Seven Squares', 'Eight Stories', 'Nine Moments', 'Ten Tiles', 'Twelve Days'] },
  { key: 'masonry', name: 'Masonry Collages', description: 'Staggered column collages.', magicStyle: 'masonry', counts: [2, 3, 4, 5, 6, 7, 8, 9, 10, 12], aspects: ['4:5', '4:5', '1:1', '1:1', '4:5', '4:5', '16:9', '16:9', '4:5', '16:9'], names: ['Soft Columns', 'Three Pillars', 'Staggered Four', 'Story Columns', 'Linen Masonry', 'Seven Steps', 'Gallery Masonry', 'Wide Masonry', 'Ten Columns', 'Editorial Wall'] },
  { key: 'editorial', name: 'Editorial Collages', description: 'Hero-first magazine compositions.', magicStyle: 'editorial', counts: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11], aspects: ['16:9', '4:5', '4:5', '16:9', '16:9', '16:9', '16:9', '16:9', '16:9', '16:9'], names: ['Cover Pair', 'Opening Spread', 'Feature Story', 'Chapter Four', 'Magazine Five', 'Editorial Six', 'Cover Seven', 'Long Read', 'Feature Nine', 'Editorial Ten'] },
  { key: 'polaroid', name: 'Polaroid Collages', description: 'Instant prints with honest rotations.', magicStyle: 'polaroid_scatter', counts: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11], aspects: ['4:5', '4:5', '4:5', '1:1', '1:1', '4:5', '4:5', '4:5', '1:1', '4:5'], names: ['Two Instants', 'Polaroid Trio', 'Four Prints', 'Pinned Five', 'Instant Six', 'Seven Snapshots', 'Desk of Eight', 'Polaroid Nine', 'Album Ten', 'Instant Eleven'] },
  { key: 'film_strip', name: 'Film Strip Collages', description: 'Analog strip layouts with sprocket frames.', magicStyle: 'film_strip', counts: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12], aspects: ['16:9', '16:9', '16:9', '4:5', '4:5', '16:9', '16:9', '4:5', '16:9', '4:5'], names: ['Contact Sheet', 'Opening Reel', 'Five Frames', 'Double Strip', 'Reel Seven', 'Eight Exposures', 'Film Nine', 'Two Rolls', 'Wide Reel', 'Twelve Frames'] },
  { key: 'heart', name: 'Heart Collages', description: 'Heart-silhouette arrangements for love notes.', magicStyle: 'heart', counts: [5, 6, 7, 8, 9, 10, 11, 12, 13, 14], aspects: ['1:1', '1:1', '1:1', '1:1', '1:1', '1:1', '1:1', '1:1', '1:1', '1:1'], names: ['Little Heart', 'Heart of Six', 'Loving Seven', 'Heart Eight', 'Nine Heartbeats', 'Full Heart', 'Eleven Loves', 'Heart Gallery', 'Thirteen Memories', 'Forever Heart'] },
  { key: 'wedding', name: 'Wedding Collages', description: 'Symmetrical ceremony compositions.', magicStyle: 'wedding_elegance', counts: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11], aspects: ['4:5', '4:5', '4:5', '4:5', '16:9', '16:9', '16:9', '4:5', '16:9', '4:5'], names: ['Vow Pair', 'Ceremony Three', 'Nikah Four', 'Blessed Five', 'Reception Six', 'Wedding Seven', 'Eight Vows', 'Family Nine', 'Celebration Ten', 'Wedding Story'] },
  { key: 'timeline', name: 'Timeline Collages', description: 'Alternating cards along a timeline rail.', magicStyle: 'timeline', counts: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12], aspects: ['4:5', '4:5', '4:5', '4:5', '4:5', '4:5', '16:9', '4:5', '16:9', '4:5'], names: ['First Three', 'Four Chapters', 'Five Milestones', 'Our Story Six', 'Seven Seasons', 'Eight Years', 'Rail of Nine', 'Ten Memories', 'Eleven Dates', 'Story Twelve'] },
  { key: 'travel', name: 'Travel Collages', description: 'Postcard heroes with stamp-sized memories.', magicStyle: 'travel_postcard', counts: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11], aspects: ['16:9', '16:9', '16:9', '16:9', '4:5', '4:5', '16:9', '16:9', '4:5', '16:9'], names: ['Postcard Pair', 'Weekend Away', 'Four Cities', 'Five Stops', 'Journey Six', 'Seven Days', 'Road Trip', 'Nine Places', 'Ten Destinations', 'Travel Journal'] },
  { key: 'freeform', name: 'Freeform Collages', description: 'Playful overlapping scrapbook prints.', magicStyle: 'freeform', counts: [3, 4, 5, 6, 7, 8, 9, 10, 11, 12], aspects: ['1:1', '1:1', '4:5', '4:5', '1:1', '4:5', '4:5', '1:1', '4:5', '4:5'], names: ['Scrapbook Three', 'Kraft Four', 'Washi Five', 'Desk Six', 'Journal Seven', 'Keepsake Eight', 'Craft Nine', 'Memory Box', 'Scrapbook Eleven', 'Full Album'] },
];

let cachedCollageLayouts: CollageLayoutDef[] | null = null;

/** 100 distinct deterministic collage layouts: 10 families x 10 photo counts with varied aspects and structure. */
export function buildCollageLayouts(): CollageLayoutDef[] {
  if (cachedCollageLayouts) return cachedCollageLayouts;
  const out: CollageLayoutDef[] = [];
  for (const family of COLLAGE_FAMILIES) {
    for (let i = 0; i < family.counts.length; i++) {
      const count = family.counts[i]!;
      const aspect = family.aspects[i] ?? '4:5';
      const layout = buildMagicLayout({ style: family.magicStyle, count, aspect, seed: 700 + i, includeText: false });
      const name = family.names[i] ?? `${family.name} ${count}`;
      out.push({
        key: `collage-${family.key}-${String(count).padStart(2, '0')}-${i + 1}`,
        name, family: family.key, magicStyle: family.magicStyle, photoCount: count, aspect,
        description: `${name}: ${count} photographs in an original ${family.key.replace('_', ' ')} arrangement (${layout.meta.algorithm}).`,
        slots: layout.slots.map((s) => ({ ...s.rect, rotation: s.rotation, maskKey: s.maskKey, frameKey: s.frameKey })),
        backgroundKey: layout.backgroundKey, decorativeKeys: layout.decorativeKeys,
        provenance: COLLAGE_PROVENANCE, license: COLLAGE_LICENSE, premium: i >= 8,
      });
    }
  }
  cachedCollageLayouts = out;
  return out;
}

export function collageFamily(key: string): CollageFamily | null {
  return COLLAGE_FAMILIES.find((f) => f.key === key)?.key ?? null;
}

export const COLLAGE_FAMILY_LIST = COLLAGE_FAMILIES.map((f) => ({ key: f.key, name: f.name, description: f.description, counts: [...f.counts] }));

export const COLLAGE_LAYOUTS = buildCollageLayouts();
export const COLLAGE_LAYOUT_COUNT = COLLAGE_LAYOUTS.length;

/** Applies a saved collage layout to a creative page, returning new layers. */
export function applyCollageLayout(layout: CollageLayoutDef, mediaIds: Array<string | null>, options: { rotation?: boolean } = {}): CreativeLayer[] {
  return layout.slots.map((slot, index) => {
    const available = mediaIds.filter(Boolean);
    const mediaId = mediaIds[index] ?? (available.length ? available[index % available.length] ?? null : null);
    const layer = createBlankLayer({
      type: 'photo',
      transform: normalizeTransform({ x: slot.x, y: slot.y, width: slot.width, height: slot.height, rotation: options.rotation === false ? 0 : slot.rotation }),
      mediaId, mediaKind: 'image', caption: null, alt: null, crop: null, focalPoint: { x: 0.5, y: 0.5 },
      adjustments: { exposure: 0, brightness: 0, contrast: 0, saturation: 0, warmth: 0, tint: 0, highlights: 0, shadows: 0, sharpness: 0, vignette: 0, blur: 0, opacity: 1 },
      filterKey: null, maskKey: slot.maskKey, frameKey: slot.frameKey, fit: 'cover', cornerRadius: 0, border: null, shadow: null,
      rotationAdjust: 0, flipHorizontal: false, flipVertical: false, memoryId: null, voiceMediaId: null, interactive: false, animation: null, lockedAdjustments: false,
    }, `Photo ${index + 1}`);
    return layer;
  });
}

/** Produces a fresh page document populated from a collage layout. */
export function collageLayoutToDocument(layout: CollageLayoutDef, mediaIds: Array<string | null>, title = layout.name): CreativeDocument {
  const aspectInfo = resolveLayoutAspect(layout.aspect);
  const doc: CreativeDocument = {
    schemaVersion: 2, id: newCreativeId('cd'), kind: 'collage', title,
    metadata: { createdAt: Date.now(), updatedAt: Date.now(), description: layout.description, language: 'en', rtl: false, tags: [layout.family], template: null, source: { type: 'photos', id: null } },
    canvas: { presetKey: aspectInfo.key, aspect: layout.aspect === '4:5' || layout.aspect === '16:9' || layout.aspect === '1:1' ? layout.aspect : 'custom', width: aspectInfo.width, height: aspectInfo.height, unit: 'pt', background: { type: 'paper', color: safeColor('#FAF3EA'), paperKey: layout.backgroundKey } },
    pages: [{
      id: newCreativeId('pg'), name: 'Page 1', index: 0,
      background: { type: 'paper', color: '#FAF3EA', paperKey: layout.backgroundKey, overlayOpacity: 0.25 },
      layers: applyCollageLayout(layout, mediaIds), transitionKey: null, bookmarked: false, interactive: false,
    }],
    exportSettings: { formats: ['png', 'jpeg', 'pdf'], defaultFormat: 'png', aspect: layout.aspect === '16:9' ? '16:9' : layout.aspect === '1:1' ? '1:1' : '4:5', resolution: '1080p', dpi: 300, quality: 0.94, includeBleed: false, includeSafeArea: true, transparentBackground: false },
    version: 1,
  };
  return doc;
}

export type { CreativeDocument, CreativePage };
