import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { AYAH_COUNTS, TRANSLATIONS, parseTranslationPack, translationPath, type TranslationEntry } from '../src';

const entry = TRANSLATIONS[0]!;
// Placeholder strings only: tests never contain invented translation text.
const surahs = () => AYAH_COUNTS.map((n, s) => Array.from({ length: n }, (_, a) => [`${s + 1}:${a + 1}`, '']));
const raw = (patch: object = {}) => JSON.stringify({ key: entry.key, version: entry.version, surahs: surahs(), ...patch });

describe('translation catalog', () => {
  it('has unique editions in several languages', () => {
    expect(new Set(TRANSLATIONS.map((t) => t.key)).size).toBe(TRANSLATIONS.length);
    expect(new Set(TRANSLATIONS.map((t) => t.language)).size).toBe(17);
    expect(translationPath(entry)).toBe(`translations/${entry.key}/${entry.version}.json`);
  });
});

describe('translation packs', () => {
  it('indexes every ayah', () => {
    const verses = parseTranslationPack(raw(), entry);
    expect(verses[1]![254]).toEqual({ text: '2:255', footnotes: '' });
    expect(verses[113]).toHaveLength(6);
  });

  it.each<[string, object]>([
    ['another edition', { key: 'other_edition' }],
    ['another version', { version: '0.0.1' }],
    ['a missing surah', { surahs: surahs().slice(0, 113) }],
    ['a missing ayah', { surahs: surahs().map((s, i) => (i === 1 ? s.slice(1) : s)) }],
    ['an empty ayah', { surahs: surahs().map((s) => s.map(() => ['', ''])) }],
  ])('rejects %s', (_, patch) => {
    expect(() => parseTranslationPack(raw(patch), entry)).toThrow();
  });
});

// Runs where the packs have been built; `translations:publish` repeats the checksum check before upload.
const built = (t: TranslationEntry) => fileURLToPath(new URL(`../../../.translations/${t.key}.json`, import.meta.url));

describe.skipIf(!TRANSLATIONS.every((t) => existsSync(built(t))))('built packs', () => {
  it.each(TRANSLATIONS)('$key matches the catalog and is complete', (t) => {
    const bytes = readFileSync(built(t));
    expect(createHash('sha256').update(bytes).digest('hex')).toBe(t.sha256);
    expect(bytes.length).toBe(t.bytes);
    expect(() => parseTranslationPack(bytes.toString('utf8'), t)).not.toThrow();
  });
});
