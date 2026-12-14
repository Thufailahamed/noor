/**
 * Search that runs on the device. Folding is used only to compare strings: what is shown to the reader is
 * always the stored text. Arabic is matched against Tanzil's Simple Clean spelling, which is how people type.
 */
import type { Surah } from './provider';
import { isValidAyah } from './reference';

/** Marks that readers usually leave out: Latin accents, Arabic vowel signs, Quranic signs and tatweel. */
// Removing combining marks one by one is the point here.
// eslint-disable-next-line no-misleading-character-class
const MARKS = /[̀-ͯؐ-ؚـً-ٰٟۖ-ۭ]/g;

export function foldSearch(text: string): string {
  return (
    text
      .toLowerCase()
      // Decomposing separates accents and the hamza on alef, waw and yeh, so they are removed below.
      .normalize('NFKD')
      .replace(MARKS, '')
      .replace(/ٱ/g, 'ا') // alef wasla
      .replace(/[ىی]/g, 'ي') // alef maqsura and Persian yeh
      .replace(/ة/g, 'ه') // teh marbuta
      .replace(/ک/g, 'ك') // Persian kaf
      .replace(/[‘’ʼ`]/g, "'")
      .replace(/\s+/g, ' ')
      .trim()
  );
}

const asciiDigits = (text: string) =>
  text.replace(/[٠-٩۰-۹]/g, (digit) => String(digit.charCodeAt(0) & 0xf));

/** "2:255", "2.255" or "2 255", in Western or Arabic digits. */
export function parseReference(query: string): { surah: number; ayah: number } | null {
  const match = /^\s*(\d{1,3})\s*(?:[:.]|\s)\s*(\d{1,3})\s*$/.exec(asciiDigits(query));
  if (!match) return null;
  const [surah, ayah] = [Number(match[1]), Number(match[2])];
  return isValidAyah(surah, ayah) ? { surah, ayah } : null;
}

/** Spaces, hyphens and apostrophes are written differently by everyone. */
const name = (text: string) => foldSearch(text).replace(/[\s'-]/g, '');

export function matchSurahs(surahs: Surah[], query: string): Surah[] {
  const number = Number(asciiDigits(query.trim()));
  if (Number.isInteger(number) && number > 0) return surahs.filter((s) => s.number === number);
  const wanted = name(query);
  if (wanted.length < 2) return [];
  return surahs.filter((s) => [s.nameSimple, s.nameTranslated, s.nameArabic].some((n) => name(n).includes(wanted)));
}

/** Folded copy of a text indexed [surah - 1][ayah - 1]. Build it once: folding 6236 ayahs is not free. */
export const searchIndex = (verses: readonly (readonly string[])[]): string[][] => verses.map((s) => s.map(foldSearch));

/** Ayahs, in mushaf order, where one of the texts contains every word of the query. */
export function searchAyahs(indexes: readonly string[][][], query: string): { surah: number; ayah: number }[] {
  const words = foldSearch(query).split(' ').filter(Boolean);
  // A single character matches nearly everything.
  if (words.join('').length < 2) return [];
  const found: { surah: number; ayah: number }[] = [];
  indexes[0]?.forEach((verses, s) =>
    verses.forEach((_, a) => {
      if (indexes.some((index) => words.every((word) => index[s]![a]!.includes(word)))) found.push({ surah: s + 1, ayah: a + 1 });
    }),
  );
  return found;
}

/** "page 42", "p42", "صفحة ٤٢", "juz 3", "j 3", "جزء ٣": a jump to a mushaf page or a juz. */
export function parseJump(query: string): { kind: 'page' | 'juz'; number: number } | null {
  const text = asciiDigits(query).trim().toLowerCase();
  const match = /^(page|pg|p|صفحة|صفحه|juz|para|j|جزء)\.?\s*(\d{1,3})$/.exec(text);
  if (!match) return null;
  const number = Number(match[2]);
  const kind = /^(juz|para|j|جزء)$/.test(match[1]!) ? 'juz' : 'page';
  const max = kind === 'juz' ? 30 : 604;
  return number >= 1 && number <= max ? { kind, number } : null;
}
