/**
 * Study content beside an ayah or surah, shared by the API and the app: surah introductions, ayah by ayah
 * recitations, hadith that cite an ayah, and questions answered about it. All of it comes from the Quran
 * Foundation Content API and, like tafsir, is converted to plain blocks so the app never renders provider HTML.
 */
import { z } from 'zod';
import { tafsirBlockSchema } from './tafsir';

export const surahInfoSchema = z.object({
  surah: z.number().int().min(1).max(114),
  /** A sentence or two, plain text. */
  summary: z.string(),
  blocks: z.array(tafsirBlockSchema),
  /** Who wrote it, for example "Sayyid Abul Ala Maududi - Tafhim al-Qur'an". */
  source: z.string(),
  /** The provider's language name, lower case. Falls back to English when the language has none. */
  language: z.string(),
});
export type SurahInfo = z.infer<typeof surahInfoSchema>;

/** A recitation published one file per ayah, which suits memorisation: any ayah can be played on its own. */
export const ayahRecitationSchema = z.object({
  id: z.number().int().positive(),
  name: z.string().min(1),
  /** "Murattal", "Mujawwad" or "Muallim"; null when not given. */
  style: z.string().nullable(),
});
export type AyahRecitation = z.infer<typeof ayahRecitationSchema>;

export const surahAyahAudioSchema = z.object({
  recitation: z.number().int().positive(),
  surah: z.number().int().min(1).max(114),
  /** One HTTPS address per ayah, in order: urls[0] is ayah 1. */
  urls: z.array(z.url({ protocol: /^https$/ })).min(1),
});
export type SurahAyahAudio = z.infer<typeof surahAyahAudioSchema>;

export const hadithSchema = z.object({
  /** Stable id of the hadith in the provider's collection. */
  urn: z.number().int(),
  /** The collection's name, for example "Sahih al-Bukhari". */
  collection: z.string(),
  number: z.string(),
  chapter: z.string().nullable(),
  blocks: z.array(tafsirBlockSchema).min(1),
  /** Grades given by scholars, as published. Empty when none is given. */
  grades: z.array(z.object({ by: z.string(), grade: z.string() })),
  direction: z.enum(['ltr', 'rtl']),
});
export type Hadith = z.infer<typeof hadithSchema>;

export const hadithPageSchema = z.object({
  items: z.array(hadithSchema),
  page: z.number().int().positive(),
  hasMore: z.boolean(),
});
export type HadithPage = z.infer<typeof hadithPageSchema>;

export const ayahQuestionSchema = z.object({
  id: z.string().min(1),
  question: z.string().min(1),
  /** The provider's category, for example "CLARIFICATION". */
  type: z.string().nullable(),
  /** Ayah keys the question is about. */
  ranges: z.array(z.string()),
  references: z.array(z.string()),
  answers: z.array(z.object({ blocks: z.array(tafsirBlockSchema).min(1), by: z.string().nullable() })).min(1),
});
export type AyahQuestion = z.infer<typeof ayahQuestionSchema>;

export const questionPageSchema = z.object({
  items: z.array(ayahQuestionSchema),
  page: z.number().int().positive(),
  total: z.number().int().min(0),
  hasMore: z.boolean(),
});
export type QuestionPage = z.infer<typeof questionPageSchema>;

/** Questions come ten to a page, the provider's maximum. */
export const QUESTIONS_PER_PAGE = 10;
/** Hadith come five to a page, the provider's maximum. */
export const HADITH_PER_PAGE = 5;
