import {
  ContentError,
  QURANENC,
  QuranFoundationProvider,
  SCRIPTS,
  TRANSLATIONS,
  isValidAyah,
  wordLanguage,
  translationPath,
  type QuranContentProvider,
} from '@noor/quran-content';
import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv, Env } from '../env';
import { ApiError, notFound, readQuery } from '../http';

/** The provider's terms cap storage at one week. Stay well under it. */
export const CONTENT_CACHE_TTL_SECONDS = 24 * 60 * 60;

let cached: { key: string; provider: QuranContentProvider } | undefined;

function providerFor(env: Env): QuranContentProvider {
  if (!env.QF_CLIENT_ID || !env.QF_CLIENT_SECRET) {
    throw new ApiError(503, 'content_not_configured', 'Quran content is not available on this server yet');
  }
  const key = `${env.QF_ENVIRONMENT}:${env.QF_CLIENT_ID}:${env.QF_SCOPE}`;
  if (cached?.key !== key) {
    cached = {
      key,
      provider: new QuranFoundationProvider({
        clientId: env.QF_CLIENT_ID,
        clientSecret: env.QF_CLIENT_SECRET,
        environment: env.QF_ENVIRONMENT,
        scope: env.QF_SCOPE,
      }),
    };
  }
  return cached.provider;
}

// forbidden: the server's credentials lack the scope, which only its operator can fix.
const STATUS = {
  not_found: 404,
  rate_limited: 503,
  unavailable: 503,
  invalid_response: 502,
  sync_expired: 410,
  forbidden: 503,
} as const;

async function fromProvider<T>(load: () => Promise<T>): Promise<T> {
  try {
    return await load();
  } catch (error) {
    if (error instanceof ContentError) throw new ApiError(STATUS[error.code], `content_${error.code}`, error.message);
    throw error;
  }
}

async function serve<T>(env: Env, cacheKey: string, load: (p: QuranContentProvider) => Promise<T>) {
  const provider = providerFor(env);
  const key = `quran:v1:${env.QF_ENVIRONMENT}:${cacheKey}`;
  const hit = await env.CACHE.get<{ data: T; retrievedAt: number }>(key, 'json');
  let entry = hit;
  if (!entry) {
    entry = { data: await fromProvider(() => load(provider)), retrievedAt: Date.now() };
    await env.CACHE.put(key, JSON.stringify(entry), { expirationTtl: CONTENT_CACHE_TTL_SECONDS });
  }
  return {
    data: entry.data,
    provenance: { provider: provider.id, attribution: provider.attribution, retrievedAt: entry.retrievedAt },
  };
}

/** Tafsir is cached like other content, well within the provider's one week limit. */
export const tafsirFor = (env: Env, source: number, surah: number, ayah: number) =>
  serve(env, `tafsir:${source}:${surah}:${ayah}`, (p) => p.getTafsir(source, surah, ayah));

const intParam = (value: string, max: number) => {
  const n = Number(value);
  if (!/^\d{1,3}$/.test(value) || n < 1 || n > max) throw notFound();
  return n;
};

const ayahQuery = z.object({
  language: z.string().regex(/^[a-z]{2,3}$/).default('en'),
  page: z.coerce.number().int().min(1).max(300).default(1),
  perPage: z.coerce.number().int().min(1).max(50).default(50),
  translations: z
    .string()
    .regex(/^\d{1,5}(,\d{1,5}){0,4}$/)
    .optional(),
});

const toQuery = (q: z.output<typeof ayahQuery>) => ({
  page: q.page,
  perPage: q.perPage,
  translationIds: q.translations?.split(',').map(Number),
});

export const quran = new Hono<AppEnv>();

quran.get('/surahs', async (c) => {
  const { language } = readQuery(c, ayahQuery);
  return c.json(await serve(c.env, `surahs:${language}`, (p) => p.getSurahs(language)));
});

quran.get('/surahs/:number', async (c) => {
  const surah = intParam(c.req.param('number'), 114);
  const { language } = readQuery(c, ayahQuery);
  return c.json(await serve(c.env, `surah:${surah}:${language}`, (p) => p.getSurah(surah, language)));
});

quran.get('/surahs/:number/ayahs', async (c) => {
  const surah = intParam(c.req.param('number'), 114);
  const q = readQuery(c, ayahQuery);
  const key = `ayahs:${surah}:${q.page}:${q.perPage}:${q.translations ?? ''}`;
  return c.json(await serve(c.env, key, (p) => p.getAyahs(surah, toQuery(q))));
});

// Word-by-word meanings for a whole surah. Held in the cache like other content, never longer than a day.
quran.get('/surahs/:number/words', async (c) => {
  const surah = intParam(c.req.param('number'), 114);
  const language = wordLanguage(readQuery(c, ayahQuery).language);
  return c.json(await serve(c.env, `words:${surah}:${language}`, (p) => p.getWords(surah, language)));
});

// The surah's introduction, in the language where the provider has one.
quran.get('/surahs/:number/info', async (c) => {
  const surah = intParam(c.req.param('number'), 114);
  const { language } = readQuery(c, ayahQuery);
  return c.json(await serve(c.env, `surah-info:${surah}:${language}`, (p) => p.getSurahInfo(surah, language)));
});

const scriptQuery = z.object({ script: z.enum(SCRIPTS) });

quran.get('/surahs/:number/script', async (c) => {
  const surah = intParam(c.req.param('number'), 114);
  const { script } = readQuery(c, scriptQuery);
  if (script === 'uthmani') throw notFound();
  return c.json(await serve(c.env, `script:${surah}:${script}`, (p) => p.getScript(surah, script)));
});

quran.get('/ayah/:surah/:ayah', async (c) => {
  const surah = intParam(c.req.param('surah'), 114);
  const ayah = intParam(c.req.param('ayah'), 286);
  if (!isValidAyah(surah, ayah)) throw notFound();
  const q = readQuery(c, ayahQuery);
  // With one verse per page, the page number is the ayah number.
  const key = `ayah:${surah}:${ayah}:${q.translations ?? ''}`;
  const result = await serve(c.env, key, async (p) => {
    const page = await p.getAyahs(surah, { ...toQuery(q), page: ayah, perPage: 1 });
    const found = page.items.find((a) => a.ayah === ayah);
    if (!found) throw new ContentError('invalid_response', 'Provider returned a different ayah');
    return found;
  });
  return c.json(result);
});

const studyQuery = z.object({
  language: z.string().regex(/^[a-z]{2,3}$/).default('en'),
  page: z.coerce.number().int().min(1).max(50).default(1),
});

const ayahParams = (surahParam: string, ayahParam: string) => {
  const surah = intParam(surahParam, 114);
  const ayah = intParam(ayahParam, 286);
  if (!isValidAyah(surah, ayah)) throw notFound();
  return { surah, ayah };
};

// Hadith that cite an ayah. Needs the content.hadith.read scope.
quran.get('/ayah/:surah/:ayah/hadiths', async (c) => {
  const { surah, ayah } = ayahParams(c.req.param('surah'), c.req.param('ayah'));
  const { language, page } = readQuery(c, studyQuery);
  const key = `hadiths:${surah}:${ayah}:${language}:${page}`;
  return c.json(await serve(c.env, key, (p) => p.getHadiths(surah, ayah, language, page)));
});

// Questions answered about an ayah. Needs the content.answers.read scope.
quran.get('/ayah/:surah/:ayah/questions', async (c) => {
  const { surah, ayah } = ayahParams(c.req.param('surah'), c.req.param('ayah'));
  const { language, page } = readQuery(c, studyQuery);
  const key = `questions:${surah}:${ayah}:${language}:${page}`;
  return c.json(await serve(c.env, key, (p) => p.getQuestions(surah, ayah, language, page)));
});

quran.get('/pages/:page', async (c) => {
  const pageNumber = intParam(c.req.param('page'), 604);
  const q = readQuery(c, ayahQuery);
  const key = `mushaf:${pageNumber}:${q.page}:${q.perPage}:${q.translations ?? ''}`;
  return c.json(await serve(c.env, key, (p) => p.getMushafPage(pageNumber, toQuery(q))));
});

const resourceId = (value: string) => {
  if (!/^[1-9]\d{0,4}$/.test(value)) throw notFound();
  return Number(value);
};

quran.get('/tafsirs', async (c) => {
  const { language } = readQuery(c, ayahQuery);
  return c.json(await serve(c.env, `tafsirs:${language}`, (p) => p.getTafsirs(language)));
});

quran.get('/tafsirs/:source/:surah/:ayah', async (c) => {
  const source = resourceId(c.req.param('source'));
  const surah = intParam(c.req.param('surah'), 114);
  const ayah = intParam(c.req.param('ayah'), 286);
  if (!isValidAyah(surah, ayah)) throw notFound();
  return c.json(await tafsirFor(c.env, source, surah, ayah));
});

quran.get('/reciters', async (c) => {
  const { language } = readQuery(c, ayahQuery);
  return c.json(await serve(c.env, `reciters:${language}`, (p) => p.getReciters(language)));
});

// Recitations published one file per ayah, for memorisation.
quran.get('/recitations', async (c) => {
  const { language } = readQuery(c, ayahQuery);
  return c.json(await serve(c.env, `recitations:${language}`, (p) => p.getAyahRecitations(language)));
});

// The ayah files of one surah. The app streams them and never keeps them.
quran.get('/recitations/:recitation/:surah', async (c) => {
  const recitation = resourceId(c.req.param('recitation'));
  const surah = intParam(c.req.param('surah'), 114);
  return c.json(await serve(c.env, `ayah-audio:${recitation}:${surah}`, (p) => p.getAyahAudio(recitation, surah)));
});

// The only route the app may use to keep recitation timings offline: it goes through Content Sync.
quran.get('/audio/:reciter/sync', async (c) => {
  const reciter = resourceId(c.req.param('reciter'));
  const { token } = readQuery(c, z.object({ token: z.string().min(1).max(2000).optional() }));
  if (!token) {
    return c.json(await serve(c.env, `audio-sync:${reciter}`, (p) => p.syncRecitation(reciter)));
  }
  const provider = providerFor(c.env);
  return c.json({
    data: await fromProvider(() => provider.syncRecitation(reciter, token)),
    provenance: { provider: provider.id, attribution: provider.attribution, retrievedAt: Date.now() },
  });
});

quran.get('/audio/:reciter/:surah', async (c) => {
  const reciter = resourceId(c.req.param('reciter'));
  const surah = intParam(c.req.param('surah'), 114);
  return c.json(await serve(c.env, `audio:${reciter}:${surah}`, (p) => p.getSurahAudio(reciter, surah)));
});

// Translations come from QuranEnc.com. The packs are published to R2 by `pnpm translations:publish`.
quran.get('/translations', (c) =>
  c.json({ data: TRANSLATIONS, provenance: { provider: 'quranenc', attribution: QURANENC.name, url: QURANENC.url } }),
);

quran.get('/translations/:key', async (c) => {
  const entry = TRANSLATIONS.find((t) => t.key === c.req.param('key'));
  if (!entry) throw notFound();
  const object = await c.env.MEDIA.get(translationPath(entry));
  if (!object) throw new ApiError(503, 'content_not_published', 'This translation is not available on this server yet');
  return new Response(object.body, {
    headers: {
      'content-type': 'application/json; charset=utf-8',
      // The app compares the bytes with this checksum, so a cached old version is caught there.
      'cache-control': 'public, max-age=3600',
      etag: `"${entry.sha256}"`,
    },
  });
});

// Not built: the provider paths for these have not been verified against its API specification.
for (const path of ['/juz', '/search']) {
  quran.get(path, () => {
    throw new ApiError(501, 'not_available', 'This Quran content is not available yet');
  });
}
