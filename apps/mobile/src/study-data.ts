/**
 * Study content from the Quran Foundation, through our API: surah introductions, hadith and answered
 * questions about an ayah, and ayah by ayah recitations. Held in memory only, like tafsir: the provider's
 * terms forbid keeping it on the device outside Content Sync.
 */
import {
  ayahRecitationSchema,
  hadithPageSchema,
  questionPageSchema,
  surahAyahAudioSchema,
  surahInfoSchema,
} from '@noor/quran-content';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import type { Language } from './i18n';
import { DownloadError, request } from './translations';

async function getData<T>(path: string, schema: z.ZodType<T>): Promise<T> {
  const raw = await request(path, 20_000);
  try {
    return schema.parse((JSON.parse(raw) as { data: unknown }).data);
  } catch {
    throw new DownloadError('corrupt');
  }
}

const options = { networkMode: 'always', retry: false, staleTime: 60 * 60_000 } as const;

export function useSurahInfo(surah: number, language: Language, enabled = true) {
  return useQuery({
    queryKey: ['surah-info', surah, language],
    queryFn: () => getData(`/surahs/${surah}/info?language=${language}`, surahInfoSchema),
    enabled,
    ...options,
  });
}

export function useAyahRecitations(language: Language) {
  return useQuery({
    queryKey: ['ayah-recitations', language],
    queryFn: () => getData(`/recitations?language=${language}`, ayahRecitationSchema.array()),
    ...options,
  });
}

/** One file per ayah for a surah; the files are streamed, never saved. */
export function fetchAyahAudio(recitation: number, surah: number) {
  return getData(`/recitations/${recitation}/${surah}`, surahAyahAudioSchema);
}

export function useHadiths(surah: number, ayah: number, language: Language, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: ['hadiths', surah, ayah, language],
    queryFn: ({ pageParam }) => getData(`/ayah/${surah}/${ayah}/hadiths?language=${language}&page=${pageParam}`, hadithPageSchema),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    enabled,
    ...options,
  });
}

export function useQuestions(surah: number, ayah: number, language: Language, enabled: boolean) {
  return useInfiniteQuery({
    queryKey: ['questions', surah, ayah, language],
    queryFn: ({ pageParam }) => getData(`/ayah/${surah}/${ayah}/questions?language=${language}&page=${pageParam}`, questionPageSchema),
    initialPageParam: 1,
    getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    enabled,
    ...options,
  });
}

/** The i18n key that explains why study content could not be shown. */
export function studyFailure(error: unknown) {
  if (!(error instanceof DownloadError)) return 'studyFailed' as const;
  if (error.reason === 'not_configured' || error.code === 'content_not_configured' || error.code === 'content_forbidden') {
    return 'studyNotOnServer' as const;
  }
  if (error.status === 404) return 'studyNone' as const;
  if (error.reason === 'offline') return 'studyOffline' as const;
  return 'studyFailed' as const;
}
