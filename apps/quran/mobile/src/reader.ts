/**
 * Shared pieces of the two reading modes: theme, script, word meanings, navigation and sharing.
 * Word meanings and the Indo-Pak script come from the network and are held in memory only, like tafsir:
 * the provider's terms forbid keeping them on the device outside Content Sync.
 */
import { paper, readingPalette } from './reading-theme';
import { dark, light, night, sepia, type Palette } from '@noor/design-system';
import { pageOf, surahScriptSchema, surahWordsSchema, wordLanguage, type Start } from '@noor/quran-content';
import { useQueries, useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { Share, useWindowDimensions } from 'react-native';
import type { z } from 'zod';
import { useStore, type ReaderMode, type ReaderTheme, type Ref } from './store';
import { DownloadError, request } from './translations';
import { track } from './analytics/service';
import { ayahShareUrl } from './links';

export const READER_THEMES: Record<Exclude<ReaderTheme, 'auto'>, Palette> = { light, sepia, dark, night };

export function useReaderPalette(mode: ReaderMode): { palette: Palette; dark: boolean } {
  const theme = useStore((s) => s.reader.theme);
  // Study mode uses a light paper background. Mushaf keeps the app theme.
  if (theme === 'auto') return mode === 'study' ? { palette: paper, dark: false } : { palette: readingPalette, dark: true };
  return { palette: READER_THEMES[theme], dark: theme === 'dark' || theme === 'night' };
}

/** Phones in portrait get one column; wide screens get room, and the mushaf shows two pages side by side. */
export function useLayout() {
  const { width, height } = useWindowDimensions();
  const landscape = width > height;
  const tablet = Math.min(width, height) >= 600;
  return {
    width,
    height,
    landscape,
    tablet,
    /** Readable line length for study mode. */
    contentWidth: Math.min(width, tablet ? 820 : 720),
    spread: width >= 900 && landscape,
  };
}

async function getData<T>(path: string, schema: z.ZodType<T>): Promise<T> {
  const raw = await request(path, 30_000);
  try {
    return schema.parse((JSON.parse(raw) as { data: unknown }).data);
  } catch {
    throw new DownloadError('corrupt');
  }
}

/** Word-by-word meanings for a surah, in the interface language when the provider has it. */
export function useWords(surah: number, enabled: boolean) {
  const language = useStore((s) => wordLanguage(s.language));
  return useQuery({
    queryKey: ['words', surah, language],
    queryFn: () => getData(`/surahs/${surah}/words?language=${language}`, surahWordsSchema),
    enabled,
    networkMode: 'always',
    retry: false,
    staleTime: 6 * 60 * 60 * 1000,
  });
}

/**
 * Verses for the chosen script, per surah. Uthmani is the bundled, verified text and needs nothing.
 * Indo-Pak is fetched; while it loads or when it fails the caller falls back to Uthmani.
 */
export function useScript(surahs: number[]) {
  const script = useStore((s) => s.reader.script);
  const results = useQueries({
    queries: surahs.map((surah) => ({
      queryKey: ['script', 'indopak', surah],
      queryFn: () => getData(`/surahs/${surah}/script?script=indopak`, surahScriptSchema),
      enabled: script === 'indopak',
      networkMode: 'always' as const,
      retry: false,
      staleTime: 6 * 60 * 60 * 1000,
    })),
  });
  const verses: Record<number, string[]> = {};
  results.forEach((r, i) => {
    if (r.data) verses[surahs[i]!] = r.data.verses;
  });
  return {
    script,
    /** Indo-Pak verses by surah, when loaded. */
    verses: script === 'indopak' ? verses : {},
    loading: script === 'indopak' && results.some((r) => r.isPending),
    failed: script === 'indopak' && results.some((r) => r.isError),
  };
}


/** Open an ayah in the reader the person prefers, or in the mode given. */
export function openReader(ref: Ref, pages: readonly Start[] | undefined, mode?: ReaderMode, replace = false) {
  const chosen = mode ?? useStore.getState().reader.mode;
  const go = replace ? router.replace : router.push;
  if (chosen === 'mushaf' && pages) {
    go({ pathname: '/mushaf/[page]', params: { page: String(pageOf(pages, ref.surah, ref.ayah)), ayah: `${ref.surah}:${ref.ayah}` } });
  } else {
    go({ pathname: '/surah/[number]', params: { number: String(ref.surah), ayah: String(ref.ayah) } });
  }
}

export function openPage(page: number, replace = false) {
  (replace ? router.replace : router.push)({ pathname: '/mushaf/[page]', params: { page: String(page) } });
}

export interface ShareInput {
  surah: number;
  ayah: number;
  surahName: string;
  arabic: string;
  /** The translation as shown, unchanged. */
  meaning?: string;
  /** The reader's own reflection on the ayah. */
  reflection?: string;
}

// Handed to the share screen in memory: the text can be long, and it never belongs in a URL.
let pending: ShareInput | null = null;

/** The share screen's input, once. */
export function takePendingShare(): ShareInput | null {
  const next = pending;
  pending = null;
  return next;
}

/** Opens the share card for an ayah, with its translation when one is shown. */
export function shareAyah(input: ShareInput) {
  track('ayah_shared');
  pending = { ...input, reflection: undefined };
  router.push('/share');
}

/** Opens the share card for a reflection, with the ayah it is about. */
export function shareReflection(input: ShareInput & { reflection: string }) {
  pending = input;
  router.push('/share');
}

/** Formats the plain-text share message including the clickable NOOR app/store link. */
export function formatShareText(input: ShareInput, readInNoorLabel = 'Read in NOOR'): string {
  const lines = [input.arabic];
  if (input.meaning) lines.push('', input.meaning);
  if (input.reflection) lines.push('', `“${input.reflection.trim()}”`);
  lines.push('', `— ${input.surahName} ${input.surah}:${input.ayah}`);
  lines.push(`${readInNoorLabel}: ${ayahShareUrl(input.surah, input.ayah)}`);
  return lines.join('\n');
}

/** The plain text share, for apps that take no images. The ayah, translation, and smart app link. */
export function shareAsText(input: ShareInput, readInNoorLabel = 'Read in NOOR') {
  const url = ayahShareUrl(input.surah, input.ayah);
  void Share.share({ message: formatShareText(input, readInNoorLabel), url });
}

/** Shares the clickable NOOR smart link for an ayah (opens in app if installed, else store). */
export function shareAyahLink(
  input: Pick<ShareInput, 'surah' | 'ayah' | 'surahName'>,
  readInNoorLabel = 'Read in NOOR',
) {
  const url = ayahShareUrl(input.surah, input.ayah);
  void Share.share({
    message: `${input.surahName} ${input.surah}:${input.ayah} — ${readInNoorLabel}: ${url}`,
    url,
  });
}

/** Translation text from QuranEnc has no Indic, Arabic or Chinese glyphs in the interface fonts. */
export const LATIN_LANGUAGES = ['en', 'fr', 'es', 'pt', 'de', 'tr', 'id', 'sw', 'ha'];
