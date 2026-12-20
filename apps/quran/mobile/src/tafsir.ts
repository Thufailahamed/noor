/**
 * Tafsir. Read from the network and held in memory only: the provider's terms forbid keeping it
 * on the device outside Content Sync.
 */
import { tafsirSchema, tafsirSourceSchema, type TafsirSource } from '@noor/quran-content';
import { useQuery } from '@tanstack/react-query';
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

export function useTafsirSources(language: Language) {
  return useQuery({
    queryKey: ['tafsirs', language],
    queryFn: () => getData(`/tafsirs?language=${language}`, tafsirSourceSchema.array().min(1)),
    networkMode: 'always',
    retry: false,
  });
}

export function useTafsir(source: number | undefined, surah: number, ayah: number) {
  return useQuery({
    queryKey: ['tafsir', source, surah, ayah],
    queryFn: () => getData(`/tafsirs/${source}/${surah}/${ayah}`, tafsirSchema),
    enabled: source !== undefined,
    networkMode: 'always',
    retry: false,
  });
}

/** The reader's choice, else the first work in the interface language, else the first work. */
export function pickTafsir(list: TafsirSource[] | undefined, chosen: TafsirSource | null, language: Language) {
  if (chosen) return chosen;
  const preferred = language === 'ar' ? 'arabic' : 'english';
  return list?.find((s) => s.language === preferred) ?? list?.[0] ?? null;
}
