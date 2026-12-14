/** Word-by-word meaning and alternative scripts, read from the content provider through our API. */
import { z } from 'zod';

export const SCRIPTS = ['uthmani', 'indopak'] as const;
export type Script = (typeof SCRIPTS)[number];

export const wordSchema = z.object({
  /** Position of the word in the ayah, from 1. */
  position: z.number().int().positive(),
  /** Provider text, passed through unchanged. */
  text: z.string().min(1),
  translation: z.string().nullable(),
  transliteration: z.string().nullable(),
});
export type Word = z.infer<typeof wordSchema>;

export const ayahWordsSchema = z.object({
  ayah: z.number().int().positive(),
  words: z.array(wordSchema),
});
export type AyahWords = z.infer<typeof ayahWordsSchema>;

export const surahWordsSchema = z.object({
  surah: z.number().int().min(1).max(114),
  language: z.string(),
  ayahs: z.array(ayahWordsSchema),
});
export type SurahWords = z.infer<typeof surahWordsSchema>;

export const surahScriptSchema = z.object({
  surah: z.number().int().min(1).max(114),
  script: z.enum(SCRIPTS),
  /** Indexed [ayah - 1]. */
  verses: z.array(z.string().min(1)),
});
export type SurahScript = z.infer<typeof surahScriptSchema>;

/** Languages the provider offers word-by-word meanings in. Others fall back to English. */
export const WORD_LANGUAGES = ['en', 'ur', 'id', 'bn', 'tr', 'ta', 'hi', 'fa', 'ml', 'inh'] as const;
export const wordLanguage = (language: string) =>
  (WORD_LANGUAGES as readonly string[]).includes(language) ? language : 'en';
