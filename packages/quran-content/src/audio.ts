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

export const surahAudioSchema = z.object({
  url: z.string().min(1),
  /** Null when the provider's timings do not cover every ayah. The audio still plays. */
  timings: timingsSchema.nullable(),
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
