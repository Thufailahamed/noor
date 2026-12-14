/** Religious content gate: a failure here blocks release. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { AYAH_COUNTS, TANZIL, TOTAL_AYAHS, containing, parseTanzilMetadata, parseTanzilText } from '../src';

const read = (name: string) => readFileSync(new URL(`../data/${name}`, import.meta.url));
const sha256 = (data: Buffer) => createHash('sha256').update(data).digest('hex');
const text = read('quran-uthmani.txt');
const metadata = read('quran-data.xml.txt');

describe('canonical Quran files', () => {
  it('are byte identical to the verified downloads', () => {
    expect(sha256(text)).toBe(TANZIL.textSha256);
    expect(sha256(metadata)).toBe(TANZIL.metadataSha256);
  });

  it('keep the Tanzil copyright notice', () => {
    expect(text.toString('utf8')).toContain('PLEASE DO NOT REMOVE OR CHANGE THIS COPYRIGHT BLOCK');
  });

  it('parse to all 6236 ayahs without changing a character', () => {
    const surahs = parseTanzilText(text.toString('utf8'));
    expect(surahs.map((s) => s.length)).toEqual(AYAH_COUNTS);
    expect(surahs.flat()).toHaveLength(TOTAL_AYAHS);
    const rebuilt = surahs.flatMap((s, i) => s.map((verse, j) => `${i + 1}|${j + 1}|${verse}`));
    expect(text.toString('utf8').startsWith(rebuilt.join('\n'))).toBe(true);
  });

  it('refuse a truncated or reordered file', () => {
    const lines = text.toString('utf8').split('\n');
    expect(() => parseTanzilText(lines.slice(1).join('\n'))).toThrow();
    expect(() => parseTanzilText(lines.slice(0, 6000).join('\n'))).toThrow();
  });

  it('describe 114 surahs, 30 juz and 604 pages', () => {
    const { surahs, juzs, pages } = parseTanzilMetadata(metadata.toString('utf8'));
    expect([surahs.length, juzs.length, pages.length]).toEqual([114, 30, 604]);
    expect(surahs[0]).toMatchObject({ nameSimple: 'Al-Faatiha', pages: [1, 1] });
    expect(surahs[113]?.pages).toEqual([604, 604]);
    expect(containing(juzs, 2, 141)).toBe(1);
    expect(containing(juzs, 2, 142)).toBe(2);
    expect(surahs.every((s) => !s.nameSimple.includes('&'))).toBe(true);
  });
});
