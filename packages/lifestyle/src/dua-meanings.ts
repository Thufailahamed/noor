/**
 * Meanings of the Sunnah duas in the languages of the bundled Quran translations, keyed by language then dua id.
 * Our own renderings of the English meanings in `adhkar.ts` and `duas.ts`, machine translated.
 * Status: pending review by native speakers and a qualified scholar before release.
 * Quranic duas are not here: the app shows them from the chosen translation edition.
 */
import meanings from './dua-meanings.json';

const MEANINGS: Record<string, Record<string, string>> = meanings;

/** The meaning in `language`, or the English one when there is none. */
export function duaMeaning(dua: { id: string; meaning?: string }, language: string): string | undefined {
  return MEANINGS[language]?.[dua.id] ?? dua.meaning;
}
