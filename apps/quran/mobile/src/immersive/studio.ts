import { AYAH_COUNTS, isValidAyah, type Timings } from '@noor/quran-content';

export const studioAspectRatios = ['9:16', '1:1', '16:9'] as const;
export const studioQualities = [720, 1080] as const;

export interface StudioSpec {
  surah: number;
  from: number;
  to: number;
  reciter: number;
  themeId: string;
  translation?: string;
  translationSha256?: string;
  aspectRatio: typeof studioAspectRatios[number];
  quality: typeof studioQualities[number];
}

export interface StudioRights {
  /** Rights must cover the exact recording, edition and artwork being composed. */
  recordingId: string;
  translationKey?: string;
  translationSha256?: string;
  themeId: string;
  verified: boolean;
  permitsSocialVideo: boolean;
  attribution: string[];
}

export interface StudioFrame {
  /** Local PNG rendered from the checksummed Arabic and (when licensed) translation. */
  fileUri: string;
  startMs: number;
  endMs: number;
}

export interface StudioMedia {
  reciter: number;
  surah: number;
  localAudioUri: string;
  recordingId: string;
  timings: Timings;
  durationMs: number;
}

export interface StudioComposition {
  spec: StudioSpec;
  audio: StudioMedia;
  frames: StudioFrame[];
  fromMs: number;
  toMs: number;
  attribution: string[];
}

/** Native implementations send progress for this job and resolve only after an MP4 is finalized. */
export interface StudioRenderer {
  render(jobId: string, plan: StudioComposition, progress: (fraction: number) => void): Promise<{ uri: string }>;
  cancel(jobId: string): void;
}

export function prepareStudioComposition(
  spec: StudioSpec, media: StudioMedia, rights: StudioRights, frames: StudioFrame[],
): StudioComposition {
  if (!rights.verified || !rights.permitsSocialVideo || rights.recordingId !== media.recordingId ||
    rights.themeId !== spec.themeId || rights.translationKey !== spec.translation ||
    rights.translationSha256 !== spec.translationSha256 || !rights.attribution.length) {
    throw new Error('Export rights are required for this composition');
  }
  const layout = studioFrameBounds(spec, media);
  if (frames.length !== layout.length || !frames.every((frame, index) =>
    frame.fileUri.startsWith('file:') && frame.startMs === layout[index]!.startMs && frame.endMs === layout[index]!.endMs)) {
    throw new Error('Every composition frame must align with a complete ayah');
  }
  const fromMs = layout[0]!.startMs;
  const toMs = layout[layout.length - 1]!.endMs;
  return { spec, audio: media, frames, fromMs, toMs, attribution: rights.attribution };
}

export function studioFrameBounds(spec: StudioSpec, media: StudioMedia) {
  if (!Number.isInteger(spec.surah) || !Number.isInteger(spec.from) || !Number.isInteger(spec.to) ||
    !isValidAyah(spec.surah, spec.from) || !isValidAyah(spec.surah, spec.to) || spec.from > spec.to ||
    spec.surah !== media.surah || spec.reciter !== media.reciter ||
    !media.localAudioUri.startsWith('file:') || !studioAspectRatios.includes(spec.aspectRatio) ||
    !studioQualities.includes(spec.quality) || media.timings.length !== AYAH_COUNTS[spec.surah - 1] ||
    spec.to - spec.from >= 30) {
    throw new Error('Select a complete ayah range of up to 30 ayahs and a timed recording.');
  }
  const fromMs = spec.from === 1 ? 0 : media.timings[spec.from - 1]![0];
  const last = media.timings[spec.to - 1]!;
  const following = media.timings[spec.to];
  if (last[1] > media.durationMs || (following && last[1] > following[0])) {
    throw new Error('The end of this ayah range could not be verified.');
  }
  const toMs = following ? following[0] : media.durationMs;
  if (!Number.isSafeInteger(fromMs) || !Number.isSafeInteger(toMs) || fromMs < 0 ||
    toMs <= fromMs || toMs > media.durationMs || toMs - fromMs > 180_000) {
    throw new Error('Select a complete passage of three minutes or less.');
  }
  return Array.from({ length: spec.to - spec.from + 1 }, (_, index) => {
    const verseIndex = spec.from - 1 + index;
    const startMs = index === 0 ? fromMs : media.timings[verseIndex]![0];
    const endMs = verseIndex + 1 < spec.to ? media.timings[verseIndex + 1]![0] : toMs;
    const verseEnd = media.timings[verseIndex]![1];
    if (!Number.isSafeInteger(startMs) || !Number.isSafeInteger(endMs) ||
      startMs >= verseEnd || verseEnd > endMs || startMs >= endMs) {
      throw new Error('The selected recording has incompatible ayah boundaries.');
    }
    return { ayah: verseIndex + 1, startMs, endMs };
  });
}

export function studioDimensions(ratio: StudioSpec['aspectRatio'], quality: StudioSpec['quality']) {
  const long = Math.round(quality * 16 / 18) * 2;
  if (ratio === '9:16') return { width: quality, height: long };
  if (ratio === '16:9') return { width: long, height: quality };
  return { width: quality, height: quality };
}
