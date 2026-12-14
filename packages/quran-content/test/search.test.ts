import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  AYAH_COUNTS,
  TANZIL,
  foldSearch,
  matchSurahs,
  parseReference,
  parseTanzilMetadata,
  parseTanzilText,
  searchAyahs,
  searchIndex,
} from '../src';

const read = (name: string) => readFileSync(new URL(`../data/${name}`, import.meta.url));
const raw = read('quran-simple-clean.txt');
const arabic = searchIndex(parseTanzilText(raw.toString('utf8')));
const { surahs } = parseTanzilMetadata(read('quran-data.xml.txt').toString('utf8'));
const refs = (query: string, indexes = [arabic]) => searchAyahs(indexes, query).map((r) => `${r.surah}:${r.ayah}`);

describe('search text', () => {
  it('is byte identical to the verified download and keeps the Tanzil notice', () => {
    expect(createHash('sha256').update(raw).digest('hex')).toBe(TANZIL.searchTextSha256);
    expect(raw.toString('utf8')).toContain('PLEASE DO NOT REMOVE OR CHANGE THIS COPYRIGHT BLOCK');
    expect(arabic.map((s) => s.length)).toEqual(AYAH_COUNTS);
  });
});

describe('search', () => {
  it('finds Arabic typed in ordinary spelling, with or without vowel signs and hamza', () => {
    expect(refs('رب العالمين')[0]).toBe('1:2');
    expect(refs('رَبِّ الْعَالَمِينَ')).toEqual(refs('رب العالمين'));
    expect(refs('الصلاة')).toContain('2:3');
    expect(refs('اياك نعبد')).toEqual(['1:5']);
    expect(refs('إياك نعبد')).toEqual(['1:5']);
  });

  it('matches translated text without accents or case, needing every word', () => {
    const french = searchIndex([['Louange à Allah, Seigneur de l’univers', 'Le Tout Miséricordieux']]);
    expect(refs('LOUANGE univers', [french])).toEqual(['1:1']);
    expect(refs("l'univers", [french])).toEqual(['1:1']);
    expect(refs('misericordieux', [french])).toEqual(['1:2']);
    expect(refs('louange miséricordieux', [french])).toEqual([]);
  });

  it('reports an ayah once when both texts match, and ignores a single character', () => {
    expect(refs('اياك نعبد', [arabic, arabic])).toEqual(['1:5']);
    expect(refs('ا')).toEqual([]);
    expect(refs('   ')).toEqual([]);
  });

  it('reads references in either set of digits and rejects ayahs that do not exist', () => {
    expect(parseReference('2:255')).toEqual({ surah: 2, ayah: 255 });
    expect(parseReference(' 2 255 ')).toEqual({ surah: 2, ayah: 255 });
    expect(parseReference('٢:٢٥٥')).toEqual({ surah: 2, ayah: 255 });
    expect(parseReference('1:8')).toBeNull();
    expect(parseReference('255')).toBeNull();
    expect(parseReference('2:255 more')).toBeNull();
  });

  it('matches surahs by number, either name, and Arabic name', () => {
    const numbers = (q: string) => matchSurahs(surahs, q).map((s) => s.number);
    expect(numbers('36')).toEqual([36]);
    expect(numbers('al faatiha')).toEqual([1]);
    expect(numbers('The Opening')).toEqual([1]);
    expect(numbers('الفاتحه')).toEqual([1]);
    expect(numbers('a')).toEqual([]);
    expect(foldSearch('  Yā   Sīn ')).toBe('ya sin');
  });
});

describe('page and juz jumps', () => {
  it('reads pages and juz in English and Arabic', async () => {
    const { parseJump } = await import('../src');
    expect(parseJump('page 42')).toEqual({ kind: 'page', number: 42 });
    expect(parseJump('p42')).toEqual({ kind: 'page', number: 42 });
    expect(parseJump('صفحة ٤٢')).toEqual({ kind: 'page', number: 42 });
    expect(parseJump('Juz 30')).toEqual({ kind: 'juz', number: 30 });
    expect(parseJump('جزء ٣')).toEqual({ kind: 'juz', number: 3 });
    expect(parseJump('juz 31')).toBeNull();
    expect(parseJump('page 605')).toBeNull();
    expect(parseJump('2:255')).toBeNull();
  });
});
