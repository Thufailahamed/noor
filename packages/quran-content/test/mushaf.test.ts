import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import {
  AYAH_COUNTS,
  MUSHAF_PAGE_COUNT,
  QuranFoundationProvider,
  TOTAL_AYAHS,
  arabicNumber,
  hizbOf,
  pageAyahs,
  pageOf,
  parseTanzilMetadata,
  parseTanzilText,
  splitBasmalah,
  spreadOf,
  startsQuarter,
  wordLanguage,
} from '../src';

const read = (name: string) => readFileSync(new URL(`../data/${name}`, import.meta.url), 'utf8');
const structure = parseTanzilMetadata(read('quran-data.xml.txt'));
const verses = parseTanzilText(read('quran-uthmani.txt'));

describe('mushaf pages', () => {
  it('cover every ayah exactly once, in order', () => {
    const all = Array.from({ length: MUSHAF_PAGE_COUNT }, (_, i) => pageAyahs(structure.pages, i + 1)).flat();
    expect(all).toHaveLength(TOTAL_AYAHS);
    expect(all[0]).toEqual({ surah: 1, ayah: 1 });
    expect(all.at(-1)).toEqual({ surah: 114, ayah: 6 });
    const keys = all.map((r) => r.surah * 1000 + r.ayah);
    expect([...keys].sort((a, b) => a - b)).toEqual(keys);
  });

  it('match the printed Madani pages', () => {
    expect(pageAyahs(structure.pages, 1)).toHaveLength(7);
    expect(pageAyahs(structure.pages, 2)[0]).toEqual({ surah: 2, ayah: 1 });
    expect(pageOf(structure.pages, 2, 255)).toBe(42);
    expect(pageOf(structure.pages, 18, 1)).toBe(293);
    expect(pageOf(structure.pages, 114, 6)).toBe(604);
    expect(pageAyahs(structure.pages, 0)).toEqual([]);
    expect(pageAyahs(structure.pages, 605)).toEqual([]);
  });

  it('page ayahs agree with pageOf', () => {
    for (const page of [1, 50, 293, 500, 604]) {
      for (const ref of pageAyahs(structure.pages, page)) expect(pageOf(structure.pages, ref.surah, ref.ayah)).toBe(page);
    }
  });

  it('pairs pages into spreads, odd on the right', () => {
    expect(spreadOf(1)).toEqual([1, 2]);
    expect(spreadOf(2)).toEqual([1, 2]);
    expect(spreadOf(603)).toEqual([603, 604]);
  });
});

describe('hizb quarters and sajdas', () => {
  it('has 240 quarters starting at the opening', () => {
    expect(structure.quarters).toHaveLength(240);
    expect(hizbOf(structure.quarters, 1, 1)).toEqual({ hizb: 1, quarter: 0 });
    expect(hizbOf(structure.quarters, 114, 6).hizb).toBe(60);
    expect(startsQuarter(structure.quarters, 2, 26)).toBe(true);
    expect(startsQuarter(structure.quarters, 2, 27)).toBe(false);
  });

  it('has 15 sajdas, 4 of them obligatory in this list', () => {
    expect(structure.sajdas).toHaveLength(15);
    expect(structure.sajdas[0]).toMatchObject({ surah: 7, ayah: 206, obligatory: false });
    expect(structure.sajdas.filter((s) => s.obligatory)).toHaveLength(4);
  });
});

describe('basmalah split', () => {
  it('rebuilds every first ayah exactly', () => {
    verses.forEach((ayahs, i) => {
      const surah = i + 1;
      const { basmalah, rest } = splitBasmalah(surah, 1, ayahs[0]!);
      if (surah === 1 || surah === 9) expect(basmalah).toBeNull();
      else {
        expect(basmalah).not.toBeNull();
        expect(`${basmalah} ${rest}`).toBe(ayahs[0]);
        expect(basmalah!.split(' ')).toHaveLength(4);
      }
    });
  });

  it('leaves other ayahs alone', () => {
    expect(splitBasmalah(2, 2, verses[1]![1]!)).toEqual({ basmalah: null, rest: verses[1]![1] });
  });

  it('every surah count still matches', () => {
    expect(verses.map((s) => s.length)).toEqual(AYAH_COUNTS);
  });
});

describe('numbers and languages', () => {
  it('writes Arabic-Indic digits', () => {
    expect(arabicNumber(255)).toBe('٢٥٥');
    expect(arabicNumber(10)).toBe('١٠');
  });
  it('falls back to English word meanings', () => {
    expect(wordLanguage('ur')).toBe('ur');
    expect(wordLanguage('ar')).toBe('en');
  });
});

// Fixtures use placeholder strings on purpose: no Quran text is typed into this repository.
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const token = () => json({ access_token: 't', expires_in: 3600 });
const provider = (fetch: typeof globalThis.fetch) =>
  new QuranFoundationProvider({ clientId: 'id', clientSecret: 'secret', environment: 'prelive', fetch });

describe('word by word', () => {
  const words = (key: string) => [
    { position: 1, char_type_name: 'word', text_uthmani: `W1-${key}`, translation: { text: ' one ' }, transliteration: { text: 'wahid' } },
    { position: 2, char_type_name: 'word', text_uthmani: `W2-${key}`, translation: null, transliteration: null },
    { position: 3, char_type_name: 'end', text_uthmani: 'END', translation: { text: '(1)' } },
  ];

  it('reads every page of a surah and drops the end marker', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (url) => {
      const u = String(url);
      if (u.includes('/oauth2/token')) return token();
      const page = Number(new URL(u).searchParams.get('page'));
      // Surah 103 has 3 ayahs: serve two pages.
      return page === 1
        ? json({ verses: [{ verse_key: '103:1', words: words('1') }, { verse_key: '103:2', words: words('2') }], pagination: { next_page: 2 } })
        : json({ verses: [{ verse_key: '103:3', words: words('3') }], pagination: { next_page: null } });
    });
    const result = await provider(fetch).getWords(103, 'en');
    expect(result.ayahs.map((a) => a.ayah)).toEqual([1, 2, 3]);
    expect(result.ayahs[0]!.words).toEqual([
      { position: 1, text: 'W1-1', translation: 'one', transliteration: 'wahid' },
      { position: 2, text: 'W2-1', translation: null, transliteration: null },
    ]);
    const url = new URL(String(fetch.mock.calls[1]![0]));
    expect(url.searchParams.get('words')).toBe('true');
    expect(url.searchParams.get('language')).toBe('en');
  });

  it('refuses an incomplete surah', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (url) =>
      String(url).includes('/oauth2/token')
        ? token()
        : json({ verses: [{ verse_key: '103:1', words: words('1') }], pagination: { next_page: null } }),
    );
    await expect(provider(fetch).getWords(103)).rejects.toMatchObject({ code: 'invalid_response' });
  });

  it('reads the Indo-Pak script and refuses others', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (url) =>
      String(url).includes('/oauth2/token')
        ? token()
        : json({
            verses: [1, 2, 3].map((n) => ({ verse_key: `103:${n}`, text_indopak: `IP-${n}` })),
            pagination: { next_page: null },
          }),
    );
    const p = provider(fetch);
    expect((await p.getScript(103, 'indopak')).verses).toEqual(['IP-1', 'IP-2', 'IP-3']);
    await expect(p.getScript(103, 'uthmani')).rejects.toMatchObject({ code: 'not_found' });
  });
});
