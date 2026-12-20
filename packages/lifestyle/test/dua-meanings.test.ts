import { TRANSLATIONS } from '../../quran-content/src/translations';
import { describe, expect, it } from 'vitest';
import { ADHKAR, ALL_DUAS, duaMeaning } from '../src';

describe('dua meanings', () => {
  const sunnah = [...ADHKAR, ...ALL_DUAS].filter((dua) => dua.meaning);
  const languages = [...new Set(TRANSLATIONS.map((entry) => entry.language))].filter((language) => language !== 'en');

  it.each(languages)('has every Sunnah dua in %s', (language) => {
    expect(sunnah.filter((dua) => duaMeaning(dua, language) === dua.meaning).map((dua) => dua.id)).toEqual([]);
  });

  it('falls back to English', () => {
    expect(duaMeaning(sunnah[0]!, 'xx')).toBe(sunnah[0]!.meaning);
  });
});
