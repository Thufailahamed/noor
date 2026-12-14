import { describe, expect, it, vi } from 'vitest';
import {
  AYAH_COUNTS,
  QuranFoundationProvider,
  SURAH_COUNT,
  TOTAL_AYAHS,
  ayahAt,
  completeTimings,
  isValidAyah, tafsirBlocks } from '../src';

describe('reference metadata', () => {
  it('has 114 surahs and 6236 ayahs', () => {
    expect(AYAH_COUNTS).toHaveLength(SURAH_COUNT);
    expect(AYAH_COUNTS.reduce((a, b) => a + b, 0)).toBe(TOTAL_AYAHS);
  });

  it('rejects out of range references', () => {
    expect(isValidAyah(2, 286)).toBe(true);
    expect(isValidAyah(2, 287)).toBe(false);
    expect(isValidAyah(0, 1)).toBe(false);
    expect(isValidAyah(115, 1)).toBe(false);
    expect(isValidAyah(1, 1.5)).toBe(false);
  });
});

// Fixtures use placeholder strings on purpose: no Quran text is typed into this repository.
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const token = () => json({ access_token: 't', expires_in: 3600 });
const verse = (over: object = {}) => ({
  verse_key: '1:1',
  verse_number: 1,
  juz_number: 1,
  page_number: 1,
  text_uthmani: 'FIXTUREِّ',
  ...over,
});
const provider = (fetch: typeof globalThis.fetch) =>
  new QuranFoundationProvider({ clientId: 'id', clientSecret: 'secret', environment: 'prelive', fetch });

describe('QuranFoundationProvider', () => {
  it('authenticates, reuses the token, and passes text through unchanged', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (url) =>
      String(url).includes('/oauth2/token') ? token() : json({ verses: [verse()], pagination: { next_page: null } }),
    );
    const p = provider(fetch);
    const first = await p.getAyahs(1, { translationIds: [131] });
    await p.getAyahs(1);

    expect(first.items[0]?.textUthmani).toBe('FIXTUREِّ');
    expect(fetch).toHaveBeenCalledTimes(3);
    const [url, init] = fetch.mock.calls[1]!;
    expect(String(url)).toContain('https://apis-prelive.quran.foundation/content/api/v4/verses/by_chapter/1?');
    expect(String(url)).toContain('translations=131');
    expect(init?.headers).toMatchObject({ 'x-auth-token': 't', 'x-client-id': 'id' });
  });

  it('retries exactly once on 401', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (url) =>
      String(url).includes('/oauth2/token') ? token() : json({}, 401),
    );
    await expect(provider(fetch).getSurahs()).rejects.toMatchObject({ code: 'unavailable' });
    expect(fetch).toHaveBeenCalledTimes(4);
  });

  it('rejects a verse key that does not exist', async () => {
    const fetch = vi.fn<typeof globalThis.fetch>(async (url) =>
      String(url).includes('/oauth2/token')
        ? token()
        : json({ verses: [verse({ verse_key: '1:8', verse_number: 8 })], pagination: { next_page: null } }),
    );
    await expect(provider(fetch).getAyahs(1)).rejects.toMatchObject({ code: 'invalid_response' });
  });

  it('maps network failure and rate limits', async () => {
    const down = provider(async () => Promise.reject(new Error('offline')));
    await expect(down.getSurahs()).rejects.toMatchObject({ code: 'unavailable' });

    const limited = provider(async (url) => (String(url).includes('/oauth2/token') ? token() : json({}, 429)));
    await expect(limited.getSurahs()).rejects.toMatchObject({ code: 'rate_limited' });
  });
});

describe('recitation', () => {
  const stamps = (surah: number, count: number) =>
    Array.from({ length: count }, (_, i) => ({
      verse_key: `${surah}:${i + 1}`,
      timestamp_from: i * 1000,
      timestamp_to: (i + 1) * 1000,
    }));
  const upstream = (routes: (url: URL) => Response) =>
    vi.fn<typeof globalThis.fetch>(async (url) =>
      String(url).includes('/oauth2/token') ? token() : routes(new URL(String(url))),
    );

  it('maps a surah file and drops timings that do not cover every ayah', async () => {
    const file = (count: number) =>
      json({
        audio_file: { chapter_id: 1, audio_url: 'https://audio.example/1.mp3', timestamps: stamps(1, count) },
      });
    const full = await provider(upstream(() => file(7))).getSurahAudio(5, 1);
    expect(full.timings).toHaveLength(7);
    expect((await provider(upstream(() => file(6))).getSurahAudio(5, 1)).timings).toBeNull();
    await expect(provider(upstream(() => file(7))).getSurahAudio(5, 2)).rejects.toMatchObject({
      code: 'invalid_response',
    });
  });

  it('still plays a surah whose timing row is malformed', async () => {
    const [first, ...rest] = stamps(1, 7);
    const fetch = upstream(() =>
      json({
        audio_file: {
          chapter_id: 1,
          audio_url: 'https://audio.example/1.mp3',
          timestamps: [{ ...first, timestamp_to: null }, ...rest],
        },
      }),
    );
    expect(await provider(fetch).getSurahAudio(5, 1)).toEqual({ url: 'https://audio.example/1.mp3', timings: null });
  });

  it('rejects an audio address that is not HTTPS', async () => {
    const fetch = upstream(() => json({ audio_file: { chapter_id: 1, audio_url: 'http://audio.example/1.mp3' } }));
    await expect(provider(fetch).getSurahAudio(5, 1)).rejects.toMatchObject({ code: 'invalid_response' });
  });

  const page = (over: object) =>
    json({ sync: { has_more: false, next_page_url: null, next_sync_token: 'next', mutations: [], ...over } });
  const snapshot = () =>
    json({
      records: [
        { record_type: 'chapter_audio_file', chapter_id: 1, audio_url: 'https://audio.example/1.mp3' },
        ...stamps(1, 7).map((s, i) => ({ record_type: 'audio_segment', chapter_id: 1, verse_number: i + 1, ...s })),
      ],
    });

  it('takes a full copy on the first sync, following pages', async () => {
    const fetch = upstream((url) => {
      if (url.pathname.includes('/snapshots/')) return snapshot();
      return url.searchParams.has('cursor')
        ? page({ mutations: [{}] })
        : page({ has_more: true, next_page_url: '/api/v4/resources/sync?cursor=c', next_sync_token: null });
    });
    const result = await provider(fetch).syncRecitation(5);
    expect(result.syncToken).toBe('next');
    expect(result.surahs?.['1']?.timings).toHaveLength(7);
    expect(String(fetch.mock.calls[1]![0])).toContain('resources=chapter_recitations%3A5&bootstrap=true');
  });

  it('downloads nothing when a later sync has no changes', async () => {
    const fetch = upstream(() => page({}));
    expect(await provider(fetch).syncRecitation(5, 'old')).toEqual({ syncToken: 'next', surahs: null });
    expect(fetch.mock.calls.some(([url]) => String(url).includes('/snapshots/'))).toBe(false);
  });

  it('reports an expired checkpoint, and will not follow a foreign page address', async () => {
    await expect(provider(upstream(() => json({}, 410))).syncRecitation(5, 'old')).rejects.toMatchObject({
      code: 'sync_expired',
    });
    const fetch = upstream(() => page({ has_more: true, next_page_url: 'https://evil.example/x' }));
    await expect(provider(fetch).syncRecitation(5)).rejects.toMatchObject({ code: 'invalid_response' });
  });

  it('keeps the copy when a timing row is malformed, dropping only that surah’s timings', async () => {
    const fetch = upstream((url) => {
      if (!url.pathname.includes('/snapshots/')) return page({});
      const rows = (surah: number, ayahs: number) =>
        stamps(surah, ayahs).map((s, i) => ({ record_type: 'audio_segment', chapter_id: surah, verse_number: i + 1, ...s }));
      const bad = rows(108, 3);
      Object.assign(bad[1]!, { timestamp_from: null });
      return json({
        records: [
          { record_type: 'chapter_audio_file', chapter_id: 1, audio_url: 'https://audio.example/1.mp3' },
          { record_type: 'chapter_audio_file', chapter_id: 108, audio_url: 'https://audio.example/108.mp3' },
          ...rows(1, 7),
          ...bad,
        ],
      });
    });
    const { surahs } = await provider(fetch).syncRecitation(5);
    expect(surahs?.['1']?.timings).toHaveLength(7);
    expect(surahs?.['108']).toEqual({ url: 'https://audio.example/108.mp3', timings: null });
  });

  it('reads the ayah from verse_key when verse_number is null', async () => {
    const fetch = upstream((url) => {
      if (!url.pathname.includes('/snapshots/')) return page({});
      return json({
        records: [
          { record_type: 'chapter_audio_file', chapter_id: 108, audio_url: 'https://audio.example/108.mp3' },
          ...stamps(108, 3).map((s) => ({
            record_type: 'audio_segment',
            chapter_id: 108,
            verse_number: null,
            ...s,
          })),
        ],
      });
    });
    const { surahs } = await provider(fetch).syncRecitation(5);
    expect(surahs?.['108']?.timings).toHaveLength(3);
  });

  it('finds the ayah for a time', () => {
    const timings = completeTimings(108, [1, 2, 3].map((ayah) => ({ ayah, from: ayah * 1000, to: ayah * 1000 + 900 })));
    expect([0, 1000, 2500, 99_000].map((ms) => ayahAt(timings!, ms))).toEqual([1, 1, 2, 3]);
  });
});

describe('tafsir', () => {
  const upstream = (body: unknown) =>
    vi.fn<typeof globalThis.fetch>(async (url) => (String(url).includes('/oauth2/token') ? token() : json(body)));
  const response = (over: object = {}) => ({
    tafsir: { resource_id: 9, resource_name: 'Work', verses: { '1:2': { id: 2 }, '1:1': { id: 1 } }, text: '<p>a</p>', ...over },
  });

  it('keeps every word and drops the markup', () => {
    const html = '<h2>Title</h2>\n<p>One <span style="x">tw</span>o&nbsp;&amp;&#32;three</p><script>no()</script><!-- no -->tail<br/>end';
    expect(tafsirBlocks(html)).toEqual([
      { kind: 'heading', text: 'Title' },
      { kind: 'text', text: 'One two & three' },
      { kind: 'text', text: 'tail' },
      { kind: 'text', text: 'end' },
    ]);
    expect(tafsirBlocks('')).toEqual([]);
  });

  it('returns the covered ayahs in order, and refuses another ayah or work', async () => {
    const fetch = upstream(response());
    expect(await provider(fetch).getTafsir(9, 1, 2)).toMatchObject({ verses: ['1:1', '1:2'], blocks: [{ text: 'a' }] });
    expect(String(fetch.mock.calls[1]![0])).toContain('/content/api/v4/tafsirs/9/by_ayah/1:2');
    await expect(provider(upstream(response())).getTafsir(9, 1, 3)).rejects.toMatchObject({ code: 'invalid_response' });
    await expect(provider(upstream(response())).getTafsir(8, 1, 1)).rejects.toMatchObject({ code: 'invalid_response' });
  });
});
