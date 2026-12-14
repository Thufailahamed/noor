import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import {
  HIZB_COUNT,
  QuranFoundationProvider,
  audioAddress,
  meaningParts,
  parseFootnotes,
  parseTanzilMetadata,
  rangeCovers,
} from '../src';

// Fixtures use placeholder strings on purpose: no Quran text is typed into this repository.
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const tokenFor = (scope: string) => json({ access_token: `t:${scope}`, expires_in: 3600 });

/** Routes provider calls; token requests answer with a token named after the scope asked for. */
function upstream(routes: (url: URL, token: string) => Response, refuse: string[] = []) {
  return vi.fn<typeof globalThis.fetch>(async (input, init) => {
    const url = new URL(String(input));
    if (url.pathname.endsWith('/oauth2/token')) {
      const scope = new URLSearchParams(String(init?.body)).get('scope') ?? '';
      return refuse.includes(scope) ? json({ error: 'invalid_scope' }, 400) : tokenFor(scope);
    }
    return routes(url, (init?.headers as Record<string, string>)['x-auth-token']!);
  });
}

const provider = (fetch: typeof globalThis.fetch, scope = 'content.quran.read content.audio.read') =>
  new QuranFoundationProvider({ clientId: 'id', clientSecret: 'secret', environment: 'prelive', scope, fetch });

describe('surah introduction', () => {
  it('converts the HTML to plain blocks and checks the surah', async () => {
    const fetch = upstream((url) => {
      expect(url.pathname).toBe('/content/api/v4/chapters/2/info');
      expect(url.searchParams.get('language')).toBe('ur');
      return json({
        chapter_info: {
          chapter_id: 2,
          language_name: 'English',
          short_text: 'A <b>short</b> note.',
          source: ' Source ',
          text: '<h2>Name</h2><p>First &amp; second.</p><script>x()</script>',
        },
      });
    });
    expect(await provider(fetch).getSurahInfo(2, 'ur')).toEqual({
      surah: 2,
      summary: 'A short note.',
      blocks: [
        { kind: 'heading', text: 'Name' },
        { kind: 'text', text: 'First & second.' },
      ],
      source: 'Source',
      language: 'english',
    });
  });

  it('refuses another surah, and reports none', async () => {
    const other = upstream(() => json({ chapter_info: { chapter_id: 3, text: '<p>x</p>' } }));
    await expect(provider(other).getSurahInfo(2)).rejects.toMatchObject({ code: 'invalid_response' });
    const none = upstream(() => json({ chapter_info: null }));
    await expect(provider(none).getSurahInfo(2)).rejects.toMatchObject({ code: 'not_found' });
  });
});

describe('ayah by ayah audio', () => {
  const file = (n: number, url = `Reciter/mp3/001${String(n).padStart(3, '0')}.mp3`) => ({ verse_key: `1:${n}`, url });

  it('follows pages and makes relative addresses absolute', async () => {
    const fetch = upstream((url) => {
      expect(url.pathname).toBe('/content/api/v4/recitations/7/by_chapter/1');
      return url.searchParams.get('page') === '1'
        ? json({ audio_files: [file(1), file(2), file(3), file(4)], pagination: { next_page: 2 } })
        : json({ audio_files: [file(5), file(7), file(6, '//cdn.example/6.mp3')], pagination: { next_page: null } });
    });
    const audio = await provider(fetch).getAyahAudio(7, 1);
    expect(audio.urls).toHaveLength(7);
    expect(audio.urls[0]).toBe('https://verses.quran.foundation/Reciter/mp3/001001.mp3');
    expect(audio.urls[5]).toBe('https://cdn.example/6.mp3');
    expect(audio.urls[6]).toBe('https://verses.quran.foundation/Reciter/mp3/001007.mp3');
  });

  it('refuses an incomplete surah or an address that is not HTTPS', async () => {
    const short = upstream(() => json({ audio_files: [file(1)], pagination: { next_page: null } }));
    await expect(provider(short).getAyahAudio(7, 1)).rejects.toMatchObject({ code: 'invalid_response' });
    expect(() => audioAddress('http://x.example/a.mp3')).toThrow();
    expect(audioAddress('/a/b.mp3')).toBe('https://verses.quran.foundation/a/b.mp3');
  });

  it('lists recitations by their translated names', async () => {
    const fetch = upstream(() =>
      json({ recitations: [{ id: 7, reciter_name: 'Name', style: 'Murattal', translated_name: { name: 'Translated' } }] }),
    );
    expect(await provider(fetch).getAyahRecitations()).toEqual([{ id: 7, name: 'Translated', style: 'Murattal' }]);
  });
});

describe('hadith and answers', () => {
  const hadiths = {
    hadiths: [
      {
        urn: 1,
        name: 'Collection',
        hadithNumber: '12',
        hadith: [
          { lang: 'ar', body: '<p>arabic</p>', grades: [] },
          { lang: 'en', chapterTitle: 'Chapter', body: '<p>Narrated:</p><p>text</p>', grades: [{ graded_by: 'G', grade: 'Sahih' }] },
        ],
      },
      { urn: 2, name: 'Empty', hadith: [{ lang: 'en', body: '' }] },
    ],
    page: 1,
    has_more: true,
  };

  it('asks for hadith with a token of their own scope, and picks the language', async () => {
    const fetch = upstream((url, token) => {
      expect(token).toBe('t:content.hadith.read');
      expect(url.pathname).toBe('/content/api/v4/hadith_references/by_ayah/2:255/hadiths');
      expect(url.searchParams.get('limit')).toBe('5');
      return json(hadiths);
    });
    const page = await provider(fetch).getHadiths(2, 255, 'en');
    expect(page.hasMore).toBe(true);
    expect(page.items).toEqual([
      {
        urn: 1,
        collection: 'Collection',
        number: '12',
        chapter: 'Chapter',
        blocks: [
          { kind: 'text', text: 'Narrated:' },
          { kind: 'text', text: 'text' },
        ],
        grades: [{ by: 'G', grade: 'Sahih' }],
        direction: 'ltr',
      },
    ]);
    const arabic = await provider(upstream(() => json(hadiths))).getHadiths(2, 255, 'ar');
    expect(arabic.items[0]).toMatchObject({ direction: 'rtl', blocks: [{ text: 'arabic' }] });
  });

  it('uses the configured token when the credentials hold the old content scope', async () => {
    const fetch = upstream((_, token) => {
      expect(token).toBe('t:content');
      return json(hadiths);
    });
    await provider(fetch, 'content').getHadiths(2, 255);
  });

  it('reports a scope the server lacks as forbidden, without affecting other content', async () => {
    const fetch = upstream(
      (url) =>
        url.pathname.includes('/answers/')
          ? json({ questions: [] })
          : json({ recitations: [{ id: 1, reciter_name: 'Name' }] }),
      ['content.answers.read'],
    );
    const p = provider(fetch);
    await expect(p.getQuestions(2, 255)).rejects.toMatchObject({ code: 'forbidden' });
    expect(await p.getAyahRecitations()).toHaveLength(1);
    const denied = upstream(() => json({}, 403));
    await expect(provider(denied).getHadiths(2, 255)).rejects.toMatchObject({ code: 'forbidden' });
  });

  it('keeps only published answers to questions about this ayah', async () => {
    const question = (over: object) => ({
      id: 'q',
      body: '<p>Why?</p>',
      ranges: ['2:255'],
      status: 'Published',
      answers: [{ body: '<p>Because.</p>', answeredBy: 'Scholar', status: 'Published' }],
      ...over,
    });
    const fetch = upstream((_, token) => {
      expect(token).toBe('t:content.answers.read');
      return json({
        questions: [
          question({ id: 1 }),
          question({ id: 'other', ranges: ['3:1'] }),
          question({ id: 'draft', status: 'Draft' }),
          question({ id: 'unanswered', answers: [{ body: 'x', status: 'Draft' }] }),
          question({ id: 'range', ranges: ['2:250-257'] }),
        ],
        totalCount: 25,
      });
    });
    const page = await provider(fetch).getQuestions(2, 255);
    expect(page.items.map((q) => q.id)).toEqual(['1', 'range']);
    expect(page.items[0]).toMatchObject({ question: 'Why?', answers: [{ by: 'Scholar', blocks: [{ text: 'Because.' }] }] });
    expect(page).toMatchObject({ total: 25, hasMore: true, page: 1 });
  });

  it('reads ranges', () => {
    expect(rangeCovers('2:255', 2, 255)).toBe(true);
    expect(rangeCovers('2:250-257', 2, 256)).toBe(true);
    expect(rangeCovers('2:280-3:2', 3, 1)).toBe(true);
    expect(rangeCovers('2:250-257', 2, 258)).toBe(false);
    expect(rangeCovers('nonsense', 2, 255)).toBe(false);
  });
});

describe('footnotes', () => {
  it('splits numbered notes and the markers in the text', () => {
    const notes = parseFootnotes('[1] One.\n [2] Two [with] brackets.');
    expect(notes).toEqual([
      { mark: '1', text: 'One.' },
      { mark: '2', text: 'Two [with] brackets.' },
    ]);
    expect(meaningParts('Praise[1] to the Lord[2] [3] of all', notes)).toEqual([
      { text: 'Praise' },
      { mark: '1' },
      { text: ' to the Lord' },
      { mark: '2' },
      { text: ' [3] of all' },
    ]);
  });

  it('keeps a note without numbers whole', () => {
    expect(parseFootnotes('A plain note.')).toEqual([{ mark: '', text: 'A plain note.' }]);
    expect(parseFootnotes('')).toEqual([]);
  });
});

describe('divisions', () => {
  it('has 7 manzils and 60 hizbs of four quarters', () => {
    const { manzils, quarters } = parseTanzilMetadata(readFileSync(new URL('../data/quran-data.xml.txt', import.meta.url), 'utf8'));
    expect(manzils.map((m) => m.surah)).toEqual([1, 5, 10, 17, 26, 37, 50]);
    expect(quarters).toHaveLength(HIZB_COUNT * 4);
  });
});
