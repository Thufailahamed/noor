import { ALLAH_NAMES } from '@noor/lifestyle';
import { foldSearch } from '@noor/quran-content';
import { describe, expect, it } from 'vitest';
import { searchAllahNames } from '../src/allah-names';

describe('Allah’s names', () => {
  it('ships 99 distinct names in order with complete English and Arabic content', () => {
    expect(ALLAH_NAMES.map(({ number }) => number)).toEqual(Array.from({ length: 99 }, (_, index) => index + 1));
    // Al-Majīd and Al-Mājid are distinct names even though their Latin letters match without accents.
    expect(new Set(ALLAH_NAMES.map(({ arabic }) => foldSearch(arabic))).size).toBe(99);
    expect(ALLAH_NAMES[0]?.transliteration).toBe('Ar-Raḥmān');
    expect(ALLAH_NAMES[66]?.transliteration).toBe('Al-Aḥad');
    expect(ALLAH_NAMES.at(-1)?.transliteration).toBe('Aṣ-Ṣabūr');

    for (const { arabic, transliteration, translation, meaning } of ALLAH_NAMES) {
      expect(arabic).toMatch(/\p{Script=Arabic}/u);
      expect(transliteration.trim()).not.toBe('');
      expect(translation.trim()).not.toBe('');
      expect(meaning.ar).toMatch(/\p{Script=Arabic}/u);
      expect(meaning.en.trim()).not.toBe('');
    }
  });

  it('finds names by Arabic, common transliteration, and both languages’ meanings', () => {
    for (const query of ['الرحمن', 'الرَّحْمَٰنُ', 'AR RAHMAAN', 'universally merciful', 'تشمل جميع خلقه']) {
      expect(searchAllahNames(query).map(({ number }) => number)).toEqual([1]);
    }
    expect(searchAllahNames('ar raheem').map(({ number }) => number)).toEqual([2]);
    expect(searchAllahNames('al mumin').map(({ number }) => number)).toEqual([6]);
    expect(searchAllahNames('الأحد').map(({ number }) => number)).toEqual([67]);
  });

  it('returns the full list for blank searches and no matches for unknown terms', () => {
    expect(searchAllahNames('  ')).toBe(ALLAH_NAMES);
    expect(searchAllahNames('unmatched name')).toEqual([]);
    expect(searchAllahNames('--')).toEqual([]);
  });
});
