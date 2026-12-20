/**
 * Central religious content source registry.
 *
 * Every published religious content item links to one of these records. A source is not a claim
 * that a scholar reviewed the content; it records where the wording comes from and how that was
 * checked. Never invent a citation or mark a source verified without the check recorded here.
 */

export type SourceKind = 'quran' | 'translation' | 'hadith' | 'tafsir' | 'editorial' | 'reference' | 'audio' | 'artwork';
export type SourceVerificationStatus = 'verified' | 'cited' | 'pending' | 'failed';

export interface ContentSource {
  id: string;
  kind: SourceKind;
  title: string;
  author?: string;
  publisher?: string;
  edition?: string;
  language: string;
  referenceFormat: string;
  license: string;
  licenseUrl?: string;
  url?: string;
  verificationStatus: SourceVerificationStatus;
  verifiedBy?: string;
  verifiedAt?: string;
  contentVersion?: string;
  notes?: string;
}

/** Verified primary sources that ship with NOOR Together. */
export const CORE_SOURCES: readonly ContentSource[] = [
  {
    id: 'tanzil-uthmani',
    kind: 'quran',
    title: 'The Noble Quran — Uthmani text (Tanzil Project)',
    author: 'Tanzil Project',
    publisher: 'tanzil.net',
    edition: 'Uthmani 1.1',
    language: 'ar',
    referenceFormat: 'surah:ayah',
    license: 'CC BY 3.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/3.0/',
    url: 'https://tanzil.net',
    verificationStatus: 'verified',
    verifiedBy: 'sha256 source integrity check (see packages/quran-content/src/tanzil.ts)',
    verifiedAt: '2026-12-18',
    contentVersion: 'Uthmani 1.1',
    notes: 'Verbatim file, never edited or normalised. Attribution required.',
  },
  {
    id: 'quranenc-english-saheeh',
    kind: 'translation',
    title: 'English Translation — Noor International Center',
    author: 'Noor International Center',
    publisher: 'QuranEnc.com',
    edition: '1.1.2',
    language: 'en',
    referenceFormat: 'surah:ayah',
    license: 'QuranEnc.com redistribution terms — verbatim, attributed, version retained',
    url: 'https://quranenc.com',
    verificationStatus: 'verified',
    verifiedBy: 'QuranEnc pack sha256 check',
    verifiedAt: '2026-12-18',
    contentVersion: '1.1.2',
    notes: 'Displayed verbatim with title, publisher and version. Footnotes preserved.',
  },
  {
    id: 'quran-foundation',
    kind: 'audio',
    title: 'Quran Foundation Content API (Quran.com / QuranEnc / Tafsir)',
    publisher: 'Quran Foundation',
    language: 'mul',
    referenceFormat: 'provider id',
    license: 'Quran Foundation Content API terms; credentials required',
    url: 'https://api-docs.quran.foundation/',
    verificationStatus: 'pending',
    notes: 'Only used for live recitation metadata and tafsir when server credentials are configured.',
  },
  {
    id: 'sunnah-collections',
    kind: 'hadith',
    title: 'Published hadith collections cited in the NOOR lifestyle library',
    author: 'Al-Bukhari, Muslim, Abu Dawud, at-Tirmidhi, an-Nasa’i and others',
    publisher: 'Sunnah.com reference numbers',
    edition: 'Citation as stored per item',
    language: 'en',
    referenceFormat: 'collection number',
    license: 'Hadith matn translated/paraphrased in our own words; citations are factual references',
    url: 'https://sunnah.com',
    verificationStatus: 'cited',
    verifiedBy: 'Imported from @noor/lifestyle library; independent scholarly review pending',
    verifiedAt: '2026-12-18',
    notes: 'Item-level citation stored on each content row. Scholarly authenticity review is a separate release gate.',
  },
  {
    id: 'noor-editorial',
    kind: 'editorial',
    title: 'NOOR Together editorial',
    author: 'NOOR Together editorial team',
    publisher: 'NOOR Together',
    language: 'en',
    referenceFormat: 'editorial id',
    license: 'Original work © NOOR Together',
    url: 'https://noor.together',
    verificationStatus: 'verified',
    verifiedAt: '2026-12-18',
    notes: 'Original editorial writing that makes no religious ruling or authenticity claim.',
  },
  {
    id: 'noor-artwork',
    kind: 'artwork',
    title: 'NOOR Together original artwork',
    author: 'NOOR Together',
    publisher: 'NOOR Together',
    language: 'mul',
    referenceFormat: 'asset key',
    license: 'Original work © NOOR Together',
    verificationStatus: 'verified',
    notes: 'No AI-generated Arabic calligraphy is used as verified religious text; no depictions of Allah or Prophets.',
  },
] as const;

/** Source ids whose content can be shown without a scholarly ruling review (integrity verified or pure editorial). */
export const INTEGRITY_VERIFIED_SOURCES = new Set(['tanzil-uthmani', 'quranenc-english-saheeh', 'noor-editorial', 'noor-artwork']);

export const sourceById = (id: string): ContentSource | undefined => CORE_SOURCES.find((s) => s.id === id);

/** Deterministic id for a citation string from the imported lifestyle library. */
export function citationSourceId(citation: string): string {
  let hash = 0x811c9dc5;
  for (const ch of citation.trim().toLowerCase()) {
    hash ^= ch.codePointAt(0)!;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `citation-${hash.toString(16).padStart(8, '0')}`;
}
