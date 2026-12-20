import { studioRights, type Timings } from '@noor/quran-content';
import { requireOptionalNativeModule } from 'expo';
import { Directory, File, Paths } from 'expo-file-system';
import type { z } from 'zod';
import { authed } from '../account';
import { loadSurahAudio } from '../audio';
import { API_URL } from '../config';
import { assetPath } from './media';
import { studioDimensions, type StudioRenderer, type StudioSpec } from './studio';

interface NativeRenderer {
  render(job: string, payload: string): Promise<string>;
  progress(job: string): Promise<number>;
  cancel(job: string): Promise<void>;
  durationMs(uri: string): Promise<number>;
}

const native = requireOptionalNativeModule<NativeRenderer>('NoorStudio');
export const studioAvailable = native !== null;

export type ApprovedStudioSource = z.infer<typeof studioRights>;

export async function getStudioRights(spec: StudioSpec, premiumTheme: boolean, signal: AbortSignal) {
  if (!API_URL) throw new Error('The NOOR content server is unavailable.');
  const params = new URLSearchParams({
    reciter: String(spec.reciter), surah: String(spec.surah), quality: String(spec.quality), theme: spec.themeId,
  });
  if (spec.translation && spec.translationSha256) {
    params.set('translation', spec.translation);
    params.set('translationSha256', spec.translationSha256);
  }
  const path = `/immersive/studio/rights?${params}`;
  const response = spec.quality === 1080 || premiumTheme
    ? await authed('GET', path)
    : await fetch(`${API_URL}/api/v1${path}`, { signal });
  if (!response.ok) {
    const body = await response.json().catch(() => null) as { error?: { message?: string } } | null;
    throw new Error(body?.error?.message ?? 'The export rights could not be verified.');
  }
  const approval = studioRights.parse((await response.json() as { data: unknown }).data);
  if (approval.reciter !== spec.reciter || approval.surah !== spec.surah || approval.themeId !== spec.themeId ||
    approval.translationKey !== spec.translation || approval.translationSha256 !== spec.translationSha256) {
    throw new Error('The export rights do not match the selected media.');
  }
  return approval;
}

export function workspace(job: string) {
  const folder = new Directory(Paths.cache, 'noor-studio', job);
  folder.create({ idempotent: true, intermediates: true });
  return folder;
}

async function verifiedFile(uri: string, output: File, sha256: string, bytes: number, signal: AbortSignal) {
  signal.throwIfAborted();
  if (uri.startsWith('file:')) {
    const original = new File(uri);
    if (!original.exists || original.size !== bytes) throw new Error('The saved file differs from the approved media.');
    await original.copy(output);
  } else {
    const task = File.createDownloadTask(uri, output, {
      onProgress: ({ bytesWritten, totalBytes }) => { if (bytesWritten > bytes || (totalBytes !== undefined && totalBytes > bytes)) task.cancel(); },
    });
    const abort = () => task.cancel();
    signal.addEventListener('abort', abort, { once: true });
    try {
      await task.downloadAsync();
    } finally {
      task.release();
      signal.removeEventListener('abort', abort);
    }
  }
  signal.throwIfAborted();
  if (output.size !== bytes) throw new Error('The file size differs from the approved media.');
  if (await output.digest('SHA-256') !== sha256) {
    throw new Error('The file differs from the approved media.');
  }
  return output.uri;
}

export async function prepareStudioMedia(
  spec: StudioSpec, rights: ApprovedStudioSource, folder: Directory, signal: AbortSignal,
): Promise<{ localAudioUri: string; reciter: number; surah: number; recordingId: string; timings: Timings; durationMs: number; posterUri?: string }> {
  if (!native) throw new Error('This build cannot export videos.');
  const source = await loadSurahAudio(spec.reciter, spec.surah);
  if (!source.timings) throw new Error('This recording has no verified verse timings. Try another reciter.');
  const extension = /\.(aac|m4a|wav)(\?|$)/i.exec(source.uri)?.[1]?.toLowerCase() ?? 'mp3';
  const audio = await verifiedFile(source.uri, new File(folder, `recitation.${extension}`), rights.recordingId, rights.bytes, signal);
  const poster = rights.poster;
  const posterUri = poster ? await verifiedFile(`${API_URL}/api/v1${assetPath(poster.id)}`, new File(folder, 'background.image'),
    poster.sha256, poster.bytes, signal) : undefined;
  const durationMs = await native.durationMs(audio);
  return { localAudioUri: audio, reciter: spec.reciter, surah: spec.surah, recordingId: rights.recordingId, timings: source.timings, durationMs, posterUri };
}

export const renderer: StudioRenderer = {
  async render(job, plan, report) {
    if (!native) throw new Error('This build cannot export videos.');
    const directory = workspace(job);
    const output = new File(directory, 'NOOR.mp4');
    let sampled = 0;
    const timer = setInterval(() => {
      void native.progress(job).then((fraction) => {
        sampled = Math.max(sampled, fraction);
        report(sampled);
      }).catch(() => undefined);
    }, 250);
    try {
      const uri = await native.render(job, JSON.stringify({
        ...studioDimensions(plan.spec.aspectRatio, plan.spec.quality),
        audioUri: plan.audio.localAudioUri, outputUri: output.uri,
        frames: plan.frames, fromMs: plan.fromMs, toMs: plan.toMs,
      }));
      if (new File(uri).size <= 0) throw new Error('The export file is empty.');
      report(1);
      return { uri };
    } finally {
      clearInterval(timer);
    }
  },
  cancel(job) { if (native) void native.cancel(job).catch(() => undefined); },
};
