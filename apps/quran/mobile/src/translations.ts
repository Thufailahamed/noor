/**
 * Translations: downloaded once from our API, checked, then read from the device with no connection.
 * A file that fails its checksum is never shown.
 */
import { TRANSLATIONS, parseTranslationPack, translationEntry, type TranslationEntry } from '@noor/quran-content';
import { useQuery } from '@tanstack/react-query';
import { CryptoDigestAlgorithm, digestStringAsync } from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import { useStore } from './store';

import { API_URL } from './config';

export { API_URL };

export type DownloadFailure = 'not_configured' | 'offline' | 'unavailable' | 'corrupt' | 'storage';

export class DownloadError extends Error {
  constructor(
    readonly reason: DownloadFailure,
    readonly status?: number,
    /** The API's error code, for example "content_forbidden". */
    readonly code?: string,
  ) {
    super(reason);
  }
}

const folder = () => new Directory(Paths.document, 'translations');
const fileFor = (key: string) => new File(folder(), `${key}.json`);
const sha256 = (text: string) => digestStringAsync(CryptoDigestAlgorithm.SHA256, text);

/** A call to our API's Quran routes. */
export async function request(path: string, timeoutMs: number): Promise<string> {
  if (!API_URL) throw new DownloadError('not_configured');
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeoutMs);
  try {
    const response = await fetch(`${API_URL}/api/v1/quran${path}`, {
      signal: abort.signal,
    });
    if (!response.ok) {
      const code = await response
        .json()
        .then((body: { error?: { code?: unknown } }) => (typeof body.error?.code === 'string' ? body.error.code : undefined))
        .catch(() => undefined);
      throw new DownloadError('unavailable', response.status, code);
    }
    return await response.text();
  } catch (error) {
    throw error instanceof DownloadError ? error : new DownloadError('offline');
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The server's list, so a newer edition is offered without an app update.
 * Offline, the list built into the app is shown instead.
 */
export function useCatalog() {
  const query = useQuery({
    queryKey: ['translation-catalog'],
    queryFn: async () =>
      translationEntry
        .array()
        .min(1)
        .parse(
          (
            JSON.parse(await request('/translations', 10_000)) as {
              data: unknown;
            }
          ).data,
        ),
    networkMode: 'always',
    retry: false,
    staleTime: 5 * 60 * 1000,
  });
  // Updates are offered only against the server's list: the built-in one may be older than a saved file.
  return {
    entries: query.data ?? TRANSLATIONS,
    fromServer: query.data !== undefined && !query.isError,
    offline: query.isError,
    refetch: query.refetch,
  };
}

const inFlight = new Map<string, Promise<void>>();

/** A second request for an edition that is already downloading joins the first. */
export function downloadTranslation(entry: TranslationEntry): Promise<void> {
  let job = inFlight.get(entry.key);
  if (!job) {
    job = save(entry).finally(() => inFlight.delete(entry.key));
    inFlight.set(entry.key, job);
  }
  return job;
}

async function save(entry: TranslationEntry): Promise<void> {
  const raw = await request(`/translations/${entry.key}`, 120_000);
  if ((await sha256(raw)) !== entry.sha256) throw new DownloadError('corrupt');
  try {
    parseTranslationPack(raw, entry);
  } catch {
    throw new DownloadError('corrupt');
  }
  try {
    folder().create({ intermediates: true, idempotent: true });
    // Write beside the target and move, so an interrupted write cannot leave half a file in use.
    const part = new File(folder(), `${entry.key}.part`);
    await part.write(raw);
    await part.move(fileFor(entry.key), { overwrite: true });
  } catch {
    throw new DownloadError('storage');
  }
}

export function deleteTranslation(key: string): void {
  const file = fileFor(key);
  if (file.exists) file.delete();
}

/** The translation chosen by the reader, or null when none is chosen. */
export function useTranslation(language = '') {
  const entry =
    useStore((s) => {
      const chosen = s.translationKey ? s.downloaded[s.translationKey] : undefined;
      // Another language was asked for: use a downloaded edition in it, if there is one.
      if (!language || chosen?.language === language) return chosen;
      return Object.values(s.downloaded).find((e) => e.language === language);
    }) ?? null;
  const query = useQuery({
    queryKey: ['translation', entry?.key, entry?.sha256],
    queryFn: async () => {
      const raw = await fileFor(entry!.key).text();
      if ((await sha256(raw)) !== entry!.sha256) throw new Error('Translation failed its integrity check');
      return parseTranslationPack(raw, entry!);
    },
    enabled: entry !== null,
    staleTime: Infinity,
    networkMode: 'always',
    retry: false,
  });
  return {
    entry,
    verses: entry ? query.data : undefined,
    failed: entry !== null && query.isError,
  };
}
