/**
 * Adapter for the Quran Foundation Content API v4. Server side only: it holds the client secret.
 *
 * Only endpoints confirmed against the published OpenAPI spec are implemented:
 * /chapters, /chapters/{id}, /verses/by_chapter/{n}, /verses/by_page/{n},
 * /resources/chapter_reciters, /chapter_recitations/{reciter}/{chapter},
 * /resources/sync, /resources/snapshots/chapter_recitations/{id},
 * /resources/tafsirs, /tafsirs/{resource}/by_ayah/{ayah_key}, /chapters/{id}/info,
 * /resources/recitations, /recitations/{id}/by_chapter/{n}, /hadith_references/by_ayah/{key}/hadiths
 * and /answers/by_ayah/{key}.
 * Word-by-word meanings and the Indo-Pak script come from /verses/by_chapter/{n} with words=true
 * and fields=text_indopak.
 * Audio needs the content.audio.read scope, sync content.sync.read, tafsir content.tafsirs.read.
 * Hadith and answers are fetched with tokens of their own scope (content.hadith.read,
 * content.answers.read), so credentials without those scopes lose only those features.
 * https://github.com/quran/qf-api-docs/blob/main/openAPI/content/v4.json
 *
 * Developer terms: responses must not be stored longer than one week, and offline
 * copies may only be built through Content Sync.
 */
import { z } from 'zod';
import { completeTimings, verifiedWordTimings, type TimingRow, type Reciter, type RecitationSync, type SurahAudio } from './audio';
import { ContentError, type Ayah, type AyahQuery, type Page, type QuranContentProvider, type Surah } from './provider';
import {
  HADITH_PER_PAGE,
  QUESTIONS_PER_PAGE,
  type AyahRecitation,
  type HadithPage,
  type QuestionPage,
  type SurahAyahAudio,
  type SurahInfo,
} from './study';
import { ayahCount } from './reference';
import { tafsirBlocks, type Tafsir, type TafsirSource } from './tafsir';
import type { Script, SurahScript, SurahWords } from './words';

const HOSTS = {
  prelive: { auth: 'https://prelive-oauth2.quran.foundation', api: 'https://apis-prelive.quran.foundation' },
  production: { auth: 'https://oauth2.quran.foundation', api: 'https://apis.quran.foundation' },
} as const;

export interface QuranFoundationConfig {
  clientId: string;
  clientSecret: string;
  environment: keyof typeof HOSTS;
  /** Space separated. Granular apps use "content.quran.read"; older credentials use "content". */
  scope?: string;
  fetch?: typeof fetch;
  now?: () => number;
}

const tokenSchema = z.object({ access_token: z.string().min(1), expires_in: z.number().positive() });

const chapterSchema = z.object({
  id: z.number().int(),
  revelation_place: z.string(),
  name_simple: z.string(),
  name_arabic: z.string(),
  verses_count: z.number().int(),
  pages: z.tuple([z.number().int(), z.number().int()]),
  translated_name: z.object({ name: z.string() }),
});

const verseSchema = z.object({
  verse_key: z.string().regex(/^\d{1,3}:\d{1,3}$/),
  verse_number: z.number().int(),
  juz_number: z.number().int(),
  page_number: z.number().int(),
  text_uthmani: z.string().min(1),
  translations: z
    .array(z.object({ resource_id: z.number().int(), resource_name: z.string().optional(), text: z.string() }))
    .optional(),
});

const versesSchema = z.object({
  verses: z.array(verseSchema),
  pagination: z.object({ next_page: z.number().int().nullable() }),
});

const wordRowSchema = z.object({
  position: z.number().int().positive(),
  char_type_name: z.string().nullish(),
  text_uthmani: z.string().nullish(),
  text: z.string().nullish(),
  translation: z.object({ text: z.string().nullish() }).nullish(),
  transliteration: z.object({ text: z.string().nullish() }).nullish(),
});

const wordVersesSchema = z.object({
  verses: z.array(
    z.object({
      verse_key: z.string().regex(/^\d{1,3}:\d{1,3}$/),
      text_indopak: z.string().nullish(),
      words: z.array(wordRowSchema).optional(),
    }),
  ),
  pagination: z.object({ next_page: z.number().int().nullable() }),
});

const tafsirsSchema = z.object({
  tafsirs: z.array(
    z.object({
      id: z.number().int().positive(),
      name: z.string().min(1),
      author_name: z.string().nullish(),
      language_name: z.string(),
      translated_name: z.object({ name: z.string().nullish() }).nullish(),
    }),
  ),
});

const ayahTafsirSchema = z.object({
  tafsir: z.object({
    resource_id: z.number().int(),
    resource_name: z.string(),
    verses: z.record(z.string().regex(/^\d{1,3}:\d{1,3}$/), z.unknown()),
    text: z.string().nullable(),
  }),
});

const audioUrl = z.url({ protocol: /^https$/ });

const recitersSchema = z.object({
  reciters: z.array(
    z.object({
      id: z.number().int().positive(),
      name: z.string().min(1),
      style: z.object({ name: z.string().nullish() }).nullish(),
      translated_name: z.object({ name: z.string().nullish() }).nullish(),
    }),
  ),
});

const timestampSchema = z.object({
  verse_key: z.string(),
  timestamp_from: z.number(),
  timestamp_to: z.number(),
  segments: z.unknown().optional(),
});

const chapterAudioSchema = z.object({
  audio_file: z.object({
    chapter_id: z.number().int(),
    audio_url: audioUrl,
    timestamps: z.array(z.unknown()).nullish(),
  }),
});

const syncSchema = z.object({
  sync: z.object({
    has_more: z.boolean(),
    next_page_url: z.string().nullable(),
    next_sync_token: z.string().nullable(),
    mutations: z.array(z.unknown()),
  }),
});

const snapshotSchema = z.object({
  records: z.array(z.looseObject({ record_type: z.string() })),
});
const fileRecord = z.object({ chapter_id: z.number().int().min(1).max(114), audio_url: audioUrl });
const segmentRecord = z.object({
  chapter_id: z.number().int().min(1).max(114),
  // Content Sync leaves verse_number null for some recitations; verse_key ("108:1") still names the ayah.
  verse_number: z.number().int().positive().nullish(),
  verse_key: z.string().nullish(),
  timestamp_from: z.number(),
  timestamp_to: z.number(),
  segments: z.unknown().optional(),
});

const surahInfoSchema = z.object({
  chapter_info: z
    .object({
      chapter_id: z.number().int(),
      language_name: z.string().nullish(),
      short_text: z.string().nullish(),
      source: z.string().nullish(),
      text: z.string().nullish(),
    })
    .nullable(),
});

const recitationsSchema = z.object({
  recitations: z.array(
    z.object({
      id: z.number().int().positive(),
      reciter_name: z.string().min(1),
      style: z.string().nullish(),
      translated_name: z.object({ name: z.string().nullish() }).nullish(),
    }),
  ),
});

const ayahFilesSchema = z.object({
  audio_files: z.array(z.object({ verse_key: z.string().regex(/^\d{1,3}:\d{1,3}$/), url: z.string().min(1) })),
  pagination: z.object({ next_page: z.number().int().nullable() }),
});

/** Ayah files are given relative to the provider's verse audio host. */
export const VERSE_AUDIO_HOST = 'https://verses.quran.foundation/';

const hadithsSchema = z.object({
  hadiths: z.array(
    z.object({
      urn: z.number().int(),
      name: z.string().nullish(),
      collection: z.string().nullish(),
      hadithNumber: z.string().nullish(),
      hadith: z.array(
        z.object({
          lang: z.string(),
          chapterTitle: z.string().nullish(),
          body: z.string().nullish(),
          grades: z.array(z.object({ graded_by: z.string().nullish(), grade: z.string().nullish() })).nullish(),
        }),
      ),
    }),
  ),
  page: z.number().int().nullish(),
  has_more: z.boolean().nullish(),
  direction: z.string().nullish(),
});

const questionsSchema = z.object({
  questions: z.array(
    z.object({
      id: z.union([z.string(), z.number()]),
      body: z.string().nullish(),
      type: z.string().nullish(),
      ranges: z.array(z.string()).nullish(),
      references: z.array(z.string()).nullish(),
      status: z.string().nullish(),
      answers: z
        .array(z.object({ body: z.string().nullish(), answeredBy: z.string().nullish(), status: z.string().nullish() }))
        .nullish(),
    }),
  ),
  totalCount: z.number().int().nullish(),
});

/** Whether a range such as "2:255" or "2:255-257" includes the ayah. */
export function rangeCovers(range: string, surah: number, ayah: number): boolean {
  const m = /^(\d{1,3}):(\d{1,3})(?:-(?:(\d{1,3}):)?(\d{1,3}))?$/.exec(range.trim());
  if (!m) return false;
  const from = [Number(m[1]), Number(m[2])] as const;
  const to = m[4] ? ([m[3] ? Number(m[3]) : from[0], Number(m[4])] as const) : from;
  const at = surah * 1000 + ayah;
  return at >= from[0] * 1000 + from[1] && at <= to[0] * 1000 + to[1];
}

const published = (status: string | null | undefined) => !status || status.toLowerCase() === 'published';

function segmentAyah(s: z.infer<typeof segmentRecord>): number | null {
  if (s.verse_number != null) return s.verse_number;
  const [, chapter, ayah] = /^(\d+):(\d+)$/.exec(s.verse_key ?? '') ?? [];
  return Number(chapter) === s.chapter_id ? Number(ayah) : null;
}

export class QuranFoundationProvider implements QuranContentProvider {
  readonly id = 'quran-foundation';
  readonly attribution = 'Content provided by Quran Foundation';
  /** Access tokens by scope; most calls share the configured one. */
  private tokens = new Map<string, { value: string; expiresAt: number }>();

  constructor(private readonly config: QuranFoundationConfig) {}

  async getSurahs(language = 'en'): Promise<Surah[]> {
    const data = await this.get('/chapters', { language }, z.object({ chapters: z.array(chapterSchema) }));
    return data.chapters.map(toSurah);
  }

  async getSurah(surah: number, language = 'en'): Promise<Surah> {
    const data = await this.get(`/chapters/${surah}`, { language }, z.object({ chapter: chapterSchema }));
    return toSurah(data.chapter);
  }

  getAyahs(surah: number, query: AyahQuery = {}): Promise<Page<Ayah>> {
    return this.verses(`/verses/by_chapter/${surah}`, query);
  }

  getMushafPage(pageNumber: number, query: AyahQuery = {}): Promise<Page<Ayah>> {
    return this.verses(`/verses/by_page/${pageNumber}`, query);
  }

  /** Every ayah of a surah, word by word, with the meaning in one language. */
  async getWords(surah: number, language = 'en'): Promise<SurahWords> {
    const rows = await this.allVerses(surah, {
      words: 'true',
      word_fields: 'text_uthmani',
      language,
    });
    return {
      surah,
      language,
      ayahs: rows.map((verse) => ({
        ayah: verseNumber(surah, verse.verse_key),
        words: (verse.words ?? [])
          // The provider ends each ayah with its number as a pseudo word.
          .filter((w) => (w.char_type_name ?? 'word') === 'word')
          .map((w) => {
            const text = w.text_uthmani ?? w.text;
            if (!text) throw new ContentError('invalid_response', `Missing word text in ${verse.verse_key}`);
            return {
              position: w.position,
              text,
              translation: w.translation?.text?.trim() || null,
              transliteration: w.transliteration?.text?.trim() || null,
            };
          }),
      })),
    };
  }

  /** A surah's text in another script. Only Indo-Pak is offered besides the bundled Uthmani text. */
  async getScript(surah: number, script: Script): Promise<SurahScript> {
    if (script !== 'indopak') throw new ContentError('not_found', 'Script not offered');
    const rows = await this.allVerses(surah, { fields: 'text_indopak' });
    const verses = rows.map((verse) => {
      if (!verse.text_indopak) throw new ContentError('invalid_response', `Missing Indo-Pak text in ${verse.verse_key}`);
      return verse.text_indopak;
    });
    return { surah, script, verses };
  }

  /** All verses of a surah, following pages, checked to be complete and in order. */
  private async allVerses(surah: number, params: Record<string, string>) {
    const count = ayahCount(surah);
    if (count === undefined) throw new ContentError('not_found', 'No such surah');
    const rows: z.infer<typeof wordVersesSchema>['verses'] = [];
    let page: number | null = 1;
    // A surah has at most 286 ayahs: six pages of 50. Never follow more than that.
    for (let guard = 0; page !== null && guard < 8; guard++) {
      const data: z.infer<typeof wordVersesSchema> = await this.get(
        `/verses/by_chapter/${surah}`,
        { ...params, page: String(page), per_page: '50' },
        wordVersesSchema,
      );
      rows.push(...data.verses);
      page = data.pagination.next_page;
    }
    if (rows.length !== count || rows.some((r, i) => verseNumber(surah, r.verse_key) !== i + 1)) {
      throw new ContentError('invalid_response', `Incomplete verses for surah ${surah}`);
    }
    return rows;
  }

  async getTafsirs(language = 'en'): Promise<TafsirSource[]> {
    const data = await this.get('/resources/tafsirs', { language }, tafsirsSchema);
    return data.tafsirs.map((t) => ({
      id: t.id,
      name: t.translated_name?.name || t.name,
      author: t.author_name || null,
      language: t.language_name.toLowerCase(),
    }));
  }

  async getTafsir(source: number, surah: number, ayah: number): Promise<Tafsir> {
    const key = `${surah}:${ayah}`;
    const { tafsir } = await this.get(`/tafsirs/${source}/by_ayah/${key}`, {}, ayahTafsirSchema);
    const verses = Object.keys(tafsir.verses);
    // Commentary shown under the wrong ayah would be worse than none.
    if (tafsir.resource_id !== source || !verses.includes(key)) {
      throw new ContentError('invalid_response', 'Provider returned a different tafsir or ayah');
    }
    const number = (k: string) => Number(k.split(':')[0]) * 1000 + Number(k.split(':')[1]);
    return {
      sourceId: source,
      sourceName: tafsir.resource_name,
      verses: verses.sort((a, b) => number(a) - number(b)),
      blocks: tafsirBlocks(tafsir.text ?? ''),
    };
  }

  async getReciters(language = 'en'): Promise<Reciter[]> {
    const data = await this.get('/resources/chapter_reciters', { language }, recitersSchema);
    return data.reciters.map((r) => ({
      id: r.id,
      name: r.translated_name?.name || r.name,
      style: r.style?.name || null,
    }));
  }

  async getSurahAudio(reciter: number, surah: number): Promise<SurahAudio> {
    const { audio_file } = await this.get(
      `/chapter_recitations/${reciter}/${surah}`,
      { segments: 'true' },
      chapterAudioSchema,
    );
    if (audio_file.chapter_id !== surah) {
      throw new ContentError('invalid_response', 'Provider returned audio for a different surah');
    }
    // As in sync: a bad timing row costs the timings, never the audio.
    const rows = (audio_file.timestamps ?? []).flatMap((row) => {
      const t = timestampSchema.safeParse(row);
      if (!t.success) return [];
      const [chapter, ayah] = t.data.verse_key.split(':').map(Number);
      return [{ ayah: chapter === surah ? ayah! : 0, from: t.data.timestamp_from, to: t.data.timestamp_to, segments: t.data.segments }];
    });
    return timedAudio(surah, audio_file.audio_url, rows);
  }

  async syncRecitation(reciter: number, syncToken?: string): Promise<RecitationSync> {
    const resources = `chapter_recitations:${reciter}`;
    let page = await this.get(
      '/resources/sync',
      syncToken ? { resources, sync_token: syncToken } : { resources, bootstrap: 'true' },
      syncSchema,
    );
    let changes = page.sync.mutations.length;
    for (let pages = 1; page.sync.has_more; pages++) {
      // Follow only the sync path itself, on the same host.
      const next = page.sync.next_page_url;
      if (!next?.startsWith('/api/v4/resources/sync?') || pages > 50) {
        throw new ContentError('invalid_response', 'Unexpected sync page');
      }
      const query = Object.fromEntries(new URLSearchParams(next.slice(next.indexOf('?') + 1)));
      page = await this.get('/resources/sync', query, syncSchema);
      changes += page.sync.mutations.length;
    }
    const token = page.sync.next_sync_token;
    if (!token) throw new ContentError('invalid_response', 'Sync finished without a token');
    if (syncToken && changes === 0) return { syncToken: token, surahs: null };
    // Any change replaces the whole copy: simpler than applying rows, and cannot drift.
    return { syncToken: token, surahs: await this.recitationSnapshot(reciter) };
  }

  private async recitationSnapshot(reciter: number): Promise<Record<string, SurahAudio>> {
    const { records } = await this.get(`/resources/snapshots/chapter_recitations/${reciter}`, {}, snapshotSchema);
    const files = new Map<number, z.infer<typeof fileRecord>>();
    const rows = new Map<number, TimingRow[]>();
    for (const record of records) {
      if (record.record_type === 'chapter_audio_file') {
        const file = fileRecord.safeParse(record);
        if (!file.success) throw new ContentError('invalid_response', 'Unexpected audio file record');
        files.set(file.data.chapter_id, file.data);
      } else if (record.record_type === 'audio_segment') {
        const s = segmentRecord.safeParse(record);
        // A bad timing row must not block downloads: its surah just ends up without complete timings.
        const ayah = s.success ? segmentAyah(s.data) : null;
        if (!s.success || ayah === null) continue;
        const list = rows.get(s.data.chapter_id) ?? [];
        list.push({ ayah, from: s.data.timestamp_from, to: s.data.timestamp_to, segments: s.data.segments });
        rows.set(s.data.chapter_id, list);
      }
    }
    return Object.fromEntries(
      [...files].map(([surah, file]) => [String(surah), timedAudio(surah, file.audio_url, rows.get(surah) ?? [])]),
    );
  }

  /** The surah's introduction in the language, or in English when the language has none. */
  async getSurahInfo(surah: number, language = 'en'): Promise<SurahInfo> {
    const { chapter_info: info } = await this.get(`/chapters/${surah}/info`, { language }, surahInfoSchema);
    if (!info) throw new ContentError('not_found', 'No introduction for this surah');
    if (info.chapter_id !== surah) throw new ContentError('invalid_response', 'Provider returned a different surah');
    const blocks = tafsirBlocks(info.text ?? '');
    const summary = tafsirBlocks(info.short_text ?? '').map((b) => b.text).join(' ');
    if (!blocks.length && !summary) throw new ContentError('not_found', 'No introduction for this surah');
    return { surah, summary, blocks, source: info.source?.trim() ?? '', language: (info.language_name ?? language).toLowerCase() };
  }

  async getAyahRecitations(language = 'en'): Promise<AyahRecitation[]> {
    const data = await this.get('/resources/recitations', { language }, recitationsSchema);
    return data.recitations.map((r) => ({
      id: r.id,
      name: r.translated_name?.name || r.reciter_name,
      style: r.style || null,
    }));
  }

  /** One file per ayah for a whole surah, in order, checked to be complete. */
  async getAyahAudio(recitation: number, surah: number): Promise<SurahAyahAudio> {
    const count = ayahCount(surah);
    if (count === undefined) throw new ContentError('not_found', 'No such surah');
    const files = new Map<number, string>();
    let page: number | null = 1;
    for (let guard = 0; page !== null && guard < 8; guard++) {
      const data: z.infer<typeof ayahFilesSchema> = await this.get(
        `/recitations/${recitation}/by_chapter/${surah}`,
        { page: String(page), per_page: '50' },
        ayahFilesSchema,
      );
      for (const file of data.audio_files) files.set(verseNumber(surah, file.verse_key), audioAddress(file.url));
      page = data.pagination.next_page;
    }
    const urls = Array.from({ length: count }, (_, i) => files.get(i + 1));
    if (files.size !== count || urls.some((u) => !u)) {
      throw new ContentError('invalid_response', `Incomplete ayah audio for surah ${surah}`);
    }
    return { recitation, surah, urls: urls as string[] };
  }

  /** Hadith that cite the ayah, with their text in the language where the provider has it. */
  async getHadiths(surah: number, ayah: number, language = 'en', page = 1): Promise<HadithPage> {
    const data = await this.get(
      `/hadith_references/by_ayah/${surah}:${ayah}/hadiths`,
      { language, page: String(page), limit: String(HADITH_PER_PAGE) },
      hadithsSchema,
      'content.hadith.read',
    );
    const items = data.hadiths.flatMap((h) => {
      const text = h.hadith.find((x) => x.lang === language) ?? h.hadith.find((x) => x.lang === 'en') ?? h.hadith[0];
      const blocks = tafsirBlocks(text?.body ?? '');
      if (!text || !blocks.length) return [];
      const rtl = text.lang === 'ar' || text.lang === 'ur';
      return [
        {
          urn: h.urn,
          collection: h.name?.trim() || h.collection?.trim() || '',
          number: h.hadithNumber?.trim() ?? '',
          chapter: text.chapterTitle?.trim() || null,
          blocks,
          grades: (text.grades ?? []).flatMap((g) => (g.grade ? [{ by: g.graded_by?.trim() ?? '', grade: g.grade.trim() }] : [])),
          direction: rtl ? ('rtl' as const) : ('ltr' as const),
        },
      ];
    });
    return { items, page: data.page ?? page, hasMore: Boolean(data.has_more) };
  }

  /** Published questions about the ayah with their published answers. Questions about other ayahs are dropped. */
  async getQuestions(surah: number, ayah: number, language = 'en', page = 1): Promise<QuestionPage> {
    const data = await this.get(
      `/answers/by_ayah/${surah}:${ayah}`,
      { language, page: String(page), pageSize: String(QUESTIONS_PER_PAGE) },
      questionsSchema,
      'content.answers.read',
    );
    const plain = (html: string | null | undefined) =>
      tafsirBlocks(html ?? '')
        .map((b) => b.text)
        .join(' ');
    const items = data.questions.flatMap((q) => {
      const ranges = q.ranges ?? [];
      if (!published(q.status)) return [];
      if (ranges.length && !ranges.some((r) => rangeCovers(r, surah, ayah))) return [];
      const question = plain(q.body);
      const answers = (q.answers ?? []).flatMap((a) => {
        const blocks = tafsirBlocks(a.body ?? '');
        return published(a.status) && blocks.length ? [{ blocks, by: a.answeredBy?.trim() || null }] : [];
      });
      if (!question || !answers.length) return [];
      return [
        { id: String(q.id), question, type: q.type ?? null, ranges, references: q.references ?? [], answers },
      ];
    });
    const total = data.totalCount ?? items.length;
    return { items, page, total, hasMore: page * QUESTIONS_PER_PAGE < total };
  }

  private async verses(path: string, query: AyahQuery): Promise<Page<Ayah>> {
    const params: Record<string, string> = {
      fields: 'text_uthmani',
      page: String(query.page ?? 1),
      per_page: String(Math.min(query.perPage ?? 50, 50)),
    };
    if (query.translationIds?.length) params.translations = query.translationIds.join(',');
    const data = await this.get(path, params, versesSchema);
    return { items: data.verses.map(toAyah), nextPage: data.pagination.next_page };
  }

  /**
   * Credentials on the old single "content" scope cover everything. Granular credentials ask for an extra
   * scope in a token of its own, so a scope the server lacks fails only the calls that need it.
   */
  private scopeFor(extra?: string): string {
    const base = this.config.scope ?? 'content.quran.read';
    if (!extra) return base;
    const granted = base.split(/\s+/);
    return granted.includes('content') || granted.includes('content.read') || granted.includes(extra) ? base : extra;
  }

  private async accessToken(scope: string): Promise<string> {
    const now = this.config.now?.() ?? Date.now();
    const held = this.tokens.get(scope);
    if (held && held.expiresAt > now) return held.value;

    const response = await this.request(`${HOSTS[this.config.environment].auth}/oauth2/token`, {
      method: 'POST',
      headers: {
        authorization: `Basic ${btoa(`${this.config.clientId}:${this.config.clientSecret}`)}`,
        'content-type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({
        grant_type: 'client_credentials',
        scope,
      }).toString(),
    });
    if (!response.ok) {
      // A scope these credentials were never granted, as opposed to the provider being down.
      const refused = scope !== this.scopeFor() && [400, 401, 403].includes(response.status);
      throw new ContentError(refused ? 'forbidden' : 'unavailable', `Token request failed (${response.status})`);
    }
    const parsed = tokenSchema.safeParse(await response.json());
    if (!parsed.success) throw new ContentError('invalid_response', 'Unexpected token response');
    // Renew 30 seconds early.
    const token = { value: parsed.data.access_token, expiresAt: now + (parsed.data.expires_in - 30) * 1000 };
    this.tokens.set(scope, token);
    return token.value;
  }

  private async get<T>(path: string, params: Record<string, string>, schema: z.ZodType<T>, extraScope?: string): Promise<T> {
    const url = `${HOSTS[this.config.environment].api}/content/api/v4${path}?${new URLSearchParams(params)}`;
    const scope = this.scopeFor(extraScope);
    const call = async () =>
      this.request(url, {
        headers: { 'x-auth-token': await this.accessToken(scope), 'x-client-id': this.config.clientId },
      });

    let response = await call();
    if (response.status === 401) {
      // Retry once with a fresh token, never loop.
      this.tokens.delete(scope);
      response = await call();
    }
    if (response.status === 403) throw new ContentError('forbidden', 'These credentials may not read this content');
    if (response.status === 404) throw new ContentError('not_found', 'Content not found');
    if (response.status === 410) throw new ContentError('sync_expired', 'Sync checkpoint expired');
    if (response.status === 429) throw new ContentError('rate_limited', 'Content provider rate limit reached');
    if (!response.ok) throw new ContentError('unavailable', `Content request failed (${response.status})`);

    const parsed = schema.safeParse(await response.json().catch(() => null));
    if (!parsed.success) throw new ContentError('invalid_response', 'Content did not match the expected shape');
    return parsed.data;
  }

  private async request(url: string, init: RequestInit): Promise<Response> {
    const doFetch = this.config.fetch ?? fetch;
    try {
      return await doFetch(url, { ...init, signal: AbortSignal.timeout(10_000) });
    } catch {
      throw new ContentError('unavailable', 'Content provider unreachable');
    }
  }
}

function verseNumber(surah: number, key: string): number {
  const [chapter, ayah] = key.split(':').map(Number) as [number, number];
  if (chapter !== surah) throw new ContentError('invalid_response', `Verse ${key} is not in surah ${surah}`);
  return ayah;
}

/** Absolute HTTPS address for an ayah file, which the provider may give relative to its audio host. */
export function audioAddress(url: string): string {
  const address = url.startsWith('//') ? `https:${url}` : /^https?:\/\//.test(url) ? url : `${VERSE_AUDIO_HOST}${url.replace(/^\/+/, '')}`;
  if (!address.startsWith('https://')) throw new ContentError('invalid_response', 'Audio address is not HTTPS');
  return address;
}

function toSurah(chapter: z.infer<typeof chapterSchema>): Surah {
  if (ayahCount(chapter.id) !== chapter.verses_count) {
    throw new ContentError('invalid_response', `Ayah count mismatch for surah ${chapter.id}`);
  }
  return {
    number: chapter.id,
    nameArabic: chapter.name_arabic,
    nameSimple: chapter.name_simple,
    nameTranslated: chapter.translated_name.name,
    revelationPlace: chapter.revelation_place,
    ayahCount: chapter.verses_count,
    pages: chapter.pages,
  };
}

function toAyah(verse: z.infer<typeof verseSchema>): Ayah {
  const [surah, ayah] = verse.verse_key.split(':').map(Number) as [number, number];
  const count = ayahCount(surah);
  if (count === undefined || ayah < 1 || ayah > count || ayah !== verse.verse_number) {
    throw new ContentError('invalid_response', `Invalid verse key ${verse.verse_key}`);
  }
  return {
    key: verse.verse_key,
    surah,
    ayah,
    textUthmani: verse.text_uthmani,
    juz: verse.juz_number,
    page: verse.page_number,
    translations: (verse.translations ?? []).map((t) => ({
      sourceId: t.resource_id,
      sourceName: t.resource_name ?? '',
      text: t.text,
    })),
  };
}

function timedAudio(surah: number, url: string, rows: TimingRow[]): SurahAudio {
  const timings = completeTimings(surah, rows);
  const wordTimings = timings ? verifiedWordTimings(rows, timings) : undefined;
  return { url, timings, ...(wordTimings && { wordTimings }) };
}
