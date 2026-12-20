/** Recitation shapes shared by the API and the app. */
import { z } from 'zod';
import { AYAH_COUNTS } from './reference';

export const reciterSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().min(1),
  style: z.string().nullable(),
});
export type Reciter = z.infer<typeof reciterSchema>;

/** [start, end] in milliseconds for each ayah of one surah, in order. */
export const timingsSchema = z.array(z.tuple([z.number().int().nonnegative(), z.number().int().positive()]));
export type Timings = z.infer<typeof timingsSchema>;

/** Word positions may repeat when the reciter repeats part of an ayah. */
export const wordSegmentSchema = z.tuple([
  z.number().int().positive(), z.number().int().nonnegative(), z.number().int().positive(),
]);
export type WordSegment = z.infer<typeof wordSegmentSchema>;

export const surahAudioSchema = z.object({
  url: z.string().min(1),
  /** Null when the provider's timings do not cover every ayah. The audio still plays. */
  timings: timingsSchema.nullable(),
  wordTimings: z.record(z.string(), wordSegmentSchema.array()).optional(),
});
export type SurahAudio = z.infer<typeof surahAudioSchema>;

/** One step of Content Sync for a reciter. `surahs` is null when nothing changed. */
export const recitationSyncSchema = z.object({
  syncToken: z.string().min(1),
  surahs: z.record(z.string(), surahAudioSchema).nullable(),
});
export type RecitationSync = z.infer<typeof recitationSyncSchema>;

/** Timings are used only when there is exactly one valid range per ayah. */
export function completeTimings(
  surah: number,
  rows: { ayah: number; from: number; to: number }[],
): Timings | null {
  const sorted = [...rows].sort((a, b) => a.ayah - b.ayah);
  const valid =
    sorted.length === AYAH_COUNTS[surah - 1] &&
    sorted.every(
      (r, i) =>
        r.ayah === i + 1 &&
        Number.isInteger(r.from) &&
        Number.isInteger(r.to) &&
        r.from >= 0 &&
        r.to > r.from &&
        (i === 0 || r.from >= sorted[i - 1]!.from),
    );
  return valid ? sorted.map((r) => [r.from, r.to]) : null;
}

/** The ayah being recited at a given time. Before the first range (the opening basmalah) it is the first. */
export function ayahAt(timings: Timings, ms: number): number {
  let ayah = 1;
  for (let i = 0; i < timings.length && timings[i]![0] <= ms; i++) ayah = i + 1;
  return ayah;
}

export interface TimingRow {
  ayah: number;
  from: number;
  to: number;
  segments?: unknown;
}

/** Validate per ayah. Reject malformed or out-of-range segments without affecting the audio. */
export function verifiedWordTimings(rows: TimingRow[], timings: Timings): Record<string, WordSegment[]> | undefined {
  const verified: Record<string, WordSegment[]> = {};
  for (const row of rows) {
    const range = timings[row.ayah - 1];
    const parsed = wordSegmentSchema.array().min(1).max(1500).safeParse(row.segments);
    if (!range || !parsed.success) continue;
    const segments = parsed.data;
    if (segments.every(([, from, to], i) =>
      from >= range[0] && to > from && to <= range[1] && (i === 0 || from >= segments[i - 1]![1]))) {
      verified[row.ayah] = segments;
    }
  }
  return Object.keys(verified).length ? verified : undefined;
}

/** String slices preserve every character in the verified Arabic even when one word is highlighted. */
export function alignedWordIndex(text: string, words: readonly { text: string; position: number }[], segments: WordSegment[], ms: number) {
  const canonicalWords = text.match(/\S+/gu) ?? [];
  if (canonicalWords.length !== words.length ||
    words.some((word, i) => word.text !== canonicalWords[i] || word.position !== i + 1) ||
    segments.some(([position]) => position > words.length)) return null;
  for (let i = segments.length - 1; i >= 0; i--) {
    const [position, start, end] = segments[i]!;
    if (start <= ms && ms < end) return position - 1;
  }
  return null;
}
