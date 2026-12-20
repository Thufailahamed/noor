/** Religious content gate: every character of the Quran text must have a glyph in the bundled font. */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { IMMERSIVE_NASKH_FONT, QURAN_FONT, parseTanzilText } from '../src';

const fonts = [
  { file: 'AmiriQuran.ttf', sha256: QURAN_FONT.sha256 },
  { file: 'NotoNaskhArabic.ttf', sha256: IMMERSIVE_NASKH_FONT.sha256 },
];
const verses = parseTanzilText(readFileSync(new URL('../data/quran-uthmani.txt', import.meta.url), 'utf8'));

/** Code points the font maps, read from its Unicode cmap (formats 4 and 12). */
function coverage(data: Buffer): Set<number> {
  const tables = data.readUInt16BE(4);
  let cmap = 0;
  for (let i = 0; i < tables; i++) {
    const record = 12 + i * 16;
    if (data.toString('ascii', record, record + 4) === 'cmap') cmap = data.readUInt32BE(record + 8);
  }
  const mapped = new Set<number>();
  for (let i = 0; i < data.readUInt16BE(cmap + 2); i++) {
    const table = cmap + data.readUInt32BE(cmap + 8 + i * 8);
    const format = data.readUInt16BE(table);
    if (format === 12) {
      for (let g = 0; g < data.readUInt32BE(table + 12); g++) {
        const group = table + 16 + g * 12;
        for (let c = data.readUInt32BE(group); c <= data.readUInt32BE(group + 4); c++) mapped.add(c);
      }
    } else if (format === 4) {
      const segments = data.readUInt16BE(table + 6) / 2;
      const ends = table + 14;
      const starts = ends + segments * 2 + 2;
      const deltas = starts + segments * 2;
      const offsets = deltas + segments * 2;
      for (let s = 0; s < segments; s++) {
        const offset = data.readUInt16BE(offsets + s * 2);
        for (let c = data.readUInt16BE(starts + s * 2); c <= data.readUInt16BE(ends + s * 2) && c < 0xffff; c++) {
          const glyph = offset
            ? data.readUInt16BE(offsets + s * 2 + offset + (c - data.readUInt16BE(starts + s * 2)) * 2)
            : (c + data.readUInt16BE(deltas + s * 2)) & 0xffff;
          if (glyph) mapped.add(c);
        }
      }
    }
  }
  return mapped;
}

describe.each(fonts)('Quran font $file', ({ file, sha256 }) => {
  const font = readFileSync(new URL(`../fonts/${file}`, import.meta.url));
  it('is the verified file', () => {
    expect(createHash('sha256').update(font).digest('hex')).toBe(sha256);
  });

  it('has a glyph for every character in the Quran text', () => {
    const mapped = coverage(font);
    const used = new Set([...verses.flat().join('')].map((c) => c.codePointAt(0)!));
    const missing = [...used].filter((c) => !mapped.has(c)).map((c) => `U+${c.toString(16).toUpperCase().padStart(4, '0')}`);
    expect(missing).toEqual([]);
    expect(used.size).toBeGreaterThan(50);
  });
});
