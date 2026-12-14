import type { Reciter, RecitationSync, SurahAudio } from './audio';
import type { AyahRecitation, HadithPage, QuestionPage, SurahAyahAudio, SurahInfo } from './study';
import type { Tafsir, TafsirSource } from './tafsir';
import type { Script, SurahScript, SurahWords } from './words';

export interface Surah {
  number: number;
  nameArabic: string;
  nameSimple: string;
  nameTranslated: string;
  revelationPlace: string;
  ayahCount: number;
  pages: [number, number];
}

export interface Ayah {
  key: string;
  surah: number;
  ayah: number;
  /** Provider text, passed through byte for byte. Never normalise or edit. */
  textUthmani: string;
  juz: number;
  page: number;
  translations: { sourceId: number; sourceName: string; text: string }[];
}

export interface Page<T> {
  items: T[];
  nextPage: number | null;
}

export interface Provenance {
  provider: string;
  attribution: string;
  retrievedAt: number;
}

export interface AyahQuery {
  page?: number;
  perPage?: number;
  translationIds?: number[];
}

export interface QuranContentProvider {
  readonly id: string;
  readonly attribution: string;
  getSurahs(language?: string): Promise<Surah[]>;
  getSurah(surah: number, language?: string): Promise<Surah>;
  getAyahs(surah: number, query?: AyahQuery): Promise<Page<Ayah>>;
  getMushafPage(pageNumber: number, query?: AyahQuery): Promise<Page<Ayah>>;
  getWords(surah: number, language?: string): Promise<SurahWords>;
  getScript(surah: number, script: Script): Promise<SurahScript>;
  getTafsirs(language?: string): Promise<TafsirSource[]>;
  getTafsir(source: number, surah: number, ayah: number): Promise<Tafsir>;
  getReciters(language?: string): Promise<Reciter[]>;
  getSurahAudio(reciter: number, surah: number): Promise<SurahAudio>;
  /** Without a token, returns the full copy. With one, returns it again only if something changed. */
  syncRecitation(reciter: number, syncToken?: string): Promise<RecitationSync>;
  getSurahInfo(surah: number, language?: string): Promise<SurahInfo>;
  getAyahRecitations(language?: string): Promise<AyahRecitation[]>;
  getAyahAudio(recitation: number, surah: number): Promise<SurahAyahAudio>;
  getHadiths(surah: number, ayah: number, language?: string, page?: number): Promise<HadithPage>;
  getQuestions(surah: number, ayah: number, language?: string, page?: number): Promise<QuestionPage>;
}

/** forbidden: the server's credentials do not include the scope this content needs. */
export type ContentErrorCode = 'not_found' | 'rate_limited' | 'unavailable' | 'invalid_response' | 'sync_expired' | 'forbidden';

export class ContentError extends Error {
  constructor(
    readonly code: ContentErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'ContentError';
  }
}
