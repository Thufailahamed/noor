import { describe, expect, it } from 'vitest';
import {
  ALL_CHAPTERS,
  ALL_DUAS,
  DUA_COLLECTIONS,
  DUA_EXTRA,
  DUA_FEELINGS,
  ESSENTIAL_DUAS,
  chapterById,
  chapterOfDua,
  duaById,
  duaOfTheDay,
  searchDuas,
} from '../src';

describe('duas library', () => {
  it('has unique ids across adhkar and duas', () => {
    const ids = ALL_DUAS.map((d) => d.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('only refers to duas that exist, and every chapter has some', () => {
    for (const chapter of ALL_CHAPTERS) {
      expect(chapter.ids.length, chapter.id).toBeGreaterThan(0);
      for (const id of chapter.ids) expect(duaById(id), `${chapter.id} → ${id}`).toBeDefined();
    }
    for (const id of ESSENTIAL_DUAS) expect(duaById(id), id).toBeDefined();
    for (const feeling of DUA_FEELINGS) expect(chapterById(feeling.chapter), feeling.id).toBeDefined();
  });

  it('has unique chapter and collection ids', () => {
    const chapters = ALL_CHAPTERS.map((c) => c.id);
    expect(new Set(chapters).size).toBe(chapters.length);
    const collections = DUA_COLLECTIONS.map((c) => c.id);
    expect(new Set(collections).size).toBe(collections.length);
  });

  it('places every new dua in a chapter', () => {
    for (const d of DUA_EXTRA) expect(chapterOfDua(d.id), d.id).toBeDefined();
  });

  it('gives Sunnah duas full wording and a source, and Quranic ones a reference only', () => {
    for (const d of ALL_DUAS) {
      expect(d.source.length, d.id).toBeGreaterThan(3);
      expect(d.count, d.id).toBeGreaterThan(0);
      if (d.quran) {
        expect(d.arabic, d.id).toBeUndefined();
      } else {
        expect(d.arabic, d.id).toBeTruthy();
        expect(d.meaning, d.id).toBeTruthy();
        expect(d.transliteration, d.id).toBeTruthy();
      }
    }
  });

  it('picks the same dua of the day for the same date', () => {
    expect(duaOfTheDay('2026-12-15').id).toBe(duaOfTheDay('2026-12-15').id);
    const week = new Set(['2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19'].map((d) => duaOfTheDay(d).id));
    expect(week.size).toBeGreaterThan(1);
  });

  it('searches titles, meanings, transliteration and Arabic', () => {
    expect(searchDuas('rain').map((d) => d.id)).toContain('rain');
    expect(searchDuas('istikhara').map((d) => d.id)).toContain('istikhara');
    expect(searchDuas('ghufranak').map((d) => d.id)).toContain('leave-toilet');
    // Arabic without vowel marks still matches.
    expect(searchDuas('غفرانك').map((d) => d.id)).toContain('leave-toilet');
    expect(searchDuas('   ')).toEqual([]);
  });
});
