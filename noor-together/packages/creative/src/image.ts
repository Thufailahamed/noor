/**
 * Non-destructive photograph pipeline.
 *
 * Adjustments are stored as editable parameters on the creative document and never overwrite originals.
 * `adjustmentsToColorMatrix` produces a deterministic 4x5 colour matrix for native/Skia/WebGL renderers;
 * `adjustmentOverlays` produces the lightweight compositing approximation used by the React Native preview
 * renderer so preview and device-rendered exports share identical parameters. No photograph leaves the
 * device for ordinary editing and no external vision service is used.
 */
import { defaultImageAdjustments, normalizeImageAdjustments, safeColor, type ImageAdjustments, type ImageCrop, type FocalPoint } from './document';

export type AdjustmentKey = keyof ImageAdjustments;

export const ADJUSTMENT_DEFINITIONS: Array<{ key: AdjustmentKey; label: string; min: number; max: number; step: number; unit: string; group: 'light' | 'colour' | 'detail' }> = [
  { key: 'exposure', label: 'Exposure', min: -100, max: 100, step: 1, unit: '', group: 'light' },
  { key: 'brightness', label: 'Brightness', min: -100, max: 100, step: 1, unit: '', group: 'light' },
  { key: 'contrast', label: 'Contrast', min: -100, max: 100, step: 1, unit: '', group: 'light' },
  { key: 'saturation', label: 'Saturation', min: -100, max: 100, step: 1, unit: '', group: 'colour' },
  { key: 'warmth', label: 'Warmth', min: -100, max: 100, step: 1, unit: '', group: 'colour' },
  { key: 'tint', label: 'Tint', min: -100, max: 100, step: 1, unit: '', group: 'colour' },
  { key: 'highlights', label: 'Highlights', min: -100, max: 100, step: 1, unit: '', group: 'light' },
  { key: 'shadows', label: 'Shadows', min: -100, max: 100, step: 1, unit: '', group: 'light' },
  { key: 'sharpness', label: 'Sharpness', min: 0, max: 100, step: 1, unit: '', group: 'detail' },
  { key: 'vignette', label: 'Vignette', min: 0, max: 100, step: 1, unit: '', group: 'detail' },
  { key: 'blur', label: 'Blur', min: 0, max: 100, step: 1, unit: '', group: 'detail' },
  { key: 'opacity', label: 'Opacity', min: 0, max: 1, step: 0.05, unit: '', group: 'detail' },
];

export interface FilterPresetDef {
  key: string;
  name: string;
  description: string;
  adjustments: Partial<ImageAdjustments>;
  /** Presentation-only tint used by lightweight renderers. */
  overlay?: { color: string; opacity: number; blendMode: 'normal' | 'multiply' | 'screen' | 'overlay' | 'soft_light' };
  provenance: string;
  license: string;
}

const FILTER_PROVENANCE = 'Original NOOR Together filter preset';
const FILTER_LICENSE = 'NOOR Together original work';

export const FILTER_PRESETS: FilterPresetDef[] = [
  { key: 'wedding-ivory', name: 'Wedding Ivory', description: 'Soft ivory highlights with gentle warmth and lifted shadows.', adjustments: { exposure: 4, brightness: 4, contrast: -6, saturation: -12, warmth: 10, highlights: -10, shadows: 12, vignette: 8 }, overlay: { color: '#FAF3EA', opacity: 0.08, blendMode: 'screen' }, provenance: FILTER_PROVENANCE, license: FILTER_LICENSE },
  { key: 'golden-memories', name: 'Golden Memories', description: 'Golden-hour warmth with creamy midtones.', adjustments: { exposure: 3, contrast: 6, saturation: 12, warmth: 24, tint: 4, highlights: -6, shadows: 8, vignette: 14 }, overlay: { color: '#D9B4A0', opacity: 0.1, blendMode: 'soft_light' }, provenance: FILTER_PROVENANCE, license: FILTER_LICENSE },
  { key: 'soft-romance', name: 'Soft Romance', description: 'Blush highlights, lowered clarity and a dreamy softness.', adjustments: { exposure: 5, brightness: 6, contrast: -10, saturation: 6, warmth: 8, tint: 12, highlights: -12, shadows: 14, blur: 4, vignette: 12 }, overlay: { color: '#FCE8F0', opacity: 0.1, blendMode: 'screen' }, provenance: FILTER_PROVENANCE, license: FILTER_LICENSE },
  { key: 'vintage-film', name: 'Vintage Film', description: 'Faded blacks, warm grain tones and muted colour.', adjustments: { contrast: -8, saturation: -18, warmth: 16, tint: -4, highlights: -14, shadows: 20, vignette: 22, sharpness: 8 }, overlay: { color: '#C4A16D', opacity: 0.12, blendMode: 'soft_light' }, provenance: FILTER_PROVENANCE, license: FILTER_LICENSE },
  { key: 'midnight-blue', name: 'Midnight Blue', description: 'Cool shadows with deep blue highlights.', adjustments: { exposure: -4, contrast: 12, saturation: -6, warmth: -26, tint: -8, highlights: -10, shadows: -4, vignette: 18 }, overlay: { color: '#26334D', opacity: 0.12, blendMode: 'multiply' }, provenance: FILTER_PROVENANCE, license: FILTER_LICENSE },
  { key: 'warm-home', name: 'Warm Home', description: 'Comforting amber light for everyday moments at home.', adjustments: { exposure: 2, contrast: 4, saturation: 8, warmth: 18, tint: 6, shadows: 12, highlights: -6, vignette: 10 }, overlay: { color: '#E8B88A', opacity: 0.09, blendMode: 'soft_light' }, provenance: FILTER_PROVENANCE, license: FILTER_LICENSE },
  { key: 'travel-editorial', name: 'Travel Editorial', description: 'Crisp contrast, clear blues and confident colour.', adjustments: { contrast: 14, saturation: 12, warmth: -4, highlights: -8, shadows: 6, sharpness: 18, vignette: 6 }, overlay: { color: '#6C8B7A', opacity: 0.04, blendMode: 'soft_light' }, provenance: FILTER_PROVENANCE, license: FILTER_LICENSE },
  { key: 'botanical', name: 'Botanical', description: 'Sage greens with soft, natural contrast.', adjustments: { contrast: -4, saturation: 8, warmth: -6, tint: -10, highlights: -8, shadows: 10, vignette: 8 }, overlay: { color: '#8E9E86', opacity: 0.08, blendMode: 'soft_light' }, provenance: FILTER_PROVENANCE, license: FILTER_LICENSE },
  { key: 'ramadan-lantern', name: 'Ramadan Lantern', description: 'Deep evening blues with warm lantern highlights.', adjustments: { exposure: -2, contrast: 12, saturation: 4, warmth: 14, tint: -6, highlights: 8, shadows: -8, vignette: 24 }, overlay: { color: '#C4A16D', opacity: 0.1, blendMode: 'overlay' }, provenance: FILTER_PROVENANCE, license: FILTER_LICENSE },
  { key: 'timeless-bw', name: 'Timeless Black & White', description: 'Monochrome with rich contrast and gentle vignette.', adjustments: { contrast: 16, saturation: -100, warmth: 0, tint: 0, highlights: -6, shadows: 10, vignette: 16, sharpness: 10 }, overlay: { color: '#FFFFFF', opacity: 0.0, blendMode: 'normal' }, provenance: FILTER_PROVENANCE, license: FILTER_LICENSE },
];

export function filterPreset(key: string | null | undefined): FilterPresetDef | null {
  return FILTER_PRESETS.find((f) => f.key === key) ?? null;
}

export function effectiveAdjustments(base: Partial<ImageAdjustments>, filterKey?: string | null): ImageAdjustments {
  const preset = filterPreset(filterKey);
  const merged = normalizeImageAdjustments(base);
  if (!preset) return merged;
  const out = { ...merged };
  for (const [k, v] of Object.entries(preset.adjustments)) {
    const key = k as AdjustmentKey;
    if (key === 'opacity') out.opacity = Math.min(out.opacity, v ?? 1);
    else out[key] = (out[key] ?? 0) + (v ?? 0);
  }
  return normalizeImageAdjustments(out);
}

/* ------------------------------------------------------------------------------------------------------------
 * Deterministic colour matrices (4 x 5, applied to RGBA 0..1)
 * ---------------------------------------------------------------------------------------------------------- */

export type ColorMatrix = [number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number];

export const IDENTITY_COLOR_MATRIX: ColorMatrix = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0];

const luma = { r: 0.2126, g: 0.7152, b: 0.0722 };

export function composeColorMatrices(a: ColorMatrix, b: ColorMatrix): ColorMatrix {
  const out = new Array(20).fill(0) as ColorMatrix;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 5; col++) {
      let value = 0;
      for (let k = 0; k < 4; k++) value += a[row * 5 + k]! * b[k * 5 + col]!;
      if (col === 4) value += a[row * 5 + 4]!;
      out[row * 5 + col] = Math.round(value * 1e6) / 1e6;
    }
  }
  return out;
}

export function saturationMatrix(amount: number): ColorMatrix {
  const s = Math.max(0, 1 + amount / 100);
  const inv = 1 - s;
  return [
    inv * luma.r + s, inv * luma.g, inv * luma.b, 0, 0,
    inv * luma.r, inv * luma.g + s, inv * luma.b, 0, 0,
    inv * luma.r, inv * luma.g, inv * luma.b + s, 0, 0,
    0, 0, 0, 1, 0,
  ];
}

export function contrastMatrix(amount: number): ColorMatrix {
  const c = Math.max(0, 1 + amount / 100);
  const offset = (1 - c) * 0.5;
  return [c, 0, 0, 0, offset, 0, c, 0, 0, offset, 0, 0, c, 0, offset, 0, 0, 0, 1, 0];
}

export function brightnessMatrix(amount: number): ColorMatrix {
  const offset = amount / 100;
  return [1, 0, 0, 0, offset, 0, 1, 0, 0, offset, 0, 0, 1, 0, offset, 0, 0, 0, 1, 0];
}

export function exposureMatrix(amount: number): ColorMatrix {
  const gain = 2 ** (amount / 100);
  return [gain, 0, 0, 0, 0, 0, gain, 0, 0, 0, 0, 0, gain, 0, 0, 0, 0, 0, 1, 0];
}

export function warmthMatrix(amount: number): ColorMatrix {
  const w = amount / 100;
  return [1 + w * 0.08, 0, 0, 0, 0, 0, 1 + w * 0.025, 0, 0, 0, 0, 0, 1 - w * 0.075, 0, 0, 0, 0, 0, 1, 0];
}

export function tintMatrix(amount: number): ColorMatrix {
  const t = amount / 100;
  return [1 + t * 0.035, 0, 0, 0, 0, 0, 1 - t * 0.055, 0, 0, 0, 0, 0, 1 + t * 0.035, 0, 0, 0, 0, 0, 1, 0];
}

export function shadowsHighlightsMatrix(shadows: number, highlights: number): ColorMatrix {
  // Approximate tone curve with global lift (+shadows) and highlight recovery (-highlights), kept invertible and bounded.
  const lift = shadows / 450;
  const gain = 1 - Math.max(0, highlights) / 500 + Math.max(0, -highlights) / 800;
  return [gain, 0, 0, 0, lift, 0, gain, 0, 0, lift, 0, 0, gain, 0, lift, 0, 0, 0, 1, 0];
}

export function adjustmentsToColorMatrix(adjustments: Partial<ImageAdjustments>, filterKey?: string | null): ColorMatrix {
  const adj = effectiveAdjustments(adjustments, filterKey);
  let matrix = IDENTITY_COLOR_MATRIX;
  matrix = composeColorMatrices(matrix, brightnessMatrix(adj.brightness));
  matrix = composeColorMatrices(matrix, exposureMatrix(adj.exposure));
  matrix = composeColorMatrices(matrix, contrastMatrix(adj.contrast));
  matrix = composeColorMatrices(matrix, saturationMatrix(adj.saturation));
  matrix = composeColorMatrices(matrix, warmthMatrix(adj.warmth));
  matrix = composeColorMatrices(matrix, tintMatrix(adj.tint));
  matrix = composeColorMatrices(matrix, shadowsHighlightsMatrix(adj.shadows, adj.highlights));
  return matrix;
}

/** CSS filter string for web previews / future native integrations. Deterministic from parameters. */
export function adjustmentsToCssFilter(adjustments: Partial<ImageAdjustments>, filterKey?: string | null): string {
  const adj = effectiveAdjustments(adjustments, filterKey);
  const parts = [
    `brightness(${(1 + adj.brightness / 100) * 2 ** (adj.exposure / 100)})`,
    `contrast(${Math.max(0, 1 + adj.contrast / 100)})`,
    `saturate(${Math.max(0, 1 + adj.saturation / 100)})`,
    `sepia(${Math.min(1, Math.max(0, adj.warmth / 220))})`,
    `hue-rotate(${Math.round(-adj.warmth / 12 + adj.tint / 18)}deg)`,
  ];
  if (adj.blur > 0) parts.push(`blur(${(adj.blur / 240).toFixed(2)}px)`);
  return parts.join(' ');
}

/** Lightweight layered overlays for React Native views (preview and device-rendered exports stay in sync). */
export function adjustmentOverlays(adjustments: Partial<ImageAdjustments>, filterKey?: string | null): Array<{ color: string; opacity: number; blendMode: string }> {
  const adj = effectiveAdjustments(adjustments, filterKey);
  const overlays: Array<{ color: string; opacity: number; blendMode: string }> = [];
  const preset = filterPreset(filterKey);
  if (preset?.overlay && preset.overlay.opacity > 0) overlays.push({ color: preset.overlay.color, opacity: preset.overlay.opacity, blendMode: preset.overlay.blendMode });
  const light = adj.brightness / 100 + adj.exposure / 200 + adj.shadows / 300 + adj.highlights / 400;
  if (Math.abs(light) > 0.01) overlays.push({ color: light > 0 ? '#FFFFFF' : '#000000', opacity: Math.min(0.42, Math.abs(light) * 0.35), blendMode: 'normal' });
  if (Math.abs(adj.warmth) > 4) overlays.push({ color: adj.warmth > 0 ? '#F0A860' : '#5C7FA8', opacity: Math.min(0.28, Math.abs(adj.warmth) / 420), blendMode: 'soft_light' });
  if (Math.abs(adj.tint) > 4) overlays.push({ color: adj.tint > 0 ? '#D45D8C' : '#8E9E86', opacity: Math.min(0.22, Math.abs(adj.tint) / 460), blendMode: 'soft_light' });
  if (adj.saturation < -10) overlays.push({ color: '#8C8782', opacity: Math.min(0.38, Math.abs(adj.saturation) / 260), blendMode: 'normal' });
  if (adj.saturation > 10) overlays.push({ color: '#D9A066', opacity: Math.min(0.12, adj.saturation / 800), blendMode: 'soft_light' });
  return overlays;
}

export function adjustmentsAreNeutral(adjustments: Partial<ImageAdjustments>, filterKey?: string | null): boolean {
  if (filterKey) return false;
  const adj = normalizeImageAdjustments(adjustments);
  const base = defaultImageAdjustments();
  return (Object.keys(base) as AdjustmentKey[]).every((k) => Math.abs(adj[k] - base[k]) < 1e-6);
}

/* ------------------------------------------------------------------------------------------------------------
 * Masks & frames
 * ---------------------------------------------------------------------------------------------------------- */

export interface MaskDefinition {
  key: string;
  label: string;
  category: 'basic' | 'keepsake' | 'decorative' | 'festive' | 'custom';
  description: string;
  vector: boolean;
  /** Frame decoration key used when this mask is rendered. */
  frameKey?: string;
}

export const MASK_DEFINITIONS: MaskDefinition[] = [
  { key: 'rectangle', label: 'Rectangle', category: 'basic', description: 'Clean rectangular crop.', vector: false },
  { key: 'rounded_rectangle', label: 'Rounded rectangle', category: 'basic', description: 'Soft rounded corners.', vector: false },
  { key: 'circle', label: 'Circle', category: 'basic', description: 'Perfect circular portrait.', vector: true },
  { key: 'oval', label: 'Oval', category: 'basic', description: 'Cameo-style oval.', vector: true },
  { key: 'heart', label: 'Heart', category: 'decorative', description: 'Romantic heart keepsake mask.', vector: true },
  { key: 'arch', label: 'Arch', category: 'keepsake', description: 'Wedding arch silhouette.', vector: true },
  { key: 'polaroid', label: 'Polaroid', category: 'keepsake', description: 'Instant photograph frame with caption edge.', vector: false, frameKey: 'frame-polaroid' },
  { key: 'film_strip', label: 'Film strip', category: 'keepsake', description: 'Analog film strip with sprocket edges.', vector: false, frameKey: 'frame-film-strip' },
  { key: 'botanical', label: 'Botanical frame', category: 'decorative', description: 'Pressed-leaf silhouette frame.', vector: true, frameKey: 'frame-botanical-sprig' },
  { key: 'torn_paper', label: 'Torn paper', category: 'decorative', description: 'Deckled paper edge.', vector: true, frameKey: 'frame-torn-paper' },
  { key: 'islamic_geometric', label: 'Geometric arch frame', category: 'festive', description: 'Original geometric arabesque arch — decorative frame only, no calligraphy.', vector: true, frameKey: 'frame-islamic-geometry' },
  { key: 'custom_path', label: 'Custom vector path', category: 'custom', description: 'User-supplied safe SVG path clip.', vector: true },
];

export const MASK_KEYS = MASK_DEFINITIONS.map((m) => m.key);

export function maskDefinition(key: string | null | undefined): MaskDefinition | null {
  return MASK_DEFINITIONS.find((m) => m.key === key) ?? null;
}

/** Deterministic SVG path data for each original mask. All coordinates scale with width/height. */
export function maskSvgPath(key: string | null | undefined, width: number, height: number, customPath?: string | null): string | null {
  const w = Math.max(1, width); const h = Math.max(1, height);
  const n = (v: number) => Math.round(v * 100) / 100;
  switch (key) {
    case 'rectangle': return `M0 0 H${n(w)} V${n(h)} H0 Z`;
    case 'rounded_rectangle': {
      const r = Math.min(w, h) * 0.09;
      return `M${n(r)} 0 H${n(w - r)} Q${n(w)} 0 ${n(w)} ${n(r)} V${n(h - r)} Q${n(w)} ${n(h)} ${n(w - r)} ${n(h)} H${n(r)} Q0 ${n(h)} 0 ${n(h - r)} V${n(r)} Q0 0 ${n(r)} 0 Z`;
    }
    case 'circle': {
      const r = Math.min(w, h) / 2; const cx = w / 2; const cy = h / 2;
      return `M${n(cx - r)} ${n(cy)} A${n(r)} ${n(r)} 0 1 0 ${n(cx + r)} ${n(cy)} A${n(r)} ${n(r)} 0 1 0 ${n(cx - r)} ${n(cy)} Z`;
    }
    case 'oval': return `M0 ${n(h / 2)} A${n(w / 2)} ${n(h / 2)} 0 1 0 ${n(w)} ${n(h / 2)} A${n(w / 2)} ${n(h / 2)} 0 1 0 0 ${n(h / 2)} Z`;
    case 'heart':
      return `M${n(w / 2)} ${n(h * 0.92)} C${n(w * 0.15)} ${n(h * 0.68)} 0 ${n(h * 0.48)} 0 ${n(h * 0.3)} C0 ${n(h * 0.12)} ${n(w * 0.14)} 0 ${n(w * 0.28)} 0 C${n(w * 0.39)} 0 ${n(w * 0.47)} ${n(h * 0.08)} ${n(w / 2)} ${n(h * 0.19)} C${n(w * 0.53)} ${n(h * 0.08)} ${n(w * 0.61)} 0 ${n(w * 0.72)} 0 C${n(w * 0.86)} 0 ${n(w)} ${n(h * 0.12)} ${n(w)} ${n(h * 0.3)} C${n(w)} ${n(h * 0.48)} ${n(w * 0.85)} ${n(h * 0.68)} ${n(w / 2)} ${n(h * 0.92)} Z`;
    case 'arch':
      return `M0 ${n(h)} V${n(h * 0.36)} Q0 0 ${n(w / 2)} 0 Q${n(w)} 0 ${n(w)} ${n(h * 0.36)} V${n(h)} Z`;
    case 'polaroid': return `M${n(w * 0.04)} ${n(h * 0.03)} H${n(w * 0.96)} V${n(h * 0.78)} H${n(w * 0.04)} Z`;
    case 'film_strip': {
      let d = `M${n(w * 0.04)} 0 H${n(w * 0.96)} V${n(h)} H${n(w * 0.04)} Z`;
      const holes = 7;
      for (let i = 0; i < holes; i++) {
        const y = (h / holes) * i + h / holes * 0.25;
        const hh = (h / holes) * 0.4;
        d += ` M${n(w * 0.06)} ${n(y)} H${n(w * 0.12)} V${n(y + hh)} H${n(w * 0.06)} Z M${n(w * 0.88)} ${n(y)} H${n(w * 0.94)} V${n(y + hh)} H${n(w * 0.88)} Z`;
      }
      return d;
    }
    case 'botanical': {
      // Soft organic silhouette with gentle leaf lobes around a central oval.
      const pts = 32; const cx = w / 2; const cy = h / 2; const rx = w * 0.45; const ry = h * 0.46;
      const path = Array.from({ length: pts }, (_, i) => {
        const a = (i / pts) * Math.PI * 2;
        const lobe = 1 + Math.sin(a * 8) * 0.045 + Math.cos(a * 4) * 0.025;
        return `${i === 0 ? 'M' : 'L'}${n(cx + Math.cos(a) * rx * lobe)} ${n(cy + Math.sin(a) * ry * lobe)}`;
      }).join(' ');
      return `${path} Z`;
    }
    case 'torn_paper': {
      const steps = 14;
      let d = 'M0 0';
      for (let i = 1; i <= steps; i++) d += ` L${n((w / steps) * i)} ${n(((i % 3) - 1) * h * 0.018)}`;
      for (let i = 1; i <= steps; i++) d += ` L${n(w - (w / steps) * i)} ${n(h + ((i % 4) - 1.5) * h * 0.014)}`;
      return `${d} Z`;
    }
    case 'islamic_geometric': {
      // Pointed multifoil arch built from explicit geometric segments (original procedural shape).
      const petals = 7; const shoulder = h * 0.32; const cx = w / 2;
      let d = `M0 ${n(h)} V${n(shoulder)}`;
      for (let i = 0; i < petals; i++) {
        const t0 = Math.PI + (Math.PI * i) / petals;
        const t1 = Math.PI + (Math.PI * (i + 1)) / petals;
        const x0 = cx + Math.cos(t0) * (w * 0.5); const y0 = shoulder + Math.sin(t0) * (h * 0.3);
        const x1 = cx + Math.cos(t1) * (w * 0.5); const y1 = shoulder + Math.sin(t1) * (h * 0.3);
        const mid = (t0 + t1) / 2;
        const cxq = cx + Math.cos(mid) * (w * 0.52); const cyq = shoulder + Math.sin(mid) * (h * 0.34);
        d += ` Q${n(cxq)} ${n(cyq - h * 0.035)} ${n(x1)} ${n(Math.max(0, y1))}`;
        void x0; void y0;
      }
      return `${d} V${n(h)} Z`;
    }
    case 'custom_path': {
      if (typeof customPath === 'string' && /^[MLCQZmlcqz0-9eE.,+\-\s]{4,2000}$/.test(customPath)) return customPath;
      return `M0 0 H${n(w)} V${n(h)} H0 Z`;
    }
    default: return `M0 0 H${n(w)} V${n(h)} H0 Z`;
  }
}

export interface FrameDefinition {
  key: string;
  name: string;
  category: 'classic' | 'wedding' | 'decorative' | 'seasonal' | 'keepsake';
  borderColor: string;
  accentColor: string;
  borderWidth: number;
  ornament: 'none' | 'lace' | 'gold-leaf' | 'botanical' | 'film-strip' | 'geometric' | 'postcard' | 'polaroid' | 'ribbon' | 'torn' | 'linen';
  matWidth: number;
  description: string;
  provenance: string;
  license: string;
}

const FRAME_PROVENANCE = 'Original NOOR Together procedural artwork';
const FRAME_LICENSE = 'NOOR Together original work';

export const FRAME_DEFINITIONS: FrameDefinition[] = [
  { key: 'frame-champagne', name: 'Champagne', category: 'classic', borderColor: '#E1C9AA', accentColor: '#C4A16D', borderWidth: 10, ornament: 'none', matWidth: 14, description: 'Warm champagne mat with antique gold hairline.', provenance: FRAME_PROVENANCE, license: FRAME_LICENSE },
  { key: 'frame-ivory', name: 'Ivory', category: 'classic', borderColor: '#FAF3EA', accentColor: '#D9B4A0', borderWidth: 12, ornament: 'none', matWidth: 18, description: 'Soft ivory mat with blush edge.', provenance: FRAME_PROVENANCE, license: FRAME_LICENSE },
  { key: 'frame-gold-leaf', name: 'Gold Leaf', category: 'wedding', borderColor: '#F6E7C4', accentColor: '#C4A16D', borderWidth: 8, ornament: 'gold-leaf', matWidth: 16, description: 'Hand-leafed gold corners on warm ivory.', provenance: FRAME_PROVENANCE, license: FRAME_LICENSE },
  { key: 'frame-botanical', name: 'Botanical', category: 'decorative', borderColor: '#EDF2EA', accentColor: '#8E9E86', borderWidth: 8, ornament: 'botanical', matWidth: 16, description: 'Sage botanical sprigs along a quiet frame.', provenance: FRAME_PROVENANCE, license: FRAME_LICENSE },
  { key: 'frame-film', name: 'Film', category: 'classic', borderColor: '#2B2622', accentColor: '#F4E8D6', borderWidth: 14, ornament: 'film-strip', matWidth: 8, description: 'Dark analog film borders with soft sprocket marks.', provenance: FRAME_PROVENANCE, license: FRAME_LICENSE },
  { key: 'frame-lace', name: 'Lace', category: 'wedding', borderColor: '#FFFFFF', accentColor: '#E9D8C7', borderWidth: 12, ornament: 'lace', matWidth: 16, description: 'Delicate lace-inspired scalloped edge.', provenance: FRAME_PROVENANCE, license: FRAME_LICENSE },
  { key: 'frame-minimal', name: 'Minimal', category: 'classic', borderColor: '#FFFFFF', accentColor: '#D8D2C8', borderWidth: 6, ornament: 'none', matWidth: 12, description: 'Clean gallery mat and fine keyline.', provenance: FRAME_PROVENANCE, license: FRAME_LICENSE },
  { key: 'frame-vintage', name: 'Vintage', category: 'classic', borderColor: '#E8DAC3', accentColor: '#7C5F48', borderWidth: 10, ornament: 'linen', matWidth: 18, description: 'Age-toned card with espresso inner line.', provenance: FRAME_PROVENANCE, license: FRAME_LICENSE },
  { key: 'frame-arch', name: 'Arch', category: 'wedding', borderColor: '#FAF3EA', accentColor: '#B77D79', borderWidth: 10, ornament: 'ribbon', matWidth: 12, description: 'Dusty-rose arch frame for ceremony portraits.', provenance: FRAME_PROVENANCE, license: FRAME_LICENSE },
  { key: 'frame-linen', name: 'Linen', category: 'classic', borderColor: '#E8DFD2', accentColor: '#9C8B79', borderWidth: 10, ornament: 'linen', matWidth: 18, description: 'Textured linen-inspired paper border.', provenance: FRAME_PROVENANCE, license: FRAME_LICENSE },
  { key: 'frame-postcard', name: 'Postcard', category: 'keepsake', borderColor: '#FFFFFF', accentColor: '#C9B391', borderWidth: 4, ornament: 'postcard', matWidth: 20, description: 'Postcard edge with stamp mark and ruled address line.', provenance: FRAME_PROVENANCE, license: FRAME_LICENSE },
  { key: 'frame-polaroid', name: 'Polaroid Instant', category: 'keepsake', borderColor: '#FFFDF8', accentColor: '#D9C9B4', borderWidth: 0, ornament: 'polaroid', matWidth: 70, description: 'Instant print border with a wide caption foot.', provenance: FRAME_PROVENANCE, license: FRAME_LICENSE },
  { key: 'frame-film-strip', name: 'Film Strip', category: 'keepsake', borderColor: '#25252C', accentColor: '#FAF3EA', borderWidth: 26, ornament: 'film-strip', matWidth: 8, description: 'Wide film-strip border with punched sprockets.', provenance: FRAME_PROVENANCE, license: FRAME_LICENSE },
  { key: 'frame-botanical-sprig', name: 'Botanical Sprig', category: 'decorative', borderColor: '#F7F2EA', accentColor: '#8E9E86', borderWidth: 9, ornament: 'botanical', matWidth: 18, description: 'Botanical frame paired with the botanical mask.', provenance: FRAME_PROVENANCE, license: FRAME_LICENSE },
  { key: 'frame-torn-paper', name: 'Torn Paper', category: 'decorative', borderColor: '#FAF3EA', accentColor: '#D9B4A0', borderWidth: 0, ornament: 'torn', matWidth: 12, description: 'Deckled paper shadow behind torn edges.', provenance: FRAME_PROVENANCE, license: FRAME_LICENSE },
  { key: 'frame-islamic-geometry', name: 'Geometric Arch', category: 'seasonal', borderColor: '#26334D', accentColor: '#C4A16D', borderWidth: 10, ornament: 'geometric', matWidth: 14, description: 'Original geometric arabesque arch frame; no calligraphy or scripture.', provenance: FRAME_PROVENANCE, license: FRAME_LICENSE },
  { key: 'frame-lantern-glow', name: 'Lantern Glow', category: 'seasonal', borderColor: '#2E3B5C', accentColor: '#E0B76A', borderWidth: 9, ornament: 'gold-leaf', matWidth: 16, description: 'Evening navy frame with warm lantern gold.', provenance: FRAME_PROVENANCE, license: FRAME_LICENSE },
  { key: 'frame-eid-festive', name: 'Eid Festive', category: 'seasonal', borderColor: '#FFF5E6', accentColor: '#D45D8C', borderWidth: 10, ornament: 'ribbon', matWidth: 16, description: 'Cream and rose festive border with ribbon corners.', provenance: FRAME_PROVENANCE, license: FRAME_LICENSE },
];

export function frameDefinition(key: string | null | undefined): FrameDefinition | null {
  return FRAME_DEFINITIONS.find((f) => f.key === key) ?? null;
}

/* ------------------------------------------------------------------------------------------------------------
 * Crop, focal points and print resolution
 * ---------------------------------------------------------------------------------------------------------- */

/** Computes an object-position focal point without facial recognition. Defaults to the user-selected point or centre. */
export function resolveFocalPoint(focalPoint: FocalPoint | null | undefined): FocalPoint {
  return { x: Math.min(1, Math.max(0, focalPoint?.x ?? 0.5)), y: Math.min(1, Math.max(0, focalPoint?.y ?? 0.5)) };
}

export function normalizeCrop(crop: Partial<ImageCrop> | null | undefined): ImageCrop {
  return { x: Math.min(1, Math.max(-1, crop?.x ?? 0)), y: Math.min(1, Math.max(-1, crop?.y ?? 0)), scale: Math.min(6, Math.max(1, crop?.scale ?? 1)) };
}

/** ITU-R BT.601 / IMAGEN T.8 style subject-aware-recommendation hint without any model: choose orientation-matching fit. */
export function recommendPhotoFit(source: { width: number; height: number }, slot: { width: number; height: number }): { fit: 'cover' | 'contain'; cropRisk: 'low' | 'medium' | 'high' } {
  if (!source.width || !source.height || !slot.width || !slot.height) return { fit: 'cover', cropRisk: 'low' };
  const sourceRatio = source.width / source.height;
  const slotRatio = slot.width / slot.height;
  const ratioDelta = Math.abs(sourceRatio - slotRatio) / Math.max(sourceRatio, slotRatio);
  return { fit: 'cover', cropRisk: ratioDelta < 0.15 ? 'low' : ratioDelta < 0.45 ? 'medium' : 'high' };
}

export interface PrintResolutionCheck {
  effectiveDpi: number;
  requiredDpi: number;
  status: 'ok' | 'acceptable' | 'warning';
  message: string | null;
}

/** Checks whether a source photograph has enough pixels for a placed physical size at target DPI. */
export function checkPrintResolution(source: { width: number; height: number } | null, placedWidthInches: number, placedHeightInches: number, targetDpi = 300, cropScale = 1): PrintResolutionCheck {
  if (!source || source.width <= 0 || source.height <= 0 || placedWidthInches <= 0 || placedHeightInches <= 0) {
    return { effectiveDpi: 0, requiredDpi: targetDpi, status: 'warning', message: 'Source dimensions are unavailable; verify print quality before ordering.' };
  }
  const effective = Math.min(source.width / placedWidthInches, source.height / placedHeightInches) / Math.max(1, cropScale);
  const rounded = Math.round(effective);
  if (effective >= targetDpi) return { effectiveDpi: rounded, requiredDpi: targetDpi, status: 'ok', message: null };
  if (effective >= targetDpi * 0.66) return { effectiveDpi: rounded, requiredDpi: targetDpi, status: 'acceptable', message: `About ${rounded} DPI at this print size; fine for a keepsake, slightly soft up close.` };
  return { effectiveDpi: rounded, requiredDpi: targetDpi, status: 'warning', message: `Only ${rounded} DPI at this print size. Choose a smaller size or a higher-resolution original for crisp print quality.` };
}

export function sanitizeOverlayColor(color: unknown): string {
  return safeColor(color, '#FAF3EA');
}
