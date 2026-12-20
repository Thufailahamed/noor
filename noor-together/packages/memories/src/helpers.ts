/** Pure helpers for memory dates, resurfacing, storage policy, film timelines and keensake PDFs. */

export const MEMORY_FREE_STORAGE_BYTES = 1 * 1024 * 1024 * 1024; // 1 GB planning default
export const MEMORY_PLUS_STORAGE_BYTES = 20 * 1024 * 1024 * 1024; // 20 GB planning default
export const RECENTLY_DELETED_DAYS = 30;
export const UPLOAD_SESSION_TTL_MS = 30 * 60 * 1000;

export const MEMORY_LIMITS = {
  imageBytes: 25 * 1024 * 1024,
  videoBytes: 250 * 1024 * 1024,
  audioBytes: 25 * 1024 * 1024,
  variantBytes: 12 * 1024 * 1024,
  exportBytes: 50 * 1024 * 1024,
  videoDurationMs: 10 * 60 * 1000,
  audioDurationMs: 30 * 60 * 1000,
} as const;

export const MEMORY_MIME_TYPES = {
  image: ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'],
  video: ['video/mp4', 'video/quicktime', 'video/webm', 'video/x-m4v'],
  audio: ['audio/mp4', 'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/aac', 'audio/webm', 'audio/ogg'],
  export: ['image/png', 'image/jpeg', 'application/pdf'],
} as const;

export function mediaKindForMime(mime: string): 'image' | 'video' | 'audio' | 'export' | null {
  const m = mime.split(';')[0]!.trim().toLowerCase();
  for (const [kind, list] of Object.entries(MEMORY_MIME_TYPES)) {
    if ((list as readonly string[]).includes(m)) return kind as 'image' | 'video' | 'audio' | 'export';
  }
  return null;
}

export function maxBytesForKind(kind: string, limits: Partial<typeof MEMORY_LIMITS> = {}): number {
  const merged = { ...MEMORY_LIMITS, ...limits };
  return kind === 'image' ? merged.imageBytes : kind === 'video' ? merged.videoBytes : kind === 'audio' ? merged.audioBytes : kind === 'export' ? merged.exportBytes : merged.imageBytes;
}

export function storagePolicy(plus: boolean, config?: { freeBytes?: number; plusBytes?: number }) {
  return { limitBytes: plus ? (config?.plusBytes ?? MEMORY_PLUS_STORAGE_BYTES) : (config?.freeBytes ?? MEMORY_FREE_STORAGE_BYTES) };
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  return `${(bytes / 1024 ** i).toFixed(i === 0 ? 0 : i === 1 ? 0 : 1)} ${units[i]}`;
}

/** Normalises memory text for search indexing. User-entered text only — no AI classification. */
export function normalizeSearchText(...parts: Array<string | null | undefined>): string {
  return parts.filter(Boolean).join(' ').toLowerCase().normalize('NFKC').replace(/\s+/g, ' ').trim().slice(0, 8000);
}

export function parseIsoDate(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}

export function toIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDaysIso(value: string, days: number): string {
  const d = parseIsoDate(value);
  d.setUTCDate(d.getUTCDate() + days);
  return toIsoDate(d);
}

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const d = parseIsoDate(value);
  return !Number.isNaN(d.getTime()) && d.toISOString().startsWith(value);
}

export function daysBetweenIso(from: string, to: string): number {
  return Math.round((parseIsoDate(to).getTime() - parseIsoDate(from).getTime()) / 86_400_000);
}

/** Returns the same calendar date in prior months/years (handling Feb 29 safely). */
export function shiftedYearsIso(date: string, yearsBack: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const targetYear = y - yearsBack;
  const lastDay = new Date(Date.UTC(targetYear, m, 0)).getUTCDate();
  return `${String(targetYear).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(Math.min(d, lastDay)).padStart(2, '0')}`;
}

export function shiftedMonthsIso(date: string, monthsBack: number): string {
  const [y, m, d] = date.split('-').map(Number) as [number, number, number];
  const total = y * 12 + (m - 1) - monthsBack;
  const ty = Math.floor(total / 12);
  const tm = (total % 12) + 1;
  const lastDay = new Date(Date.UTC(ty, tm, 0)).getUTCDate();
  return `${String(ty).padStart(4, '0')}-${String(tm).padStart(2, '0')}-${String(Math.min(d, lastDay)).padStart(2, '0')}`;
}

/** Deterministic "On This Day" lookback dates for a local date. */
export function onThisDayLookbacks(today: string): { key: string; label: string; date: string }[] {
  return [
    { key: 'one_month', label: 'One month ago', date: shiftedMonthsIso(today, 1) },
    { key: 'one_year', label: 'One year ago', date: shiftedYearsIso(today, 1) },
    { key: 'two_years', label: 'Two years ago', date: shiftedYearsIso(today, 2) },
    { key: 'three_years', label: 'Three years ago', date: shiftedYearsIso(today, 3) },
    { key: 'five_years', label: 'Five years ago', date: shiftedYearsIso(today, 5) },
  ];
}

export function nextOccurrence(date: string, today: string): string {
  const [, m, d] = date.split('-').map(Number) as [number, number, number];
  const [ty] = today.split('-').map(Number) as [number];
  let candidate = `${String(ty).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  // Feb 29 in a non-leap year falls back to Feb 28.
  if (!isValidIsoDate(candidate)) candidate = `${String(ty).padStart(4, '0')}-02-28`;
  if (candidate < today) {
    const nextYear = ty + 1;
    candidate = `${String(nextYear).padStart(4, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (!isValidIsoDate(candidate)) candidate = `${String(nextYear).padStart(4, '0')}-02-28`;
  }
  return candidate;
}

export function anniversaryYears(date: string, occurrence: string): number {
  return Number(occurrence.slice(0, 4)) - Number(date.slice(0, 4));
}

export interface CalendarCell { date: string; day: number; inMonth: boolean; weekday: number }

/** Month grid (Monday first) for the Memory Calendar. */
export function monthGrid(month: string): CalendarCell[] {
  if (!/^\d{4}-\d{2}$/.test(month)) throw new Error('Use YYYY-MM');
  const [y, m] = month.split('-').map(Number) as [number, number];
  const first = new Date(Date.UTC(y, m - 1, 1));
  const firstWeekday = (first.getUTCDay() + 6) % 7; // Monday = 0
  const start = new Date(Date.UTC(y, m - 1, 1 - firstWeekday));
  const cells: CalendarCell[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(start.getTime() + i * 86_400_000);
    const iso = toIsoDate(d);
    cells.push({ date: iso, day: d.getUTCDate(), inMonth: d.getUTCMonth() === m - 1, weekday: (d.getUTCDay() + 6) % 7 });
  }
  return cells;
}

/* ------------------------------------------------------------------------------------------------------------
 * Memory films — deterministic template-based timeline (no generative AI, no automatic music).
 * ---------------------------------------------------------------------------------------------------------- */

export interface FilmItemInput {
  id: string; kind: 'photo' | 'video' | 'title' | 'text' | 'date' | 'voice'; durationMs?: number | null; mediaId?: string | null; title?: string | null; caption?: string | null;
}

export interface FilmTimelineEntry extends FilmItemInput {
  startMs: number; endMs: number; durationMs: number; transition: string; panZoom: string;
}

export interface FilmTimeline {
  templateKey: string; aspectRatio: string; transitionStyle: string;
  items: FilmTimelineEntry[]; totalDurationMs: number; maxDurationMs: number;
}

const MAX_FILM_MS = 5 * 60 * 1000;
const CLIP_MS: Record<FilmItemInput['kind'], number> = { photo: 4000, video: 6000, title: 3200, text: 3500, date: 2600, voice: 6000 };

/** Compiles ordered media into a deterministic film timeline with durations clamped to a 5 minute ceiling. */
export function buildFilmTimeline(template: { key: string; transition: string; perItemMs?: number }, items: FilmItemInput[], aspectRatio = '16:9'): FilmTimeline {
  let cursor = 0;
  const out: FilmTimelineEntry[] = [];
  for (let i = 0; i < items.length; i++) {
    const item = items[i]!;
    const preferred = item.kind === 'photo' ? (template.perItemMs ?? CLIP_MS.photo) : item.kind === 'video' && item.durationMs ? Math.min(item.durationMs, 15_000) : CLIP_MS[item.kind];
    const remaining = MAX_FILM_MS - cursor;
    if (remaining < 1200) break;
    const durationMs = Math.max(1200, Math.min(preferred, remaining));
    const panZoom = item.kind === 'photo' ? (i % 4 === 0 ? 'zoom_in' : i % 4 === 1 ? 'pan_right' : i % 4 === 2 ? 'zoom_out' : 'pan_left') : 'none';
    out.push({ ...item, startMs: cursor, endMs: cursor + durationMs, durationMs, transition: template.transition, panZoom });
    cursor += durationMs;
  }
  return { templateKey: template.key, aspectRatio, transitionStyle: template.transition, items: out, totalDurationMs: cursor, maxDurationMs: MAX_FILM_MS };
}

/* ------------------------------------------------------------------------------------------------------------
 * Minimal valid PDF writer for text-based keepsakes (cards, postcards, timeline posters). Zero dependencies.
 * ---------------------------------------------------------------------------------------------------------- */

export interface PdfLine { text: string; size?: number; bold?: boolean; gap?: number }

const pdfEscape = (text: string) => text
  .normalize('NFKD')
  .replace(/[^\x20-\x7E]/g, '?')
  .replaceAll('\\', '\\\\')
  .replaceAll('(', '\\(')
  .replaceAll(')', '\\)');

/** Builds a small valid PDF 1.4 document from text lines. Deterministic and dependency-free. */
export function buildTextPdf(title: string, lines: PdfLine[]): Uint8Array {
  const enc = new TextEncoder();
  const pageW = 595;
  const pageH = 842;
  const margin = 56;
  let y = pageH - margin;
  const ops: string[] = [];
  ops.push('0.96 0.94 0.90 rg', `0 0 ${pageW} ${pageH} re f`, '0 0 0 rg');
  ops.push('BT', `/F2 22 Tf`, `${margin} ${y} Td`, `(${pdfEscape(title)}) Tj`, 'ET');
  y -= 42;
  for (const line of lines.slice(0, 40)) {
    const size = Math.min(20, Math.max(9, line.size ?? 12));
    y -= line.gap ?? size + 10;
    if (y < margin) break;
    ops.push('BT', `/F${line.bold ? 2 : 1} ${size} Tf`, `${margin} ${y} Td`, `(${pdfEscape(line.text)}) Tj`, 'ET');
  }
  const content = ops.join('\n');
  const contentBytes = enc.encode(content).length;
  const objects: string[] = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>',
    `<< /Length ${contentBytes} >>\nstream\n${content}\nendstream`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (let i = 0; i < objects.length; i++) {
    offsets.push(enc.encode(pdf).length);
    pdf += `${i + 1} 0 obj\n${objects[i]}\nendobj\n`;
  }
  const xrefOffset = enc.encode(pdf).length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return enc.encode(pdf);
}
