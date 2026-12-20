/**
 * Typography engine.
 *
 * Font families reference fonts already licensed and bundled with NOOR Together (SIL Open Font License 1.1).
 * The engine stores portable style tokens (family key, weight, spacing, direction) so previews and exports
 * resolve the same family mapping. No public-domain claim is made for fonts that are not bundled; a missing
 * family resolves explicitly to the nearest bundled family with a warning and is never silently substituted.
 */
import type { CreativeTextStyle } from './document';
import { defaultTextStyle, safeColor } from './document';

export interface FontLicense {
  license: string;
  licenseUrl: string;
  source: string;
  commercialUse: boolean;
  embedding: 'allowed' | 'allowed_with_restrictions';
}

export interface FontFamilyDef {
  key: string;
  label: string;
  stack: string;
  category: 'serif' | 'sans' | 'arabic_serif' | 'arabic_sans' | 'italic_serif';
  scripts: string[];
  weights: Record<'regular' | 'medium' | 'semibold' | 'bold', string>;
  hasItalic: boolean;
  license: FontLicense;
  bundled: boolean;
  fallbackKey: string;
}

const OFL: FontLicense = {
  license: 'SIL Open Font License 1.1',
  licenseUrl: 'https://openfontlicense.org/',
  source: 'Google Fonts (bundled via @expo-google-fonts)',
  commercialUse: true,
  embedding: 'allowed',
};

export const FONT_FAMILIES: Record<string, FontFamilyDef> = {
  cormorant: {
    key: 'cormorant', label: 'Cormorant Garamond', stack: 'Cormorant Garamond', category: 'serif', scripts: ['latin', 'cyrillic'],
    weights: { regular: 'CormorantGaramond_600SemiBold', medium: 'CormorantGaramond_600SemiBold', semibold: 'CormorantGaramond_600SemiBold', bold: 'CormorantGaramond_600SemiBold' },
    hasItalic: true, license: OFL, bundled: true, fallbackKey: 'cormorant',
  },
  cormorant_italic: {
    key: 'cormorant_italic', label: 'Cormorant Garamond Italic', stack: 'Cormorant Garamond', category: 'italic_serif', scripts: ['latin'],
    weights: { regular: 'CormorantGaramond_600SemiBold_Italic', medium: 'CormorantGaramond_600SemiBold_Italic', semibold: 'CormorantGaramond_600SemiBold_Italic', bold: 'CormorantGaramond_600SemiBold_Italic' },
    hasItalic: true, license: OFL, bundled: true, fallbackKey: 'cormorant',
  },
  jakarta: {
    key: 'jakarta', label: 'Plus Jakarta Sans', stack: 'Plus Jakarta Sans', category: 'sans', scripts: ['latin'],
    weights: { regular: 'PlusJakartaSans_400Regular', medium: 'PlusJakartaSans_500Medium', semibold: 'PlusJakartaSans_600SemiBold', bold: 'PlusJakartaSans_700Bold' },
    hasItalic: false, license: OFL, bundled: true, fallbackKey: 'jakarta',
  },
  naskh: {
    key: 'naskh', label: 'Noto Naskh Arabic', stack: 'Noto Naskh Arabic', category: 'arabic_serif', scripts: ['arabic'],
    weights: { regular: 'NotoNaskhArabic_400Regular', medium: 'NotoNaskhArabic_400Regular', semibold: 'NotoNaskhArabic_700Bold', bold: 'NotoNaskhArabic_700Bold' },
    hasItalic: false, license: OFL, bundled: true, fallbackKey: 'naskh',
  },
  sans_arabic: {
    key: 'sans_arabic', label: 'Noto Sans Arabic', stack: 'Noto Sans Arabic', category: 'arabic_sans', scripts: ['arabic'],
    weights: { regular: 'NotoSansArabic_400Regular', medium: 'NotoSansArabic_400Regular', semibold: 'NotoSansArabic_700Bold', bold: 'NotoSansArabic_700Bold' },
    hasItalic: false, license: OFL, bundled: true, fallbackKey: 'sans_arabic',
  },
};

export const FONT_KEYS = Object.keys(FONT_FAMILIES) as string[];

/** Resolves a font key to the exact bundled font family for a weight. Never silently invents a family. */
export function resolveFontFamily(fontKey: string, weight: CreativeTextStyle['fontWeight'] = 'regular', fontStyle: 'normal' | 'italic' = 'normal'): string {
  let def = FONT_FAMILIES[fontKey] ?? FONT_FAMILIES.cormorant!;
  if (fontStyle === 'italic' && def.hasItalic && def.key !== 'cormorant_italic') {
    def = FONT_FAMILIES.cormorant_italic ?? def;
  }
  return def.weights[weight] ?? def.weights.regular;
}

export function fontFamilyMetadata(fontKey: string) {
  const def = FONT_FAMILIES[fontKey] ?? FONT_FAMILIES.cormorant!;
  return { key: def.key, label: def.label, category: def.category, scripts: def.scripts, bundled: def.bundled, license: def.license, fallbackKey: def.fallbackKey };
}

/* ------------------------------------------------------------------------------------------------------------
 * Language / direction detection and mixed content
 * ---------------------------------------------------------------------------------------------------------- */

const ARABIC_RANGE = /[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;
const HEBREW_RANGE = /[\u0590-\u05FF]/;
const RTL_RANGE = /[\u0590-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/;

export function containsArabic(text: string): boolean {
  return ARABIC_RANGE.test(text);
}

export function containsRtl(text: string): boolean {
  return RTL_RANGE.test(text);
}

/** Returns the dominant direction for a string, honouring an explicit editor choice when provided. */
export function resolveTextDirection(text: string, explicit: CreativeTextStyle['direction'] = 'auto'): 'ltr' | 'rtl' {
  if (explicit === 'ltr' || explicit === 'rtl') return explicit;
  let rtl = 0; let ltr = 0;
  for (const ch of text) {
    if (RTL_RANGE.test(ch)) rtl++;
    else if (/[A-Za-z\u00C0-\u024F]/.test(ch)) ltr++;
  }
  return rtl > ltr ? 'rtl' : 'ltr';
}

export function directionMix(text: string): { direction: 'ltr' | 'rtl'; arabic: boolean; mixed: boolean; rtlChars: number; ltrChars: number } {
  let rtlChars = 0; let ltrChars = 0;
  for (const ch of text) {
    if (RTL_RANGE.test(ch)) rtlChars++;
    else if (/[A-Za-z\u00C0-\u024F]/.test(ch)) ltrChars++;
  }
  const direction = rtlChars > ltrChars ? 'rtl' : 'ltr';
  return { direction, arabic: containsArabic(text), mixed: rtlChars > 0 && ltrChars > 0, rtlChars, ltrChars };
}

/** Chooses a script-appropriate bundled font when the editor uses automatic font selection. */
export function suggestedFontForText(text: string, baseFontKey: string): string {
  if (containsArabic(text) && !['naskh', 'sans_arabic'].includes(baseFontKey)) {
    return FONT_FAMILIES[baseFontKey]?.category === 'sans' ? 'sans_arabic' : 'naskh';
  }
  return baseFontKey;
}

/* ------------------------------------------------------------------------------------------------------------
 * Original typography presets
 * ---------------------------------------------------------------------------------------------------------- */

export interface TypographyPresetDef {
  key: string;
  label: string;
  category: 'wedding' | 'romantic' | 'travel' | 'anniversary' | 'ramadan' | 'eid' | 'minimal' | 'vintage' | 'editorial';
  description: string;
  style: CreativeTextStyle;
}

const preset = (key: string, label: string, category: TypographyPresetDef['category'], description: string, style: Partial<CreativeTextStyle>): TypographyPresetDef => ({
  key, label, category, description, style: defaultTextStyle({ presetKey: key, ...style, fontFamily: resolveFontFamily(style.fontKey ?? 'cormorant', style.fontWeight ?? 'semibold', style.fontStyle ?? 'normal') }),
});

export const TYPOGRAPHY_PRESETS: TypographyPresetDef[] = [
  preset('wedding-title', 'Wedding Title', 'wedding', 'Wide-tracked serif for wedding and Nikah covers.', { fontKey: 'cormorant', fontSize: 42, letterSpacing: 1.6, lineHeight: 1.12, align: 'center', color: '#392330', textTransform: 'uppercase' }),
  preset('wedding-subtitle', 'Wedding Subtitle', 'wedding', 'Quiet italic caption beneath a wedding title.', { fontKey: 'cormorant_italic', fontSize: 18, letterSpacing: 0.6, lineHeight: 1.35, align: 'center', color: '#B77D79' }),
  preset('romantic-letter', 'Romantic Letter', 'romantic', 'Intimate letter body with generous leading.', { fontKey: 'cormorant', fontSize: 20, lineHeight: 1.65, color: '#624B43', align: 'left' }),
  preset('romantic-signature', 'Romantic Signature', 'romantic', 'Handwritten-style italic signature line.', { fontKey: 'cormorant_italic', fontSize: 26, lineHeight: 1.2, color: '#B77D79', align: 'right' }),
  preset('travel-journal', 'Travel Journal', 'travel', 'Editorial body copy for travel notes.', { fontKey: 'jakarta', fontWeight: 'regular', fontSize: 15, letterSpacing: 0.1, lineHeight: 1.55, color: '#3F4B45', align: 'left' }),
  preset('travel-destination', 'Travel Destination', 'travel', 'Tracked uppercase destination heading.', { fontKey: 'jakarta', fontWeight: 'bold', fontSize: 30, letterSpacing: 2.2, lineHeight: 1.15, color: '#624B43', textTransform: 'uppercase' }),
  preset('anniversary-film', 'Anniversary Film Title', 'anniversary', 'Cinematic title for anniversary films.', { fontKey: 'cormorant', fontSize: 46, letterSpacing: 0.4, lineHeight: 1.08, align: 'center', color: '#C4A16D' }),
  preset('anniversary-date', 'Anniversary Date', 'anniversary', 'Spaced date line.', { fontKey: 'jakarta', fontWeight: 'medium', fontSize: 14, letterSpacing: 3, lineHeight: 1.3, align: 'center', color: '#FAF3EA', textTransform: 'uppercase' }),
  preset('ramadan-card', 'Ramadan Card Heading', 'ramadan', 'Serene heading for Ramadan keepsakes without generated scripture.', { fontKey: 'cormorant', fontSize: 38, letterSpacing: 0.8, lineHeight: 1.18, align: 'center', color: '#C4A16D' }),
  preset('ramadan-arabic', 'Arabic Heading (Editorial)', 'ramadan', 'Arabic script heading for user-entered words; never auto-filled with religious text.', { fontKey: 'naskh', fontSize: 32, lineHeight: 1.6, align: 'center', color: '#FAF3EA', direction: 'rtl' }),
  preset('eid-greeting', 'Eid Greeting', 'eid', 'Warm festive serif heading.', { fontKey: 'cormorant', fontSize: 40, lineHeight: 1.15, align: 'center', color: '#D45D8C' }),
  preset('eid-caption', 'Eid Caption', 'eid', 'Friendly sans caption.', { fontKey: 'jakarta', fontWeight: 'medium', fontSize: 14, letterSpacing: 0.4, lineHeight: 1.45, align: 'center', color: '#624B43' }),
  preset('minimal-title', 'Minimal Title', 'minimal', 'Restrained sans heading with tight tracking.', { fontKey: 'jakarta', fontWeight: 'bold', fontSize: 32, letterSpacing: -0.8, lineHeight: 1.12, color: '#25252C' }),
  preset('minimal-caption', 'Minimal Caption', 'minimal', 'Small caption with calm tracking.', { fontKey: 'jakarta', fontWeight: 'medium', fontSize: 11, letterSpacing: 1.4, lineHeight: 1.35, color: '#7A6A62', textTransform: 'uppercase' }),
  preset('vintage-scrapbook', 'Vintage Scrapbook', 'vintage', 'Warm typewriter-inspired note treatment.', { fontKey: 'kirnberg' in FONT_FAMILIES ? 'kirnberg' : 'jakarta', fontWeight: 'medium', fontSize: 14, letterSpacing: 0.2, lineHeight: 1.6, color: '#624B43' }),
  preset('editorial-quote', 'Editorial Quote', 'editorial', 'Large italic pull quote.', { fontKey: 'cormorant_italic', fontSize: 30, lineHeight: 1.32, align: 'center', color: '#392330' }),
  preset('arabic-body', 'Arabic Body', 'editorial', 'Readable Arabic text with generous line height and RTL direction.', { fontKey: 'sans_arabic', fontSize: 17, lineHeight: 1.9, align: 'right', color: '#392330', direction: 'rtl' }),
];

export function typographyPreset(key: string): TypographyPresetDef | null {
  return TYPOGRAPHY_PRESETS.find((p) => p.key === key) ?? null;
}

export function applyTypographyPreset(base: Partial<CreativeTextStyle>, presetKey: string): CreativeTextStyle {
  const found = typographyPreset(presetKey);
  if (!found) return { ...defaultTextStyle(), ...base };
  return { ...found.style, ...base, presetKey };
}

/* ------------------------------------------------------------------------------------------------------------
 * Shared measuring / wrapping / curved text helpers
 * ---------------------------------------------------------------------------------------------------------- */

/** Scale factor from canvas design units to rendered pixels. Identical for preview and export. */
export function typographyScale(canvasWidth: number, outputWidthPx: number): number {
  return outputWidthPx / Math.max(1, canvasWidth);
}

export function scaledTextMetrics(style: CreativeTextStyle, canvasWidth: number, outputWidthPx: number) {
  const scale = typographyScale(canvasWidth, outputWidthPx);
  const fontSizePx = style.fontSize * scale;
  return {
    scale, fontSizePx, letterSpacingPx: style.letterSpacing * scale,
    lineHeightPx: fontSizePx * style.lineHeight,
    paddingPx: style.padding * scale,
  };
}

/** Approximate glyph advance ratio (relative to font size) for deterministic wrapping without native text metrics. */
function glyphAdvance(ch: string, bold: boolean): number {
  if (/\s/.test(ch)) return 0.3;
  if (/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/.test(ch)) return 0.52;
  if (/[\u3000-\u9FFF\uF900-\uFAFF]/.test(ch)) return 1;
  if (/[ilI1.,:;'!|]/.test(ch)) return 0.27;
  if (/[mwMW@#%&]/.test(ch)) return 0.85;
  if (/[A-Z]/.test(ch)) return bold ? 0.7 : 0.65;
  if (/[a-z0-9]/.test(ch)) return bold ? 0.56 : 0.52;
  return 0.5;
}

export interface WrappedTextLine { text: string; width: number; index: number }

export function wrapText(text: string, maxWidth: number, style: Pick<CreativeTextStyle, 'fontSize' | 'letterSpacing' | 'fontWeight'>, scale = 1): { lines: WrappedTextLine[]; maxLineWidth: number; totalHeight: number; overflowWidth: number } {
  const normalized = text.replace(/\r\n?/g, '\n');
  const bold = style.fontWeight === 'bold' || style.fontWeight === 'semibold';
  const lines: WrappedTextLine[] = [];
  let maxLineWidth = 0;
  let overflowWidth = 0;
  const lineHeightFactor = 'lineHeight' in style ? Number((style as { lineHeight?: number }).lineHeight ?? 1.25) || 1.25 : 1.25;
  const pushLine = (line: string) => {
    let width = 0;
    for (const ch of line) width += glyphAdvance(ch, bold) * style.fontSize * scale + style.letterSpacing * scale;
    lines.push({ text: line, width, index: lines.length });
    maxLineWidth = Math.max(maxLineWidth, width);
    overflowWidth = Math.max(overflowWidth, width - maxWidth);
  };
  for (const paragraph of normalized.split('\n')) {
    if (!paragraph) { pushLine(''); continue; }
    const words = paragraph.split(/(\s+)/).filter(Boolean);
    let current = '';
    for (const token of words) {
      const candidate = current + token;
      if (current && wrapTextMeasure(candidate, style, scale) > maxWidth) {
        pushLine(current.trimEnd());
        if (/^\s+$/.test(token)) { current = ''; continue; }
        // Very long unbroken word: break by character.
        if (wrapTextMeasure(token, style, scale) > maxWidth) {
          let chunk = '';
          for (const ch of token) {
            if (chunk && wrapTextMeasure(chunk + ch, style, scale) > maxWidth) { pushLine(chunk); chunk = ch; }
            else chunk += ch;
          }
          current = chunk;
        } else current = token;
      } else current = candidate;
    }
    if (current || !words.length) pushLine(current.trimEnd());
  }
  const totalHeight = lines.length * style.fontSize * scale * lineHeightFactor;
  return { lines, maxLineWidth, totalHeight, overflowWidth: Math.max(0, overflowWidth) };
}

function wrapTextMeasure(text: string, style: Pick<CreativeTextStyle, 'fontSize' | 'letterSpacing' | 'fontWeight'>, scale: number): number {
  const bold = style.fontWeight === 'bold' || style.fontWeight === 'semibold';
  let width = 0;
  for (const ch of text) width += glyphAdvance(ch, bold) * style.fontSize * scale + style.letterSpacing * scale;
  return width;
}

/** Computes per-character transforms on a circular arc for curved text. */
export function curvedTextGlyphs(text: string, radius: number, arcDegrees: number): Array<{ char: string; x: number; y: number; rotation: number }> {
  const chars = [...text];
  if (!chars.length) return [];
  const total = chars.reduce((sum, ch) => sum + (ch === ' ' ? 0.32 : 0.6), 0);
  const totalAngle = (arcDegrees * Math.PI) / 180;
  const stepAngle = total > 0 ? totalAngle / total : 0;
  let cursor = -totalAngle / 2;
  return chars.map((char) => {
    const advance = (char === ' ' ? 0.32 : 0.6) * stepAngle;
    const angle = cursor + advance / 2;
    cursor += advance;
    return {
      char,
      x: Math.sin(angle) * radius,
      y: radius - Math.cos(angle) * radius,
      rotation: (angle * 180) / Math.PI,
    };
  });
}

/** Ensures text style uses a bundled font for its script and returns a warning when substitution is needed. */
export function validateTextStyleForText(text: string, style: CreativeTextStyle): { style: CreativeTextStyle; warnings: string[] } {
  const warnings: string[] = [];
  let next = { ...style };
  if (!FONT_FAMILIES[next.fontKey]) {
    warnings.push(`Unknown font "${next.fontKey}"; using Cormorant Garamond.`);
    next = { ...next, fontKey: 'cormorant' };
  }
  if (containsArabic(text) && !['naskh', 'sans_arabic'].includes(next.fontKey)) {
    warnings.push('Arabic text is set in a Latin-only family; choose Noto Naskh Arabic or Noto Sans Arabic for reliable shaping.');
  }
  if (resolveTextDirection(text, next.direction) === 'rtl' && next.align === 'left') {
    next = { ...next, align: 'right' };
  }
  next.fontFamily = resolveFontFamily(next.fontKey, next.fontWeight, next.fontStyle);
  next.color = safeColor(next.color, '#392330');
  return { style: next, warnings };
}
