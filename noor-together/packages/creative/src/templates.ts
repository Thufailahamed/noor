/**
 * Versioned Creative Studio template catalog.
 *
 * Cumulatively with the Phase 7 library this exposes the Phase 7.1 production inventory:
 * 150 scrapbook pages, 50 covers, 100 collage layouts, 50 wedding designs, 50 anniversary designs,
 * 50 animated love cards, 30 Ramadan designs, 30 Eid designs, 30 travel designs, 30 invitations,
 * 25 film templates, 20 annual recap templates and 20 digital gift experiences.
 *
 * Every template is original NOOR Together metadata with recorded provenance/licence, supported dimensions,
 * editable placeholders, required/optional assets, typography, palette, constraints, animation, preview
 * descriptor, publication status and entitlement requirements. No competitor assets or unlicensed stock are used.
 */
import {
  CANVAS_PRESETS, createBlankCreativeDocument, createBlankLayer, createPhotoElement, createTextElement, defaultImageAdjustments,
  defaultTextStyle, normalizeCreativeDocument, normalizeTransform, type CreativeDocument, type CreativeDocumentKind, type CreativeLayer, type CreativeTransform,
} from './document';
import { buildMagicLayout, buildCollageLayouts, collageLayoutToDocument, generateMagicLayouts, layoutToLayers, MAGIC_STYLES, COLLAGE_LAYOUTS, type MagicStyle, type CollageLayoutDef } from './layout';
import { FILM_TEMPLATES, ANNIVERSARY_FILM_DURATIONS, type FilmAspectRatio } from './film';
import { buildCovers, buildDecorAssets, buildScrapbookTemplates, ORIGINAL_PROVENANCE as MEM_ORIGINAL_PROVENANCE, ORIGINAL_LICENSE as MEM_ORIGINAL_LICENSE } from '@noor-together/memories';
import { ANIMATION_PRESETS, CARD_CATEGORIES, GIFT_ARCHETYPES } from './experiences';

export const CREATIVE_PROVENANCE = 'Original NOOR Together procedural design';
export const CREATIVE_LICENSE = 'NOOR Together original work';

export type CreativeTemplateCategory =
  | 'scrapbook_page' | 'scrapbook_cover' | 'collage' | 'wedding' | 'anniversary' | 'love_card' | 'ramadan'
  | 'eid' | 'travel' | 'invitation' | 'film' | 'annual_recap' | 'gift';

export type SupportedMediaType = 'photo' | 'video' | 'voice' | 'audio' | 'text' | 'interactive';

export interface TemplateDimension { label: string; width: number; height: number; aspect: string }

export interface TemplateTypo { presets: string[]; fonts: string[] }

export interface TemplateAnimationDef { presets: string[]; defaultKey: string; reducedMotion: 'static' | 'fade' }

export interface TemplatePreviewDef { kind: 'procedural'; motifKey: string; backgroundKey: string; palette: string[]; sampleText: string }

export interface TemplateLicensingDef { provenance: string; license: string; commercialUse: boolean; entitlement: 'free' | 'plus_future'; source?: string }

export interface TemplateEngineDef {
  kind: 'scrapbook_legacy' | 'magic' | 'collage' | 'design' | 'film' | 'gift' | 'annual' | 'cover';
  key?: string;
  style?: MagicStyle;
  count?: number;
  aspect?: string;
  seed?: number;
  variant?: number;
  design?: DesignStyle;
  cardCategory?: string;
  giftArchetype?: string;
  filmKey?: string;
  coverKey?: string;
  annualConfig?: AnnualRecapTemplateConfig;
  giftConfig?: GiftTemplateConfig;
  slots?: Array<{ x: number; y: number; width: number; height: number }>;
}

export interface CreativeTemplateDef {
  key: string;
  version: number;
  title: string;
  description: string;
  category: CreativeTemplateCategory;
  collection: string;
  tags: string[];
  supportedDimensions: TemplateDimension[];
  supportedMediaTypes: SupportedMediaType[];
  editablePlaceholders: string[];
  requiredAssets: string[];
  optionalAssets: string[];
  typography: TemplateTypo;
  colorPalette: string[];
  layoutConstraints: { minPhotos: number; maxPhotos: number; minPages: number; maxPages: number; allowText: boolean; allowInteractive: boolean; orientation?: string; safeArea?: boolean };
  animation: TemplateAnimationDef;
  preview: TemplatePreviewDef;
  licensing: TemplateLicensingDef;
  publication: { status: 'published' | 'draft' | 'archived' };
  entitlement: 'free' | 'plus_future';
  engine: TemplateEngineDef;
  position: number;
}

export interface AnnualRecapTemplateConfig {
  key: string;
  title: string;
  style: string;
  targetDurationMs: number;
  aspect: FilmAspectRatio;
  sectionKeys: string[];
  accentColor: string;
  background: string;
  neutralTitle: boolean;
}

export interface GiftTemplateConfig {
  archetype: string;
  label: string;
  container: 'box' | 'bouquet' | 'letters' | 'scrapbook' | 'chest' | 'frame' | 'album' | 'envelope_collection';
  itemKinds: Array<'photo' | 'letter' | 'voice' | 'memory' | 'dua_letter' | 'postcard'>;
  openingAnimation: string;
  interactionStyle: string;
  supportsSchedule: boolean;
  maxItems: number;
}

export interface CoverDesignSpec {
  key: string;
  name: string;
  style: string;
  composition: 'full_photo' | 'window' | 'frame' | 'split' | 'arch' | 'linen_band' | 'botanical_corner' | 'gold_border' | 'minimal';
  patternKey: string;
  illustrationKey: string;
  typographyPreset: string;
  palette: string[];
  description: string;
  premium: boolean;
  version: number;
}

/* ------------------------------------------------------------------------------------------------------------
 * Design document builder shared by cards, invitations, posters and covers
 * ---------------------------------------------------------------------------------------------------------- */

export type DesignStyle = 'centered_frame' | 'arch' | 'split' | 'botanical_corner' | 'minimal' | 'full_photo' | 'polaroid' | 'luxury_medallion' | 'festive_scatter' | 'journal_page';

const ASPECTS: Record<string, string> = {
  '4:5': 'portrait', '1:1': 'square', '9:16': 'story', '16:9': 'landscape', '3:2': 'photo', '4:3': 'traditional', a4: 'a4', letter: 'letter',
};
const PRESETS_BY_ASPECT: Record<string, string> = {
  '4:5': 'portrait', '1:1': 'square', '9:16': 'story', '16:9': 'landscape', '3:2': 'photo', '4:3': 'traditional', a4: 'a4', letter: 'letter',
};

function shapeLayer(input: {
  transform: CreativeTransform; shape: Extract<CreativeLayer['element'], { type: 'shape' }>['shape']; fill: string | null;
  stroke?: { color: string; width: number } | null; cornerRadius?: number; shadow?: Extract<CreativeLayer['element'], { type: 'shape' }>['shadow'];
}, name: string): CreativeLayer {
  return createBlankLayer({
    type: 'shape', transform: input.transform, shape: input.shape, fill: input.fill, stroke: input.stroke ?? null,
    cornerRadius: input.cornerRadius ?? 0, shadow: input.shadow ?? null, animation: null,
  }, name);
}

function textLayer(text: string, opts: { x: number; y: number; width: number; height: number; fontSize: number; color: string; presetKey?: string; fontKey?: string; weight?: 'regular' | 'medium' | 'semibold' | 'bold'; align?: 'left' | 'center' | 'right'; animationKey?: string; rtl?: boolean; lineHeight?: number; letterSpacing?: number }, name: string): CreativeLayer {
  const style = defaultTextStyle({
    fontKey: opts.fontKey ?? (opts.presetKey?.includes('arabic') ? 'naskh' : opts.presetKey?.includes('minimal') || opts.presetKey?.includes('travel-destination') || opts.presetKey?.includes('date') || opts.presetKey?.includes('caption') ? 'jakarta' : 'cormorant'),
    fontSize: opts.fontSize, fontWeight: opts.weight ?? (opts.fontKey === 'jakarta' ? 'medium' : 'semibold'), color: opts.color, align: opts.align ?? 'center',
    presetKey: opts.presetKey ?? null, direction: opts.rtl ? 'rtl' : 'auto', lineHeight: opts.lineHeight ?? 1.25, letterSpacing: opts.letterSpacing ?? 0,
    fontFamily: '',
  });
  style.fontFamily = style.fontKey === 'jakarta' ? (style.fontWeight === 'bold' ? 'PlusJakartaSans_700Bold' : style.fontWeight === 'semibold' ? 'PlusJakartaSans_600SemiBold' : 'PlusJakartaSans_500Medium') : style.fontKey === 'naskh' ? 'NotoNaskhArabic_400Regular' : 'CormorantGaramond_600SemiBold';
  const animation = opts.animationKey ? { type: (ANIMATION_PRESETS.find((a) => a.key === opts.animationKey)?.type ?? 'fade') as CreativeLayer['element'] extends never ? never : NonNullable<Extract<CreativeLayer['element'], { type: 'text' }>['animation']>['type'], durationMs: 700, delayMs: 120, easing: 'ease_out' as const, direction: 'normal' as const, repeat: 1 as const, trigger: 'page_enter' as const, presetKey: opts.animationKey } : null;
  const el = createTextElement(text, {
    transform: normalizeTransform({ x: opts.x, y: opts.y, width: opts.width, height: opts.height }), style, animation,
  });
  return createBlankLayer(el, name);
}

const PALETTES: Record<string, string[]> = {
  wedding: ['#FAF3EA', '#C4A16D', '#B77D79', '#392330'],
  nikah: ['#FBF6EA', '#B89B62', '#2E5D52', '#392330'],
  romantic: ['#FBF4F2', '#B77D79', '#C4A16D', '#392330'],
  anniversary: ['#2B2730', '#C4A16D', '#D9B4A0', '#FAF3EA'],
  travel: ['#F7F1E5', '#B08968', '#6C8B7A', '#3F4B45'],
  ramadan: ['#1E2A44', '#C4A16D', '#FAF3EA', '#2E5D52'],
  eid: ['#FFF5E6', '#D45D8C', '#C4A16D', '#392330'],
  minimal: ['#FBFAF7', '#25252C', '#7A6A62', '#B6A48C'],
  everyday: ['#FAF8F4', '#C8A98D', '#8E9E86', '#4C3B32'],
  festive: ['#FFF5E6', '#C4A16D', '#D45D8C', '#8AB79C'],
};

const DESIGN_PALETTE_CYCLE: Array<[string, string[]]> = [
  ['wedding', PALETTES.wedding!], ['romantic', PALETTES.romantic!], ['minimal', PALETTES.minimal!], ['anniversary', PALETTES.anniversary!],
  ['travel', PALETTES.travel!], ['everyday', PALETTES.everyday!], ['nikah', PALETTES.nikah!], ['festive', PALETTES.festive!],
];

export function buildDesignDocument(input: {
  kind: CreativeDocumentKind; title: string; aspect: string; style: DesignStyle; palette: string[]; motifKey: string;
  backgroundKey?: string | null; presetKey?: string | null; titlePlaceholder: string; messagePlaceholder?: string | null; datePlaceholder?: string | null;
  extraPlaceholders?: Array<{ role: string; placeholder: string; x: number; y: number; width: number; height: number; fontSize: number }>;
  photoPlaceholder?: boolean; decorationKey?: string | null; animationKey?: string | null; rtl?: boolean; frameKey?: string | null; maskKey?: string | null;
}): CreativeDocument {
  const presetKey = PRESETS_BY_ASPECT[input.aspect] ?? 'portrait';
  const preset = CANVAS_PRESETS[presetKey] ?? CANVAS_PRESETS.portrait!;
  const width = preset.width; const height = preset.height;
  const [bg, accent, ink, alt] = input.palette.length >= 4 ? input.palette : [...input.palette, '#FAF3EA', '#392330'];
  const doc = createBlankCreativeDocument({
    kind: input.kind, title: input.title, presetKey, width, height, aspect: 'custom',
    background: { type: 'paper', color: bg!, paperKey: input.backgroundKey ?? 'paper-ivory', overlayOpacity: 0.22 },
  });
  doc.exportSettings = { ...doc.exportSettings, aspect: preset.aspect, resolution: input.kind === 'printable' ? 'print' : '1080p', dpi: input.kind === 'printable' ? 300 : 150, formats: input.kind === 'card' || input.kind === 'invitation' || input.kind === 'poster' ? ['png', 'jpeg', 'pdf'] : ['pdf', 'png', 'jpeg'], defaultFormat: 'png' };
  const page = doc.pages[0]!;
  const layers: CreativeLayer[] = [];
  const anim = input.animationKey ?? null;
  const style = input.style;
  // Decorative structural layer(s)
  if (style === 'centered_frame' || style === 'luxury_medallion') {
    layers.push(shapeLayer({ transform: normalizeTransform({ x: 0.055, y: 0.045, width: 0.89, height: 0.91 }), shape: 'rounded_rect', fill: null, stroke: { color: accent!, width: 3 }, cornerRadius: 10 }, 'Inner frame'));
    if (style === 'luxury_medallion') layers.push(shapeLayer({ transform: normalizeTransform({ x: 0.36, y: 0.08, width: 0.28, height: 0.22 }), shape: 'arch', fill: null, stroke: { color: accent!, width: 2 }, cornerRadius: 60 }, 'Medallion arch'));
  } else if (style === 'arch') {
    layers.push(shapeLayer({ transform: normalizeTransform({ x: 0.1, y: 0.07, width: 0.8, height: 0.86 }), shape: 'arch', fill: null, stroke: { color: accent!, width: 5 }, cornerRadius: 80 }, 'Arch frame'));
  } else if (style === 'split') {
    layers.push(shapeLayer({ transform: normalizeTransform({ x: 0.05, y: 0.06, width: 0.42, height: 0.88 }), shape: 'rect', fill: accent!, cornerRadius: 4 }, 'Split colour panel'));
  } else if (style === 'botanical_corner') {
    layers.push(shapeLayer({ transform: normalizeTransform({ x: 0.05, y: 0.05, width: 0.9, height: 0.9 }), shape: 'torn_paper', fill: null, stroke: { color: accent!, width: 2 }, cornerRadius: 0 }, 'Paper border'));
  } else if (style === 'full_photo') {
    layers.push(shapeLayer({ transform: normalizeTransform({ x: 0, y: 0, width: 1, height: 1 }), shape: 'rect', fill: '#25252C', cornerRadius: 0 }, 'Photo backdrop'));
  } else if (style === 'festive_scatter') {
    layers.push(shapeLayer({ transform: normalizeTransform({ x: 0.08, y: 0.08, width: 0.84, height: 0.84 }), shape: 'rounded_rect', fill: null, stroke: { color: accent!, width: 2 }, cornerRadius: 24 }, 'Festive border'));
  } else if (style === 'journal_page') {
    layers.push(shapeLayer({ transform: normalizeTransform({ x: 0.07, y: 0.06, width: 0.86, height: 0.88 }), shape: 'rect', fill: '#FFFDF8', cornerRadius: 3 }, 'Journal paper'));
    layers.push(shapeLayer({ transform: normalizeTransform({ x: 0.1, y: 0.82, width: 0.8, height: 0.002 }), shape: 'line', fill: null, stroke: { color: accent!, width: 1 } } as never, 'Ruled line'));
  }
  // Photo placeholder slot
  if (input.photoPlaceholder) {
    const photoRect = style === 'split' ? { x: 0.08, y: 0.12, width: 0.36, height: 0.5 } : style === 'full_photo' ? { x: 0.06, y: 0.08, width: 0.88, height: 0.68 } : style === 'arch' ? { x: 0.2, y: 0.14, width: 0.6, height: 0.42 } : { x: 0.17, y: 0.13, width: 0.66, height: 0.4 };
    const photo = createPhotoElement(null, {
      transform: normalizeTransform(photoRect), maskKey: input.maskKey ?? (style === 'arch' ? 'arch' : style === 'polaroid' ? 'polaroid' : 'rounded_rectangle'),
      frameKey: input.frameKey ?? (style === 'arch' ? 'frame-arch' : style === 'polaroid' ? 'frame-polaroid' : 'frame-champagne'),
      caption: 'Add a photograph', alt: 'Photograph placeholder', adjustments: defaultImageAdjustments(), focalPoint: { x: 0.5, y: 0.5 },
      animation: anim ? { type: 'reveal', durationMs: 650, delayMs: 80, easing: 'ease_out', direction: 'normal', repeat: 1, trigger: 'page_enter', presetKey: anim } : null,
    });
    layers.push(createBlankLayer(photo, 'Photograph placeholder'));
  }
  // Decorative sticker
  if (input.decorationKey) {
    const sticker = createBlankLayer({
      type: 'sticker', transform: normalizeTransform({ x: style === 'split' ? 0.62 : 0.78, y: style === 'split' ? 0.78 : 0.06, width: 0.15, height: 0.12, rotation: -4 }),
      assetKey: input.decorationKey, tint: null, opacity: 0.92,
      animation: anim === 'floral-sway' ? { type: 'floral_sway', durationMs: 5200, delayMs: 0, easing: 'ease_in_out', direction: 'normal', repeat: 'infinite', trigger: 'auto', presetKey: anim } : null,
    }, 'Decorative motif');
    layers.push(sticker);
  }
  // Text placeholders
  const titleY = input.photoPlaceholder ? (style === 'full_photo' ? 0.78 : style === 'arch' ? 0.59 : 0.58) : 0.25;
  layers.push(textLayer(input.titlePlaceholder, { x: style === 'split' ? 0.52 : 0.12, y: titleY, width: style === 'split' ? 0.4 : 0.76, height: 0.14, fontSize: style === 'split' ? 26 : 32, color: style === 'full_photo' ? '#FAF3EA' : (input.palette[0] === '#2B2730' || input.palette[0] === '#1E2A44' ? '#FAF3EA' : ink ?? '#392330'), presetKey: input.presetKey ?? undefined, animationKey: anim ?? undefined, rtl: input.rtl }, 'Title placeholder'));
  if (input.messagePlaceholder) {
    layers.push(textLayer(input.messagePlaceholder, { x: style === 'split' ? 0.52 : 0.16, y: titleY + 0.15, width: style === 'split' ? 0.4 : 0.68, height: 0.11, fontSize: 14, color: style === 'full_photo' ? '#FAF3EA' : alt ?? '#624B43', presetKey: 'romantic-letter', animationKey: anim ?? undefined, rtl: input.rtl }, 'Message placeholder'));
  }
  if (input.datePlaceholder) {
    layers.push(textLayer(input.datePlaceholder, { x: 0.2, y: 0.88, width: 0.6, height: 0.045, fontSize: 11, color: accent!, presetKey: 'anniversary-date', weight: 'medium', animationKey: anim ?? undefined, letterSpacing: 2 }, 'Date placeholder'));
  }
  for (const extra of input.extraPlaceholders ?? []) {
    layers.push(textLayer(extra.placeholder, { x: extra.x, y: extra.y, width: extra.width, height: extra.height, fontSize: extra.fontSize, color: alt ?? '#624B43', presetKey: 'minimal-caption', weight: 'medium', animationKey: anim ?? undefined }, `${extra.role} placeholder`));
  }
  page.layers = layers;
  page.background = { type: 'paper', color: bg!, paperKey: input.backgroundKey ?? 'paper-ivory', overlayOpacity: 0.22 };
  if (input.animationKey) page.transitionKey = 'soft-fade';
  return normalizeCreativeDocument(doc).document;
}

const DESIGN_STYLES: DesignStyle[] = ['centered_frame', 'arch', 'split', 'botanical_corner', 'minimal', 'luxury_medallion', 'festive_scatter', 'journal_page', 'polaroid', 'full_photo'];

/* ------------------------------------------------------------------------------------------------------------
 * Catalog builders
 * ---------------------------------------------------------------------------------------------------------- */

const baseTemplateDefaults = {
  version: 1,
  supportedMediaTypes: ['photo', 'text'] as SupportedMediaType[],
  licensing: { provenance: CREATIVE_PROVENANCE, license: CREATIVE_LICENSE, commercialUse: true, entitlement: 'free' as const },
  publication: { status: 'published' as const },
  entitlement: 'free' as 'free' | 'plus_future',
  layoutConstraints: { minPhotos: 1, maxPhotos: 8, minPages: 1, maxPages: 40, allowText: true, allowInteractive: true, safeArea: true },
  animation: { presets: ['gentle-photo-reveal', 'soft-fade'], defaultKey: 'soft-fade', reducedMotion: 'fade' as const },
};

const dims = (aspect: string, label?: string): TemplateDimension[] => {
  const preset = CANVAS_PRESETS[PRESETS_BY_ASPECT[aspect] ?? 'portrait'] ?? CANVAS_PRESETS.portrait!;
  return [{ label: label ?? `${aspect} (${Math.round(preset.width)}×${Math.round(preset.height)})`, width: preset.width, height: preset.height, aspect }];
};

function buildPageTemplates(): CreativeTemplateDef[] {
  const out: CreativeTemplateDef[] = [];
  const legacy = buildScrapbookTemplates();
  let pos = 0;
  for (const t of legacy) {
    const dim = t.pageSize === 'square' ? '1:1' : t.pageSize === 'landscape' ? '4:3' : '4:5';
    out.push({
      ...baseTemplateDefaults, key: t.key, version: 1, title: t.name, description: t.description, category: 'scrapbook_page', collection: t.collection,
      tags: ['scrapbook', 'page', t.collection, t.pageSize], supportedDimensions: [{ label: t.pageSize, width: t.pageSize === 'landscape' ? 360 : 360, height: t.pageSize === 'square' ? 360 : t.pageSize === 'landscape' ? 270 : 480, aspect: dim }],
      supportedMediaTypes: ['photo', 'video', 'voice', 'text', 'interactive'], editablePlaceholders: ['title', 'caption', 'date', 'photographs'],
      requiredAssets: [], optionalAssets: t.decorations, typography: { presets: ['wedding-title', 'romantic-letter', 'romantic-signature'], fonts: ['cormorant', 'jakarta'] },
      colorPalette: [...t.palette], layoutConstraints: { ...baseTemplateDefaults.layoutConstraints, maxPhotos: 6, maxPages: 100 },
      animation: { presets: ['gentle-photo-reveal', 'handwritten-reveal', 'floral-sway'], defaultKey: 'gentle-photo-reveal', reducedMotion: 'static' },
      preview: { kind: 'procedural', motifKey: t.decorations[0] ?? 'botanical', backgroundKey: 'paper-ivory', palette: [...t.palette], sampleText: t.name },
      licensing: { ...baseTemplateDefaults.licensing, provenance: t.provenance, license: t.license, entitlement: t.premium ? 'plus_future' : 'free' },
      publication: { status: 'published' }, entitlement: t.premium ? 'plus_future' : 'free',
      engine: { kind: 'scrapbook_legacy', key: t.key }, position: pos++,
    });
  }
  // 50 new original pages from deterministic layout configurations (10 styles x 5 structural variants).
  const styles: MagicStyle[] = ['editorial', 'gallery_grid', 'masonry', 'polaroid_scatter', 'film_strip', 'wedding_elegance', 'anniversary_luxury', 'travel_postcard', 'ramadan_lantern', 'eid_festive'];
  const counts = [3, 4, 5, 6, 7];
  const aspects = ['4:5', '1:1', '4:5', '4:5', '1:1'];
  let idx = 0;
  for (const style of styles) {
    for (let v = 0; v < 5; v++) {
      idx++;
      const count = counts[v]!; const aspect = aspects[v]!;
      const paletteDef = DESIGN_PALETTE_CYCLE[idx % DESIGN_PALETTE_CYCLE.length]!;
      const seed = 4000 + idx;
      const key = `creative-page-${style}-${String(idx).padStart(2, '0')}`;
      const styleInfo = MAGIC_STYLES.find((s) => s.key === style)!;
      out.push({
        ...baseTemplateDefaults, key, title: `${styleInfo.label} ${String(v + 1).padStart(2, '0')}`, description: `${count}-photo ${styleInfo.label.toLowerCase()} scrapbook page with original text placeholders.`,
        category: 'scrapbook_page', collection: `creative_${style}`, tags: ['scrapbook', 'page', style, `${count}_photos`],
        supportedDimensions: dims(aspect), supportedMediaTypes: ['photo', 'voice', 'text', 'interactive'],
        editablePlaceholders: ['title', 'caption', 'date', 'photographs'], requiredAssets: [], optionalAssets: styleInfo.decorativeKeys,
        typography: { presets: ['wedding-title', 'romantic-letter', 'anniversary-date'], fonts: ['cormorant', 'jakarta', 'naskh'] },
        colorPalette: paletteDef[1].slice(), layoutConstraints: { ...baseTemplateDefaults.layoutConstraints, minPhotos: Math.max(1, count - 1), maxPhotos: count + 2, maxPages: 100 },
        animation: { presets: ['gentle-photo-reveal', 'handwritten-reveal'], defaultKey: 'gentle-photo-reveal', reducedMotion: 'static' },
        preview: { kind: 'procedural', motifKey: styleInfo.decorativeKeys[0] ?? 'botanical', backgroundKey: styleInfo.backgroundKey, palette: paletteDef[1].slice(), sampleText: styleInfo.label },
        engine: { kind: 'magic', style, count, aspect, seed }, position: pos++,
      });
    }
  }
  return out;
}

function buildCoverDesigns(): CoverDesignSpec[] {
  const existing = buildCovers();
  const out: CoverDesignSpec[] = existing.map((c, i) => ({
    key: c.key, name: c.name, style: c.style, composition: (['full_photo', 'window', 'frame', 'split', 'arch', 'linen_band', 'botanical_corner', 'gold_border'] as const)[i % 8]!,
    patternKey: c.patternKey, illustrationKey: c.illustrationKey, typographyPreset: i % 3 === 0 ? 'wedding-title' : i % 3 === 1 ? 'editorial-quote' : 'minimal-title',
    palette: [...c.palette], description: c.description, premium: c.premium, version: 1,
  }));
  const names: Array<[string, CoverDesignSpec['composition'], string, string, string]> = [
    ['Champagne Arch Keepsake', 'arch', 'paper-champagne', 'frame-arch', 'wedding-title'],
    ['Pressed Rose Linen', 'botanical_corner', 'paper-floral', 'sticker-botanical-rose', 'editorial-quote'],
    ['Midnight Gold Vows', 'gold_border', 'paper-midnight', 'sticker-love-seal', 'anniversary-film'],
    ['Ivory Window Album', 'window', 'paper-ivory', 'frame-ivory', 'minimal-title'],
    ['Travel Linen Journal', 'linen_band', 'paper-kraft', 'sticker-travel-compass', 'travel-destination'],
    ['Blush Silk Scrapbook', 'frame', 'paper-blush', 'sticker-love-ribbon', 'romantic-signature'],
    ['Eucalyptus Garden Book', 'botanical_corner', 'paper-sage', 'sticker-botanical-eucalyptus', 'wedding-title'],
    ['Espresso Film Album', 'full_photo', 'paper-espresso', 'frame-film', 'anniversary-film'],
    ['Cotton Rag Story', 'minimal', 'paper-cotton-rag', 'sticker-stationery-paperclip', 'minimal-title'],
    ['Golden Hour Portrait Book', 'split', 'paper-champagne', 'sticker-anniversary-card-sun', 'anniversary-film'],
    ['Ramadan Lantern Nights Cover', 'arch', 'paper-midnight', 'sticker-ramadan-lantern', 'ramadan-card'],
    ['Eid Blossom Cover', 'frame', 'paper-blush', 'sticker-eid-flower-garland', 'eid-greeting'],
    ['Old Parchment Our Story', 'linen_band', 'paper-parchment', 'sticker-stationery-stamp', 'vintage-scrapbook'],
    ['Warm Home Photo Book', 'window', 'paper-linen', 'sticker-home-frame', 'romantic-letter'],
    ['Pressed Flower Keepsake', 'botanical_corner', 'paper-handmade', 'sticker-botanical-rose', 'romantic-signature'],
    ['Marble Minimal Album', 'minimal', 'paper-marble', 'sticker-stationery-tape', 'minimal-caption'],
    ['Antique Gold Family Book', 'gold_border', 'paper-champagne', 'sticker-love-seal', 'wedding-title'],
    ['Sage Garden Travels', 'split', 'paper-sage', 'sticker-travel-postcard', 'travel-journal'],
    ['Ribbon Bound Memories', 'frame', 'paper-ivory', 'sticker-love-ribbon', 'romantic-signature'],
    ['Twilight Anniversary Album', 'arch', 'paper-midnight', 'sticker-anniversary-card-stars', 'anniversary-film'],
  ];
  names.forEach(([name, composition, backgroundKey, decoration, typographyPreset], i) => {
    const palette = i % 3 === 0 ? PALETTES.wedding! : i % 3 === 1 ? PALETTES.anniversary! : PALETTES.travel!;
    out.push({
      key: `creative-cover-${String(i + 1).padStart(2, '0')}`, name, style: composition, composition, patternKey: backgroundKey, illustrationKey: decoration,
      typographyPreset, palette: palette.slice(), description: `${name}: original ${composition.replace('_', ' ')} cover with separate spine-safe title area.`, premium: i >= 16, version: 1,
    });
  });
  return out;
}

function buildCollageTemplates(): CreativeTemplateDef[] {
  return COLLAGE_LAYOUTS.map((layout, i): CreativeTemplateDef => ({
    ...baseTemplateDefaults, key: layout.key, title: layout.name, description: layout.description, category: 'collage', collection: `collage_${layout.family}`,
    tags: ['collage', layout.family, `${layout.photoCount}_photos`, layout.aspect], supportedDimensions: dims(layout.aspect),
    supportedMediaTypes: ['photo', 'text'], editablePlaceholders: ['photographs', 'background', 'captions'], requiredAssets: [],
    optionalAssets: layout.decorativeKeys, typography: { presets: ['minimal-caption', 'wedding-title', 'romantic-signature'], fonts: ['cormorant', 'jakarta'] },
    colorPalette: PALETTES.everyday!.slice(), layoutConstraints: { ...baseTemplateDefaults.layoutConstraints, minPhotos: layout.photoCount, maxPhotos: layout.photoCount, maxPages: 1 },
    animation: { presets: ['gentle-photo-reveal'], defaultKey: 'gentle-photo-reveal', reducedMotion: 'static' },
    preview: { kind: 'procedural', motifKey: layout.decorativeKeys[0] ?? 'collage', backgroundKey: layout.backgroundKey, palette: PALETTES.everyday!.slice(), sampleText: layout.name },
    licensing: { ...baseTemplateDefaults.licensing, provenance: layout.provenance, license: layout.license, entitlement: layout.premium ? 'plus_future' : 'free' },
    entitlement: layout.premium ? 'plus_future' : 'free', engine: { kind: 'collage', key: layout.key }, position: 150 + i,
  }));
}

function buildCollectionDesigns(input: {
  category: CreativeTemplateCategory; prefix: string; startPosition: number; paletteKey: string; count: number;
  layoutCount: number; styles: MagicStyle[]; counts: number[]; aspects: string[];
  designKinds: Array<{ kind: CreativeDocumentKind; style: DesignStyle; label: string; aspect: string; placeholder: [string, string, string]; motif: string; preset: string; animation: string }>;
}): CreativeTemplateDef[] {
  const out: CreativeTemplateDef[] = [];
  const palette = PALETTES[input.paletteKey] ?? PALETTES.wedding!;
  for (let i = 0; i < input.layoutCount; i++) {
    const style = input.styles[i % input.styles.length]!;
    const count = input.counts[i % input.counts.length]!;
    const aspect = input.aspects[i % input.aspects.length]!;
    const styleInfo = MAGIC_STYLES.find((s) => s.key === style)!;
    const name = `${input.prefix.charAt(0).toUpperCase()}${input.prefix.slice(1)} Layout ${String(i + 1).padStart(2, '0')}`;
    out.push({
      ...baseTemplateDefaults, key: `${input.prefix}-layout-${String(i + 1).padStart(2, '0')}`, title: name, description: `${count}-photograph ${styleInfo.label.toLowerCase()} design for ${input.paletteKey} keepsakes.`,
      category: input.category, collection: `${input.prefix}_layouts`, tags: [input.category, style, `${count}_photos`], supportedDimensions: dims(aspect),
      supportedMediaTypes: ['photo', 'text'], editablePlaceholders: ['photographs', 'title', 'caption', 'date'], requiredAssets: [], optionalAssets: styleInfo.decorativeKeys,
      typography: { presets: [input.paletteKey === 'travel' ? 'travel-destination' : input.paletteKey === 'anniversary' ? 'anniversary-film' : 'wedding-title', 'romantic-letter'], fonts: ['cormorant', 'jakarta'] },
      colorPalette: palette.slice(), layoutConstraints: { ...baseTemplateDefaults.layoutConstraints, minPhotos: Math.max(1, count - 1), maxPhotos: count + 2, maxPages: 20 },
      animation: { presets: ['gentle-photo-reveal', 'soft-fade'], defaultKey: 'gentle-photo-reveal', reducedMotion: 'static' },
      preview: { kind: 'procedural', motifKey: styleInfo.decorativeKeys[0] ?? 'botanical', backgroundKey: styleInfo.backgroundKey, palette: palette.slice(), sampleText: name },
      engine: { kind: 'magic', style, count, aspect, seed: 5000 + input.startPosition + i }, position: input.startPosition + i,
    });
  }
  const remaining = input.count - input.layoutCount;
  for (let j = 0; j < remaining; j++) {
    const k = input.designKinds[j % input.designKinds.length]!;
    const style = DESIGN_STYLES[(j + 2) % DESIGN_STYLES.length]!;
    const name = `${k.label} ${String(j + 1).padStart(2, '0')}`;
    out.push({
      ...baseTemplateDefaults, key: `${input.prefix}-design-${String(j + 1).padStart(2, '0')}`, title: name, description: `${name}: original ${k.style.replaceAll('_', ' ')} ${k.kind.replaceAll('_', ' ')} with editable placeholders.`,
      category: input.category, collection: `${input.prefix}_designs`, tags: [input.category, k.kind, k.style], supportedDimensions: dims(k.aspect),
      supportedMediaTypes: ['photo', 'voice', 'text'], editablePlaceholders: ['title', 'message', 'date'], requiredAssets: [], optionalAssets: [k.motif, 'tape-linen'],
      typography: { presets: [k.preset, 'romantic-letter'], fonts: ['cormorant', 'jakarta'] },
      colorPalette: palette.slice(), layoutConstraints: { ...baseTemplateDefaults.layoutConstraints, minPhotos: 0, maxPhotos: 2, maxPages: 4 },
      animation: { presets: [k.animation, 'soft-fade'], defaultKey: k.animation, reducedMotion: 'static' },
      preview: { kind: 'procedural', motifKey: k.motif, backgroundKey: 'paper-ivory', palette: palette.slice(), sampleText: k.placeholder[0] },
      engine: { kind: 'design', design: k.style, seed: input.startPosition + j, aspect: k.aspect, count: 0 },
      position: input.startPosition + input.layoutCount + j,
      entitlement: j >= remaining - 2 ? 'plus_future' : 'free',
      licensing: { ...baseTemplateDefaults.licensing, entitlement: j >= remaining - 2 ? 'plus_future' : 'free' },
    });
  }
  return out;
}

export const COVER_DESIGNS = buildCoverDesigns();

function buildInvitations(): CreativeTemplateDef[] {
  const events: Array<{ key: string; label: string; placeholders: string[]; paletteKey: string }> = [
    { key: 'nikah', label: 'Nikah Invitation', placeholders: ['bride_name', 'groom_name', 'date', 'time', 'venue', 'message'], paletteKey: 'nikah' },
    { key: 'wedding', label: 'Wedding Invitation', placeholders: ['couple_names', 'date', 'time', 'venue', 'message', 'contact'], paletteKey: 'wedding' },
    { key: 'engagement', label: 'Engagement Invitation', placeholders: ['couple_names', 'date', 'time', 'venue', 'message'], paletteKey: 'romantic' },
    { key: 'family_gathering', label: 'Family Gathering', placeholders: ['host_names', 'date', 'time', 'venue', 'message', 'contact'], paletteKey: 'everyday' },
    { key: 'eid_gathering', label: 'Eid Gathering', placeholders: ['host_names', 'date', 'time', 'venue', 'message'], paletteKey: 'eid' },
    { key: 'iftar_gathering', label: 'Iftar Gathering', placeholders: ['host_names', 'date', 'time', 'venue', 'message', 'contact'], paletteKey: 'ramadan' },
    { key: 'anniversary', label: 'Anniversary Celebration', placeholders: ['couple_names', 'years', 'date', 'time', 'venue', 'message'], paletteKey: 'anniversary' },
    { key: 'custom_event', label: 'Custom Event Invitation', placeholders: ['event_title', 'date', 'time', 'venue', 'message', 'contact'], paletteKey: 'minimal' },
  ];
  const out: CreativeTemplateDef[] = [];
  // 8 events: 3 each = 24, plus 6 extra across first six events = 30 total.
  const countsByEvent = [4, 4, 4, 4, 4, 4, 3, 3];
  let pos = 410;
  events.forEach((event, ei) => {
    for (let v = 0; v < countsByEvent[ei]!; v++) {
      const style = DESIGN_STYLES[(ei * 2 + v) % DESIGN_STYLES.length]!;
      const palette = PALETTES[event.paletteKey] ?? PALETTES.wedding!;
      const aspect = v % 3 === 2 ? '1:1' : '4:5';
      const name = `${event.label} ${v + 1}`;
      out.push({
        ...baseTemplateDefaults, key: `invitation-${event.key}-${String(v + 1).padStart(2, '0')}`, title: name,
        description: `${name}: original ${style.replaceAll('_', ' ')} design for ${event.label.toLowerCase()}. Supports static and animated export; no public RSVP page is created.`,
        category: 'invitation', collection: `invitation_${event.key}`, tags: ['invitation', event.key, style, 'static', 'animated'],
        supportedDimensions: dims(aspect), supportedMediaTypes: ['photo', 'text'],
        editablePlaceholders: event.placeholders, requiredAssets: [], optionalAssets: [style === 'arch' ? 'frame-arch' : 'tape-linen'],
        typography: { presets: ['wedding-title', 'wedding-subtitle', 'minimal-caption'], fonts: ['cormorant', 'jakarta', 'naskh'] },
        colorPalette: palette.slice(), layoutConstraints: { ...baseTemplateDefaults.layoutConstraints, minPhotos: 0, maxPhotos: 2, maxPages: 2 },
        animation: { presets: ['envelope-open', 'soft-fade', 'floral-sway'], defaultKey: v % 2 === 0 ? 'soft-fade' : 'envelope-open', reducedMotion: 'static' },
        preview: { kind: 'procedural', motifKey: style === 'arch' ? 'arch' : 'invitation', backgroundKey: 'paper-ivory', palette: palette.slice(), sampleText: event.label },
        engine: { kind: 'design', design: style, aspect, seed: 6100 + pos }, position: pos,
        entitlement: v === 3 ? 'plus_future' : 'free', licensing: { ...baseTemplateDefaults.licensing, entitlement: v === 3 ? 'plus_future' : 'free' },
      });
      pos++;
    }
  });
  return out;
}

function buildLoveCards(): CreativeTemplateDef[] {
  const out: CreativeTemplateDef[] = [];
  const categoryPalettes: Record<string, string> = {
    i_love_you: 'romantic', thinking_of_you: 'romantic', thank_you: 'everyday', good_morning: 'minimal', good_night: 'anniversary', anniversary: 'anniversary',
    wedding: 'wedding', encouragement: 'minimal', apology: 'romantic', appreciation: 'everyday', ramadan: 'ramadan', eid: 'eid', dua_for_spouse: 'nikah',
  };
  const categoryCopy: Record<string, string> = {
    i_love_you: 'A gentle reminder of love, with space for your own words.',
    thinking_of_you: 'A quiet hello for a spouse you are missing.',
    thank_you: 'Gratitude for something they did, written in your own words.',
    good_morning: 'A calm morning greeting to begin the day together.',
    good_night: 'A soft goodnight card with optional voice note.',
    anniversary: 'A celebratory card for the years you chose to remember.',
    wedding: 'A wedding-day keepsake card for your spouse.',
    encouragement: 'Support for a difficult day — without pressure to respond.',
    apology: 'A sincere apology card centring your own accountability.',
    appreciation: 'Specific appreciation for who they are and what they do.',
    ramadan: 'A Ramadan greeting using only words you write; no generated scripture or calligraphy.',
    eid: 'An Eid greeting with original festive shapes and your personal message.',
    dua_for_spouse: 'A private space for a dua you write yourself for your spouse, with no generated religious text.',
  };
  let pos = 470;
  CARD_CATEGORIES.forEach((cat, ci) => {
    const variants = ci < 11 ? 4 : 3; // 11*4 + 2*3 = 50
    for (let v = 0; v < variants; v++) {
      const style = DESIGN_STYLES[(ci + v * 3) % DESIGN_STYLES.length]!;
      const palette = PALETTES[categoryPalettes[cat.key] ?? 'romantic']!;
      const animationKey = ANIMATION_PRESETS[(ci + v) % ANIMATION_PRESETS.length]!.key;
      const name = `${cat.label} — ${['Ivory', 'Botanical', 'Gold', 'Evening'][v % 4]} Edition ${v + 1}`;
      out.push({
        ...baseTemplateDefaults, key: `love-card-${cat.key.replaceAll('_', '-')}-${String(v + 1).padStart(2, '0')}`, title: name,
        description: `${categoryCopy[cat.key]} Original animated ${style.replaceAll('_', ' ')} card. Optional photograph and voice note; no response is required.`,
        category: 'love_card', collection: `cards_${cat.key}`, tags: ['card', cat.key, animationKey, 'pressure_free'],
        supportedDimensions: dims(v % 2 === 0 ? '4:5' : '1:1', v % 2 === 0 ? 'Card 4:5' : 'Card 1:1'), supportedMediaTypes: ['photo', 'voice', 'text'],
        editablePlaceholders: ['message', cat.key === 'wedding' || cat.key === 'anniversary' ? 'names' : 'signature', 'photograph'],
        requiredAssets: [], optionalAssets: [
          cat.key === 'ramadan' ? 'sticker-ramadan-lantern' : cat.key === 'eid' ? 'sticker-eid-flower-garland' : cat.key === 'wedding' ? 'sticker-wedding-bouquet' : cat.key === 'dua_for_spouse' ? 'sticker-nikah-geometric-star' : 'sticker-botanical-rose',
        ],
        typography: { presets: [cat.key === 'ramadan' ? 'ramadan-card' : cat.key === 'eid' ? 'eid-greeting' : cat.key === 'dua_for_spouse' ? 'arabic-body' : 'romantic-letter', 'romantic-signature'], fonts: ['cormorant', 'jakarta', 'naskh'] },
        colorPalette: palette.slice(), layoutConstraints: { ...baseTemplateDefaults.layoutConstraints, minPhotos: 0, maxPhotos: 2, maxPages: 1 },
        animation: { presets: [animationKey, 'soft-fade', 'floral-sway'], defaultKey: animationKey, reducedMotion: 'static' },
        preview: { kind: 'procedural', motifKey: cat.key === 'ramadan' ? 'lantern' : cat.key === 'eid' ? 'gift' : cat.key === 'wedding' ? 'rings' : cat.key === 'dua_for_spouse' ? 'geometric' : 'heart', backgroundKey: palette[0] === '#1E2A44' || palette[0] === '#2B2730' ? 'paper-midnight' : 'paper-blush', palette: palette.slice(), sampleText: cat.label },
        licensing: { ...baseTemplateDefaults.licensing, entitlement: v === 3 ? 'plus_future' : 'free' },
        entitlement: v === 3 ? 'plus_future' : 'free', engine: { kind: 'design', design: style, aspect: v % 2 === 0 ? '4:5' : '1:1', cardCategory: cat.key, seed: 7100 + pos, variant: v },
        position: pos,
      });
      pos++;
    }
  });
  return out;
}

function buildSeasonalDesigns(category: 'ramadan' | 'eid'): CreativeTemplateDef[] {
  const out: CreativeTemplateDef[] = [];
  const palette = category === 'ramadan' ? PALETTES.ramadan! : PALETTES.eid!;
  const motifs = category === 'ramadan' ? ['lantern', 'crescent', 'arch', 'star-lantern', 'mosque-arch', 'dates'] : ['gift', 'bunting', 'flower-garland', 'star-cookie', 'henna', 'festive-cup'];
  const names = category === 'ramadan'
    ? ['Lantern Glow', 'Quiet Nights', 'Crescent Sky', 'Ramadan Courtyard', 'Iftar Table', 'Starlit Arch', 'Moonlit Pattern', 'Sweet Dates', 'Peaceful Evening', 'Ramadan Lanterns', 'Warm Gathering', 'Night of Lights', 'Arch of Stars', 'Soft Crescent', 'Evening Calm', 'Dates & Lanterns', 'Golden Arches', 'Lantern Garland', 'Ramadan Window', 'Quiet Courtyard', 'Crescent & Star', 'Family Table', 'Warm Wishes', 'Lantern Path', 'Mosque Silhouette', 'Peaceful Patterns', 'Starlight Frame', 'Ramadan Keepsake', 'Evening Lanterns', 'Serene Nights']
    : ['Eid Joy', 'Festive Lanterns', 'Flower Garland', 'Gift of Joy', 'Sweet Celebration', 'Bunting Morning', 'Eid Gathering', 'Henna Patterns', 'Family Table', 'Golden Star', 'Joyful Arch', 'Festive Frame', 'Eid Blossoms', 'Celebration Pattern', 'Warm Wishes', 'Gift & Ribbon', 'Eid Morning', 'Lantern Party', 'Sweet Treats', 'Festive Bunting', 'Colorful Ribbons', 'Eid Keepsake', 'Joyful Hearts', 'Family Feast', 'Sparkling Frame', 'Eid Lights', 'Gift Table', 'Henna & Joy', 'Festive Cards', 'Eid Blessings'];
  for (let i = 0; i < 30; i++) {
    const style = DESIGN_STYLES[i % DESIGN_STYLES.length]!;
    const kind: CreativeDocumentKind = i % 5 === 0 ? 'invitation' : 'card';
    const aspect = i % 4 === 0 ? '1:1' : i % 7 === 0 ? '9:16' : '4:5';
    const label = names[i]!;
    const key = `${category}-design-${String(i + 1).padStart(2, '0')}`;
    out.push({
      ...baseTemplateDefaults, key, title: label, description: `${label}: original ${category} ${kind} design with ${style.replaceAll('_', ' ')} composition. Uses only user-entered text; no generated Quranic or religious calligraphy.`,
      category, collection: `${category}_collections`, tags: [category, kind, style, 'no_generated_scripture'],
      supportedDimensions: dims(aspect), supportedMediaTypes: ['photo', 'text'], editablePlaceholders: ['greeting', 'names', 'message', 'date', 'photograph'],
      requiredAssets: [], optionalAssets: [`sticker-${category}-${motifs[i % motifs.length]}`],
      typography: { presets: [category === 'ramadan' ? 'ramadan-card' : 'eid-greeting', 'eid-caption', 'arabic-body'], fonts: ['cormorant', 'jakarta', 'naskh'] },
      colorPalette: palette.slice(), layoutConstraints: { ...baseTemplateDefaults.layoutConstraints, minPhotos: 0, maxPhotos: 2, maxPages: 2 },
      animation: { presets: [i % 3 === 0 ? 'floral-sway' : i % 3 === 1 ? 'soft-fade' : 'envelope-open', 'gentle-photo-reveal'], defaultKey: i % 3 === 0 ? 'floral-sway' : 'soft-fade', reducedMotion: 'static' },
      preview: { kind: 'procedural', motifKey: motifs[i % motifs.length]!, backgroundKey: category === 'ramadan' ? 'paper-midnight' : 'paper-champagne', palette: palette.slice(), sampleText: label },
      licensing: { ...baseTemplateDefaults.licensing, entitlement: i >= 24 ? 'plus_future' : 'free' },
      entitlement: i >= 24 ? 'plus_future' : 'free',
      engine: { kind: 'design', design: style, aspect, seed: (category === 'ramadan' ? 8100 : 8300) + i, variant: i }, position: (category === 'ramadan' ? 520 : 550) + i,
    });
  }
  return out;
}

function buildTravelDesigns30(): CreativeTemplateDef[] {
  return buildCollectionDesigns({
    category: 'travel', prefix: 'travel', startPosition: 580, paletteKey: 'travel', count: 30, layoutCount: 15,
    styles: ['travel_postcard', 'editorial', 'film_strip', 'masonry', 'polaroid_scatter'], counts: [3, 4, 5, 6, 8], aspects: ['16:9', '4:5', '16:9', '4:5', '1:1'],
    designKinds: [
      { kind: 'travel_journal', style: 'journal_page', label: 'Travel Journal Page', aspect: '4:5', placeholder: ['Destination title', 'Write about this day…', 'Date'], motif: 'compass', preset: 'travel-destination', animation: 'gentle-photo-reveal' },
      { kind: 'card', style: 'split', label: 'Postcard Keepsake', aspect: '3:2', placeholder: ['Greetings from…', 'A few lines about the place…', 'Date'], motif: 'postcard', preset: 'travel-journal', animation: 'soft-fade' },
    ],
  });
}

function buildAnnualTemplates20(): CreativeTemplateDef[] {
  const sectionSets: Array<{ key: string; label: string; sections: string[] }> = [
    { key: 'classic', label: 'Classic Year', sections: ['favorites', 'travel', 'life', 'future'] },
    { key: 'travel_focus', label: 'Year of Travel', sections: ['travel', 'favorites', 'life', 'future'] },
    { key: 'celebrations', label: 'Celebrations', sections: ['life', 'favorites', 'travel', 'future'] },
    { key: 'favorites_first', label: 'Favourites First', sections: ['favorites', 'life', 'travel', 'future'] },
    { key: 'hopeful', label: 'Hopes Ahead', sections: ['favorites', 'travel', 'life', 'future'] },
  ];
  const durations = [30_000, 60_000, 120_000, 180_000];
  const aspects: FilmAspectRatio[] = ['16:9', '9:16', '1:1', '4:5'];
  const out: CreativeTemplateDef[] = [];
  let idx = 0;
  for (const set of sectionSets) {
    for (let v = 0; v < 4; v++) {
      idx++;
      const paletteDef = DESIGN_PALETTE_CYCLE[idx % DESIGN_PALETTE_CYCLE.length]!;
      const duration = durations[v]!;
      const aspect = aspects[(v + idx) % aspects.length]!;
      const palette = paletteDef[1];
      const config: AnnualRecapTemplateConfig = {
        key: `annual-${set.key}-${String(v + 1).padStart(2, '0')}`, title: set.label, style: paletteDef[0], targetDurationMs: duration,
        aspect, sectionKeys: set.sections, accentColor: palette[1] ?? '#C4A16D', background: palette[0] ?? '#FBFAF7', neutralTitle: true,
      };
      out.push({
        ...baseTemplateDefaults, key: `annual-template-${String(idx).padStart(2, '0')}`, title: `${set.label} · ${Math.round(duration / 1000)}s`, description: `${set.label} annual memory movie template. Sections: ${set.sections.join(', ')}. Deterministically built from eligible memories you select; no relationship scores.`,
        category: 'annual_recap', collection: 'annual_recap', tags: ['annual', 'film', set.key, `${Math.round(duration / 1000)}s`, aspect],
        supportedDimensions: dims(aspect, `Film ${aspect}`).map((d) => ({ ...d, label: `${aspect} film` })), supportedMediaTypes: ['photo', 'video', 'voice', 'text'],
        editablePlaceholders: ['title', 'hopes_message', 'closing_message', 'scene_order', 'excluded_memories'], requiredAssets: [], optionalAssets: [],
        typography: { presets: ['anniversary-film', 'minimal-caption'], fonts: ['cormorant', 'jakarta'] }, colorPalette: palette.slice(),
        layoutConstraints: { ...baseTemplateDefaults.layoutConstraints, minPhotos: 0, maxPhotos: 60, maxPages: 80 },
        animation: { presets: ['soft-fade', 'gentle-photo-reveal'], defaultKey: 'soft-fade', reducedMotion: 'fade' },
        preview: { kind: 'procedural', motifKey: 'year', backgroundKey: 'paper-ivory', palette: palette.slice(), sampleText: set.label },
        engine: { kind: 'annual', annualConfig: config, aspect }, position: 610 + idx - 1,
        entitlement: v >= 2 ? 'plus_future' : 'free', licensing: { ...baseTemplateDefaults.licensing, entitlement: v >= 2 ? 'plus_future' : 'free' },
      });
    }
  }
  return out;
}

function buildGiftTemplates20(): CreativeTemplateDef[] {
  const out: CreativeTemplateDef[] = [];
  const archetypes = GIFT_ARCHETYPES;
  // 8 archetypes -> 3 each for first 4 (12) + 2 each for last 4 (8) = 20
  let idx = 0;
  archetypes.forEach((arch, ai) => {
    const variants = ai < 4 ? 3 : 2;
    for (let v = 0; v < variants; v++) {
      idx++;
      const paletteDef = DESIGN_PALETTE_CYCLE[idx % DESIGN_PALETTE_CYCLE.length]!;
      const anim = ['envelope-open', 'paper-unfold-book', 'floral-sway', 'gentle-photo-reveal'][v % 4]!;
      const config: GiftTemplateConfig = {
        archetype: arch.key, label: arch.label, container: arch.container, itemKinds: arch.itemKinds, openingAnimation: anim,
        interactionStyle: arch.interactionStyle, supportsSchedule: true, maxItems: arch.maxItems,
      };
      out.push({
        ...baseTemplateDefaults, key: `gift-${arch.key.replaceAll('_', '-')}-${String(v + 1).padStart(2, '0')}`, title: `${arch.label} · ${['Classic', 'Botanical', 'Evening'][v] ?? 'Edition'}`,
        description: `${arch.description} Opening animation: ${anim}. Delivered immediately or scheduled for a chosen date; only items you explicitly select are included.`,
        category: 'gift', collection: `gift_${arch.key}`, tags: ['gift', arch.key, arch.container, 'scheduled_delivery'],
        supportedDimensions: dims(v % 2 === 0 ? '4:5' : '1:1'), supportedMediaTypes: ['photo', 'voice', 'text', 'audio'],
        editablePlaceholders: ['recipient_name', 'gift_title', 'message', 'items', 'delivery_date'], requiredAssets: [], optionalAssets: [arch.decorationKey],
        typography: { presets: ['romantic-letter', 'romantic-signature', 'minimal-caption'], fonts: ['cormorant', 'jakarta'] }, colorPalette: paletteDef[1].slice(),
        layoutConstraints: { ...baseTemplateDefaults.layoutConstraints, minPhotos: 0, maxPhotos: config.maxItems, maxPages: 8 },
        animation: { presets: [anim, 'soft-fade'], defaultKey: anim, reducedMotion: 'static' },
        preview: { kind: 'procedural', motifKey: arch.motifKey, backgroundKey: 'paper-ivory', palette: paletteDef[1].slice(), sampleText: arch.label },
        engine: { kind: 'gift', giftArchetype: arch.key, giftConfig: config, design: DESIGN_STYLES[idx % DESIGN_STYLES.length]!, seed: 9100 + idx },
        position: 630 + idx - 1, entitlement: v === 2 ? 'plus_future' : 'free', licensing: { ...baseTemplateDefaults.licensing, entitlement: v === 2 ? 'plus_future' : 'free' },
      });
    }
  });
  return out;
}

function buildFilmTemplateCatalog(): CreativeTemplateDef[] {
  return FILM_TEMPLATES.map((t, i): CreativeTemplateDef => ({
    ...baseTemplateDefaults, key: `film-template-${t.key.replace(/^film-/, '')}`, title: t.title, description: t.description, category: 'film', collection: `film_${t.category}`,
    tags: ['film', t.category, t.theme, 'on_device_export'], supportedDimensions: dims(t.aspect, `Film ${t.aspect}`).map((d) => ({ ...d, label: `${t.aspect} (720p / 1080p)` })),
    supportedMediaTypes: ['photo', 'video', 'voice', 'text'], editablePlaceholders: ['title', 'subtitle', 'date', 'names', 'scenes', 'captions', 'narration'],
    requiredAssets: [], optionalAssets: t.defaultOverlays.map((o) => o.assetKey), typography: { presets: [t.fontPreset, 'minimal-caption', 'romantic-signature'], fonts: ['cormorant', 'jakarta'] },
    colorPalette: [t.background, t.accent, t.textColor], layoutConstraints: { ...baseTemplateDefaults.layoutConstraints, minPhotos: 0, maxPhotos: 60, maxPages: 80 },
    animation: { presets: [t.transition, t.camera], defaultKey: t.transition, reducedMotion: 'fade' },
    preview: { kind: 'procedural', motifKey: t.category === 'ramadan' ? 'lantern' : t.category === 'eid' ? 'gift' : t.category === 'travel' ? 'compass' : t.category === 'wedding' || t.category === 'nikah' ? 'rings' : 'heart', backgroundKey: 'paper-ivory', palette: [t.background, t.accent, t.textColor], sampleText: t.title },
    licensing: { provenance: t.provenance, license: t.license, commercialUse: true, entitlement: t.premium ? 'plus_future' : 'free' },
    publication: { status: 'published' }, entitlement: t.premium ? 'plus_future' : 'free',
    engine: { kind: 'film', filmKey: t.key, aspect: t.aspect, seed: 1000 + i }, position: 380 + i,
  }));
}

function buildScrapbookCoverTemplates(): CreativeTemplateDef[] {
  return COVER_DESIGNS.map((c, i): CreativeTemplateDef => ({
    ...baseTemplateDefaults, key: c.key, title: c.name, description: c.description, category: 'scrapbook_cover', collection: 'covers',
    tags: ['cover', c.style, c.composition], supportedDimensions: dims('4:5'), supportedMediaTypes: ['photo', 'text'],
    editablePlaceholders: ['title', 'subtitle', 'couple_names', 'date_range', 'cover_photo'], requiredAssets: [], optionalAssets: [c.illustrationKey],
    typography: { presets: [c.typographyPreset, 'wedding-subtitle'], fonts: ['cormorant', 'jakarta'] }, colorPalette: c.palette.slice(),
    layoutConstraints: { ...baseTemplateDefaults.layoutConstraints, minPhotos: 0, maxPhotos: 1, maxPages: 1 },
    animation: { presets: ['soft-fade', 'paper-unfold-book'], defaultKey: 'soft-fade', reducedMotion: 'static' },
    preview: { kind: 'procedural', motifKey: c.illustrationKey, backgroundKey: c.patternKey, palette: c.palette.slice(), sampleText: c.name },
    licensing: { ...baseTemplateDefaults.licensing, entitlement: c.premium ? 'plus_future' : 'free' }, entitlement: c.premium ? 'plus_future' : 'free',
    engine: { kind: 'cover', coverKey: c.key, seed: 300 + i }, position: 100 + i,
  }));
}

let cachedTemplates: CreativeTemplateDef[] | null = null;

/** Builds the complete versioned Phase 7.1 creative template inventory (635 templates). */
export function buildCreativeTemplates(): CreativeTemplateDef[] {
  if (cachedTemplates) return cachedTemplates;
  const pages = buildPageTemplates(); // 150
  const covers = buildScrapbookCoverTemplates(); // 50
  const collages = buildCollageTemplates(); // 100
  const wedding = buildCollectionDesigns({
    category: 'wedding', prefix: 'wedding', startPosition: 200, paletteKey: 'wedding', count: 50, layoutCount: 25,
    styles: ['wedding_elegance', 'editorial', 'botanical', 'polaroid_scatter', 'film_strip'], counts: [2, 4, 6, 8, 10], aspects: ['4:5', '4:5', '16:9', '4:5', '1:1'],
    designKinds: [
      { kind: 'card', style: 'arch', label: 'Wedding Card', aspect: '4:5', placeholder: ['Our Wedding', 'Together with their families', 'Date'], motif: 'rings', preset: 'wedding-title', animation: 'floral-sway' },
      { kind: 'poster', style: 'luxury_medallion', label: 'Wedding Signage', aspect: '4:5', placeholder: ['Welcome', 'To our celebration', 'Names'], motif: 'bouquet', preset: 'wedding-title', animation: 'soft-fade' },
      { kind: 'card', style: 'botanical_corner', label: 'Nikah Keepsake Card', aspect: '4:5', placeholder: ['Our Nikah', 'A quiet blessing', 'Date'], motif: 'arch', preset: 'wedding-title', animation: 'gentle-photo-reveal' },
    ],
  });
  const anniversary = buildCollectionDesigns({
    category: 'anniversary', prefix: 'anniversary', startPosition: 250, paletteKey: 'anniversary', count: 50, layoutCount: 25,
    styles: ['anniversary_luxury', 'timeline', 'editorial', 'polaroid_scatter', 'freeform'], counts: [2, 3, 4, 6, 8], aspects: ['4:5', '1:1', '16:9', '4:5', '1:1'],
    designKinds: [
      { kind: 'card', style: 'luxury_medallion', label: 'Anniversary Card', aspect: '4:5', placeholder: ['Happy Anniversary', 'Years of us', 'Date'], motif: 'ribbon', preset: 'anniversary-film', animation: 'soft-fade' },
      { kind: 'poster', style: 'centered_frame', label: 'Anniversary Countdown Poster', aspect: '4:5', placeholder: ['Counting down', 'To our day', 'Date'], motif: 'seal', preset: 'anniversary-film', animation: 'gentle-photo-reveal' },
      { kind: 'card', style: 'botanical_corner', label: 'Anniversary Letter Card', aspect: '4:5', placeholder: ['To my spouse', 'Write your letter…', 'Signature'], motif: 'letter', preset: 'romantic-letter', animation: 'handwritten-reveal' },
    ],
  });
  const travel = buildTravelDesigns30();
  const invitations = buildInvitations();
  const loveCards = buildLoveCards();
  const ramadan = buildSeasonalDesigns('ramadan');
  const eid = buildSeasonalDesigns('eid');
  const annual = buildAnnualTemplates20();
  const gifts = buildGiftTemplates20();
  const films = buildFilmTemplateCatalog();
  const all = [...pages, ...covers, ...collages, ...wedding, ...anniversary, ...travel, ...invitations, ...loveCards, ...ramadan, ...eid, ...annual, ...gifts, ...films];
  // Guarantee deterministic unique keys and sequential positions without collapsing categories.
  const seen = new Set<string>();
  all.forEach((t, i) => {
    let key = t.key;
    let n = 2;
    while (seen.has(key)) key = `${t.key}-${n++}`;
    t.key = key; seen.add(key); t.position = i;
  });
  cachedTemplates = all;
  return all;
}

export const CREATIVE_TEMPLATE_COUNTS: Record<CreativeTemplateCategory, number> = {
  scrapbook_page: 150, scrapbook_cover: 50, collage: 100, wedding: 50, anniversary: 50, love_card: 50,
  ramadan: 30, eid: 30, travel: 30, invitation: 30, film: 25, annual_recap: 20, gift: 20,
};

export function creativeTemplate(key: string): CreativeTemplateDef | null {
  return buildCreativeTemplates().find((t) => t.key === key) ?? null;
}

/* ------------------------------------------------------------------------------------------------------------
 * Original decorative asset library additions
 * ---------------------------------------------------------------------------------------------------------- */

export interface CreativeAssetDef {
  id: string; kind: string; key: string; name: string; collection: string; tags: string[]; description: string;
  data: { motif: string; palette: string[]; renderer: string; category: string }; premium: boolean; status: 'published';
  position: number; version: number; provenance: string; license: string;
}

export function buildCreativeDecorAssets(): CreativeAssetDef[] {
  const out: CreativeAssetDef[] = [];
  let position = 0;
  const push = (kind: string, key: string, name: string, description: string, motif: string, palette: string[], tags: string[], premium = false) => {
    out.push({
      id: `creative:${kind}:${key}`, kind, key, name, collection: kind, tags: [...tags, kind], description,
      data: { motif, palette, renderer: 'procedural-svg', category: kind }, premium, status: 'published', position: position++,
      version: 1, provenance: CREATIVE_PROVENANCE, license: CREATIVE_LICENSE,
    });
  };
  const botanicals: Array<[string, string, string]> = [
    ['botanical-eucalyptus-spray', 'Eucalyptus Spray', 'foliage'], ['botanical-olive-branch', 'Olive Branch', 'leaf'], ['botanical-rose-stem', 'Rose Stem', 'flower'],
    ['botanical-peony-bloom', 'Peony Bloom', 'flower'], ['botanical-fern-frond', 'Fern Frond', 'leaf'], ['botanical-jasmine-vine', 'Jasmine Vine', 'flower'],
    ['botanical-lavender-sprig', 'Lavender Sprig', 'flower'], ['botanical-laurel-wreath', 'Laurel Wreath', 'leaf'], ['botanical-pressed-pansy', 'Pressed Pansy', 'flower'],
    ['botanical-dried-grass', 'Dried Grass', 'leaf'], ['botanical-sage-leaf', 'Sage Leaf', 'leaf'], ['botanical-wildflower-bunch', 'Wildflower Bunch', 'flower'],
  ];
  botanicals.forEach(([key, name, motif], i) => push('botanical', key, name, `${name} — original botanical illustration for scrapbook borders and keepsakes.`, motif, i % 2 ? ['#8E9E86', '#FAF3EA'] : ['#B77D79', '#FAF3EA'], ['botanical', 'flowers', 'leaves']));
  const ribbons: Array<[string, string, string]> = [
    ['ribbon-silk-ivory', 'Ivory Silk Ribbon', 'ribbon'], ['ribbon-blush-bow', 'Blush Satin Bow', 'ribbon'], ['ribbon-gold-thread', 'Gold Thread Ribbon', 'ribbon'],
    ['ribbon-sage-band', 'Sage Band', 'ribbon'], ['ribbon-lace-edge', 'Lace Edge', 'ribbon'], ['ribbon-wax-seal', 'Wax Seal', 'seal'],
    ['ribbon-bookmark', 'Tassel Bookmark', 'ribbon'], ['ribbon-bow-small', 'Small Ribbon Bow', 'ribbon'],
  ];
  ribbons.forEach(([key, name, motif], i) => push('ribbon', key, name, `${name} — original ribbon and bow ornament.`, motif, i % 2 ? ['#C4A16D', '#FAF3EA'] : ['#B77D79', '#FAF3EA'], ['ribbon', 'wedding', 'decorative']));
  const envelopes: Array<[string, string]> = [
    ['envelope-ivory', 'Ivory Envelope'], ['envelope-blush', 'Blush Envelope'], ['envelope-kraft', 'Kraft Envelope'], ['envelope-midnight', 'Midnight Envelope'],
    ['envelope-botanical-liner', 'Botanical Liner Envelope'], ['envelope-gold-seal', 'Gold Seal Envelope'],
  ];
  envelopes.forEach(([key, name], i) => push('envelope', key, name, `${name} — original interactive envelope illustration.`, 'envelope', i % 2 ? ['#FAF3EA', '#B77D79'] : ['#E9D8C7', '#C4A16D'], ['envelope', 'interactive', 'scrapbook'], i >= 4));
  const gifts: Array<[string, string, string]> = [
    ['gift-box-ivory', 'Ivory Gift Box', 'gift'], ['gift-box-rose', 'Rose Gift Box', 'gift'], ['gift-box-gold', 'Golden Gift Box', 'gift'],
    ['gift-box-eid', 'Eid Gift Box', 'gift'], ['gift-box-travel', 'Travel Keepsake Box', 'gift'], ['gift-chest-anniversary', 'Anniversary Treasure Chest', 'gift'],
  ];
  gifts.forEach(([key, name, motif], i) => push('gift_box', key, name, `${name} — original gift container illustration for interactive digital gifts.`, motif, i % 2 ? ['#C4A16D', '#26334D'] : ['#D45D8C', '#FAF3EA'], ['gift', 'box', 'interactive'], i >= 4));
  const tapes = ['washi-rose', 'washi-sage', 'washi-ochre', 'washi-navy', 'washi-lavender', 'washi-paper', 'washi-gold', 'washi-grid'];
  tapes.forEach((key, i) => push('washi_tape', key, `Washi ${key.replace('washi-', '').replace(/^\w/, (c) => c.toUpperCase())}`, 'Original decorative washi tape strip.', 'tape', i % 2 ? ['#D9B4A0', '#FAF3EA'] : ['#A69BCB', '#FAF3EA'], ['washi', 'tape', 'scrapbook']));
  const papers = ['paper-cotton', 'paper-linen-soft', 'paper-vellum', 'paper-kraft-light', 'paper-watercolor-rose', 'paper-handmade-ivory', 'paper-midnight-fleck', 'paper-sage-fibre'];
  papers.forEach((key, i) => push('paper_texture', key, key.replace('paper-', '').replaceAll('-', ' ').replace(/^\w/, (c) => c.toUpperCase()), 'Original procedural paper texture tile.', i % 2 ? 'paper' : 'linen', i % 2 ? ['#FAF3EA', '#E9D8C7'] : ['#EDF2EA', '#D5E0D0'], ['paper', 'texture', 'background']));
  const strips = ['film-strip-35mm', 'film-strip-square', 'film-strip-vintage', 'film-strip-gold', 'film-strip-vertical', 'film-strip-keepsake'];
  strips.forEach((key, i) => push('film_strip', key, key.replaceAll('-', ' ').replace(/^\w/, (c) => c.toUpperCase()), 'Original film strip frame illustration for photo booths and memory films.', 'frame', i % 2 ? ['#25252C', '#FAF3EA'] : ['#624B43', '#F4E8D6'], ['film', 'strip', 'frame']));
  const geometric = ['geometric-star-eight', 'geometric-arabesque-tile', 'geometric-arch-lattice', 'geometric-crescent-frame', 'geometric-mosaic-border', 'geometric-medallion', 'geometric-lantern-pattern', 'geometric-arch-double'];
  geometric.forEach((key, i) => push('islamic_geometric', key, key.replaceAll('-', ' ').replace(/^\w/, (c) => c.toUpperCase()), 'Original decorative geometric pattern. Never contains generated Arabic calligraphy or scriptural text.', 'geometric', i % 2 ? ['#26334D', '#C4A16D'] : ['#FAF3EA', '#2E5D52'], ['geometric', 'pattern', 'decorative']));
  const travel = ['travel-compass-rose', 'travel-vintage-suitcase', 'travel-postage-stamp', 'travel-map-pin', 'travel-airmail-border', 'travel-ticket-stub'];
  travel.forEach((key, i) => push('travel_illustration', key, key.replaceAll('-', ' ').replace(/^\w/, (c) => c.toUpperCase()), 'Original travel illustration for journals and postcards.', i % 2 ? 'compass' : 'travel', ['#F7F1E5', '#B08968'], ['travel', 'journal', 'illustration']));
  const vintage = ['vintage-camera', 'vintage-typewriter-key', 'vintage-postage-mark', 'vintage-pocket-watch', 'vintage-ink-bottle', 'vintage-photo-corner'];
  vintage.forEach((key, i) => push('vintage_object', key, key.replaceAll('-', ' ').replace(/^\w/, (c) => c.toUpperCase()), 'Original vintage object illustration for scrapbook pages.', i % 2 ? 'camera' : 'frame', ['#624B43', '#D9B4A0'], ['vintage', 'object', 'scrapbook']));
  const eidDecor = ['eid-crescent-ornament', 'eid-hanging-star', 'eid-henna-corner', 'eid-sweet-tray', 'eid-bunting-flags', 'eid-lantern-pair'];
  eidDecor.forEach((key, i) => push('eid_decoration', key, key.replaceAll('-', ' ').replace(/^\w/, (c) => c.toUpperCase()), 'Original Eid decorative illustration; no generated scripture.', i % 2 ? 'gift' : 'ribbon', ['#FFF5E6', '#D45D8C'], ['eid', 'festive', 'decoration']));
  const weddingDecor = ['wedding-champagne-toast', 'wedding-cake-silhouette', 'wedding-bouquet-ribbon', 'wedding-aisle-flowers', 'wedding-ring-pillow', 'wedding-veil-detail'];
  weddingDecor.forEach((key, i) => push('wedding_decoration', key, key.replaceAll('-', ' ').replace(/^\w/, (c) => c.toUpperCase()), 'Original wedding decorative illustration.', i % 2 ? 'rings' : 'flower', ['#FAF3EA', '#C4A16D'], ['wedding', 'nikah', 'decoration']));
  const shapes = ['shape-heart-outline', 'shape-star-four', 'shape-arch-label', 'shape-scallop-tag', 'shape-botanical-frame', 'shape-keepsake-seal'];
  shapes.forEach((key, i) => push('decorative_shape', key, key.replaceAll('-', ' ').replace(/^\w/, (c) => c.toUpperCase()), 'Original decorative label or frame shape.', i % 2 ? 'heart' : 'seal', ['#FAF3EA', '#A69BCB'], ['shape', 'label', 'decorative']));
  return out;
}

export const CREATIVE_DECOR_ASSETS = buildCreativeDecorAssets();

/** Combined catalog count summary (cumulative with Phase 7). */
export function creativeCatalogCounts() {
  const templates = buildCreativeTemplates();
  const byCategory = {} as Record<string, number>;
  for (const cat of Object.keys(CREATIVE_TEMPLATE_COUNTS) as CreativeTemplateCategory[]) byCategory[cat] = templates.filter((t) => t.category === cat).length;
  const legacyAssets = buildDecorAssets();
  return {
    templates: templates.length, byCategory,
    legacyMemoriesTemplates: buildScrapbookTemplates().length,
    covers: templates.filter((t) => t.category === 'scrapbook_cover').length,
    collageLayouts: COLLAGE_LAYOUTS.length,
    filmTemplates: FILM_TEMPLATES.length,
    legacyDecorAssets: legacyAssets.length,
    creativeDecorAssets: CREATIVE_DECOR_ASSETS.length,
    totalDecorAssets: legacyAssets.length + CREATIVE_DECOR_ASSETS.length,
  };
}

/* ------------------------------------------------------------------------------------------------------------
 * Template instantiation (preserves template version metadata on the document)
 * ---------------------------------------------------------------------------------------------------------- */

export interface InstantiateTemplateOptions {
  title?: string; mediaIds?: string[]; text?: { title?: string; subtitle?: string; message?: string; date?: string; names?: string };
  width?: number; height?: number; rtl?: boolean;
}

export interface InstantiatedTemplate {
  template: CreativeTemplateDef;
  document: CreativeDocument | null;
  filmTemplateKey: string | null;
  giftConfig: GiftTemplateConfig | null;
  annualConfig: AnnualRecapTemplateConfig | null;
  coverKey: string | null;
}

/** Instantiates an editable project from a catalog template while preserving the template key/version. */
export function instantiateCreativeTemplate(templateKey: string, options: InstantiateTemplateOptions = {}): InstantiatedTemplate | null {
  const template = creativeTemplate(templateKey);
  if (!template) return null;
  return instantiateCreativeTemplateDef(template, options);
}

/** Instantiates a project from an explicit template definition (including admin-edited D1 template rows). */
export function instantiateCreativeTemplateDef(template: CreativeTemplateDef, options: InstantiateTemplateOptions = {}): InstantiatedTemplate {
  const engine = template.engine;
  const mediaIds = options.mediaIds ?? [];
  const text = options.text ?? {};
  const title = options.title?.trim() || template.title;
  let document: CreativeDocument | null = null;
  let filmTemplateKey: string | null = null;
  let giftConfig: GiftTemplateConfig | null = null;
  let annualConfig: AnnualRecapTemplateConfig | null = null;
  let coverKey: string | null = null;

  if (engine.kind === 'film') {
    filmTemplateKey = engine.filmKey ?? 'film-story';
  } else if (engine.kind === 'gift') {
    giftConfig = engine.giftConfig ?? null;
    const design = engine.design ?? 'centered_frame';
    document = buildDesignDocument({
      kind: 'gift', title, aspect: template.supportedDimensions[0]?.aspect ?? '4:5', style: design,
      palette: template.colorPalette, motifKey: template.preview.motifKey, titlePlaceholder: text.title ?? 'A gift for you',
      messagePlaceholder: text.message ?? 'A little collection of memories, chosen for you.', datePlaceholder: text.date ?? null,
      photoPlaceholder: template.supportedMediaTypes.includes('photo'), rtl: options.rtl, animationKey: template.animation.defaultKey,
    });
  } else if (engine.kind === 'annual') {
    annualConfig = engine.annualConfig ?? null;
    document = buildDesignDocument({
      kind: 'poster', title, aspect: engine.annualConfig?.aspect ?? '16:9', style: 'minimal', palette: template.colorPalette,
      motifKey: template.preview.motifKey, titlePlaceholder: text.title ?? `${annualConfig?.title ?? 'Our Year'}`, messagePlaceholder: text.subtitle ?? 'A year in memories we chose to keep.',
      datePlaceholder: text.date ?? null, photoPlaceholder: false, rtl: options.rtl, animationKey: 'gentle-photo-reveal',
    });
  } else if (engine.kind === 'cover') {
    coverKey = engine.coverKey ?? null;
    const cover = COVER_DESIGNS.find((c) => c.key === engine.coverKey);
    const palette = cover?.palette ?? template.colorPalette;
    document = buildDesignDocument({
      kind: 'scrapbook', title, aspect: '4:5', style: cover?.composition === 'arch' ? 'arch' : cover?.composition === 'minimal' ? 'minimal' : cover?.composition === 'full_photo' ? 'full_photo' : cover?.composition === 'frame' ? 'centered_frame' : cover?.composition === 'split' ? 'split' : 'botanical_corner',
      palette, motifKey: template.preview.motifKey, titlePlaceholder: text.title ?? template.title, messagePlaceholder: text.subtitle ?? 'Our story', datePlaceholder: text.date ?? null,
      photoPlaceholder: true, rtl: options.rtl, animationKey: 'soft-fade', backgroundKey: template.preview.backgroundKey,
    });
  } else if (engine.kind === 'scrapbook_legacy') {
    const legacy = buildScrapbookTemplates().find((t) => t.key === engine.key) ?? buildScrapbookTemplates()[0]!;
    const base = createBlankCreativeDocument({ kind: 'scrapbook', title, presetKey: legacy.pageSize === 'square' ? 'square' : legacy.pageSize === 'landscape' ? 'landscape' : 'scrapbook', width: legacy.pageSize === 'landscape' ? 360 : 360, height: legacy.pageSize === 'square' ? 360 : legacy.pageSize === 'landscape' ? 270 : 480 });
    const magic = legacy.layout.elements;
    // Convert the legacy layout into creative layers, clearing media placeholders.
    const layers: CreativeLayer[] = magic.map((el, i) => {
      if (el.type === 'text') {
        const familyKey = el.fontFamily === 'sans' ? 'jakarta' : el.fontFamily === 'hand' ? 'cormorant_italic' : 'cormorant';
        const t = createTextElement(el.text ?? 'Your text', {
          transform: normalizeTransform({ x: el.x, y: el.y, width: el.w, height: el.h, rotation: el.rotation }),
          style: defaultTextStyle({ fontKey: familyKey, fontSize: el.fontSize ?? 20, fontWeight: el.fontWeight ?? 'semibold', fontStyle: el.fontStyle ?? 'normal', color: el.color ?? '#4C3B32', align: el.align ?? 'left', lineHeight: el.lineSpacing ?? 1.25, background: el.background ?? null, cornerRadius: el.cornerRadius ?? 0 }),
          animation: { type: 'reveal', durationMs: 620, delayMs: 80 + i * 40, easing: 'ease_out', direction: 'normal', repeat: 1, trigger: 'page_enter', presetKey: 'gentle-photo-reveal' },
        });
        return createBlankLayer(t, el.alt ?? 'Text');
      }
      if (el.type === 'photo') {
        const photo = createPhotoElement(mediaIds[i] ?? mediaIds[0] ?? null, {
          transform: normalizeTransform({ x: el.x, y: el.y, width: el.w, height: el.h, rotation: el.rotation }),
          maskKey: 'rectangle', frameKey: el.frameKey ?? 'frame-ivory', crop: el.crop ?? null, focalPoint: { x: 0.5, y: 0.5 },
          caption: el.caption ?? 'Add a photograph', adjustments: defaultImageAdjustments(),
        });
        return createBlankLayer(photo, el.caption ?? `Photograph ${i + 1}`);
      }
      if (el.type === 'sticker') {
        return createBlankLayer({
          type: 'sticker', transform: normalizeTransform({ x: el.x, y: el.y, width: el.w, height: el.h, rotation: el.rotation }),
          assetKey: el.assetKey ?? 'sticker-botanical-rose', tint: null, opacity: el.opacity ?? 1, animation: null,
        }, 'Sticker');
      }
      if (el.type === 'tape') {
        return createBlankLayer({
          type: 'tape', transform: normalizeTransform({ x: el.x, y: el.y, width: el.w, height: el.h, rotation: el.rotation }),
          assetKey: el.assetKey ?? 'tape-linen', color: null, animation: null,
        }, 'Tape');
      }
      if (el.type === 'frame') {
        return createBlankLayer({ type: 'frame', transform: normalizeTransform({ x: el.x, y: el.y, width: el.w, height: el.h, rotation: el.rotation }), frameKey: el.frameKey ?? 'frame-ivory', mediaId: mediaIds[0] ?? null, fit: 'cover', cornerRadius: 0, animation: null }, 'Frame');
      }
      if (el.type === 'shape' || el.type === 'line') {
        const shapeKey = el.type === 'line' ? 'line' : (['rect', 'arch', 'heart', 'oval', 'circle'].includes(String(el.shape)) ? el.shape : 'rect');
        return createBlankLayer({
          type: 'shape', transform: normalizeTransform({ x: el.x, y: el.y, width: el.w, height: el.h, rotation: el.rotation }), shape: shapeKey as never,
          fill: el.type === 'line' ? null : (el.color ?? '#C4A16D'), stroke: el.type === 'line' ? { color: el.color ?? '#C4A16D', width: 2 } : null,
          cornerRadius: el.cornerRadius ?? 0, shadow: null, animation: null,
        }, 'Shape');
      }
      return createBlankLayer({
        type: 'sticker', transform: normalizeTransform({ x: el.x, y: el.y, width: el.w, height: el.h, rotation: el.rotation }),
        assetKey: 'sticker-botanical-rose', tint: null, opacity: 0.9, animation: null,
      }, 'Decoration');
    });
    base.pages[0]!.layers = layers;
    base.pages[0]!.background = { type: 'paper', color: '#FAF3EA', paperKey: 'paper-ivory', overlayOpacity: 0.2 };
    document = base;
  } else if (engine.kind === 'collage') {
    const layout = COLLAGE_LAYOUTS.find((l) => l.key === engine.key) ?? COLLAGE_LAYOUTS[0]!;
    document = collageLayoutToDocument(layout, mediaIds, title);
  } else if (engine.kind === 'magic') {
    const count = Math.min(20, Math.max(1, engine.count ?? Math.max(1, mediaIds.length || 4)));
    const aspect = engine.aspect ?? template.supportedDimensions[0]?.aspect ?? '4:5';
    const layout = buildMagicLayout({
      style: engine.style ?? 'editorial', count, aspect, seed: engine.seed ?? 4000, includeText: true,
      text: {
        title: text.title ?? template.preview.sampleText ?? title,
        subtitle: text.subtitle ?? text.message ?? 'A memory to keep',
        date: text.date ?? 'A date to remember',
      },
      photos: mediaIds.map((_, i) => ({ width: i % 2 === 0 ? 1200 : 800, height: i % 2 === 0 ? 800 : 1200 })),
    });
    const aspectPreset = PRESETS_BY_ASPECT[aspect] ?? 'portrait';
    const preset = CANVAS_PRESETS[aspectPreset] ?? CANVAS_PRESETS.portrait!;
    document = createBlankCreativeDocument({ kind: template.category === 'scrapbook_page' ? 'scrapbook' : template.category === 'travel' ? 'travel_journal' : template.category === 'wedding' ? 'wedding_book' : template.category === 'anniversary' ? 'poster' : 'collage', title, presetKey: aspectPreset, width: preset.width, height: preset.height, aspect: 'custom' });
    document.pages[0]!.layers = layoutToLayers(layout, mediaIds, { title: text.title, subtitle: text.subtitle ?? text.message, date: text.date });
    document.pages[0]!.background = { type: 'paper', color: '#FAF3EA', paperKey: layout.backgroundKey, overlayOpacity: 0.22 };
    document.pages[0]!.transitionKey = template.category === 'scrapbook_page' ? 'paper-page-turn' : 'soft-fade';
    if (template.category === 'scrapbook_page') document.kind = 'scrapbook';
    if (options.width && options.height) { document.canvas.width = Math.max(64, options.width); document.canvas.height = Math.max(64, options.height); }
  } else if (engine.kind === 'design') {
    const aspect = engine.aspect ?? template.supportedDimensions[0]?.aspect ?? '4:5';
    const style = engine.design ?? 'centered_frame';
    const cardCategory = engine.cardCategory ?? '';
    const titlePlaceholder = cardCategory === 'dua_for_spouse' ? (text.title ?? 'A dua for you') : cardCategory === 'ramadan' ? (text.title ?? 'Ramadan Mubarak') : cardCategory === 'eid' ? (text.title ?? 'Eid Mubarak') : (text.title ?? (template.category === 'invitation' ? 'You are invited' : template.title));
    const messagePlaceholder = text.message ?? (cardCategory === 'dua_for_spouse' ? 'Write your own dua here…' : cardCategory === 'ramadan' || cardCategory === 'eid' ? 'Add your personal greeting…' : template.category === 'invitation' ? 'Add your invitation message…' : 'Write your personal message…');
    const datePlaceholder = text.date ?? (template.category === 'invitation' ? 'Date · Time' : 'A date to remember');
    const extra = template.category === 'invitation' && template.collection !== 'invitation_custom_event'
      ? [{ role: 'venue', placeholder: 'Venue & contact (optional)', x: 0.16, y: 0.76, width: 0.68, height: 0.08, fontSize: 12 }]
      : template.category === 'travel' ? [{ role: 'notes', placeholder: 'Notes from the journey…', x: 0.16, y: 0.7, width: 0.68, height: 0.1, fontSize: 12 }] : [];
    document = buildDesignDocument({
      kind: template.category === 'invitation' ? 'invitation' : template.category === 'love_card' ? 'card' : template.category === 'travel' ? 'travel_journal' : template.category === 'ramadan' || template.category === 'eid' ? 'card' : template.category === 'anniversary' ? 'card' : template.category === 'wedding' ? 'card' : 'card',
      title, aspect, style, palette: template.colorPalette, motifKey: template.preview.motifKey, backgroundKey: template.preview.backgroundKey,
      presetKey: template.typography.presets[0], titlePlaceholder, messagePlaceholder, datePlaceholder, extraPlaceholders: extra,
      photoPlaceholder: template.supportedMediaTypes.includes('photo') && template.category !== 'love_card', decorationKey: template.optionalAssets[0] ?? null,
      animationKey: template.animation.defaultKey, rtl: Boolean(options.rtl), maskKey: style === 'arch' ? 'arch' : undefined,
    });
  }

  if (document) {
    document = {
      ...document,
      metadata: {
        ...document.metadata,
        template: { key: template.key, version: template.version, category: template.category },
        source: { type: 'template', id: template.key },
        updatedAt: Date.now(),
      },
      exportSettings: { ...document.exportSettings, formats: template.category === 'film' ? ['mp4', 'json'] : ['pdf', 'png', 'jpeg'] },
      version: 1,
    };
  }
  return { template, document, filmTemplateKey, giftConfig, annualConfig, coverKey };
}

// Re-export commonly used values for convenience.
export { generateMagicLayouts, ANNIVERSARY_FILM_DURATIONS };
export { MEM_ORIGINAL_PROVENANCE, MEM_ORIGINAL_LICENSE };
