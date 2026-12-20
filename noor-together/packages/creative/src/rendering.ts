/**
 * Shared rendering/export rules and deterministic render plans.
 *
 * Preview and export both call `renderPlanForPage` with a different `targetWidthPx`, so transforms,
 * typography scale, masks, photograph adjustments, shadows, layer ordering and visibility are derived from
 * the same arithmetic. The mobile renderer draws the plan with React Native / SVG; device page renderers
 * capture the same plan for print and image exports. No font is silently substituted: unknown font keys
 * resolve to the bundled Cormorant Garamond family explicitly recorded in the plan.
 */
import {
  adaptDocumentToAspect, documentFingerprint, flattenEffectiveLayers,
  type CreativeAnimation, type CreativeBackground, type CreativeDocument, type CreativeElement, type CreativeLayer, type CreativePage,
} from './document';
import { adjustmentsToColorMatrix, adjustmentsToCssFilter, adjustmentOverlays, effectiveAdjustments, frameDefinition, maskSvgPath, maskDefinition, type ColorMatrix } from './image';
import { curvedTextGlyphs, resolveFontFamily, resolveTextDirection, typographyScale, validateTextStyleForText, wrapText } from './typography';
import { printGeometry, type PrintSpec } from './print';

export const RENDER_ENGINE_VERSION = '1.0.0';

export type SupportedAspectKey = '9:16' | '16:9' | '1:1' | '4:5' | '3:2' | '4:3' | 'a4' | 'letter';

export const EXPORT_ASPECT_RATIOS: Array<{ key: SupportedAspectKey; label: string; width: number; height: number; printMm?: [number, number] }> = [
  { key: '9:16', label: 'Vertical story 9:16', width: 1080, height: 1920 },
  { key: '16:9', label: 'Landscape 16:9', width: 1920, height: 1080 },
  { key: '1:1', label: 'Square 1:1', width: 1080, height: 1080 },
  { key: '4:5', label: 'Portrait 4:5', width: 1080, height: 1350 },
  { key: '3:2', label: 'Photograph 3:2', width: 1620, height: 1080 },
  { key: '4:3', label: 'Traditional 4:3', width: 1440, height: 1080 },
  { key: 'a4', label: 'A4 printable', width: 2480, height: 3508, printMm: [210, 297] },
  { key: 'letter', label: 'US Letter printable', width: 2550, height: 3300, printMm: [215.9, 279.4] },
];

export function aspectRatioValue(aspect: string): number {
  if (aspect === 'a4') return 210 / 297;
  if (aspect === 'letter') return 215.9 / 279.4;
  if (aspect === 'portrait') return 4 / 5;
  if (aspect === 'square') return 1;
  if (aspect === 'landscape') return 16 / 9;
  if (aspect === 'story') return 9 / 16;
  if (aspect === 'photo') return 3 / 2;
  if (aspect === 'traditional') return 4 / 3;
  const match = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(aspect);
  if (match) { const a = Number(match[1]); const b = Number(match[2]); return a > 0 && b > 0 ? a / b : 1; }
  return 0.8;
}

export function exportDimensionsForAspect(aspect: string, target: '720p' | '1080p' | '4k' | 'print' | 'thumbnail' = '1080p'): { width: number; height: number; aspect: string } {
  const ratio = aspectRatioValue(aspect);
  if (target === 'print') {
    if (aspect === 'a4') return { width: Math.ceil((210 / 25.4) * 300), height: Math.ceil((297 / 25.4) * 300), aspect };
    if (aspect === 'letter') return { width: Math.ceil((215.9 / 25.4) * 300), height: Math.ceil((279.4 / 25.4) * 300), aspect };
    const w = 2480; return { width: w, height: Math.round(w / ratio / 2) * 2, aspect };
  }
  const longSide = target === '720p' ? 1280 : target === '4k' ? 3840 : target === 'thumbnail' ? 360 : 1920;
  let width: number; let height: number;
  if (ratio >= 1) { width = longSide; height = Math.round(longSide / ratio); }
  else { height = longSide; width = Math.round(longSide * ratio); }
  return { width: Math.max(2, Math.round(width / 2) * 2), height: Math.max(2, Math.round(height / 2) * 2), aspect };
}

/** Changes aspect ratio intelligently (uniform contain/cover scaling), returning a new document and preserving the original. */
export function previewAspectChange(document: CreativeDocument, aspect: string, mode: 'contain' | 'cover' = 'contain'): { document: CreativeDocument; original: CreativeDocument; warnings: string[]; dimensions: { width: number; height: number }; previewCropRisk: 'low' | 'medium' | 'high' } {
  const ratio = aspectRatioValue(aspect);
  const targetWidth = document.canvas.width;
  const targetHeight = Math.round(targetWidth / ratio);
  const { document: adapted, warnings } = adaptDocumentToAspect(document, targetWidth, targetHeight, mode);
  const overflowCount = adapted.pages.reduce((sum, page) => sum + flattenEffectiveLayers(page.layers).filter((entry) => entry.layer.element && (entry.layer.element.transform.x + entry.layer.element.transform.width > 1.0001 || entry.layer.element.transform.y + entry.layer.element.transform.height > 1.0001)).length, 0);
  return {
    document: adapted, original: document, warnings, dimensions: { width: targetWidth, height: targetHeight },
    previewCropRisk: overflowCount > 2 ? 'high' : mode === 'cover' ? 'medium' : 'low',
  };
}

export function changeExportAspect(document: CreativeDocument, aspect: string, mode: 'contain' | 'cover' = 'contain'): { document: CreativeDocument; warnings: string[]; originalPreserved: true } {
  const changed = previewAspectChange(document, aspect, mode);
  return { document: changed.document, warnings: changed.warnings, originalPreserved: true };
}

/* ------------------------------------------------------------------------------------------------------------
 * Render plan types
 * ---------------------------------------------------------------------------------------------------------- */

export interface PixelBox { x: number; y: number; width: number; height: number; rotation: number }

export interface RenderLayerText {
  fontFamily: string;
  fontKey: string;
  fontSizePx: number;
  lineHeightPx: number;
  letterSpacingPx: number;
  color: string;
  align: string;
  verticalAlign: string;
  direction: 'ltr' | 'rtl';
  curved: { arcDegrees: number; glyphs: Array<{ char: string; x: number; y: number; rotation: number }>; radius: number } | null;
  background: string | null;
  paddingPx: number;
  cornerRadiusPx: number;
  lines: string[];
  totalHeightPx: number;
  overflowWidthPx: number;
}

export interface RenderLayer {
  id: string;
  name: string;
  z: number;
  type: CreativeElement['type'];
  groupPath: string[];
  opacity: number;
  blendMode: string;
  boundsPx: PixelBox;
  visible: boolean;
  locked: boolean;
  /** Geometry normalised to the page for interactive editing overlays. */
  normalized: { x: number; y: number; width: number; height: number; rotation: number };
  frame: ReturnType<typeof frameDefinition>;
  mask: { key: string; path: string | null } | null;
  mediaId: string | null;
  memoryId: string | null;
  adjustments: { parameters: Record<string, number>; colorMatrix: ColorMatrix; overlays: Array<{ color: string; opacity: number; blendMode: string }>; cssFilter: string } | null;
  text: RenderLayerText | null;
  animation: CreativeAnimation | null;
  element: CreativeElement;
  accessibilityLabel: string | null;
}

export interface RenderPlan {
  engineVersion: string;
  variant: 'preview' | 'export';
  documentId: string;
  documentKind: string;
  pageId: string;
  pageIndex: number;
  widthPx: number;
  heightPx: number;
  canvasWidth: number;
  canvasHeight: number;
  scale: number;
  typographyScale: number;
  background: CreativeBackground & { imageLayerOpacity: number };
  layers: RenderLayer[];
  safeAreaNormalized: { x: number; y: number; width: number; height: number } | null;
  fingerprint: string;
  warnings: string[];
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

function animationForRender(animation: CreativeAnimation | null, reduceMotion: boolean): CreativeAnimation | null {
  if (!animation) return null;
  if (reduceMotion) return { ...animation, type: 'fade', durationMs: Math.min(250, animation.durationMs), repeat: 1, delayMs: 0 };
  return animation;
}

function renderLayerFor(layer: CreativeLayer, page: CreativePage, canvasWidth: number, canvasHeight: number, widthPx: number, heightPx: number, z: number, inheritedOpacity: number, path: string[], reduceMotion: boolean, issues: string[]): RenderLayer | null {
  const el = layer.element;
  if (!el) return null;
  const t = el.transform;
  const boundsPx: PixelBox = {
    x: Math.round(t.x * widthPx * 100) / 100, y: Math.round(t.y * heightPx * 100) / 100,
    width: Math.round(t.width * widthPx * 100) / 100, height: Math.round(t.height * heightPx * 100) / 100,
    rotation: t.rotation,
  };
  const scale = widthPx / canvasWidth;
  let text: RenderLayerText | null = null;
  let adjustments: RenderLayer['adjustments'] = null;
  let mask: RenderLayer['mask'] = null;
  let frame = null;
  let mediaId: string | null = null;
  let memoryId: string | null = null;
  let accessibilityLabel: string | null = null;

  if (el.type === 'text') {
    const validated = validateTextStyleForText(el.text, el.style);
    issues.push(...validated.warnings);
    const style = validated.style;
    const fontFamily = resolveFontFamily(style.fontKey, style.fontWeight, style.fontStyle);
    const metrics = typographyScale(canvasWidth, widthPx);
    const fontSizePx = style.fontSize * metrics;
    const maxTextWidth = Math.max(1, boundsPx.width - style.padding * metrics * 2);
    const wrapped = wrapText(el.text, maxTextWidth, { fontSize: fontSizePx, letterSpacing: style.letterSpacing * metrics, fontWeight: style.fontWeight }, 1);
    text = {
      fontFamily, fontKey: style.fontKey, fontSizePx: Math.round(fontSizePx * 100) / 100, lineHeightPx: Math.round(fontSizePx * style.lineHeight * 100) / 100,
      letterSpacingPx: Math.round(style.letterSpacing * metrics * 100) / 100, color: style.color, align: style.align, verticalAlign: style.verticalAlign,
      direction: resolveTextDirection(el.text, style.direction), curved: style.curved ? { arcDegrees: style.curved.arcDegrees, radius: Math.max(20, boundsPx.width / 2), glyphs: curvedTextGlyphs(el.text, Math.max(20, boundsPx.width / 2), style.curved.arcDegrees) } : null,
      background: style.background, paddingPx: Math.round(style.padding * metrics * 100) / 100, cornerRadiusPx: Math.round(style.cornerRadius * metrics * 100) / 100,
      lines: wrapped.lines.map((l) => l.text), totalHeightPx: Math.round(fontSizePx * style.lineHeight * wrapped.lines.length * 100) / 100,
      overflowWidthPx: Math.round(Math.max(0, wrapped.maxLineWidth - maxTextWidth) * 100) / 100,
    };
    accessibilityLabel = el.text.slice(0, 200) || null;
    memoryId = el.memoryId;
  } else if (el.type === 'photo') {
    mediaId = el.mediaId; memoryId = el.memoryId;
    adjustments = {
      parameters: effectiveAdjustments(el.adjustments, el.filterKey) as unknown as Record<string, number>,
      colorMatrix: adjustmentsToColorMatrix(el.adjustments, el.filterKey),
      overlays: adjustmentOverlays(el.adjustments, el.filterKey),
      cssFilter: adjustmentsToCssFilter(el.adjustments, el.filterKey),
    };
    const maskDef = maskDefinition(el.maskKey);
    if (!maskDef) issues.push(`Unknown photo mask "${el.maskKey}"; using rectangle.`);
    mask = { key: maskDef?.key ?? 'rectangle', path: maskSvgPath(maskDef?.key ?? 'rectangle', Math.max(1, boundsPx.width), Math.max(1, boundsPx.height)) };
    frame = frameDefinition(el.frameKey ?? maskDef?.frameKey ?? null);
    accessibilityLabel = el.alt ?? el.caption ?? (el.mediaId ? 'Private photograph' : 'Photograph placeholder');
  } else if (el.type === 'video') {
    mediaId = el.mediaId; memoryId = el.memoryId; accessibilityLabel = el.caption ?? 'Video memory';
  } else if (el.type === 'audio') {
    mediaId = el.mediaId; memoryId = el.memoryId; accessibilityLabel = el.label;
  } else if (el.type === 'frame') {
    mediaId = el.mediaId; frame = frameDefinition(el.frameKey); accessibilityLabel = 'Decorative photograph frame';
  } else if (el.type === 'interactive') {
    mediaId = el.refs.mediaId ?? el.refs.voiceMediaId ?? null; memoryId = el.refs.memoryId ?? null;
    accessibilityLabel = el.accessibilityLabel;
  } else if (el.type === 'sticker' || el.type === 'tape') {
    accessibilityLabel = el.type === 'sticker' ? 'Decorative sticker' : 'Decorative tape';
  } else if (el.type === 'shape' || el.type === 'vector') {
    accessibilityLabel = null;
  }
  const opacity = clamp(layer.opacity * inheritedOpacity, 0, 1);
  return {
    id: layer.id, name: layer.name, z, type: el.type, groupPath: path, opacity, blendMode: layer.blendMode,
    boundsPx, visible: layer.visible, locked: layer.locked,
    normalized: { x: t.x, y: t.y, width: t.width, height: t.height, rotation: t.rotation },
    frame, mask, mediaId, memoryId, adjustments, text,
    animation: animationForRender(el.animation, reduceMotion), element: el,
    accessibilityLabel,
  };
}

function collectRenderLayers(layers: CreativeLayer[], page: CreativePage, canvasWidth: number, canvasHeight: number, widthPx: number, heightPx: number, path: string[], inheritedOpacity: number, reduceMotion: boolean, issues: string[], out: RenderLayer[]) {
  for (const layer of layers) {
    if (!layer.visible) continue;
    const opacity = inheritedOpacity * layer.opacity;
    if (layer.kind === 'group') {
      // Group children are rendered in order; group visibility and opacity are inherited.
      collectRenderLayers(layer.children, page, canvasWidth, canvasHeight, widthPx, heightPx, [...path, layer.id], opacity, reduceMotion, issues, out);
      continue;
    }
    const rendered = renderLayerFor(layer, page, canvasWidth, canvasHeight, widthPx, heightPx, out.length, opacity, path, reduceMotion, issues);
    if (rendered) {
      // Element-local opacity (photo adjustments opacity / sticker opacity) multiplies with layer opacity.
      const el = layer.element;
      if (el?.type === 'photo') rendered.opacity = clamp(rendered.opacity * (el.adjustments.opacity ?? 1), 0, 1);
      if (el?.type === 'sticker') rendered.opacity = clamp(rendered.opacity * el.opacity, 0, 1);
      out.push(rendered);
    }
  }
}

export interface RenderPlanOptions {
  targetWidthPx?: number;
  variant?: 'preview' | 'export';
  reduceMotion?: boolean;
  /** Optional print spec; when set, target width equals print media pixel width and safe area is included. */
  printSpec?: PrintSpec;
  pageId?: string;
  pageIndex?: number;
}

/** Deterministic render plan for one page. Preview and export use the same function with different width. */
export function renderPlanForPage(document: CreativeDocument, pageOrIndex: CreativePage | number, options: RenderPlanOptions = {}): RenderPlan {
  const page = typeof pageOrIndex === 'number' ? document.pages[pageOrIndex] : pageOrIndex;
  if (!page) throw new Error('Page not found');
  const canvasWidth = document.canvas.width; const canvasHeight = document.canvas.height;
  const aspect = canvasWidth / canvasHeight;
  const variant = options.variant ?? 'preview';
  let widthPx: number; let heightPx: number;
  let safeAreaNormalized: RenderPlan['safeAreaNormalized'] = null;
  if (options.printSpec) {
    const geo = printGeometry(options.printSpec);
    widthPx = geo.pixelWidth; heightPx = geo.pixelHeight; safeAreaNormalized = geo.safeAreaNormalized;
  } else if (options.targetWidthPx && options.targetWidthPx > 0) {
    widthPx = Math.round(options.targetWidthPx);
    heightPx = Math.max(1, Math.round(widthPx / aspect));
  } else {
    widthPx = Math.round(canvasWidth * 2); heightPx = Math.round(canvasWidth * 2 / aspect);
  }
  const issues: string[] = [];
  const layers: RenderLayer[] = [];
  collectRenderLayers(page.layers, page, canvasWidth, canvasHeight, widthPx, heightPx, [], 1, Boolean(options.reduceMotion), issues, layers);
  const background: RenderPlan['background'] = { ...page.background, imageLayerOpacity: page.background.imageMediaId ? 1 - (page.background.overlayOpacity ?? 0.25) : 0 };
  return {
    engineVersion: RENDER_ENGINE_VERSION, variant, documentId: document.id, documentKind: document.kind, pageId: page.id, pageIndex: page.index,
    widthPx, heightPx, canvasWidth, canvasHeight, scale: widthPx / canvasWidth, typographyScale: typographyScale(canvasWidth, widthPx),
    background, layers, safeAreaNormalized, fingerprint: documentFingerprint(document), warnings: [...new Set(issues)],
  };
}

export function renderPlanForDocument(document: CreativeDocument, options: RenderPlanOptions = {}): RenderPlan[] {
  return document.pages.map((page, index) => renderPlanForPage(document, page, options));
}

export interface ExportRequest {
  format: 'png' | 'jpeg' | 'pdf' | 'json' | 'mp4';
  resolution?: '720p' | '1080p' | '4k' | 'print';
  pages?: number[];
  aspect?: string;
  adaptAspect?: 'contain' | 'cover' | 'stretch-disabled';
  dpi?: number;
  quality?: number;
  includeBleed?: boolean;
}

export interface CreativeExportPlan {
  supported: boolean;
  reason: string | null;
  notice: string;
  format: ExportRequest['format'];
  documentId: string;
  pageCount: number;
  pageIds: string[];
  widthPx: number;
  heightPx: number;
  dpi: number;
  requiresDeviceRendering: boolean;
  printSpec: PrintSpec | null;
  warnings: string[];
  mime: string | null;
  extension: string;
  sharedRenderPlan: true;
}

export function planCreativeDocumentExport(document: CreativeDocument, request: ExportRequest, options: { deviceAvailable?: boolean } = {}): CreativeExportPlan {
  const warnings: string[] = [];
  const pageIndexes = request.pages?.length ? request.pages.filter((i) => i >= 0 && i < document.pages.length) : document.pages.map((_, i) => i);
  const pageIds = pageIndexes.map((i) => document.pages[i]!.id);
  const format = request.format;
  let supported = true; let reason: string | null = null;
  if (!pageIds.length) { supported = false; reason = 'no_pages_selected'; }
  if (format === 'mp4' && document.kind !== 'film') { supported = false; reason = 'mp4_requires_film_project'; }
  if (format === 'mp4' && options.deviceAvailable === false) { supported = false; reason = 'native_renderer_unavailable'; }
  if (request.resolution === '4k' && format !== 'json') warnings.push('4K export is prepared for a future renderer; use 1080p or print DPI now.');
  const aspect = request.aspect ?? String(document.exportSettings.aspect);
  let widthPx = 0; let heightPx = 0; let printSpec: PrintSpec | null = null;
  const dpi = clamp(Math.round(request.dpi ?? (format === 'pdf' ? 300 : 144)), 72, 600);
  if (format === 'pdf' || request.resolution === 'print') {
    printSpec = {
      pageSizeKey: aspect === 'a4' ? 'a4' : aspect === 'letter' ? 'letter' : 'custom',
      widthMm: aspect === 'a4' ? 210 : aspect === 'letter' ? 215.9 : 203.2,
      heightMm: aspect === 'a4' ? 297 : aspect === 'letter' ? 279.4 : 203.2,
      orientation: 'portrait', marginMm: 0, bleedMm: request.includeBleed ? 3 : 0, safeAreaMm: 4, dpi, showCropMarks: false,
      includePageNumbers: pageIds.length > 1, paperType: 'matte', colorMode: 'rgb', proofed: false,
    };
    const geo = printGeometry(printSpec);
    widthPx = geo.pixelWidth; heightPx = geo.pixelHeight;
    warnings.push(...geo.warnings);
  } else {
    const target = request.resolution === '720p' ? '720p' : request.resolution === '4k' ? '4k' : '1080p';
    const dims = exportDimensionsForAspect(aspect, target);
    widthPx = dims.width; heightPx = dims.height;
  }
  const mime = format === 'pdf' ? 'application/pdf' : format === 'png' ? 'image/png' : format === 'jpeg' ? 'image/jpeg' : format === 'json' ? 'application/json' : format === 'mp4' ? 'video/mp4' : null;
  return {
    supported, reason,
    notice: format === 'pdf'
      ? 'PDF pages are rendered on device with the shared render plan at the selected DPI. Raster page PDFs are print-quality files, not a claim of professional print certification.'
      : format === 'json' ? 'JSON is a structured project/timeline manifest, not a visual export.' : 'Rendered on device using the shared render plan. Preview and export share the same layout arithmetic.',
    format, documentId: document.id, pageCount: pageIds.length, pageIds, widthPx, heightPx, dpi,
    requiresDeviceRendering: format !== 'json', printSpec, warnings: [...new Set(warnings)], mime, extension: format === 'jpeg' ? 'jpg' : format,
    sharedRenderPlan: true,
  };
}

/** Stable visual-regression fixture descriptor (no timestamps/device data). */
export function visualRegressionFixture(document: CreativeDocument, options: { pageIndex?: number; widthPx?: number; reduceMotion?: boolean; printSpec?: PrintSpec } = {}) {
  const page = document.pages[options.pageIndex ?? 0] ?? document.pages[0]!;
  const plan = renderPlanForPage(document, page, { targetWidthPx: options.widthPx ?? 360, reduceMotion: options.reduceMotion, variant: 'export', printSpec: options.printSpec });
  return {
    engineVersion: RENDER_ENGINE_VERSION,
    documentTitle: document.title,
    kind: document.kind,
    pageId: page.id,
    pageName: page.name,
    size: [plan.widthPx, plan.heightPx],
    layerCount: plan.layers.length,
    layers: plan.layers.map((l) => ({
      id: l.id, type: l.type, z: l.z, opacity: l.opacity, bounds: l.boundsPx,
      mask: l.mask?.key ?? null, frame: l.frame?.key ?? null, mediaId: l.mediaId,
      text: l.text ? { font: l.text.fontFamily, size: l.text.fontSizePx, lines: l.text.lines, direction: l.text.direction, color: l.text.color } : null,
      adjustments: l.adjustments ? l.adjustments.colorMatrix : null,
      animation: l.animation ? { type: l.animation.type, durationMs: l.animation.durationMs } : null,
    })),
    background: { type: plan.background.type, color: plan.background.color, paperKey: plan.background.paperKey ?? null },
    warnings: plan.warnings,
    fingerprint: documentFingerprint(document),
  };
}

export function describePlatformExportDifferences(): Array<{ area: string; behaviour: string }> {
  return [
    { area: 'Typography', behaviour: 'All presets resolve to bundled OFL fonts loaded before capture; unknown font keys fall back explicitly to Cormorant Garamond and record a warning. No silent substitution occurs.' },
    { area: 'Colour matrices', behaviour: 'The render plan carries deterministic 4×5 adjustment matrices and overlay parameters. React Native preview uses overlay compositing; web/native renderers can apply the same matrix directly. Export uses the same chosen renderer as preview.' },
    { area: 'Print PDF', behaviour: 'Device-captured JPEG pages are embedded losslessly as DCTDecode image XObjects. Selectable vector text is not preserved in raster page PDFs; typography matches the preview pixels.' },
    { area: 'Video', behaviour: 'MP4 is composed on supported iOS/Android development builds through the NoorStudio native module using the same scene timings as preview. Web builds export JSON manifests only.' },
    { area: 'Backgrounds/images', behaviour: 'Private media is loaded through authorized headers; exports never embed public URLs.' },
  ];
}


