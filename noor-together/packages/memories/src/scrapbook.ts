/**
 * Versioned scrapbook page document.
 *
 * Pages are stored as structured JSON (never flattened images) so every element stays editable and
 * collaborative edits can be merged and versioned. Coordinates are normalised (0..1) against the page box,
 * with font sizes expressed in base points for a 360pt wide canvas. The renderer scales both uniformly.
 */

export const SCRAPBOOK_SCHEMA_VERSION = 1 as const;
export const MAX_PAGE_ELEMENTS = 80;
export const MAX_TEXT_LENGTH = 2000;

export type PageElementType = 'photo' | 'text' | 'sticker' | 'frame' | 'shape' | 'tape' | 'line';
export type ElementFont = 'serif' | 'sans' | 'hand';
export type ElementAlign = 'left' | 'center' | 'right';
export type ElementShape = 'rect' | 'circle' | 'arch' | 'heart' | 'line' | 'oval';

export interface PageElement {
  id: string;
  type: PageElementType;
  /** Normalised position and size (0..1 of the page box). */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Degrees, -180..180. */
  rotation: number;
  z: number;
  opacity: number;
  locked?: boolean;
  /** Photo / video / frame media reference. */
  mediaId?: string | null;
  mediaKind?: 'image' | 'video';
  caption?: string | null;
  alt?: string | null;
  crop?: { x: number; y: number; scale: number } | null;
  /** Text content and styling. */
  text?: string | null;
  fontFamily?: ElementFont;
  fontSize?: number;
  fontWeight?: 'regular' | 'medium' | 'semibold' | 'bold';
  fontStyle?: 'normal' | 'italic';
  lineSpacing?: number;
  color?: string | null;
  align?: ElementAlign;
  background?: string | null;
  /** Decoration keys from the original NOOR asset library. */
  assetKey?: string | null;
  frameKey?: string | null;
  shape?: ElementShape | null;
  /** Optional memory reference for embedded media / video / voice widgets. */
  memoryId?: string | null;
  voiceMediaId?: string | null;
  cornerRadius?: number;
  decorative?: boolean;
}

export interface PageDocument {
  schemaVersion: typeof SCRAPBOOK_SCHEMA_VERSION;
  backgroundKey: string;
  backgroundTint?: string | null;
  elements: PageElement[];
}

export interface PageSize {
  width: number;
  height: number;
  ratio: 'portrait' | 'square' | 'landscape';
}

export const PAGE_SIZES: Record<'portrait' | 'square' | 'landscape', PageSize> = {
  portrait: { width: 360, height: 480, ratio: 'portrait' },
  square: { width: 360, height: 360, ratio: 'square' },
  landscape: { width: 360, height: 270, ratio: 'landscape' },
};

const ELEMENT_TYPES: PageElementType[] = ['photo', 'text', 'sticker', 'frame', 'shape', 'tape', 'line'];
const FONTS: ElementFont[] = ['serif', 'sans', 'hand'];
const ALIGNS: ElementAlign[] = ['left', 'center', 'right'];
const SHAPES: ElementShape[] = ['rect', 'circle', 'arch', 'heart', 'line', 'oval'];
const WEIGHTS: PageElement['fontWeight'][] = ['regular', 'medium', 'semibold', 'bold'];

const clamp = (n: number, min: number, max: number) => (Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min);
const asString = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : null);
const asBoolean = (v: unknown) => (typeof v === 'boolean' ? v : undefined);

export function newElementId(): string {
  return `el_${crypto.randomUUID().replaceAll('-', '').slice(0, 14)}`;
}

export function createBlankDocument(backgroundKey = 'paper-ivory'): PageDocument {
  return { schemaVersion: SCRAPBOOK_SCHEMA_VERSION, backgroundKey, backgroundTint: null, elements: [] };
}

export function normalizeElement(raw: unknown, index: number, issues?: string[]): PageElement | null {
  if (!raw || typeof raw !== 'object') {
    issues?.push(`element ${index}: not an object`);
    return null;
  }
  const r = raw as Record<string, unknown>;
  const type = ELEMENT_TYPES.includes(r.type as PageElementType) ? (r.type as PageElementType) : null;
  if (!type) {
    issues?.push(`element ${index}: unsupported type`);
    return null;
  }
  const num = (key: string, fallback: number) => (typeof r[key] === 'number' && Number.isFinite(r[key]) ? (r[key] as number) : fallback);
  const text = asString(r.text, MAX_TEXT_LENGTH);
  if (type === 'text' && text && text.length > MAX_TEXT_LENGTH) issues?.push(`element ${index}: text truncated`);
  const el: PageElement = {
    id: typeof r.id === 'string' && /^[a-zA-Z0-9_-]{1,48}$/.test(r.id) ? r.id : newElementId(),
    type,
    x: clamp(num('x', 0.1), 0, 1),
    y: clamp(num('y', 0.1), 0, 1),
    w: clamp(num('w', 0.3), 0.02, 1),
    h: clamp(num('h', 0.2), 0.02, 1),
    rotation: clamp(num('rotation', 0), -180, 180),
    z: clamp(Math.round(num('z', index)), 0, 500),
    opacity: clamp(num('opacity', 1), 0.05, 1),
    locked: asBoolean(r.locked),
  };
  // Keep elements inside the page where possible.
  if (el.x + el.w > 1) el.x = clamp(1 - el.w, 0, 1);
  if (el.y + el.h > 1) el.y = clamp(1 - el.h, 0, 1);
  if (type === 'photo' || type === 'frame' || type === 'sticker') {
    el.mediaId = asString(r.mediaId, 80);
    el.mediaKind = r.mediaKind === 'video' ? 'video' : 'image';
    el.caption = asString(r.caption, 300);
    el.alt = asString(r.alt, 300);
    if (r.crop && typeof r.crop === 'object') {
      const c = r.crop as Record<string, unknown>;
      el.crop = { x: clamp(Number(c.x) || 0, -1, 1), y: clamp(Number(c.y) || 0, -1, 1), scale: clamp(Number(c.scale) || 1, 1, 4) };
    }
    el.frameKey = asString(r.frameKey, 80);
    el.assetKey = asString(r.assetKey, 80);
    el.memoryId = asString(r.memoryId, 80);
    el.voiceMediaId = asString(r.voiceMediaId, 80);
  }
  if (type === 'text') {
    el.text = text ?? '';
    el.fontFamily = FONTS.includes(r.fontFamily as ElementFont) ? (r.fontFamily as ElementFont) : 'serif';
    el.fontSize = clamp(num('fontSize', 18), 8, 96);
    el.fontWeight = WEIGHTS.includes(r.fontWeight as PageElement['fontWeight']) ? (r.fontWeight as PageElement['fontWeight']) : 'regular';
    el.fontStyle = r.fontStyle === 'italic' ? 'italic' : 'normal';
    el.lineSpacing = clamp(num('lineSpacing', 1.25), 0.8, 2.5);
    el.color = asString(r.color, 16) ?? '#4C3B32';
    el.align = ALIGNS.includes(r.align as ElementAlign) ? (r.align as ElementAlign) : 'left';
    el.background = asString(r.background, 16);
    el.cornerRadius = clamp(num('cornerRadius', 0), 0, 48);
  }
  if (type === 'sticker' || type === 'tape') {
    el.assetKey = asString(r.assetKey, 80) ?? (type === 'sticker' ? 'sticker-sprig' : 'tape-linen');
  }
  if (type === 'frame') el.frameKey = asString(r.frameKey, 80) ?? 'frame-champagne';
  if (type === 'shape' || type === 'line') {
    el.shape = SHAPES.includes(r.shape as ElementShape) ? (r.shape as ElementShape) : type === 'line' ? 'line' : 'rect';
    el.color = asString(r.color, 16) ?? '#C4A16D';
    el.cornerRadius = clamp(num('cornerRadius', 0), 0, 64);
  }
  if (type === 'photo' || type === 'frame') el.cornerRadius = clamp(num('cornerRadius', 0), 0, 64);
  if (r.decorative === true) el.decorative = true;
  return el;
}

/** Normalises untrusted input into a safe, bounded page document. Never throws. */
export function normalizePageDocument(raw: unknown): { document: PageDocument; issues: string[] } {
  const issues: string[] = [];
  const source = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const backgroundKey = typeof source.backgroundKey === 'string' && /^[a-z0-9_-]{1,64}$/i.test(source.backgroundKey) ? source.backgroundKey : 'paper-ivory';
  const backgroundTint = typeof source.backgroundTint === 'string' && /^#[0-9a-f]{6}$/i.test(source.backgroundTint) ? source.backgroundTint : null;
  const rawElements = Array.isArray(source.elements) ? source.elements : [];
  if (rawElements.length > MAX_PAGE_ELEMENTS) issues.push(`page truncated to ${MAX_PAGE_ELEMENTS} elements`);
  const seen = new Set<string>();
  const elements: PageElement[] = [];
  for (let i = 0; i < Math.min(rawElements.length, MAX_PAGE_ELEMENTS); i++) {
    const element = normalizeElement(rawElements[i], i, issues);
    if (!element) continue;
    if (seen.has(element.id)) element.id = newElementId();
    seen.add(element.id);
    elements.push(element);
  }
  elements.sort((a, b) => a.z - b.z);
  // Re-normalise z so ordering stays compact.
  elements.forEach((e, i) => { e.z = i; });
  return { document: { schemaVersion: SCRAPBOOK_SCHEMA_VERSION, backgroundKey, backgroundTint, elements }, issues };
}

export function assertValidPageDocument(raw: unknown): PageDocument {
  if (!raw || typeof raw !== 'object') throw new Error('Page document must be an object');
  const { document } = normalizePageDocument(raw);
  return document;
}

/** Inserts or replaces an element, keeping z-order compact. */
export function upsertElement(document: PageDocument, element: PageElement): PageDocument {
  const exists = document.elements.some((e) => e.id === element.id);
  const elements = exists ? document.elements.map((e) => (e.id === element.id ? { ...element } : e)) : [...document.elements, { ...element }];
  elements.sort((a, b) => a.z - b.z);
  elements.forEach((e, i) => { e.z = i; });
  return { ...document, elements };
}

export function removeElement(document: PageDocument, elementId: string): PageDocument {
  const elements = document.elements.filter((e) => e.id !== elementId);
  elements.forEach((e, i) => { e.z = i; });
  return { ...document, elements };
}

export function duplicateElementInDocument(document: PageDocument, elementId: string): { document: PageDocument; element: PageElement | null } {
  const found = document.elements.find((e) => e.id === elementId);
  if (!found) return { document, element: null };
  const copy: PageElement = { ...found, id: newElementId(), x: clamp(found.x + 0.03, 0, 1 - found.w), y: clamp(found.y + 0.03, 0, 1 - found.h), z: found.z + 1 };
  const next = upsertElement(document, copy);
  return { document: next, element: copy };
}

export function reorderElements(document: PageDocument, elementId: string, direction: 'front' | 'back' | 'forward' | 'backward'): PageDocument {
  const list = [...document.elements].sort((a, b) => a.z - b.z);
  const index = list.findIndex((e) => e.id === elementId);
  if (index < 0) return document;
  const [item] = list.splice(index, 1);
  const target = direction === 'front' ? list.length : direction === 'back' ? 0 : direction === 'forward' ? Math.min(list.length, index + 1) : Math.max(0, index - 1);
  list.splice(target, 0, item!);
  list.forEach((e, i) => { e.z = i; });
  return { ...document, elements: list };
}

export interface AlignmentGuide {
  axis: 'x' | 'y';
  /** Normalised position of the guide line. */
  at: number;
  kind: 'edge' | 'center' | 'page';
}

/** Computes alignment guides for a moving element against the page and its siblings. */
export function alignmentGuides(document: PageDocument, movingId: string, threshold = 0.015): AlignmentGuide[] {
  const moving = document.elements.find((e) => e.id === movingId);
  if (!moving) return [];
  const guides: AlignmentGuide[] = [];
  const xs: { at: number; kind: AlignmentGuide['kind'] }[] = [
    { at: 0, kind: 'page' }, { at: 0.5, kind: 'page' }, { at: 1, kind: 'page' },
  ];
  const ys: { at: number; kind: AlignmentGuide['kind'] }[] = [
    { at: 0, kind: 'page' }, { at: 0.5, kind: 'page' }, { at: 1, kind: 'page' },
  ];
  for (const other of document.elements) {
    if (other.id === moving.id) continue;
    xs.push({ at: other.x, kind: 'edge' }, { at: other.x + other.w / 2, kind: 'center' }, { at: other.x + other.w, kind: 'edge' });
    ys.push({ at: other.y, kind: 'edge' }, { at: other.y + other.h / 2, kind: 'center' }, { at: other.y + other.h, kind: 'edge' });
  }
  const mxs = [moving.x, moving.x + moving.w / 2, moving.x + moving.w];
  const mys = [moving.y, moving.y + moving.h / 2, moving.y + moving.h];
  for (const x of xs) {
    if (mxs.some((v) => Math.abs(v - x.at) <= threshold) && !guides.some((g) => g.axis === 'x' && g.at === x.at)) guides.push({ axis: 'x', at: x.at, kind: x.kind });
  }
  for (const y of ys) {
    if (mys.some((v) => Math.abs(v - y.at) <= threshold) && !guides.some((g) => g.axis === 'y' && g.at === y.at)) guides.push({ axis: 'y', at: y.at, kind: y.kind });
  }
  return guides;
}

export interface TemplateSeed {
  key: string;
  collection: string;
  name: string;
  description: string;
  pageSize: 'portrait' | 'square' | 'landscape';
  document: PageDocument;
}

/** Instantiates a blank editable document from a template's structured layout. */
export function instantiateTemplate(template: { layout: PageDocument; pageSize?: 'portrait' | 'square' | 'landscape' }): PageDocument {
  const { document } = normalizePageDocument(template.layout);
  return {
    ...document,
    elements: document.elements.map((e) => ({
      ...e,
      id: newElementId(),
      mediaId: null,
      ...(e.type === 'photo' ? { caption: e.caption ?? 'Add a photograph' } : null),
    })),
  };
}

/** Compares two documents ignoring ids and z-order for lightweight change detection. */
export function documentsEqual(a: PageDocument, b: PageDocument): boolean {
  const strip = (d: PageDocument) => ({
    backgroundKey: d.backgroundKey, backgroundTint: d.backgroundTint ?? null,
    elements: [...d.elements].sort((x, y) => (x.id < y.id ? -1 : 1)).map(({ z: _z, id: _id, ...rest }) => rest),
  });
  return JSON.stringify(strip(a)) === JSON.stringify(strip(b));
}
