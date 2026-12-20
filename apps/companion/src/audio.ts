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
async function sync(reciter: number): Promise<Copy> {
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
  await copyFile(reciter).write(JSON.stringify(copy));
  return copy;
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
}

export async function loadSurahAudio(reciter: number, surah: number): Promise<Playable> {
  const saved = useStore.getState().recitations[recitationKey(reciter, surah)];
  if (saved) {
    const file = audioFile(reciter, surah, saved.url);
    if (file.exists) {
      const synced: SurahAudio | undefined = (await readCopy(reciter))?.surahs[surah];
      return {
        uri: file.uri,
        timings: synced?.url === saved.url ? synced.timings : null,
      };
    }
    useStore.getState().removeRecitations([recitationKey(reciter, surah)]);
  }
  const audio = await getData(`/audio/${reciter}/${surah}`, surahAudioSchema);
  return { uri: safeUrl(audio.url), timings: audio.timings };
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
    await File.downloadFileAsync(url, part);
  } catch {
    throw new DownloadError('offline');
  }
  try {
    if (!part.size) throw new Error('Empty file');
    await part.move(audioFile(reciter.id, surah, url), { overwrite: true });
  } catch {
    throw new DownloadError('storage');
  }
  useStore.getState().addRecitation(recitationKey(reciter.id, surah), {
    url: info.url,
    reciter,
  });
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
      if (file.exists) file.delete();
    }
  }
  removeRecitations(keys);
  const left = Object.values(useStore.getState().recitations);
  for (const reciter of reciters) {
    if (!left.some((r) => r.reciter.id === reciter) && folder(reciter).exists) folder(reciter).delete();
  }
}
