/**
 * Canonical offline Quran text and structure from the Tanzil Project (CC BY 3.0, verbatim only).
 * The files in ../data are exactly as downloaded (2026-12-08; the search text 2026-12-09). Never edit, reformat or normalise them.
 * Apps must credit the Tanzil Project and link to tanzil.net.
 */
import type { Surah } from './provider';
import { AYAH_COUNTS, JUZ_COUNT, SURAH_COUNT, isValidAyah } from './reference';

export const TANZIL = {
  attribution: 'Quran text: Tanzil Project',
  url: 'https://tanzil.net',
  textVersion: 'Uthmani 1.1',
  textSha256: '6933e133dd56db778c801bf738848454e43648105a151e8d84d86a7cae39ec5f',
  metadataSha256: '8867c1d88191472adec9db694b3cd9f135b1a2ef580574d32cf888dcb22c5c7a',
  /** Simple Clean 1.1, downloaded 2026-12-09. For matching what a reader types; never displayed. */
  searchTextSha256: '228df2a717671aeb9d2ff573002bd28d6b3f973f4bc7153554e3a81663d67610',
} as const;

export const MUSHAF_PAGE_COUNT = 604;

/** Result is indexed [surah - 1][ayah - 1]. Strings are taken from the file unchanged. */
export function parseTanzilText(raw: string): string[][] {
  const surahs: string[][] = AYAH_COUNTS.map(() => []);
  for (const line of raw.split('\n')) {
    if (line === '' || line.startsWith('#')) continue;
    const match = /^(\d{1,3})\|(\d{1,3})\|(.+)$/.exec(line);
    const [surah, ayah] = [Number(match?.[1]), Number(match?.[2])];
    const verses = surahs[surah - 1];
    if (!match || !verses || ayah !== verses.length + 1) throw new Error('Quran text file is malformed');
    verses.push(match[3]!);
  }
  if (surahs.some((verses, i) => verses.length !== AYAH_COUNTS[i])) throw new Error('Quran text file is incomplete');
  return surahs;
}

export interface Start {
  index: number;
  surah: number;
  ayah: number;
}

export interface QuranStructure {
  surahs: Surah[];
  juzs: Start[];
  pages: Start[];
  /** 240 hizb quarters (rub' al-hizb). Index 1, 5, 9 … start a hizb. */
  quarters: Start[];
  /** The seven manzils, for reading the whole Quran in a week. */
  manzils: Start[];
  /** The 15 places of prostration. */
  sajdas: (Start & { obligatory: boolean })[];
}

export const HIZB_QUARTER_COUNT = 240;
export const SAJDA_COUNT = 15;
export const MANZIL_COUNT = 7;
/** Quarters in a hizb, and hizbs in a juz. */
export const QUARTERS_PER_HIZB = 4;
export const HIZB_COUNT = HIZB_QUARTER_COUNT / QUARTERS_PER_HIZB;

const elements = (xml: string, tag: string) =>
  [...xml.matchAll(new RegExp(`<${tag} ([^>]*?)/>`, 'g'))].map(
    (m) => Object.fromEntries([...m[1]!.matchAll(/(\w+)="([^"]*)"/g)].map((a) => [a[1]!, a[2]!])) as Record<string, string>,
  );

function starts(xml: string, tag: string, expected: number): Start[] {
  const list = elements(xml, tag).map((e) => ({ index: Number(e.index), surah: Number(e.sura), ayah: Number(e.aya) }));
  if (list.length !== expected || list.some((s, i) => s.index !== i + 1 || !isValidAyah(s.surah, s.ayah))) {
    throw new Error(`Quran metadata has an invalid ${tag} list`);
  }
  return list;
}

/** The start (juz or page) that contains an ayah. */
export function containing(list: Start[], surah: number, ayah: number): number {
  let result = 1;
  for (const start of list) {
    if (start.surah > surah || (start.surah === surah && start.ayah > ayah)) break;
    result = start.index;
  }
  return result;
}

export function parseTanzilMetadata(xml: string): QuranStructure {
  const juzs = starts(xml, 'juz', JUZ_COUNT);
  const pages = starts(xml, 'page', MUSHAF_PAGE_COUNT);
  const surahs = elements(xml, 'sura').map((e, i): Surah => {
    const number = Number(e.index);
    const ayahCount = Number(e.ayas);
    if (number !== i + 1 || ayahCount !== AYAH_COUNTS[i] || !e.name || !e.tname || !e.ename || !e.type) {
      throw new Error('Quran metadata has an invalid surah list');
    }
    return {
      number,
      nameArabic: e.name,
      // XML escapes apply to names only; the Quran text file is not XML.
      nameSimple: e.tname.replaceAll('&apos;', "'"),
      nameTranslated: e.ename.replaceAll('&apos;', "'"),
      revelationPlace: e.type,
      ayahCount,
      pages: [containing(pages, number, 1), containing(pages, number, ayahCount)],
    };
  });
  if (surahs.length !== SURAH_COUNT) throw new Error('Quran metadata is incomplete');
  const quarters = starts(xml, 'quarter', HIZB_QUARTER_COUNT);
  const sajdaElements = elements(xml, 'sajda');
  const sajdas = starts(xml, 'sajda', SAJDA_COUNT).map((s, i) => ({
    ...s,
    obligatory: sajdaElements[i]!.type === 'obligatory',
  }));
  const manzils = starts(xml, 'manzil', MANZIL_COUNT);
  return { surahs, juzs, pages, quarters, manzils, sajdas };
}

/** Amiri Quran from https://github.com/aliftype/amiri release 1.003 (SIL Open Font License, ../fonts/OFL.txt). */
export const QURAN_FONT = {
  family: 'AmiriQuran',
  version: '1.003',
  sha256: 'e2a47644762d16bdfb6d33e0d8db8c6ff30beae84150ef5a705316bbd829455c',
} as const;

/** Alternative Naskh face for Immersive, SIL OFL 1.1, full bundled Tanzil glyph coverage. */
export const IMMERSIVE_NASKH_FONT = {
  family: 'NoorNotoNaskh',
  sha256: '67b5a525a661b607971fbd3f96a81b89d3a768e74534fca84f18ac97e6fab72f',
} as const;
