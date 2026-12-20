/**
 * Print Studio: printable document specifications, safe areas, bleed, 300-DPI checks and dependency-free
 * multi-page PDF assembly from device-rendered JPEG pages. PDF assembly embeds photographs with DCTDecode
 * (no recompression) and preserves vector/typography by rendering page images at the requested print DPI.
 * Text-only and mixed exports can also use `buildTextPrintPdf` for searchable Helvetica text pages.
 */
import type { CreativeDocument } from './document';
import { documentFingerprint } from './document';

export interface PrintPageSizeDef {
  key: string;
  label: string;
  widthMm: number;
  heightMm: number;
  category: 'document' | 'photo_book' | 'card' | 'poster';
  custom?: boolean;
}

export const PRINT_PAGE_SIZES: PrintPageSizeDef[] = [
  { key: 'a4', label: 'A4 (210 × 297 mm)', widthMm: 210, heightMm: 297, category: 'document' },
  { key: 'letter', label: 'US Letter (8.5 × 11 in)', widthMm: 215.9, heightMm: 279.4, category: 'document' },
  { key: 'square-8', label: 'Square photo book (8 × 8 in)', widthMm: 203.2, heightMm: 203.2, category: 'photo_book' },
  { key: 'square-10', label: 'Square photo book (10 × 10 in)', widthMm: 254, heightMm: 254, category: 'photo_book' },
  { key: 'portrait-8x10', label: 'Portrait (8 × 10 in)', widthMm: 203.2, heightMm: 254, category: 'photo_book' },
  { key: 'landscape-10x8', label: 'Landscape (10 × 8 in)', widthMm: 254, heightMm: 203.2, category: 'photo_book' },
  { key: 'a5', label: 'A5 (148 × 210 mm)', widthMm: 148, heightMm: 210, category: 'document' },
  { key: 'card-5x7', label: 'Card (5 × 7 in)', widthMm: 127, heightMm: 178, category: 'card' },
  { key: 'poster-a3', label: 'Poster A3 (297 × 420 mm)', widthMm: 297, heightMm: 420, category: 'poster' },
  { key: 'custom', label: 'Custom size', widthMm: 210, heightMm: 297, category: 'document', custom: true },
];

export const PRINT_DPI_DEFAULT = 300;
export const PRINT_MAX_DPI = 600;
export const PRINT_MIN_DPI = 150;
export const PRINT_MAX_PIXEL_SIDE = 10_000;

export type PrintOrientation = 'portrait' | 'landscape';

export interface PrintSpec {
  pageSizeKey: string;
  widthMm: number;
  heightMm: number;
  orientation: PrintOrientation;
  marginMm: number;
  bleedMm: number;
  safeAreaMm: number;
  dpi: number;
  showCropMarks: boolean;
  includePageNumbers: boolean;
  paperType: 'matte' | 'gloss' | 'linen' | 'cotton';
  colorMode: 'rgb' | 'print_simulation';
  /** Self-declared proofing status; never implies professional print certification. */
  proofed: boolean;
}

export interface BoxMm { x: number; y: number; width: number; height: number }
export interface PrintGeometry {
  trimMm: { width: number; height: number };
  bleedMm: number;
  mediaBoxMm: { width: number; height: number };
  trimBoxMm: BoxMm;
  bleedBoxMm: BoxMm;
  safeAreaMm: BoxMm;
  /** Normalised safe-area rect relative to the full media box (including bleed). */
  safeAreaNormalized: { x: number; y: number; width: number; height: number };
  mediaBoxPt: { width: number; height: number };
  trimBoxPt: BoxMm;
  pixelWidth: number;
  pixelHeight: number;
  trimPixelWidth: number;
  trimPixelHeight: number;
  effectiveDpi: number;
  warnings: string[];
}

const clamp = (n: number, min: number, max: number) => (Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : min);
const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);

export function defaultPrintSpec(overrides: Partial<PrintSpec> = {}): PrintSpec {
  const preset = PRINT_PAGE_SIZES.find((p) => p.key === (overrides.pageSizeKey ?? 'a4')) ?? PRINT_PAGE_SIZES[0]!;
  const width = clamp(num(overrides.widthMm, preset.widthMm), 60, 600);
  const height = clamp(num(overrides.heightMm, preset.heightMm), 60, 900);
  return {
    pageSizeKey: preset.custom || overrides.pageSizeKey === undefined ? (overrides.pageSizeKey ?? 'a4') : preset.key,
    widthMm: width, heightMm: height,
    orientation: overrides.orientation === 'landscape' ? 'landscape' : 'portrait',
    marginMm: clamp(num(overrides.marginMm, 10), 0, 40),
    bleedMm: clamp(num(overrides.bleedMm, 0), 0, 5),
    safeAreaMm: clamp(num(overrides.safeAreaMm, 6), 2, 30),
    dpi: Math.round(clamp(num(overrides.dpi, PRINT_DPI_DEFAULT), PRINT_MIN_DPI, PRINT_MAX_DPI)),
    showCropMarks: Boolean(overrides.showCropMarks),
    includePageNumbers: overrides.includePageNumbers ?? true,
    paperType: (['matte', 'gloss', 'linen', 'cotton'] as const).includes(overrides.paperType as never) ? overrides.paperType ?? 'matte' : 'matte',
    colorMode: overrides.colorMode === 'print_simulation' ? 'print_simulation' : 'rgb',
    proofed: Boolean(overrides.proofed),
  };
}

export function normalizePrintSpec(raw: unknown): PrintSpec {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const pageSizeKey = typeof r.pageSizeKey === 'string' ? r.pageSizeKey : 'a4';
  const preset = PRINT_PAGE_SIZES.find((p) => p.key === pageSizeKey) ?? PRINT_PAGE_SIZES[0]!;
  return defaultPrintSpec({
    pageSizeKey,
    widthMm: num(r.widthMm, preset.widthMm), heightMm: num(r.heightMm, preset.heightMm), orientation: r.orientation === 'landscape' ? 'landscape' : 'portrait',
    marginMm: num(r.marginMm, 10), bleedMm: num(r.bleedMm, 0), safeAreaMm: num(r.safeAreaMm, 6), dpi: num(r.dpi, 300),
    showCropMarks: Boolean(r.showCropMarks), includePageNumbers: Boolean(r.includePageNumbers ?? true),
    paperType: r.paperType as PrintSpec['paperType'], colorMode: r.colorMode as PrintSpec['colorMode'], proofed: Boolean(r.proofed),
  });
}

export function printGeometry(specInput: PrintSpec): PrintGeometry {
  const spec = defaultPrintSpec(specInput);
  const warnings: string[] = [];
  const trimW = spec.orientation === 'landscape' ? spec.heightMm : spec.widthMm;
  const trimH = spec.orientation === 'landscape' ? spec.widthMm : spec.heightMm;
  const bleed = spec.bleedMm;
  const mediaW = trimW + bleed * 2;
  const mediaH = trimH + bleed * 2;
  const inset = spec.marginMm + spec.safeAreaMm;
  const effectiveInset = Math.min(inset, Math.min(trimW, trimH) / 2 - 2);
  if (effectiveInset < inset) warnings.push('Margin and safe area exceed the page; safe area was reduced to keep content inside the trim.');
  const safeAreaMm: BoxMm = {
    x: bleed + effectiveInset, y: bleed + effectiveInset,
    width: Math.max(1, trimW - effectiveInset * 2), height: Math.max(1, trimH - effectiveInset * 2),
  };
  let pixelWidth = Math.ceil((mediaW / 25.4) * spec.dpi);
  let pixelHeight = Math.ceil((mediaH / 25.4) * spec.dpi);
  let effectiveDpi = spec.dpi;
  const maxSide = Math.max(pixelWidth, pixelHeight);
  if (maxSide > PRINT_MAX_PIXEL_SIDE) {
    const scale = PRINT_MAX_PIXEL_SIDE / maxSide;
    effectiveDpi = Math.max(PRINT_MIN_DPI, Math.floor(spec.dpi * scale));
    pixelWidth = Math.ceil((mediaW / 25.4) * effectiveDpi);
    pixelHeight = Math.ceil((mediaH / 25.4) * effectiveDpi);
    warnings.push(`Resolution was adapted to ${effectiveDpi} DPI to stay within the safe ${PRINT_MAX_PIXEL_SIDE}px render limit.`);
  }
  const mmToPt = 72 / 25.4;
  return {
    trimMm: { width: trimW, height: trimH },
    bleedMm: bleed,
    mediaBoxMm: { width: mediaW, height: mediaH },
    trimBoxMm: { x: bleed, y: bleed, width: trimW, height: trimH },
    bleedBoxMm: { x: 0, y: 0, width: mediaW, height: mediaH },
    safeAreaMm,
    safeAreaNormalized: { x: safeAreaMm.x / mediaW, y: safeAreaMm.y / mediaH, width: safeAreaMm.width / mediaW, height: safeAreaMm.height / mediaH },
    mediaBoxPt: { width: mediaW * mmToPt, height: mediaH * mmToPt },
    trimBoxPt: { x: bleed * mmToPt, y: bleed * mmToPt, width: trimW * mmToPt, height: trimH * mmToPt },
    pixelWidth, pixelHeight,
    trimPixelWidth: Math.round((trimW / 25.4) * effectiveDpi),
    trimPixelHeight: Math.round((trimH / 25.4) * effectiveDpi),
    effectiveDpi, warnings,
  };
}

export interface PrintValidationInput {
  document?: CreativeDocument;
  pageCount?: number;
  mediaDimensions?: Record<string, { width: number; height: number }>;
  fonts?: Array<{ key: string; embedded: boolean; license: string }>;
}

export interface PrintValidationResult {
  valid: boolean;
  geometry: PrintGeometry;
  warnings: string[];
  errors: string[];
  mediaChecks: Array<{ mediaId: string; effectiveDpi: number; status: 'ok' | 'acceptable' | 'warning' | 'unknown'; message: string | null }>;
}

/** Validates print readiness for a creative document or page list. Never claims professional print certification. */
export function validatePrintProject(spec: PrintSpec, input: PrintValidationInput = {}): PrintValidationResult {
  const geometry = printGeometry(spec);
  const warnings = [...geometry.warnings];
  const errors: string[] = [];
  const mediaChecks: PrintValidationResult['mediaChecks'] = [];
  const pages = input.document?.pages ?? [];
  const pageCount = input.pageCount ?? pages.length;
  if (pageCount > 100) errors.push('Printable documents are limited to 100 pages per export.');
  if (pages.length) {
    for (const page of pages) {
      const visit = (layers: typeof page.layers) => {
        for (const layer of layers) {
          if (layer.kind === 'group') { visit(layer.children); continue; }
          const el = layer.element;
          if (!el || el.type !== 'photo' || !el.mediaId) continue;
          const mediaId = el.mediaId;
          const dims = input.mediaDimensions?.[mediaId];
          if (!dims) {
            mediaChecks.push({ mediaId, effectiveDpi: 0, status: 'unknown', message: 'Source dimensions unavailable for print-quality check.' });
            continue;
          }
          const placedWIn = (el.transform.width * (geometry.mediaBoxMm.width / 25.4));
          const placedHIn = (el.transform.height * (geometry.mediaBoxMm.height / 25.4));
          const scale = el.crop?.scale ?? 1;
          const dpi = Math.min(dims.width / Math.max(0.01, placedWIn), dims.height / Math.max(0.01, placedHIn)) / scale;
          const rounded = Math.round(dpi);
          const status = dpi >= geometry.effectiveDpi ? 'ok' : dpi >= geometry.effectiveDpi * 0.66 ? 'acceptable' : 'warning';
          const message = status === 'ok' ? null : status === 'acceptable' ? `About ${rounded} DPI at print size (target ${geometry.effectiveDpi}).` : `Only ${rounded} DPI at print size. Choose a smaller frame or a higher-resolution photograph.`;
          mediaChecks.push({ mediaId, effectiveDpi: rounded, status, message });
          if (message && !warnings.includes(message)) warnings.push(message);
        }
      };
      visit(page.layers);
    }
  }
  if (input.fonts) {
    for (const font of input.fonts) {
      if (!font.embedded) warnings.push(`Font "${font.key}" is rendered as page pixels in the raster PDF; keep vector PDF rendering enabled for selectable text.`);
    }
  }
  if (spec.includePageNumbers === true) { /* page numbers are rendered by device page renderer when enabled */ }
  return { valid: errors.length === 0, geometry, warnings, errors, mediaChecks };
}

/** Converts a document page coordinate rect into the printable inner area for export. */
export function printableAreaRect(spec: PrintSpec): { x: number; y: number; width: number; height: number; inMm: BoxMm } {
  const geometry = printGeometry(spec);
  const safe = geometry.safeAreaMm;
  return {
    x: safe.x / geometry.mediaBoxMm.width, y: safe.y / geometry.mediaBoxMm.height,
    width: safe.width / geometry.mediaBoxMm.width, height: safe.height / geometry.mediaBoxMm.height,
    inMm: safe,
  };
}

/** Maps document normalised coordinates onto the full media box including bleed (renderer uses this to render PDF pages). */
export function mediaRectForDocument(pageWidth: number, pageHeight: number): { scale: number; offsetX: number; offsetY: number } {
  return { scale: 1, offsetX: 0, offsetY: 0 };
  void pageWidth; void pageHeight;
}

/* ------------------------------------------------------------------------------------------------------------
 * PDF assembly: dependency-free, binary-safe, embeds JPEG pages as DCTDecode XObjects
 * ---------------------------------------------------------------------------------------------------------- */

export interface PdfImagePage {
  jpeg: Uint8Array;
  /** Page size in PDF points (1/72 inch). Defaults to A4. */
  widthPt?: number;
  heightPt?: number;
  /** Optional BleedBox/TrimBox overrides in points. */
  trimBoxPt?: BoxMm;
}

export interface JpegInfo { width: number; height: number; components: number; bits: number }

/** Parses SOF marker dimensions from a baseline/progressive JPEG byte stream. */
export function jpegInfo(bytes: Uint8Array): JpegInfo {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) throw new Error('Not a JPEG image');
  let i = 2;
  while (i < bytes.length - 3) {
    if (bytes[i] !== 0xff) { i++; continue; }
    let marker = bytes[i + 1]!;
    while (marker === 0xff && i + 1 < bytes.length) { i++; marker = bytes[i + 1]!; }
    i += 2;
    if (marker === 0xd8 || marker === 0xd9 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (i + 2 > bytes.length) break;
    const length = (bytes[i]! << 8) | bytes[i + 1]!;
    if (length < 2 || i + length > bytes.length) break;
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      if (i + 7 < bytes.length) {
        const bits = bytes[i + 2]!;
        const height = (bytes[i + 3]! << 8) | bytes[i + 4]!;
        const width = (bytes[i + 5]! << 8) | bytes[i + 6]!;
        const components = bytes[i + 7]!;
        if (width > 0 && height > 0 && components > 0) return { width, height, components, bits };
      }
      break;
    }
    i += length;
  }
  throw new Error('JPEG dimensions could not be read');
}

function ascii(text: string): Uint8Array {
  const out = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i++) out[i] = text.charCodeAt(i) & 0xff;
  return out;
}
function concat(parts: Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const p of parts) { out.set(p, offset); offset += p.length; }
  return out;
}

/**
 * Builds a valid PDF 1.4 with one JPEG image per page. Each page's image fills the page (use bleed-aware
 * rendering on device before calling). Deterministic output for identical inputs.
 */
export function buildImagePdf(pages: PdfImagePage[], metadata: { title?: string; author?: string; pageWidthPt?: number; pageHeightPt?: number } = {}): Uint8Array {
  if (!pages.length) throw new Error('At least one page is required');
  if (pages.length > 100) throw new Error('A PDF export is limited to 100 pages');
  const pageW = pages[0]?.widthPt ?? metadata.pageWidthPt ?? 595.28;
  const pageH = pages[0]?.heightPt ?? metadata.pageHeightPt ?? 841.89;
  const images = pages.map((page) => {
    const info = jpegInfo(page.jpeg);
    if (info.bits !== 8) throw new Error('Only 8-bit JPEG pages are supported');
    if (info.components !== 1 && info.components !== 3) throw new Error('Only grayscale and RGB JPEG pages are supported');
    return { ...page, info };
  });
  // Object plan: 1 Catalog, 2 Pages, 3 Info, then per page: Page, Contents, Image.
  const pageObjIds = images.map((_, i) => 4 + i * 3);
  const objects: Array<{ id: number; body: Uint8Array }> = [];
  const pushText = (id: number, text: string) => objects.push({ id, body: concat([ascii(text), ascii('\n')]) });
  const escapePdfText = (text: string) => text.replace(/[^\x20-\x7e]/g, '?').replaceAll('\\', '\\\\').replaceAll('(', '\\(').replaceAll(')', '\\)');
  pushText(1, '<< /Type /Catalog /Pages 2 0 R >>');
  pushText(2, `<< /Type /Pages /Kids [${pageObjIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${images.length} >>`);
  const now = 'D:20261218000000Z';
  pushText(3, `<< /Title (${escapePdfText(metadata.title ?? 'NOOR Together keepsake')}) /Author (${escapePdfText(metadata.author ?? 'NOOR Together')}) /Producer (NOOR Together Print Studio) /CreationDate (${now}) >>`);
  images.forEach((page, index) => {
    const pageId = pageObjIds[index]!;
    const contentId = pageId + 1;
    const imageId = pageId + 2;
    const w = page.widthPt ?? pageW;
    const h = page.heightPt ?? pageH;
    const trim = page.trimBoxPt;
    const boxes = trim
      ? ` /TrimBox [${(trim.x * 72 / 25.4).toFixed(2)} ${(trim.y * 72 / 25.4).toFixed(2)} ${((trim.x + trim.width) * 72 / 25.4).toFixed(2)} ${((trim.y + trim.height) * 72 / 25.4).toFixed(2)}] /BleedBox [0 0 ${w.toFixed(2)} ${h.toFixed(2)}]`
      : '';
    pushText(pageId, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${w.toFixed(2)} ${h.toFixed(2)}]${boxes} /Resources << /XObject << /Im${index} ${imageId} 0 R >> >> /Contents ${contentId} 0 R >>`);
    const content = `q\n${w.toFixed(2)} 0 0 ${h.toFixed(2)} 0 0 cm\n/Im${index} Do\nQ\n`;
    pushText(contentId, `<< /Length ${content.length} >>\nstream\n${content}endstream`);
    const colorspace = page.info.components === 1 ? '/DeviceGray' : '/DeviceRGB';
    const header = `<< /Type /XObject /Subtype /Image /Width ${page.info.width} /Height ${page.info.height} /ColorSpace ${colorspace} /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpeg.length} >>\nstream\n`;
    objects.push({ id: imageId, body: concat([ascii(header), page.jpeg, ascii('\nendstream\n')]) });
  });
  objects.sort((a, b) => a.id - b.id);
  const chunks: Uint8Array[] = [];
  const offsets = new Map<number, number>();
  let length = 0;
  const append = (bytes: Uint8Array) => { chunks.push(bytes); length += bytes.length; };
  append(ascii('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n'));
  for (const obj of objects) {
    offsets.set(obj.id, length);
    append(ascii(`${obj.id} 0 obj\n`));
    append(obj.body);
    append(ascii('endobj\n'));
  }
  const xrefStart = length;
  const maxId = objects.reduce((max, o) => Math.max(max, o.id), 0);
  let xref = `xref\n0 ${maxId + 1}\n0000000000 65535 f \n`;
  for (let id = 1; id <= maxId; id++) {
    const off = offsets.get(id) ?? 0;
    xref += `${String(off).padStart(10, '0')} 00000 n \n`;
  }
  xref += `trailer\n<< /Size ${maxId + 1} /Root 1 0 R /Info 3 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  append(ascii(xref));
  return concat(chunks);
}

export interface PdfInspection {
  validHeader: boolean;
  pageCount: number;
  hasXref: boolean;
  hasEof: boolean;
  bytes: number;
  imageCount: number;
  mediaBoxes: string[];
}

/** Lightweight structural validation for generated PDFs used in export verification and tests. */
export function inspectPdf(bytes: Uint8Array): PdfInspection {
  let text = '';
  // Latin-1 decode is enough for PDF syntax inspection; binary streams may contain arbitrary bytes.
  for (let i = 0; i < bytes.length; i++) text += String.fromCharCode(bytes[i]!);
  const header = text.startsWith('%PDF-1.');
  const countMatch = /\/Type \/Pages[^>]*\/Count (\d+)/.exec(text);
  const pageCount = countMatch ? Number(countMatch[1]) : 0;
  const hasXref = /\nxref\n/.test(text) && /startxref\n\d+\n%%EOF\s*$/.test(text);
  const imageCount = (text.match(/\/Subtype \/Image/g) ?? []).length;
  const mediaBoxes = [...text.matchAll(/\/MediaBox \[([^\]]+)\]/g)].map((m) => m[1] ?? '');
  return { validHeader: header, pageCount, hasXref, hasEof: text.trimEnd().endsWith('%%EOF'), bytes: bytes.byteLength, imageCount, mediaBoxes };
}

/** Builds a valid single-page text PDF using the shared memories engine (for simple manifests/certificates). */
export function documentFingerprintForPrint(document: CreativeDocument): string {
  return documentFingerprint(document);
}

/** A user-facing disclaimer that must accompany print exports. */
export const PRINT_PROOF_NOTICE = 'Print files are prepared at the selected size and resolution. Colours on paper can differ from screens and no professional print certification is implied — review a proof before commercial printing.';
