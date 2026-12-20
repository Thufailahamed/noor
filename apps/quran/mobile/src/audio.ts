/**
 * Recitation. Played from the network, or from a file the reader chose to download.
 *
 * Quran Foundation's terms allow user-requested recitation downloads in private storage. The ayah
 * timings kept with them come from Content Sync, which is also how a replaced recording is noticed.
 */
import { reciterSchema, recitationSyncSchema, surahAudioSchema, type Reciter, type SurahAudio, type Timings } from '@noor/quran-content';
import { useQuery } from '@tanstack/react-query';
import { Directory, File, Paths } from 'expo-file-system';
import { z } from 'zod';
import { transferFile, TransferCancelled, TransferStorageLimit } from './immersive/download-jobs';
import { useStore } from './store';
import { DownloadError, request } from './translations';

const SYNC_AFTER_MS = 24 * 60 * 60 * 1000;

const copySchema = z.object({
  syncToken: z.string(),
  syncedAt: z.number(),
  surahs: z.record(z.string(), surahAudioSchema),
});
type Copy = z.infer<typeof copySchema>;

export const recitationKey = (reciter: number, surah: number) => `${reciter}:${surah}`;

const folder = (reciter: number) => new Directory(Paths.document, 'recitation', String(reciter));
const copyFile = (reciter: number) => new File(folder(reciter), 'sync.json');
/** The player picks the decoder from the extension, so keep the source's. */
const audioFile = (reciter: number, surah: number, url: string) =>
  new File(folder(reciter), `${surah}.${/\.(m4a|aac|wav)(\?|$)/i.exec(url)?.[1]?.toLowerCase() ?? 'mp3'}`);

/** Plain HTTP is accepted only from this machine, for development. */
function safeUrl(url: string): string {
  if (!/^(https:\/\/|http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\/)/.test(url)) throw new DownloadError('corrupt');
  return url;
}

async function getData<T>(path: string, schema: z.ZodType<T>, timeoutMs = 15_000): Promise<T> {
  const raw = await request(path, timeoutMs);
  try {
    return schema.parse((JSON.parse(raw) as { data: unknown }).data);
  } catch {
    throw new DownloadError('corrupt');
  }
}

const checkedFile = new Map<string, number>();

export function useReciters(language: string) {
  return useQuery({
    queryKey: ['reciters', language],
    queryFn: () => getData(`/reciters?language=${language}`, reciterSchema.array().min(1)),
    networkMode: 'always',
    retry: false,
  });
}

async function readCopy(reciter: number): Promise<Copy | null> {
  try {
    return copySchema.parse(JSON.parse(await copyFile(reciter).text()));
  } catch {
    return null;
  }
}

/** Brings the reciter's synced copy up to date and drops downloads whose recording was replaced. */
async function refreshCopy(reciter: number): Promise<Copy> {
  const old = await readCopy(reciter);
  const path = `/audio/${reciter}/sync`;
  let result;
  try {
    result = await getData(old ? `${path}?token=${encodeURIComponent(old.syncToken)}` : path, recitationSyncSchema, 60_000);
  } catch (error) {
    if (!(error instanceof DownloadError) || error.status !== 410) throw error;
    // The checkpoint expired: start again with a full copy.
    result = await getData(path, recitationSyncSchema, 60_000);
  }
  const surahs = result.surahs ?? old?.surahs;
  if (!surahs) throw new DownloadError('corrupt');
  const copy: Copy = {
    syncToken: result.syncToken,
    syncedAt: Date.now(),
    surahs,
  };

  const { recitations, removeRecitations } = useStore.getState();
  const stale = Object.entries(recitations).filter(([key, saved]) => {
    const [id, surah] = key.split(':').map(Number) as [number, number];
    return id === reciter && surahs[surah]?.url !== saved.url;
  });
  for (const [key, saved] of stale) {
    const file = audioFile(reciter, Number(key.split(':')[1]), saved.url);
    if (file.exists) file.delete();
  }
  if (stale.length) removeRecitations(stale.map(([key]) => key));

  folder(reciter).create({ intermediates: true, idempotent: true });
  const pendingCopy = new File(folder(reciter), 'sync.json.part');
  try {
    await pendingCopy.write(JSON.stringify(copy));
    await pendingCopy.move(copyFile(reciter), { overwrite: true });
  } finally {
    if (pendingCopy.exists) pendingCopy.delete();
  }
  return copy;
}

const syncJobs = new Map<number, Promise<Copy>>();
function sync(reciter: number): Promise<Copy> {
  const ongoing = syncJobs.get(reciter);
  if (ongoing) return ongoing;
  const job = refreshCopy(reciter).finally(() => syncJobs.delete(reciter));
  syncJobs.set(reciter, job);
  return job;
}

/** Offline, the saved copy stays in use and is checked again next time. */
export async function syncRecitations(): Promise<void> {
  const reciters = new Set(Object.values(useStore.getState().recitations).map((r) => r.reciter.id));
  for (const reciter of reciters) {
    const copy = await readCopy(reciter);
    if (copy && Date.now() - copy.syncedAt < SYNC_AFTER_MS) continue;
    await sync(reciter).catch(() => undefined);
  }
}

export interface Playable {
  uri: string;
  timings: Timings | null;
  wordTimings?: SurahAudio['wordTimings'];
}

export async function loadSurahAudio(reciter: number, surah: number): Promise<Playable> {
  const saved = useStore.getState().recitations[recitationKey(reciter, surah)];
  if (saved) {
    const file = audioFile(reciter, surah, saved.url);
    const modified = file.exists ? file.modificationTime ?? 0 : 0;
    let valid = file.exists && (!saved.bytes || file.size === saved.bytes);
    if (valid && saved.sha256 && (!modified || checkedFile.get(file.uri) !== modified)) {
      valid = (await file.digest('SHA-256').catch(() => '')) === saved.sha256;
      if (valid && modified) checkedFile.set(file.uri, modified);
    }
    if (valid) {
      const synced: SurahAudio | undefined = (await readCopy(reciter))?.surahs[surah];
      return {
        uri: file.uri,
        timings: synced?.url === saved.url ? synced.timings : null,
        wordTimings: synced?.url === saved.url ? synced.wordTimings : undefined,
      };
    }
    if (file.exists) file.delete();
    useStore.getState().removeRecitations([recitationKey(reciter, surah)]);
  }
  const audio = await getData(`/audio/${reciter}/${surah}`, surahAudioSchema);
  return { uri: safeUrl(audio.url), timings: audio.timings, wordTimings: audio.wordTimings };
}

const inFlight = new Map<string, Promise<void>>();

export function downloadRecitation(reciter: Reciter, surah: number): Promise<void> {
  const key = recitationKey(reciter.id, surah);
  let job = inFlight.get(key);
  if (!job) {
    job = save(reciter, surah).finally(() => inFlight.delete(key));
    inFlight.set(key, job);
  }
  return job;
}

async function save(reciter: Reciter, surah: number): Promise<void> {
  let copy = await readCopy(reciter.id);
  if (!copy || Date.now() - copy.syncedAt >= SYNC_AFTER_MS) copy = await sync(reciter.id);
  const info = copy.surahs[surah];
  if (!info) throw new DownloadError('unavailable');
  const url = safeUrl(info.url);
  const part = new File(folder(reciter.id), `${surah}.part`);
  try {
    if (part.exists) part.delete();
    const file = await transferFile(`audio:${recitationKey(reciter.id, surah)}`, `${reciter.name} · Surah ${surah}`, url, part);
    const bytes = file.size;
    const sha256 = await file.digest('SHA-256');
    await file.move(audioFile(reciter.id, surah, url), { overwrite: true });
    useStore.getState().addRecitation(recitationKey(reciter.id, surah), { url: info.url, reciter, bytes, sha256 });
  } catch (error) {
    if (error instanceof TransferCancelled) throw error;
    if (error instanceof TransferStorageLimit) throw new DownloadError('storage');
    throw error instanceof DownloadError ? error : new DownloadError('offline');
  } finally {
    if (part.exists) part.delete();
  }
}

/** Removes the files; the synced copy goes with the reciter's last download. */
export function deleteRecitations(keys: string[]): void {
  const { recitations, removeRecitations } = useStore.getState();
  const reciters = new Set<number>();
  for (const key of keys) {
    const [reciter, surah] = key.split(':').map(Number) as [number, number];
    reciters.add(reciter);
    const saved = recitations[key];
    if (saved) {
      const file = audioFile(reciter, surah, saved.url);
      checkedFile.delete(file.uri);
      if (file.exists) file.delete();
    }
  }
  removeRecitations(keys);
  const left = Object.values(useStore.getState().recitations);
  for (const reciter of reciters) {
    if (!left.some((r) => r.reciter.id === reciter) && folder(reciter).exists) folder(reciter).delete();
  }
}
