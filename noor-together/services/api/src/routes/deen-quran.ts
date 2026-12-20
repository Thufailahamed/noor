/**
 * Our Deen — Quran reading, search, reading progress, personal reading plans, shared goals,
 * reflection journal and synchronized listening sessions.
 *
 * All Quranic Arabic comes from the verified Tanzil text in D1 (seeded with sha256 verification).
 * Nothing here generates or edits Quran text. Private reading history, personal positions,
 * private reflections and individual goal contributions are scoped to the authenticated owner.
 */
import {
  JUZ_STARTS, MUSHAF_PAGE_COUNT, ayahCount, buildReadingPlan, foldSearch, isValidAyah, pageAyahs, parseJump, parseReference, splitBasmalah, type ReadingPlanInput,
} from '@noor-together/deen';
import type {
  AyahDto, ListeningSessionDto, QuranAudioDto, QuranBookmarkDto, QuranGoalDto, QuranReadingEntryDto, QuranReadingPositionDto, QuranReflectionDto,
  QuranSearchHit, ReciterDto, SurahDto, TranslationEditionDto,
} from '@noor-together/types';
import {
  audioProgressSchema, listeningActionSchema, listeningCreateSchema, pageSchema, quranBookmarkSchema, quranGoalActionSchema, quranGoalCreateSchema, quranGoalProgressSchema,
  quranPositionSchema, quranReadSchema, quranReflectionCommentSchema, quranReflectionSchema, quranReflectionUpdateSchema, readingPlanSchema, readingPlanUpdateSchema,
  readingSessionActionSchema, readingSessionCreateSchema, readingSessionPositionSchema,
} from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { membershipOf, requireCouple } from '../lib/couple';
import {
  enableSharingScope, ensureDeenPrefs, notifyDeen, publishDeen, safeJson, todayIn,
} from '../lib/deen';
import { all, first, run, track, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { AUDIO_NOT_CONFIGURED, quranProviderFor } from '../lib/quran-audio';
import { register } from '../lib/router';
import { mapReadingSession, type ReadingSessionRow } from '../lib/sessions';
import { verifiedPassage } from '../lib/journey';

const intParam = (value: string, name: string, min: number, max: number): number => {
  if (!/^\d{1,4}$/.test(value)) throw new ApiError(400, 'validation_failed', `${name} must be a number`);
  const n = Number(value);
  if (!Number.isInteger(n) || n < min || n > max) throw new ApiError(400, 'validation_failed', `${name} must be between ${min} and ${max}`);
  return n;
};

interface SurahRow {
  number: number; name_arabic: string; name_simple: string; name_translated: string; revelation_place: string; ayah_count: number; page_start: number; page_end: number;
}
const toSurah = (r: SurahRow): SurahDto => ({
  number: r.number, nameArabic: r.name_arabic, nameSimple: r.name_simple, nameTranslated: r.name_translated,
  revelationPlace: r.revelation_place, ayahCount: r.ayah_count, pages: [r.page_start, r.page_end],
});

interface TranslationRow { edition_key: string; surah: number; ayah: number; text: string; footnotes: string }
interface EditionRow { key: string; title: string; language: string; language_name: string; direction: 'ltr' | 'rtl'; version: string; sha256: string; bytes: number; license: string; source_url: string | null; status: string }
const toEdition = (r: EditionRow): TranslationEditionDto => ({
  key: r.key, title: r.title, language: r.language, languageName: r.language_name, direction: r.direction, version: r.version, sha256: r.sha256, status: r.status,
});

async function editionsFor(env: Env): Promise<EditionRow[]> {
  return all<EditionRow>(env, "SELECT * FROM quran_translation_editions WHERE status='published' ORDER BY key");
}

async function resolveTranslationKeys(env: Env, userId: string, requested: string | undefined): Promise<string[]> {
  const editions = await editionsFor(env);
  const keys = new Set(editions.map((e) => e.key));
  if (requested === 'none' || requested === '0') return [];
  if (requested !== undefined && requested !== '') {
    const list = requested.split(',').map((k) => k.trim()).filter(Boolean);
    if (!list.length || list.length > 3) throw new ApiError(400, 'validation_failed', 'Choose one to three translation editions');
    for (const key of list) if (!keys.has(key)) throw new ApiError(400, 'validation_failed', `Unknown translation edition: ${key}`);
    return list;
  }
  const prefs = await ensureDeenPrefs(env, userId);
  if (prefs.quran_translation_key && keys.has(prefs.quran_translation_key)) return [prefs.quran_translation_key];
  return keys.has('english_saheeh') ? ['english_saheeh'] : editions[0] ? [editions[0].key] : [];
}

interface AyahRow { surah: number; ayah: number; text_uthmani: string; juz: number; page: number; sajda: number }

async function translationsFor(env: Env, surahs: number[], keys: string[]): Promise<Map<string, { key: string; title: string; version: string; text: string; footnotes: string }[]>> {
  const out = new Map<string, { key: string; title: string; version: string; text: string; footnotes: string }[]>();
  if (!keys.length || !surahs.length) return out;
  const editions = await editionsFor(env);
  const meta = new Map(editions.map((e) => [e.key, e]));
  const placeholders = keys.map(() => '?').join(',');
  const surahPlaceholders = surahs.map(() => '?').join(',');
  const rows = await all<TranslationRow & { title: string; version: string }>(env,
    `SELECT t.edition_key, t.surah, t.ayah, t.text, t.footnotes, e.title, e.version
     FROM quran_ayah_translations t JOIN quran_translation_editions e ON e.key=t.edition_key
     WHERE t.edition_key IN (${placeholders}) AND t.surah IN (${surahPlaceholders}) ORDER BY t.edition_key`,
    ...keys, ...surahs);
  for (const r of rows) {
    const key = `${r.surah}:${r.ayah}`;
    const list = out.get(key) ?? [];
    const edition = meta.get(r.edition_key);
    list.push({ key: r.edition_key, title: edition?.title ?? r.title, version: edition?.version ?? r.version, text: r.text, footnotes: r.footnotes });
    out.set(key, list);
  }
  return out;
}

async function mapAyahs(env: Env, rows: AyahRow[], keys: string[]): Promise<AyahDto[]> {
  const surahs = [...new Set(rows.map((r) => r.surah))];
  const translations = await translationsFor(env, surahs, keys);
  return rows.map((r) => {
    const { basmalah, rest } = splitBasmalah(r.surah, r.ayah, r.text_uthmani);
    return {
      surah: r.surah, ayah: r.ayah, textUthmani: rest, basmalah, juz: r.juz, page: r.page, sajda: Boolean(r.sajda),
      translations: translations.get(`${r.surah}:${r.ayah}`) ?? [],
    };
  });
}

/** Reading plan DTO (kept local to the API + client). */
export interface ReadingPlanDto {
  id: string; title: string; kind: string; params: Record<string, unknown>; startDay: string; endDay: string; dailyTarget: number | null; status: string;
  schedule: ReturnType<typeof buildReadingPlan>;
  progress: { read: number; total: number; percent: number; remaining: number };
  createdAt: number; updatedAt: number;
}
interface ReadingPlanRow { id: string; title: string; kind: ReadingPlanInput['kind']; params: string; start_day: string; end_day: string; daily_target: number | null; status: string; created_at: number; updated_at: number }

async function mapPlan(env: Env, row: ReadingPlanRow, userId: string): Promise<ReadingPlanDto> {
  const params = safeJson<Record<string, unknown>>(row.params, {});
  const input: ReadingPlanInput = {
    kind: row.kind,
    surah: typeof params.surah === 'number' ? params.surah : null,
    juz: typeof params.juz === 'number' ? params.juz : null,
    fromSurah: typeof params.fromSurah === 'number' ? params.fromSurah : null,
    fromAyah: typeof params.fromAyah === 'number' ? params.fromAyah : null,
    toSurah: typeof params.toSurah === 'number' ? params.toSurah : null,
    toAyah: typeof params.toAyah === 'number' ? params.toAyah : null,
    startDay: row.start_day, endDay: row.end_day, dailyTargetAyahs: row.daily_target,
  };
  const schedule = buildReadingPlan(input);
  const from = Date.parse(`${row.start_day}T00:00:00Z`);
  const to = Date.parse(`${row.end_day}T23:59:59Z`);
  const readRow = await first<{ total: number | null }>(env,
    'SELECT SUM(ayah_to - ayah_from + 1) AS total FROM quran_reading_log WHERE user_id=? AND created_at BETWEEN ? AND ?', userId, from, to);
  const read = Math.min(schedule?.totalAyahs ?? 0, readRow?.total ?? 0);
  const total = schedule?.totalAyahs ?? 0;
  return {
    id: row.id, title: row.title, kind: row.kind, params, startDay: row.start_day, endDay: row.end_day, dailyTarget: row.daily_target, status: row.status,
    schedule, progress: { read, total, percent: total ? Math.round((read / total) * 100) : 0, remaining: Math.max(0, total - read) },
    createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

async function normalizePlanParams(env: Env, params: z.output<typeof readingPlanSchema>['params'] & Record<string, unknown>, kind: string): Promise<Record<string, unknown>> {
  const out: Record<string, unknown> = {};
  if (kind === 'surah') {
    const surah = Number(params.surah);
    if (!isValidAyah(surah, 1)) throw new ApiError(400, 'validation_failed', 'Choose a valid surah');
    if (!(await first(env, 'SELECT 1 AS ok FROM quran_surahs WHERE number=?', surah))) throw new ApiError(400, 'validation_failed', 'Unknown surah');
    out.surah = surah;
  } else if (kind === 'juz') {
    const juz = Number(params.juz);
    if (!Number.isInteger(juz) || juz < 1 || juz > 30) throw new ApiError(400, 'validation_failed', 'Choose a juz from 1 to 30');
    out.juz = juz;
  } else if (kind === 'range' || kind === 'listening' || kind === 'reflection') {
    const fs = Number(params.fromSurah), fa = Number(params.fromAyah), ts = Number(params.toSurah), ta = Number(params.toAyah);
    if (!isValidAyah(fs, fa) || !isValidAyah(ts, ta)) throw new ApiError(400, 'validation_failed', 'Choose a valid start and end ayah');
    if (ts < fs || (ts === fs && ta < fa)) throw new ApiError(400, 'validation_failed', 'The end ayah must come after the start ayah');
    out.fromSurah = fs; out.fromAyah = fa; out.toSurah = ts; out.toAyah = ta;
  }
  return out;
}

// ---- Shared goal helpers ----------------------------------------------------------------------------------------
interface GoalRow {
  id: string; couple_id: string; kind: 'reading' | 'listening'; target: number; unit: 'ayah' | 'page' | 'juz' | 'minute'; title: string | null;
  description: string | null; created_by: string | null; partner_id: string | null; status: string; start_day: string | null; end_day: string | null;
  reminder_enabled: number; plan: string; completed_at: number | null; created_at: number; updated_at: number;
}
const GOAL_STATUSES = ['invited', 'active', 'paused', 'completed', 'declined', 'cancelled'] as const;
const normalizeStatus = (s: string): QuranGoalDto['status'] => ((GOAL_STATUSES as readonly string[]).includes(s) ? s : 'active') as QuranGoalDto['status'];

export async function mapGoal(env: Env, row: GoalRow, userId: string): Promise<QuranGoalDto> {
  const progressRows = await all<{ user_id: string; total: number }>(env,
    'SELECT user_id, SUM(amount) AS total FROM quran_goal_progress WHERE goal_id=? GROUP BY user_id', row.id);
  const byUser: Record<string, number> = {};
  for (const p of progressRows) byUser[p.user_id] = Math.round((p.total ?? 0) * 100) / 100;
  const total = Object.values(byUser).reduce((a, b) => a + b, 0);
  const plan = safeJson<QuranGoalDto['plan']>(row.plan, {});
  const percent = Math.min(100, Math.round((total / Math.max(1, row.target)) * 100));
  const status = normalizeStatus(row.status);
  return {
    id: row.id, title: row.title ?? 'Shared Quran goal', kind: row.kind, target: row.target, unit: row.unit, status,
    createdBy: row.created_by ?? '', partnerId: row.partner_id, plan,
    startDay: row.start_day, endDay: row.end_day, reminderEnabled: Boolean(row.reminder_enabled), description: row.description,
    progress: { total: Math.round(total * 100) / 100, target: row.target, percent, byUser },
    // Shared goals never compute an individual khatm from two people's combined reading.
    individualKhatm: false,
    completionLabel: 'Shared goal progress — voluntary, not a religious measure or an individual khatm',
    createdAt: row.created_at, updatedAt: row.updated_at, completedAt: row.completed_at,
    isInviter: row.created_by === userId,
    canRespond: status === 'invited' && row.created_by !== userId,
  };
}

async function goalRow(env: Env, id: string): Promise<GoalRow | null> {
  return first<GoalRow>(env, 'SELECT * FROM quran_goals WHERE id=?', id);
}

// ---- Listening session helpers ----------------------------------------------------------------------------------
interface ListeningRow {
  id: string; couple_id: string; title: string | null; surah: number; reciter_id: number | null; status: ListeningSessionDto['status'];
  current_ayah: number; position_ms: number; position_updated_at: number; playing: number; version: number; started_by: string; partner_id: string | null;
  created_at: number; updated_at: number; completed_at: number | null; environment_key: string;
}

async function mapListening(env: Env, row: ListeningRow, userId: string): Promise<ListeningSessionDto> {
  const reciter = row.reciter_id ? await first<{ name: string }>(env, 'SELECT name FROM quran_reciters WHERE id=?', row.reciter_id) : null;
  let reciterName = reciter?.name ?? null;
  if (!reciterName && row.reciter_id) {
    const provider = quranProviderFor(env);
    if (provider) {
      try {
        const list = await provider.getReciters();
        reciterName = list.find((r) => r.id === row.reciter_id)?.name ?? null;
      } catch {
        reciterName = null;
      }
    }
  }
  return {
    id: row.id, surah: row.surah, reciterId: row.reciter_id, reciterName, status: row.status, currentAyah: row.current_ayah,
    positionMs: row.position_ms, positionUpdatedAt: row.position_updated_at, playing: Boolean(row.playing), version: row.version,
    startedBy: row.started_by, partnerId: row.partner_id, isInviter: row.started_by === userId,
    createdAt: row.created_at, updatedAt: row.updated_at, completedAt: row.completed_at, serverTime: Date.now(),
    environmentKey: row.environment_key ?? 'moonlit-courtyard',
  };
}

async function listeningRow(env: Env, id: string): Promise<ListeningRow | null> {
  return first<ListeningRow>(env, 'SELECT * FROM quran_listening_sessions WHERE id=?', id);
}

function estimatedPosition(row: ListeningRow, now: number): number {
  if (!row.playing) return row.position_ms;
  return row.position_ms + Math.max(0, now - row.position_updated_at);
}

export type { GoalRow };
export function deenQuranRoutes(app: Hono<AppEnv>) {
  // ---- Quran reading ---------------------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/deen/quran/surahs', summary: 'All 114 surahs from verified Tanzil metadata', auth: 'user' }, requireUser, async (c) => {
    const q = validate(z.object({ search: z.string().trim().max(80).optional() }), c.req.query());
    const rows = await all<SurahRow>(c.env, 'SELECT * FROM quran_surahs ORDER BY number');
    let items = rows.map(toSurah);
    if (q.search) {
      const needle = q.search.toLowerCase().replace(/\s+/g, '');
      const num = Number(q.search);
      items = items.filter((s) => s.number === num || s.nameSimple.toLowerCase().replace(/\s+/g, '').includes(needle) || s.nameTranslated.toLowerCase().replace(/\s+/g, '').includes(needle) || s.nameArabic.includes(q.search!));
    }
    return c.json({ items, total: items.length, source: { attribution: 'Quran text: Tanzil Project (CC BY 3.0)', url: 'https://tanzil.net', version: 'Uthmani 1.1' } });
  });

  register(app, { method: 'get', path: '/deen/quran/surah/:number', summary: 'A surah with verified Arabic and chosen translation(s)', auth: 'user' }, requireUser, async (c) => {
    const surahNumber = intParam(c.req.param('number')!, 'surah', 1, 114);
    const q = validate(z.object({ translation: z.string().max(160).optional(), from: z.coerce.number().int().min(1).max(286).optional(), to: z.coerce.number().int().min(1).max(286).optional() }), c.req.query());
    const surahRow = await first<SurahRow>(c.env, 'SELECT * FROM quran_surahs WHERE number=?', surahNumber);
    if (!surahRow) throw notFound();
    const keys = await resolveTranslationKeys(c.env, c.get('userId'), q.translation);
    const from = q.from ?? 1;
    const to = Math.min(surahRow.ayah_count, q.to ?? surahRow.ayah_count);
    if (from > to) throw new ApiError(400, 'validation_failed', 'Invalid ayah range');
    const rows = await all<AyahRow>(c.env, 'SELECT * FROM quran_ayahs WHERE surah=? AND ayah BETWEEN ? AND ? ORDER BY ayah', surahNumber, from, to);
    const ayahs = await mapAyahs(c.env, rows, keys);
    const editions = (await editionsFor(c.env)).map(toEdition);
    return c.json({
      surah: toSurah(surahRow), ayahs, translations: editions.filter((e) => keys.includes(e.key)), total: surahRow.ayah_count,
      source: { attribution: 'Quran text: Tanzil Project (CC BY 3.0)', url: 'https://tanzil.net', version: 'Uthmani 1.1' },
    });
  });

  register(app, { method: 'get', path: '/deen/quran/ayah/:surah/:ayah', summary: 'One ayah with translation(s) and page/juz metadata', auth: 'user' }, requireUser, async (c) => {
    const surah = intParam(c.req.param('surah')!, 'surah', 1, 114);
    const ayah = intParam(c.req.param('ayah')!, 'ayah', 1, 286);
    if (!isValidAyah(surah, ayah)) throw notFound();
    const q = validate(z.object({ translation: z.string().max(160).optional() }), c.req.query());
    const keys = await resolveTranslationKeys(c.env, c.get('userId'), q.translation);
    const row = await first<AyahRow>(c.env, 'SELECT * FROM quran_ayahs WHERE surah=? AND ayah=?', surah, ayah);
    if (!row) throw notFound();
    const [dto] = await mapAyahs(c.env, [row], keys);
    return c.json({ ayah: dto, source: 'Tanzil Project (CC BY 3.0) · tanzil.net' });
  });

  register(app, { method: 'get', path: '/deen/quran/juz/:number', summary: 'A Juz with its ayahs', auth: 'user' }, requireUser, async (c) => {
    const juz = intParam(c.req.param('number')!, 'juz', 1, 30);
    const q = validate(z.object({ translation: z.string().max(160).optional() }), c.req.query());
    const keys = await resolveTranslationKeys(c.env, c.get('userId'), q.translation);
    const rows = await all<AyahRow>(c.env, 'SELECT * FROM quran_ayahs WHERE juz=? ORDER BY surah, ayah', juz);
    if (!rows.length) throw notFound();
    const ayahs = await mapAyahs(c.env, rows, keys);
    const starts = JUZ_STARTS[juz - 1]!;
    return c.json({ juz, start: { surah: starts.surah, ayah: starts.ayah }, ayahs, count: ayahs.length });
  });

  register(app, { method: 'get', path: '/deen/quran/page/:number', summary: 'A Madani mushaf page (1–604) with its ayahs', auth: 'user' }, requireUser, async (c) => {
    const page = intParam(c.req.param('number')!, 'page', 1, MUSHAF_PAGE_COUNT);
    const q = validate(z.object({ translation: z.string().max(160).optional() }), c.req.query());
    const keys = await resolveTranslationKeys(c.env, c.get('userId'), q.translation);
    const meta = await first<{ value: string }>(c.env, "SELECT value FROM quran_metadata WHERE key='page_starts'");
    const pages = safeJson<{ index: number; surah: number; ayah: number }[]>(meta?.value, []);
    if (!pages.length) {
      // Fallback to DB page column if metadata is unavailable.
      const rows = await all<AyahRow>(c.env, 'SELECT * FROM quran_ayahs WHERE page=? ORDER BY surah, ayah', page);
      return c.json({ page, ayahs: await mapAyahs(c.env, rows, keys), spread: [page % 2 === 1 ? page : page - 1, Math.min(MUSHAF_PAGE_COUNT, page % 2 === 1 ? page + 1 : page)] });
    }
    const refs = pageAyahs(pages, page);
    const rows = await all<AyahRow>(c.env, 'SELECT * FROM quran_ayahs WHERE page=? ORDER BY surah, ayah', page);
    const ayahs = await mapAyahs(c.env, rows, keys);
    return c.json({
      page, ayahs, ayahCount: refs.length,
      spread: [page % 2 === 1 ? page : page - 1, Math.min(MUSHAF_PAGE_COUNT, page % 2 === 1 ? page + 1 : page)],
      surahs: [...new Set(refs.map((r) => r.surah))],
    });
  });

  register(app, { method: 'get', path: '/deen/quran/search', summary: 'Search Arabic text, translations or a reference/page/juz jump', auth: 'user' }, requireUser, async (c) => {
    const q = validate(z.object({ q: z.string().trim().min(2).max(120), translation: z.string().max(160).optional() }), c.req.query());
    const keys = await resolveTranslationKeys(c.env, c.get('userId'), q.translation);
    const translationKey = keys[0] ?? 'english_saheeh';
    const ref = parseReference(q.q);
    if (ref && isValidAyah(ref.surah, ref.ayah)) {
      const row = await first<AyahRow>(c.env, 'SELECT * FROM quran_ayahs WHERE surah=? AND ayah=?', ref.surah, ref.ayah);
      const surah = await first<SurahRow>(c.env, 'SELECT * FROM quran_surahs WHERE number=?', ref.surah);
      if (!row || !surah) throw notFound();
      const ayah = (await mapAyahs(c.env, [row], keys))[0]!;
      const hit: QuranSearchHit = { surah: ref.surah, ayah: ref.ayah, surahName: surah.name_simple, arabic: row.text_uthmani, translation: ayah.translations[0]?.text ?? null };
      return c.json({ query: q.q, hits: [hit], total: 1, jump: null, reference: ref });
    }
    const jump = parseJump(q.q);
    if (jump) return c.json({ query: q.q, hits: [], total: 0, jump });
    const raw = q.q.trim();
    const folded = foldSearch(raw);
    const arabicLike = `%${raw}%`;
    const foldedLike = `%${folded}%`;
    const textLike = `%${raw}%`;
    const rows = await all<{ surah: number; ayah: number; text_uthmani: string; name_simple: string; translation: string | null }>(c.env,
      `SELECT a.surah, a.ayah, a.text_uthmani, s.name_simple, t.text AS translation
       FROM quran_ayahs a JOIN quran_surahs s ON s.number=a.surah
       LEFT JOIN quran_ayah_translations t ON t.edition_key=? AND t.surah=a.surah AND t.ayah=a.ayah
       WHERE a.text_simple LIKE ? OR a.text_simple LIKE ? OR t.text LIKE ?
       ORDER BY a.surah, a.ayah LIMIT 30`, translationKey, arabicLike, foldedLike, textLike);
    const count = await first<{ n: number }>(c.env,
      `SELECT COUNT(*) AS n FROM quran_ayahs a LEFT JOIN quran_ayah_translations t ON t.edition_key=? AND t.surah=a.surah AND t.ayah=a.ayah
       WHERE a.text_simple LIKE ? OR a.text_simple LIKE ? OR t.text LIKE ?`, translationKey, arabicLike, foldedLike, textLike);
    const hits: QuranSearchHit[] = rows.map((r) => ({
      surah: r.surah, ayah: r.ayah, surahName: r.name_simple, arabic: r.text_uthmani,
      translation: r.translation ? r.translation.slice(0, 260) : null,
    }));
    return c.json({ query: q.q, hits, total: count?.n ?? hits.length, jump: null });
  });

  register(app, { method: 'get', path: '/deen/quran/translations', summary: 'Verified translation editions with licence and version', auth: 'user' }, requireUser, async (c) => {
    const rows = await editionsFor(c.env);
    return c.json({
      items: rows.map((r) => ({ ...toEdition(r), bytes: r.bytes, license: r.license, sourceUrl: r.source_url })),
      notice: 'Translations are displayed verbatim under their QuranEnc.com licence with title, publisher and version.',
    });
  });

  register(app, { method: 'get', path: '/deen/quran/reciters', summary: 'Licensed reciter catalogue (Quran Foundation)', auth: 'user' }, requireUser, async (c) => {
    const provider = quranProviderFor(c.env);
    const local = await all<{ id: number; name: string; style: string | null; license: string; source_url: string | null }>(c.env, "SELECT id,name,style,license,source_url FROM quran_reciters WHERE status='published' ORDER BY position,id");
    if (!provider) {
      const items: ReciterDto[] = local.map((r) => ({ id: r.id, name: r.name, style: r.style, license: r.license, sourceUrl: r.source_url, available: false }));
      return c.json({ items, available: false, reason: 'audio_not_configured', notice: AUDIO_NOT_CONFIGURED });
    }
    try {
      const reciters = await provider.getReciters('en');
      const items: ReciterDto[] = reciters.map((r) => ({ id: r.id, name: r.name, style: r.style, license: 'Quran Foundation Content API terms', sourceUrl: 'https://quran.com', available: true }));
      return c.json({ items, available: true, source: 'Quran Foundation' });
    } catch {
      return c.json({ items: local.map((r) => ({ id: r.id, name: r.name, style: r.style, license: r.license, sourceUrl: r.source_url, available: false })), available: false, reason: 'audio_unavailable', notice: 'Recitation metadata is temporarily unavailable.' });
    }
  });

  register(app, { method: 'get', path: '/deen/quran/audio/:surah', summary: 'Direct authorised audio URL for a surah and reciter (never proxied)', auth: 'user' }, requireUser, async (c) => {
    const surah = intParam(c.req.param('surah')!, 'surah', 1, 114);
    const q = validate(z.object({ reciter: z.coerce.number().int().positive().optional() }), c.req.query());
    const provider = quranProviderFor(c.env);
    const base: QuranAudioDto = {
      available: false, surah, reciterId: q.reciter ?? 0, reciterName: null, url: null, timings: null,
      attribution: 'Recitations via Quran Foundation Content API; streamed directly from the provider.',
      reason: 'audio_not_configured',
    };
    if (!provider) return c.json({ ...base, notice: AUDIO_NOT_CONFIGURED });
    let reciterId = q.reciter;
    try {
      let reciterName: string | null = null;
      if (!reciterId) {
        const list = await provider.getReciters('en');
        if (!list.length) return c.json({ ...base, reason: 'no_reciters', notice: 'No licensed reciters are available from the provider.' });
        reciterId = list[0]!.id;
        reciterName = list[0]!.name;
      } else {
        const list = await provider.getReciters('en');
        reciterName = list.find((r) => r.id === reciterId)?.name ?? null;
      }
      const audio = await provider.getSurahAudio(reciterId, surah);
      return c.json({
        available: true, surah, reciterId, reciterName, url: audio.url, timings: audio.timings ?? null,
        attribution: `Recitation: ${reciterName ?? 'Quran Foundation'} via Quran Foundation Content API. Streamed directly from source.`,
      } satisfies QuranAudioDto);
    } catch {
      return c.json({ ...base, reciterId: reciterId ?? 0, reason: 'audio_unavailable', notice: 'Recitation audio could not be retrieved from the provider right now.' });
    }
  });

  // ---- Personal reading position, bookmarks, log, progress -------------------------------------------------------
  register(app, { method: 'get', path: '/deen/quran/position', summary: 'Your private last Quran reading position', auth: 'user' }, requireUser, async (c) => {
    const row = await first<{ surah: number; ayah: number; page: number | null; updated_at: number }>(c.env, 'SELECT * FROM quran_reading_positions WHERE user_id=?', c.get('userId'));
    return c.json({ position: row ? ({ surah: row.surah, ayah: row.ayah, page: row.page, updatedAt: row.updated_at } satisfies QuranReadingPositionDto) : null });
  });

  register(app, { method: 'put', path: '/deen/quran/position', summary: 'Save your private last reading position', auth: 'user', body: quranPositionSchema }, requireUser, async (c) => {
    const input = await readBody(c, quranPositionSchema);
    if (!isValidAyah(input.surah, input.ayah)) throw new ApiError(400, 'validation_failed', 'Unknown ayah');
    const row = await first<{ page: number }>(c.env, 'SELECT page FROM quran_ayahs WHERE surah=? AND ayah=?', input.surah, input.ayah);
    if (!row) throw new ApiError(400, 'validation_failed', 'Unknown ayah');
    const now = Date.now();
    const page = input.page ?? row.page;
    await run(c.env,
      `INSERT INTO quran_reading_positions (user_id,surah,ayah,page,updated_at) VALUES (?,?,?,?,?)
       ON CONFLICT(user_id) DO UPDATE SET surah=excluded.surah, ayah=excluded.ayah, page=excluded.page, updated_at=excluded.updated_at`,
      c.get('userId'), input.surah, input.ayah, page, now);
    return c.json({ position: { surah: input.surah, ayah: input.ayah, page, updatedAt: now } satisfies QuranReadingPositionDto });
  });

  register(app, { method: 'get', path: '/deen/quran/bookmarks', summary: 'Your private Quran bookmarks', auth: 'user' }, requireUser, async (c) => {
    const rows = await all<{ id: string; surah: number; ayah: number; label: string | null; created_at: number }>(c.env,
      'SELECT id,surah,ayah,label,created_at FROM quran_bookmarks WHERE user_id=? ORDER BY created_at DESC', c.get('userId'));
    return c.json({ items: rows.map((r): QuranBookmarkDto => ({ id: r.id, surah: r.surah, ayah: r.ayah, label: r.label, createdAt: r.created_at })) });
  });

  register(app, { method: 'post', path: '/deen/quran/bookmarks', summary: 'Bookmark an ayah (private)', auth: 'user', body: quranBookmarkSchema }, requireUser, async (c) => {
    const input = await readBody(c, quranBookmarkSchema);
    if (!isValidAyah(input.surah, input.ayah)) throw new ApiError(400, 'validation_failed', 'Unknown ayah');
    const id = uid();
    const now = Date.now();
    await run(c.env,
      `INSERT INTO quran_bookmarks (id,user_id,surah,ayah,label,created_at) VALUES (?,?,?,?,?,?)
       ON CONFLICT(user_id,surah,ayah) DO UPDATE SET label=excluded.label`,
      id, c.get('userId'), input.surah, input.ayah, input.label ?? null, now);
    const row = await first<{ id: string; surah: number; ayah: number; label: string | null; created_at: number }>(c.env,
      'SELECT id,surah,ayah,label,created_at FROM quran_bookmarks WHERE user_id=? AND surah=? AND ayah=?', c.get('userId'), input.surah, input.ayah);
    return c.json({ bookmark: { id: row!.id, surah: row!.surah, ayah: row!.ayah, label: row!.label, createdAt: row!.created_at } satisfies QuranBookmarkDto }, 201);
  });

  register(app, { method: 'delete', path: '/deen/quran/bookmarks/:id', summary: 'Delete your bookmark', auth: 'user' }, requireUser, async (c) => {
    const res = await run(c.env, 'DELETE FROM quran_bookmarks WHERE id=? AND user_id=?', c.req.param('id')!, c.get('userId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/deen/quran/read', summary: 'Log private reading/listening and update your position', auth: 'user', body: quranReadSchema }, requireUser, async (c) => {
    const input = await readBody(c, quranReadSchema);
    if (!isValidAyah(input.surah, input.ayahFrom) || !isValidAyah(input.surah, input.ayahTo)) throw new ApiError(400, 'validation_failed', 'Unknown ayah');
    if (input.ayahTo < input.ayahFrom) throw new ApiError(400, 'validation_failed', 'The end ayah must come after the start ayah');
    const userId = c.get('userId');
    const now = Date.now();
    const id = uid();
    const page = await first<{ page: number }>(c.env, 'SELECT page FROM quran_ayahs WHERE surah=? AND ayah=?', input.surah, input.ayahTo);
    await c.env.DB.batch([
      c.env.DB.prepare('INSERT INTO quran_reading_log (id,user_id,surah,ayah_from,ayah_to,mode,seconds,created_at) VALUES (?,?,?,?,?,?,?,?)')
        .bind(id, userId, input.surah, input.ayahFrom, input.ayahTo, input.mode, input.seconds ?? null, now),
      c.env.DB.prepare(
        `INSERT INTO quran_reading_positions (user_id,surah,ayah,page,updated_at) VALUES (?,?,?,?,?)
         ON CONFLICT(user_id) DO UPDATE SET surah=excluded.surah, ayah=excluded.ayah, page=excluded.page, updated_at=excluded.updated_at`,
      ).bind(userId, input.surah, input.ayahTo, page?.page ?? null, now),
    ]);
    await track(c.env, 'deen_quran_read', userId, (await membershipOf(c.env, userId))?.coupleId ?? null);
    const entry: QuranReadingEntryDto = { id, surah: input.surah, ayahFrom: input.ayahFrom, ayahTo: input.ayahTo, mode: input.mode, seconds: input.seconds ?? null, createdAt: now };
    return c.json({ entry, position: { surah: input.surah, ayah: input.ayahTo, page: page?.page ?? null, updatedAt: now } satisfies QuranReadingPositionDto }, 201);
  });

  register(app, { method: 'get', path: '/deen/quran/history', summary: 'Your private reading history', auth: 'user' }, requireUser, async (c) => {
    const { limit } = validate(pageSchema, c.req.query());
    const rows = await all<{ id: string; surah: number; ayah_from: number; ayah_to: number; mode: QuranReadingEntryDto['mode']; seconds: number | null; created_at: number }>(c.env,
      'SELECT id,surah,ayah_from,ayah_to,mode,seconds,created_at FROM quran_reading_log WHERE user_id=? ORDER BY created_at DESC LIMIT ?', c.get('userId'), limit);
    return c.json({ items: rows.map((r): QuranReadingEntryDto => ({ id: r.id, surah: r.surah, ayahFrom: r.ayah_from, ayahTo: r.ayah_to, mode: r.mode, seconds: r.seconds, createdAt: r.created_at })) });
  });

  register(app, { method: 'get', path: '/deen/quran/progress', summary: 'Private reading summary and bookmarks count (no scores)', auth: 'user' }, requireUser, async (c) => {
    const userId = c.get('userId');
    const [stats, bySurah, bookmarkCount, position] = await Promise.all([
      first<{ sessions: number; total: number | null; last: number | null }>(c.env,
        'SELECT COUNT(*) AS sessions, SUM(ayah_to - ayah_from + 1) AS total, MAX(created_at) AS last FROM quran_reading_log WHERE user_id=?', userId),
      all<{ surah: number; ayahs: number; sessions: number }>(c.env,
        'SELECT surah, SUM(ayah_to - ayah_from + 1) AS ayahs, COUNT(*) AS sessions FROM quran_reading_log WHERE user_id=? GROUP BY surah ORDER BY ayahs DESC LIMIT 20', userId),
      first<{ n: number }>(c.env, 'SELECT COUNT(*) AS n FROM quran_bookmarks WHERE user_id=?', userId),
      first<{ surah: number; ayah: number; page: number | null; updated_at: number }>(c.env, 'SELECT * FROM quran_reading_positions WHERE user_id=?', userId),
    ]);
    return c.json({
      sessions: stats?.sessions ?? 0, totalAyahs: stats?.total ?? 0, lastReadAt: stats?.last ?? null,
      bookmarks: bookmarkCount?.n ?? 0, bySurah,
      position: position ? { surah: position.surah, ayah: position.ayah, page: position.page, updatedAt: position.updated_at } : null,
      notice: 'Private to you. Reading is voluntary and is not scored, ranked or shared without your explicit action.',
    });
  });

  // ---- Personal reading plans ------------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/deen/quran/plans', summary: 'Your private Quran reading plans', auth: 'user' }, requireUser, async (c) => {
    const rows = await all<ReadingPlanRow>(c.env, 'SELECT * FROM deen_reading_plans WHERE user_id=? ORDER BY updated_at DESC', c.get('userId'));
    return c.json({ items: await Promise.all(rows.map((r) => mapPlan(c.env, r, c.get('userId')))) });
  });

  register(app, { method: 'post', path: '/deen/quran/plans', summary: 'Create a flexible personal reading plan', auth: 'user', body: readingPlanSchema }, requireUser, async (c) => {
    const input = await readBody(c, readingPlanSchema);
    const params = await normalizePlanParams(c.env, input.params, input.kind);
    const probe = buildReadingPlan({ kind: input.kind, ...(params as object), startDay: input.startDay, endDay: input.endDay, dailyTargetAyahs: input.dailyTarget ?? null } as ReadingPlanInput);
    if (!probe) throw new ApiError(400, 'validation_failed', 'This plan has no valid reading range');
    const id = uid();
    const now = Date.now();
    await run(c.env,
      'INSERT INTO deen_reading_plans (id,user_id,title,kind,params,start_day,end_day,daily_target,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
      id, c.get('userId'), input.title, input.kind, JSON.stringify(params), input.startDay, input.endDay, input.dailyTarget ?? null, 'active', now, now);
    const row = await first<ReadingPlanRow>(c.env, 'SELECT * FROM deen_reading_plans WHERE id=?', id);
    return c.json(await mapPlan(c.env, row!, c.get('userId')), 201);
  });

  register(app, { method: 'get', path: '/deen/quran/plans/:id', summary: 'One personal reading plan with recalculated schedule', auth: 'user' }, requireUser, async (c) => {
    const row = await first<ReadingPlanRow>(c.env, 'SELECT * FROM deen_reading_plans WHERE id=? AND user_id=?', c.req.param('id')!, c.get('userId'));
    if (!row) throw notFound();
    return c.json(await mapPlan(c.env, row, c.get('userId')));
  });

  register(app, { method: 'patch', path: '/deen/quran/plans/:id', summary: 'Adjust, pause, resume, complete or archive your plan', auth: 'user', body: readingPlanUpdateSchema }, requireUser, async (c) => {
    const row = await first<ReadingPlanRow>(c.env, 'SELECT * FROM deen_reading_plans WHERE id=? AND user_id=?', c.req.param('id')!, c.get('userId'));
    if (!row) throw notFound();
    const input = await readBody(c, readingPlanUpdateSchema);
    const merged = {
      title: input.title ?? row.title,
      params: input.params ? { ...safeJson<Record<string, unknown>>(row.params, {}), ...(await normalizePlanParams(c.env, input.params, row.kind)) } : safeJson<Record<string, unknown>>(row.params, {}),
      startDay: input.startDay ?? row.start_day,
      endDay: input.endDay ?? row.end_day,
      dailyTarget: input.dailyTarget === undefined ? row.daily_target : input.dailyTarget,
      status: input.status ?? row.status,
    };
    const probe = buildReadingPlan({ kind: row.kind, ...(merged.params as object), startDay: merged.startDay, endDay: merged.endDay, dailyTargetAyahs: merged.dailyTarget } as ReadingPlanInput);
    if (!probe) throw new ApiError(400, 'validation_failed', 'The adjusted plan has no valid reading range');
    await run(c.env,
      'UPDATE deen_reading_plans SET title=?, params=?, start_day=?, end_day=?, daily_target=?, status=?, updated_at=? WHERE id=? AND user_id=?',
      merged.title, JSON.stringify(merged.params), merged.startDay, merged.endDay, merged.dailyTarget, merged.status, Date.now(), row.id, c.get('userId'));
    const fresh = await first<ReadingPlanRow>(c.env, 'SELECT * FROM deen_reading_plans WHERE id=?', row.id);
    return c.json(await mapPlan(c.env, fresh!, c.get('userId')));
  });

  register(app, { method: 'delete', path: '/deen/quran/plans/:id', summary: 'Delete your reading plan', auth: 'user' }, requireUser, async (c) => {
    const res = await run(c.env, 'DELETE FROM deen_reading_plans WHERE id=? AND user_id=?', c.req.param('id')!, c.get('userId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  // ---- Shared Quran goals ----------------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/deen/quran/goals', summary: 'Shared Quran goals for your couple space', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<GoalRow>(c.env, 'SELECT * FROM quran_goals WHERE couple_id=? ORDER BY updated_at DESC', c.get('coupleId'));
    return c.json({ items: await Promise.all(rows.map((r) => mapGoal(c.env, r, c.get('userId')))) });
  });

  register(app, { method: 'post', path: '/deen/quran/goals', summary: 'Invite your spouse to a voluntary shared Quran goal', auth: 'paired', body: quranGoalCreateSchema }, requireUser, requireCouple(true), async (c) => {
    const input = await readBody(c, quranGoalCreateSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const plan = input.plan ?? {};
    if (plan.mode === 'surah' && plan.surah && !isValidAyah(plan.surah, 1)) throw new ApiError(400, 'validation_failed', 'Unknown surah');
    if (plan.mode === 'juz' && plan.juz && (plan.juz < 1 || plan.juz > 30)) throw new ApiError(400, 'validation_failed', 'Choose a juz from 1 to 30');
    if (plan.mode === 'range' && plan.fromSurah && plan.fromAyah && plan.toSurah && plan.toAyah) {
      if (!isValidAyah(plan.fromSurah, plan.fromAyah) || !isValidAyah(plan.toSurah, plan.toAyah)) throw new ApiError(400, 'validation_failed', 'Unknown ayah in range');
      if (plan.toSurah < plan.fromSurah || (plan.toSurah === plan.fromSurah && plan.toAyah < plan.fromAyah)) throw new ApiError(400, 'validation_failed', 'End reference must follow start');
    }
    if (input.startDay && input.endDay && input.endDay < input.startDay) throw new ApiError(400, 'validation_failed', 'End day must follow start day');
    const now = Date.now();
    const id = uid();
    const today = todayIn((await ensureDeenPrefs(c.env, userId)).time_zone);
    await run(c.env,
      `INSERT INTO quran_goals (id,couple_id,kind,target,unit,created_at,updated_at,title,description,created_by,partner_id,status,start_day,end_day,reminder_enabled,plan)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      id, coupleId, input.kind, input.target, input.unit, now, now, input.title, input.description ?? null, userId, c.get('partnerId'),
      'invited', input.startDay ?? today, input.endDay ?? null, input.reminderEnabled ? 1 : 0, JSON.stringify(plan));
    await track(c.env, 'deen_goal_created', userId, coupleId);
    await notifyDeen(c.env, { userId: c.get('partnerId'), coupleId, category: 'quran', route: '/deen/goals' });
    await publishDeen(c.env, coupleId, 'deen.goal.created', userId, { goalId: id, version: 0 });
    await publishDeen(c.env, coupleId, 'deen.goal.invited', userId, { goalId: id });
    const row = await goalRow(c.env, id);
    return c.json(await mapGoal(c.env, row!, userId), 201);
  });

  register(app, { method: 'get', path: '/deen/quran/goals/:id', summary: 'Shared goal details and per-spouse progress', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await first<GoalRow>(c.env, 'SELECT * FROM quran_goals WHERE id=? AND couple_id=?', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    return c.json(await mapGoal(c.env, row, c.get('userId')));
  });

  register(app, { method: 'post', path: '/deen/quran/goals/:id/action', summary: 'Accept, decline, pause, resume, adjust, complete or cancel a shared goal', auth: 'couple', body: quranGoalActionSchema }, requireUser, requireCouple(true), async (c) => {
    const input = await readBody(c, quranGoalActionSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const row = await first<GoalRow>(c.env, 'SELECT * FROM quran_goals WHERE id=? AND couple_id=?', c.req.param('id')!, coupleId);
    if (!row) throw notFound();
    const now = Date.now();
    const partnerId = c.get('partnerId');
    const isInviter = row.created_by === userId;
    switch (input.action) {
      case 'accept': {
        if (row.status !== 'invited') throw new ApiError(409, 'invalid_state', 'This invitation is no longer open');
        if (isInviter) throw new ApiError(403, 'forbidden', 'Only the invited spouse can accept');
        const res = await run(c.env, "UPDATE quran_goals SET status='active', updated_at=? WHERE id=? AND status='invited'", now, row.id);
        if (!res.meta.changes) throw new ApiError(409, 'invalid_state', 'This invitation changed');
        await notifyDeen(c.env, { userId: row.created_by, coupleId, category: 'quran', route: '/deen/goals' });
        await publishDeen(c.env, coupleId, 'deen.goal.accepted', userId, { goalId: row.id });
        break;
      }
      case 'decline': {
        if (row.status !== 'invited') throw new ApiError(409, 'invalid_state', 'This invitation is no longer open');
        if (isInviter) throw new ApiError(403, 'forbidden', 'Only the invited spouse can decline');
        await run(c.env, "UPDATE quran_goals SET status='declined', updated_at=? WHERE id=? AND status='invited'", now, row.id);
        await publishDeen(c.env, coupleId, 'deen.goal.updated', userId, { goalId: row.id, status: 'declined' });
        break;
      }
      case 'pause': {
        if (row.status !== 'active') throw new ApiError(409, 'invalid_state', 'Only an active goal can be paused');
        await run(c.env, "UPDATE quran_goals SET status='paused', updated_at=? WHERE id=?", now, row.id);
        await publishDeen(c.env, coupleId, 'deen.goal.updated', userId, { goalId: row.id, status: 'paused' });
        break;
      }
      case 'resume': {
        if (row.status !== 'paused') throw new ApiError(409, 'invalid_state', 'Only a paused goal can be resumed');
        await run(c.env, "UPDATE quran_goals SET status='active', updated_at=? WHERE id=?", now, row.id);
        await publishDeen(c.env, coupleId, 'deen.goal.updated', userId, { goalId: row.id, status: 'active' });
        break;
      }
      case 'complete': {
        if (!['active', 'paused'].includes(row.status)) throw new ApiError(409, 'invalid_state', 'This goal cannot be completed from its current state');
        await run(c.env, "UPDATE quran_goals SET status='completed', completed_at=?, updated_at=? WHERE id=?", now, now, row.id);
        await track(c.env, 'deen_goal_completed', userId, coupleId);
        await publishDeen(c.env, coupleId, 'deen.goal.updated', userId, { goalId: row.id, status: 'completed' });
        break;
      }
      case 'cancel': {
        if (['completed', 'cancelled', 'declined'].includes(row.status)) throw new ApiError(409, 'invalid_state', 'This goal is already closed');
        if (row.status === 'invited' && !isInviter && userId !== partnerId) throw new ApiError(403, 'forbidden', 'Only participants can cancel');
        await run(c.env, "UPDATE quran_goals SET status='cancelled', updated_at=? WHERE id=?", now, row.id);
        await publishDeen(c.env, coupleId, 'deen.goal.updated', userId, { goalId: row.id, status: 'cancelled' });
        break;
      }
      case 'adjust': {
        if (['cancelled', 'declined', 'completed'].includes(row.status)) throw new ApiError(409, 'invalid_state', 'Closed goals cannot be adjusted');
        if (input.endDay && row.start_day && input.endDay < row.start_day) throw new ApiError(400, 'validation_failed', 'End day must follow start day');
        const plan = input.plan ? JSON.stringify(input.plan) : row.plan;
        await run(c.env,
          'UPDATE quran_goals SET title=?, description=?, target=?, end_day=?, reminder_enabled=?, plan=?, updated_at=? WHERE id=?',
          input.title ?? row.title, input.description === undefined ? row.description : input.description,
          input.target ?? row.target, input.endDay === undefined ? row.end_day : input.endDay,
          input.reminderEnabled === undefined ? row.reminder_enabled : input.reminderEnabled ? 1 : 0, plan, now, row.id);
        await publishDeen(c.env, coupleId, 'deen.goal.updated', userId, { goalId: row.id, updated: true });
        break;
      }
    }
    const fresh = await goalRow(c.env, row.id);
    return c.json(await mapGoal(c.env, fresh!, userId));
  });

  register(app, { method: 'post', path: '/deen/quran/goals/:id/progress', summary: 'Record your own progress toward a shared goal', auth: 'paired', body: quranGoalProgressSchema }, requireUser, requireCouple(true), async (c) => {
    const input = await readBody(c, quranGoalProgressSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const row = await first<GoalRow>(c.env, 'SELECT * FROM quran_goals WHERE id=? AND couple_id=?', c.req.param('id')!, coupleId);
    if (!row) throw notFound();
    if (row.status !== 'active' && row.status !== 'paused') throw new ApiError(409, 'invalid_state', 'This goal is not active');
    if (!['ayah', 'page', 'juz', 'minute'].includes(row.unit)) throw new ApiError(400, 'validation_failed', 'Unsupported goal unit');
    const now = Date.now();
    await run(c.env,
      'INSERT INTO quran_goal_progress (id,couple_id,goal_id,user_id,amount,created_at,note,unit,day) VALUES (?,?,?,?,?,?,?,?,?)',
      uid(), coupleId, row.id, userId, input.amount, now, input.note ?? null, row.unit, todayIn((await ensureDeenPrefs(c.env, userId)).time_zone));
    await run(c.env, 'UPDATE quran_goals SET updated_at=? WHERE id=?', now, row.id);
    await track(c.env, 'deen_goal_progress', userId, coupleId);
    await publishDeen(c.env, coupleId, 'deen.shared.progress.updated', userId, { goalId: row.id });
    const fresh = await goalRow(c.env, row.id);
    return c.json(await mapGoal(c.env, fresh!, userId));
  });

  // ---- Quran reflections -----------------------------------------------------------------------------------------
  const canReadReflection = async (env: Env, row: ReflectionRow, viewerId: string) => {
    if (row.deleted_at) return false;
    if (row.user_id === viewerId) return true;
    if (row.visibility !== 'shared') return false;
    const m = await membershipOf(env, viewerId);
    return Boolean(m?.partnerId && m.partnerId === row.user_id && row.couple_id === m.coupleId);
  };
  interface ReflectionRow { id: string; user_id: string; couple_id: string | null; surah: number; ayah: number; body: string; tags: string; tafsir_source: string | null; visibility: 'private' | 'shared'; shared_at: number | null; created_at: number; updated_at: number; deleted_at: number | null }
  const toReflection = (r: ReflectionRow, comments?: QuranReflectionDto['comments'], authorDisplayName?: string | null): QuranReflectionDto => ({
    id: r.id, surah: r.surah, ayah: r.ayah, body: r.body, tags: safeJson<string[]>(r.tags, []), tafsirSource: r.tafsir_source, visibility: r.visibility,
    authorId: r.user_id, createdAt: r.created_at, updatedAt: r.updated_at, sharedAt: r.shared_at, ...(comments ? { comments } : {}), authorDisplayName: authorDisplayName ?? null,
  });

  register(app, { method: 'get', path: '/deen/quran/reflections', summary: 'Your private reflections plus explicitly shared spouse reflections', auth: 'user' }, requireUser, async (c) => {
    const q = validate(z.object({ surah: z.coerce.number().int().min(1).max(114).optional(), tag: z.string().trim().max(40).optional(), limit: z.coerce.number().int().min(1).max(50).default(30) }), c.req.query());
    const userId = c.get('userId');
    const m = await membershipOf(c.env, userId);
    const rows = await all<ReflectionRow & { author_name: string | null }>(c.env,
      `SELECT r.*, p.display_name AS author_name FROM quran_reflections r LEFT JOIN user_profiles p ON p.user_id=r.user_id
       WHERE r.deleted_at IS NULL AND (r.user_id=?1 OR (r.visibility='shared' AND r.couple_id=?2 AND r.user_id=?3))
         AND (?4 IS NULL OR r.surah=?4) ORDER BY r.updated_at DESC LIMIT ?5`,
      userId, m?.coupleId ?? null, m?.partnerId ?? null, q.surah ?? null, q.limit);
    let items = rows.map((r) => toReflection(r, undefined, r.author_name));
    if (q.tag) items = items.filter((r) => r.tags.includes(q.tag!));
    return c.json({ items });
  });

  register(app, { method: 'post', path: '/deen/quran/reflections', summary: 'Write a private reflection (private by default)', auth: 'user', body: quranReflectionSchema }, requireUser, async (c) => {
    const input = await readBody(c, quranReflectionSchema);
    if (!isValidAyah(input.surah, input.ayah)) throw new ApiError(400, 'validation_failed', 'Unknown ayah');
    const userId = c.get('userId');
    const m = await membershipOf(c.env, userId);
    const id = uid();
    const now = Date.now();
    const visibility = input.visibility === 'shared' ? 'shared' : 'private';
    await run(c.env,
      `INSERT INTO quran_reflections (id,user_id,couple_id,surah,ayah,body,tags,tafsir_source,visibility,shared_at,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      id, userId, m?.coupleId ?? null, input.surah, input.ayah, input.body, JSON.stringify(input.tags ?? []), input.tafsirSource ?? null, visibility, visibility === 'shared' ? now : null, now, now);
    await track(c.env, 'deen_reflection_created', userId, m?.coupleId ?? null);
    if (visibility === 'shared' && m) {
      await enableSharingScope(c.env, userId, 'quran_reflections');
      await publishDeen(c.env, m.coupleId, 'deen.reflection.shared', userId, { reflectionId: id });
    }
    const row = await first<ReflectionRow>(c.env, 'SELECT * FROM quran_reflections WHERE id=?', id);
    return c.json(toReflection(row!), 201);
  });

  register(app, { method: 'get', path: '/deen/quran/reflections/:id', summary: 'Read a reflection if you own it or it is shared with you', auth: 'user' }, requireUser, async (c) => {
    const row = await first<ReflectionRow>(c.env, 'SELECT * FROM quran_reflections WHERE id=?', c.req.param('id')!);
    if (!row || !(await canReadReflection(c.env, row, c.get('userId')))) throw notFound();
    const author = await first<{ display_name: string | null }>(c.env, 'SELECT display_name FROM user_profiles WHERE user_id=?', row.user_id);
    const comments = row.visibility === 'shared'
      ? (await all<{ id: string; user_id: string; body: string; created_at: number }>(c.env, 'SELECT id,user_id,body,created_at FROM quran_reflection_comments WHERE reflection_id=? ORDER BY created_at', row.id)).map((x) => ({ id: x.id, authorId: x.user_id, body: x.body, createdAt: x.created_at }))
      : undefined;
    return c.json(toReflection(row, comments, author?.display_name ?? null));
  });

  register(app, { method: 'patch', path: '/deen/quran/reflections/:id', summary: 'Edit or explicitly share/unshare your reflection', auth: 'user', body: quranReflectionUpdateSchema }, requireUser, async (c) => {
    const input = await readBody(c, quranReflectionUpdateSchema);
    const userId = c.get('userId');
    const row = await first<ReflectionRow>(c.env, 'SELECT * FROM quran_reflections WHERE id=? AND user_id=? AND deleted_at IS NULL', c.req.param('id')!, userId);
    if (!row) throw notFound();
    const now = Date.now();
    const visibility = input.visibility ?? row.visibility;
    const m = await membershipOf(c.env, userId);
    await run(c.env,
      'UPDATE quran_reflections SET body=?, tags=?, tafsir_source=?, visibility=?, shared_at=?, couple_id=?, updated_at=? WHERE id=? AND user_id=?',
      input.body ?? row.body, input.tags ? JSON.stringify(input.tags) : row.tags,
      input.tafsirSource === undefined ? row.tafsir_source : input.tafsirSource,
      visibility, visibility === 'shared' ? (row.shared_at ?? now) : null, m?.coupleId ?? row.couple_id, now, row.id, userId);
    if (visibility === 'shared' && row.visibility !== 'shared' && m) {
      await enableSharingScope(c.env, userId, 'quran_reflections');
      await track(c.env, 'deen_reflection_shared', userId, m.coupleId);
      await publishDeen(c.env, m.coupleId, 'deen.reflection.shared', userId, { reflectionId: row.id });
    } else if (visibility === 'private' && row.visibility === 'shared' && m) {
      await run(c.env, 'DELETE FROM quran_reflection_comments WHERE reflection_id=?', row.id);
      await publishDeen(c.env, m.coupleId, 'deen.shared.progress.updated', userId, { reflectionId: row.id });
    }
    const fresh = await first<ReflectionRow>(c.env, 'SELECT * FROM quran_reflections WHERE id=?', row.id);
    return c.json(toReflection(fresh!));
  });

  register(app, { method: 'delete', path: '/deen/quran/reflections/:id', summary: 'Delete your reflection (soft delete)', auth: 'user' }, requireUser, async (c) => {
    const res = await run(c.env, 'UPDATE quran_reflections SET deleted_at=?, visibility=?, updated_at=? WHERE id=? AND user_id=? AND deleted_at IS NULL', Date.now(), 'private', Date.now(), c.req.param('id')!, c.get('userId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  register(app, { method: 'get', path: '/deen/quran/reflections/:id/comments', summary: 'Discussion on a shared reflection', auth: 'user' }, requireUser, async (c) => {
    const row = await first<ReflectionRow>(c.env, 'SELECT * FROM quran_reflections WHERE id=?', c.req.param('id')!);
    if (!row || row.visibility !== 'shared' || !(await canReadReflection(c.env, row, c.get('userId')))) throw notFound();
    const rows = await all<{ id: string; user_id: string; body: string; created_at: number }>(c.env, 'SELECT id,user_id,body,created_at FROM quran_reflection_comments WHERE reflection_id=? ORDER BY created_at', row.id);
    return c.json({ items: rows.map((x) => ({ id: x.id, authorId: x.user_id, body: x.body, createdAt: x.created_at })) });
  });

  register(app, { method: 'post', path: '/deen/quran/reflections/:id/comments', summary: 'Comment on a shared reflection', auth: 'user', body: quranReflectionCommentSchema }, requireUser, async (c) => {
    const { body } = await readBody(c, quranReflectionCommentSchema);
    const row = await first<ReflectionRow>(c.env, 'SELECT * FROM quran_reflections WHERE id=?', c.req.param('id')!);
    if (!row || row.visibility !== 'shared' || !(await canReadReflection(c.env, row, c.get('userId')))) throw notFound();
    const userId = c.get('userId');
    const id = uid();
    const now = Date.now();
    await run(c.env, 'INSERT INTO quran_reflection_comments (id,reflection_id,user_id,body,created_at) VALUES (?,?,?,?,?)', id, row.id, userId, body, now);
    const m = await membershipOf(c.env, userId);
    const recipient = row.user_id === userId ? m?.partnerId ?? null : row.user_id;
    await notifyDeen(c.env, { userId: recipient, coupleId: m?.coupleId ?? null, category: 'deen', route: '/deen/reflections' });
    if (m) await publishDeen(c.env, m.coupleId, 'deen.reflection.shared', userId, { reflectionId: row.id, comment: true });
    return c.json({ id, authorId: userId, body, createdAt: now }, 201);
  });

  // ---- Synchronized Quran listening ------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/deen/quran/listening/active', summary: 'Current shared listening invitation or session', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await first<ListeningRow>(c.env, "SELECT * FROM quran_listening_sessions WHERE couple_id=? AND status IN ('invited','active','paused') ORDER BY updated_at DESC LIMIT 1", c.get('coupleId'));
    return c.json({ session: row ? await mapListening(c.env, row, c.get('userId')) : null });
  });

  register(app, { method: 'get', path: '/deen/quran/listening/history', summary: 'Recent shared listening sessions', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<ListeningRow>(c.env, "SELECT * FROM quran_listening_sessions WHERE couple_id=? AND status IN ('completed','declined','cancelled') ORDER BY updated_at DESC LIMIT 12", c.get('coupleId'));
    return c.json({ items: await Promise.all(rows.map((r) => mapListening(c.env, r, c.get('userId')))) });
  });

  register(app, { method: 'get', path: '/deen/quran/listening/:id', summary: 'Reconnect to a synchronized listening session', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await first<ListeningRow>(c.env, 'SELECT * FROM quran_listening_sessions WHERE id=? AND couple_id=?', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    return c.json({ ...(await mapListening(c.env, row, c.get('userId'))), reconnect: true });
  });

  register(app, { method: 'post', path: '/deen/quran/listening', summary: 'Invite your spouse to listen to a surah together', auth: 'paired', body: listeningCreateSchema }, requireUser, requireCouple(true), async (c) => {
    const input = await readBody(c, listeningCreateSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const count = ayahCount(input.surah);
    if (!count) throw new ApiError(400, 'validation_failed', 'Unknown surah');
    const fromAyah = input.fromAyah ?? 1;
    if (fromAyah < 1 || fromAyah > count) throw new ApiError(400, 'validation_failed', 'Starting ayah is outside this surah');
    if (input.reciterId) {
      const reciter = await first<{ id: number }>(c.env, "SELECT id FROM quran_reciters WHERE id=? AND status='published'", input.reciterId);
      const provider = quranProviderFor(c.env);
      if (!reciter && !provider) throw new ApiError(400, 'validation_failed', 'Unknown reciter');
    }
    const environmentKey = input.environmentKey ?? 'moonlit-courtyard';
    if (input.environmentKey) {
      const env = await first<{ key: string }>(c.env, "SELECT key FROM deen_immersion_environments WHERE key=? AND status='published'", input.environmentKey);
      if (!env) throw new ApiError(400, 'validation_failed', 'Unknown immersion environment');
    }
    const existing = await first<ListeningRow>(c.env, "SELECT * FROM quran_listening_sessions WHERE couple_id=? AND status IN ('invited','active','paused') ORDER BY updated_at DESC LIMIT 1", coupleId);
    if (existing) return c.json({ ...(await mapListening(c.env, existing, userId)), reused: true });
    const id = uid();
    const now = Date.now();
    await run(c.env,
      `INSERT INTO quran_listening_sessions (id,couple_id,title,surah,reciter_id,status,current_ayah,position_ms,position_updated_at,playing,version,started_by,partner_id,created_at,updated_at,environment_key)
       VALUES (?,?,?,?,?,'invited',?,0,?,0,0,?,?,?,?,?)`,
      id, coupleId, input.title ?? null, input.surah, input.reciterId ?? null, fromAyah, now, userId, c.get('partnerId'), now, now, environmentKey);
    await track(c.env, 'deen_listening_started', userId, coupleId);
    await notifyDeen(c.env, { userId: c.get('partnerId'), coupleId, category: 'quran_session', route: '/deen/listen' });
    await publishDeen(c.env, coupleId, 'deen.session.started', userId, { sessionId: id, surah: input.surah, version: 0 });
    const row = await listeningRow(c.env, id);
    return c.json(await mapListening(c.env, row!, userId), 201);
  });

  register(app, { method: 'post', path: '/deen/quran/listening/:id/action', summary: 'Accept, play, pause, seek, leave or complete a shared listening session', auth: 'couple', body: listeningActionSchema }, requireUser, requireCouple(true), async (c) => {
    const input = await readBody(c, listeningActionSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const row = await first<ListeningRow>(c.env, 'SELECT * FROM quran_listening_sessions WHERE id=? AND couple_id=?', c.req.param('id')!, coupleId);
    if (!row) throw notFound();
    if (input.baseVersion !== undefined && input.baseVersion !== row.version) throw new ApiError(409, 'version_conflict', 'The session moved on. Reconnecting…');
    const now = Date.now();
    const count = ayahCount(row.surah) ?? 1;
    const partnerId = c.get('partnerId');
    const next = { ...row };
    let event: 'deen.session.paused' | 'deen.session.resumed' | 'deen.session.completed' | 'deen.session.left' | 'deen.session.updated' | 'deen.session.started' = 'deen.session.updated';
    const requireStatus = (allowed: string[]) => {
      if (!allowed.includes(row.status)) throw new ApiError(409, 'invalid_state', 'This session cannot do that right now');
    };
    switch (input.action) {
      case 'accept': {
        requireStatus(['invited']);
        if (row.started_by === userId) throw new ApiError(403, 'forbidden', 'Only the invited spouse can accept');
        next.status = 'active'; next.playing = 0; next.position_updated_at = now;
        event = 'deen.session.started';
        break;
      }
      case 'decline': {
        requireStatus(['invited']);
        if (row.started_by === userId) throw new ApiError(403, 'forbidden', 'Only the invited spouse can decline');
        next.status = 'declined'; next.playing = 0; next.completed_at = now; next.position_updated_at = now;
        event = 'deen.session.completed';
        break;
      }
      case 'cancel': {
        requireStatus(['invited', 'active', 'paused']);
        if (row.started_by !== userId && userId !== partnerId) throw new ApiError(403, 'forbidden', 'Only participants can cancel');
        next.status = 'cancelled'; next.playing = 0; next.position_updated_at = now;
        event = 'deen.session.completed';
        break;
      }
      case 'play': {
        requireStatus(['active', 'paused']);
        next.status = 'active'; next.playing = 1;
        if (input.ayah !== undefined) {
          if (input.ayah < 1 || input.ayah > count) throw new ApiError(400, 'validation_failed', 'Ayah is outside this surah');
          next.current_ayah = input.ayah; next.position_ms = 0;
        } else if (input.positionMs !== undefined) next.position_ms = input.positionMs;
        else next.position_ms = Math.floor(estimatedPosition(row, now));
        next.position_updated_at = now;
        event = 'deen.session.resumed';
        break;
      }
      case 'pause': {
        requireStatus(['active', 'paused']);
        next.playing = 0;
        next.position_ms = input.positionMs ?? Math.floor(estimatedPosition(row, now));
        next.position_updated_at = now;
        event = 'deen.session.paused';
        break;
      }
      case 'seek': {
        requireStatus(['active', 'paused']);
        if (input.ayah !== undefined) {
          if (input.ayah < 1 || input.ayah > count) throw new ApiError(400, 'validation_failed', 'Ayah is outside this surah');
          next.current_ayah = input.ayah; next.position_ms = 0;
        } else if (input.positionMs !== undefined) next.position_ms = input.positionMs;
        else throw new ApiError(400, 'validation_failed', 'Provide an ayah or position');
        next.position_updated_at = now;
        event = 'deen.session.updated';
        break;
      }
      case 'ayah': {
        requireStatus(['active', 'paused']);
        if (input.ayah === undefined || input.ayah < 1 || input.ayah > count) throw new ApiError(400, 'validation_failed', 'Ayah is outside this surah');
        next.current_ayah = input.ayah; next.position_ms = input.positionMs ?? 0; next.position_updated_at = now;
        if (row.playing) next.playing = 1;
        event = 'deen.session.updated';
        break;
      }
      case 'environment': {
        requireStatus(['invited', 'active', 'paused']);
        if (!input.environmentKey) throw new ApiError(400, 'validation_failed', 'Provide an environment');
        const env = await first<{ key: string }>(c.env, "SELECT key FROM deen_immersion_environments WHERE key=? AND status='published'", input.environmentKey);
        if (!env) throw new ApiError(400, 'validation_failed', 'Unknown immersion environment');
        next.environment_key = input.environmentKey;
        event = 'deen.session.updated';
        break;
      }
      case 'leave': {
        requireStatus(['active', 'paused']);
        next.playing = 0; next.status = 'paused'; next.position_ms = Math.floor(estimatedPosition(row, now)); next.position_updated_at = now;
        event = 'deen.session.left';
        break;
      }
      case 'complete': {
        requireStatus(['active', 'paused']);
        next.status = 'completed'; next.playing = 0; next.completed_at = now; next.position_ms = Math.floor(estimatedPosition(row, now)); next.position_updated_at = now;
        event = 'deen.session.completed';
        await track(c.env, 'deen_listening_completed', userId, coupleId);
        break;
      }
    }
    const version = row.version + 1;
    const res = await run(c.env,
      `UPDATE quran_listening_sessions SET status=?, current_ayah=?, position_ms=?, position_updated_at=?, playing=?, version=?, completed_at=?, updated_at=?, environment_key=?
       WHERE id=? AND version=?`,
      next.status, next.current_ayah, next.position_ms, next.position_updated_at, next.playing, version, next.completed_at, now, next.environment_key, row.id, row.version);
    if (!res.meta.changes) throw new ApiError(409, 'version_conflict', 'The session moved on. Reconnecting…');
    await publishDeen(c.env, coupleId, event, userId, { sessionId: row.id, ayah: next.current_ayah, playing: Boolean(next.playing), version });
    const fresh = await listeningRow(c.env, row.id);
    return c.json(await mapListening(c.env, fresh!, userId));
  });

  // ---- Quran Immersion environments ----------------------------------------------------------------------------
  register(app, { method: 'get', path: '/deen/immersion/environments', summary: 'Original Quran Immersion environments and your static-mode preference', auth: 'user' }, requireUser, async (c) => {
    const rows = await all<{ key: string; name: string; description: string; art_key: string; ambient: string; premium_hint: number }>(c.env,
      "SELECT key,name,description,art_key,ambient,premium_hint FROM deen_immersion_environments WHERE status='published' ORDER BY position,key");
    const prefs = await ensureDeenPrefs(c.env, c.get('userId'));
    return c.json({
      items: rows.map((r) => ({ key: r.key, name: r.name, description: r.description, artKey: r.art_key, ambient: r.ambient, premiumHint: Boolean(r.premium_hint) })),
      selectedEnvironment: prefs.quran_immersion_environment ?? 'galaxy-stars',
      staticMode: Boolean(prefs.quran_immersion_static),
      notice: 'Environments are original layered procedural artwork. Reduced-motion and static mode are always available. Optional future cosmetic environments are marked in metadata only — nothing is sold here and no religious feature is gated.',
    });
  });

  // ---- Reflection cards (verified Quran text fetched live) -----------------------------------------------------
  interface CardRow { id: string; title: string; surah: number; ayah_from: number; ayah_to: number; translation_key: string; context_note: string; prompt: string | null; style_key: string }
  async function mapCard(env: Env, row: CardRow, userId: string, sharedBySpouse = false) {
    const [ayahs, surah, saved] = await Promise.all([
      verifiedPassage(env, row.surah, row.ayah_from, row.ayah_to, [row.translation_key]),
      first<{ name_simple: string; name_arabic: string }>(env, 'SELECT name_simple,name_arabic FROM quran_surahs WHERE number=?', row.surah),
      first(env, 'SELECT 1 AS ok FROM quran_bookmarks WHERE user_id=? AND surah=? AND ayah=?', userId, row.surah, row.ayah_from),
    ]);
    return {
      id: row.id, title: row.title, surah: row.surah, ayahFrom: row.ayah_from, ayahTo: row.ayah_to,
      surahName: surah?.name_simple ?? `Surah ${row.surah}`, surahNameArabic: surah?.name_arabic ?? '',
      quranAyahs: ayahs, contextNote: row.context_note, prompt: row.prompt, styleKey: row.style_key,
      saved: Boolean(saved && !sharedBySpouse), sharedBySpouse,
    };
  }
  register(app, { method: 'get', path: '/deen/reflection-cards', summary: 'Quran reflection cards with verified text and clearly labelled editorial prompts', auth: 'user' }, requireUser, async (c) => {
    const rows = await all<CardRow>(c.env, "SELECT id,title,surah,ayah_from,ayah_to,translation_key,context_note,prompt,style_key FROM deen_reflection_cards WHERE status='published' ORDER BY position,id");
    const m = await membershipOf(c.env, c.get('userId'));
    const sharedIds = m ? new Set((await all<{ card_id: string; sender_id: string }>(c.env,
      'SELECT card_id,sender_id FROM deen_reflection_card_shares WHERE couple_id=? AND recipient_id=? ORDER BY created_at DESC LIMIT 20', m.coupleId, c.get('userId'))).map((r) => r.card_id)) : new Set<string>();
    const items = await Promise.all(rows.map((r) => mapCard(c.env, r, c.get('userId'), sharedIds.has(r.id))));
    return c.json({ items, notice: 'Every card displays verified Quran text and a licensed translation. Editorial context and prompts are clearly separated from the Quran and are not tafsir.' });
  });
  register(app, { method: 'get', path: '/deen/reflection-cards/:id', summary: 'One Quran reflection card', auth: 'user' }, requireUser, async (c) => {
    const row = await first<CardRow>(c.env, "SELECT id,title,surah,ayah_from,ayah_to,translation_key,context_note,prompt,style_key FROM deen_reflection_cards WHERE id=? AND status='published'", c.req.param('id')!);
    if (!row) throw notFound();
    return c.json(await mapCard(c.env, row, c.get('userId')));
  });
  register(app, { method: 'post', path: '/deen/reflection-cards/:id/save', summary: 'Save a reflection card by bookmarking its first ayah privately', auth: 'user' }, requireUser, async (c) => {
    const row = await first<CardRow>(c.env, "SELECT id,title,surah,ayah_from,ayah_to,translation_key,context_note,prompt,style_key FROM deen_reflection_cards WHERE id=? AND status='published'", c.req.param('id')!);
    if (!row) throw notFound();
    await run(c.env, 'INSERT OR IGNORE INTO quran_bookmarks (id,user_id,surah,ayah,label,created_at) VALUES (?,?,?,?,?,?)', uid(), c.get('userId'), row.surah, row.ayah_from, `Card: ${row.title}`.slice(0, 120), Date.now());
    return c.body(null, 204);
  });
  register(app, { method: 'delete', path: '/deen/reflection-cards/:id/save', summary: 'Remove a saved reflection card bookmark', auth: 'user' }, requireUser, async (c) => {
    const row = await first<CardRow>(c.env, 'SELECT id,title,surah,ayah_from,ayah_to,translation_key,context_note,prompt,style_key FROM deen_reflection_cards WHERE id=?', c.req.param('id')!);
    if (!row) throw notFound();
    await run(c.env, "DELETE FROM quran_bookmarks WHERE user_id=? AND surah=? AND ayah=? AND label LIKE 'Card:%'", c.get('userId'), row.surah, row.ayah_from);
    return c.body(null, 204);
  });
  register(app, { method: 'post', path: '/deen/reflection-cards/:id/share', summary: 'Share a reflection card with your spouse (hands them the verified text in-app)', auth: 'paired' }, requireUser, requireCouple(true), async (c) => {
    const row = await first<CardRow>(c.env, "SELECT id,title,surah,ayah_from,ayah_to,translation_key,context_note,prompt,style_key FROM deen_reflection_cards WHERE id=? AND status='published'", c.req.param('id')!);
    if (!row) throw notFound();
    const now = Date.now();
    await run(c.env, 'INSERT INTO deen_reflection_card_shares (id,card_id,couple_id,sender_id,recipient_id,created_at) VALUES (?,?,?,?,?,?)',
      uid(), row.id, c.get('coupleId'), c.get('userId'), c.get('partnerId'), now);
    await notifyDeen(c.env, { userId: c.get('partnerId'), coupleId: c.get('coupleId'), category: 'deen', route: '/deen/reflection-cards' });
    await publishDeen(c.env, c.get('coupleId'), 'deen.reflection.shared', c.get('userId'), { cardId: row.id, kind: 'card' });
    return c.json({ shared: true, cardId: row.id }, 201);
  });

  // ---- Audio continue-listening progress (private) -------------------------------------------------------------
  register(app, { method: 'get', path: '/deen/quran/audio-progress', summary: 'Your private continue-listening positions', auth: 'user' }, requireUser, async (c) => {
    const rows = await all<{ surah: number; reciter_id: number | null; position_ms: number; updated_at: number }>(c.env,
      'SELECT surah,reciter_id,position_ms,updated_at FROM deen_audio_progress WHERE user_id=? ORDER BY updated_at DESC LIMIT 20', c.get('userId'));
    return c.json({ items: rows.map((r) => ({ surah: r.surah, reciterId: r.reciter_id, positionMs: r.position_ms, updatedAt: r.updated_at })) });
  });
  register(app, { method: 'put', path: '/deen/quran/audio-progress', summary: 'Save a private continue-listening position', auth: 'user', body: audioProgressSchema }, requireUser, async (c) => {
    const input = await readBody(c, audioProgressSchema);
    const now = Date.now();
    await run(c.env,
      `INSERT INTO deen_audio_progress (user_id,surah,reciter_id,position_ms,updated_at) VALUES (?,?,?,?,?)
       ON CONFLICT(user_id,surah) DO UPDATE SET reciter_id=excluded.reciter_id, position_ms=excluded.position_ms, updated_at=excluded.updated_at`,
      c.get('userId'), input.surah, input.reciterId ?? null, input.positionMs, now);
    return c.json({ surah: input.surah, reciterId: input.reciterId ?? null, positionMs: input.positionMs, updatedAt: now });
  });

  // ---- Shared Quran reading sessions (voluntary position sharing; independent pace) ----------------------------
  const readingSelect = 'SELECT * FROM quran_reading_sessions';
  register(app, { method: 'get', path: '/deen/quran/reading-sessions/active', summary: 'Current shared Quran reading invitation or session', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await first<ReadingSessionRow>(c.env, `${readingSelect} WHERE couple_id=? AND status IN ('invited','active','paused') ORDER BY updated_at DESC LIMIT 1`, c.get('coupleId'));
    return c.json({ session: row ? await mapReadingSession(c.env, row, c.get('userId')) : null });
  });
  register(app, { method: 'get', path: '/deen/quran/reading-sessions/history', summary: 'Recent shared Quran reading sessions', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<ReadingSessionRow>(c.env, `${readingSelect} WHERE couple_id=? AND status IN ('completed','declined','cancelled') ORDER BY updated_at DESC LIMIT 12`, c.get('coupleId'));
    return c.json({ items: await Promise.all(rows.map((r) => mapReadingSession(c.env, r, c.get('userId')))) });
  });
  register(app, { method: 'get', path: '/deen/quran/reading-sessions/:id', summary: 'Reconnect to a shared Quran reading session', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await first<ReadingSessionRow>(c.env, `${readingSelect} WHERE id=? AND couple_id=?`, c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    return c.json(await mapReadingSession(c.env, row, c.get('userId')));
  });
  register(app, { method: 'post', path: '/deen/quran/reading-sessions', summary: 'Invite your spouse to read a passage together (independent pace)', auth: 'paired', body: readingSessionCreateSchema }, requireUser, requireCouple(true), async (c) => {
    const input = await readBody(c, readingSessionCreateSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const count = ayahCount(input.surah);
    if (!count) throw new ApiError(400, 'validation_failed', 'Unknown surah');
    const from = input.ayahFrom ?? 1;
    const to = input.ayahTo ?? count;
    if (from < 1 || from > count || to < from || to > count) throw new ApiError(400, 'validation_failed', 'Choose a valid ayah range');
    const existing = await first<ReadingSessionRow>(c.env, `${readingSelect} WHERE couple_id=? AND status IN ('invited','active','paused') ORDER BY updated_at DESC LIMIT 1`, coupleId);
    if (existing) return c.json({ ...(await mapReadingSession(c.env, existing, userId)), reused: true });
    const id = uid();
    const now = Date.now();
    await run(c.env,
      `INSERT INTO quran_reading_sessions (id,couple_id,surah,ayah_from,ayah_to,title,status,started_by,partner_id,version,created_at,updated_at) VALUES (?,?,?,?,?,?,'invited',?,?,0,?,?)`,
      id, coupleId, input.surah, from, to, input.title ?? null, userId, c.get('partnerId'), now, now);
    await notifyDeen(c.env, { userId: c.get('partnerId'), coupleId, category: 'quran', route: '/deen/shared-reading' });
    await publishDeen(c.env, coupleId, 'deen.session.started', userId, { sessionId: id, kind: 'reading', surah: input.surah, version: 0 });
    const row = await first<ReadingSessionRow>(c.env, `${readingSelect} WHERE id=?`, id);
    return c.json(await mapReadingSession(c.env, row!, userId), 201);
  });
  register(app, { method: 'post', path: '/deen/quran/reading-sessions/:id/action', summary: 'Accept, pause, resume, complete or cancel a shared reading session', auth: 'couple', body: readingSessionActionSchema }, requireUser, requireCouple(true), async (c) => {
    const input = await readBody(c, readingSessionActionSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const row = await first<ReadingSessionRow>(c.env, `${readingSelect} WHERE id=? AND couple_id=?`, c.req.param('id')!, coupleId);
    if (!row) throw notFound();
    if (input.baseVersion !== undefined && input.baseVersion !== row.version) throw new ApiError(409, 'version_conflict', 'The session moved on. Reconnecting…');
    const now = Date.now();
    let status: ReadingSessionRow['status'];
    let completedAt = row.completed_at;
    let event: 'deen.session.started' | 'deen.session.paused' | 'deen.session.resumed' | 'deen.session.completed' | 'deen.session.left';
    if (input.action === 'accept') {
      if (row.status !== 'invited') throw new ApiError(409, 'invalid_state', 'This invitation is no longer open');
      if (row.started_by === userId) throw new ApiError(403, 'forbidden', 'Only the invited spouse can accept');
      status = 'active'; event = 'deen.session.started';
    } else if (input.action === 'decline') {
      if (row.status !== 'invited' || row.started_by === userId) throw new ApiError(403, 'forbidden', 'Only the invited spouse can decline');
      status = 'declined'; completedAt = now; event = 'deen.session.completed';
    } else if (input.action === 'pause' || input.action === 'resume' || input.action === 'complete' || input.action === 'cancel') {
      if (!['invited', 'active', 'paused'].includes(row.status)) throw new ApiError(409, 'invalid_state', 'This session has already ended');
      if (input.action === 'pause') { status = 'paused'; event = 'deen.session.paused'; }
      else if (input.action === 'resume') { if (row.status === 'invited') throw new ApiError(409, 'invalid_state', 'Accept the invitation first'); status = 'active'; event = 'deen.session.resumed'; }
      else if (input.action === 'complete') { status = 'completed'; completedAt = now; event = 'deen.session.completed'; }
      else { status = 'cancelled'; completedAt = now; event = 'deen.session.completed'; }
    } else throw new ApiError(400, 'validation_failed', 'Unknown action');
    const version = row.version + 1;
    const res = await run(c.env, 'UPDATE quran_reading_sessions SET status=?, completed_at=?, version=?, updated_at=? WHERE id=? AND version=?', status, completedAt, version, now, row.id, row.version);
    if (!res.meta.changes) throw new ApiError(409, 'version_conflict', 'The session moved on. Reconnecting…');
    await publishDeen(c.env, coupleId, event, userId, { sessionId: row.id, kind: 'reading', status, version });
    const fresh = await first<ReadingSessionRow>(c.env, `${readingSelect} WHERE id=?`, row.id);
    return c.json(await mapReadingSession(c.env, fresh!, userId));
  });
  register(app, { method: 'put', path: '/deen/quran/reading-sessions/:id/position', summary: 'Save your own reading position in a shared session; sharing is voluntary', auth: 'couple', body: readingSessionPositionSchema }, requireUser, requireCouple(true), async (c) => {
    const input = await readBody(c, readingSessionPositionSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const row = await first<ReadingSessionRow>(c.env, `${readingSelect} WHERE id=? AND couple_id=?`, c.req.param('id')!, coupleId);
    if (!row) throw notFound();
    if (!['invited', 'active', 'paused'].includes(row.status)) throw new ApiError(409, 'invalid_state', 'This shared reading session has ended');
    const count = ayahCount(row.surah) ?? 0;
    if (!count || input.ayah < row.ayah_from || input.ayah > Math.min(row.ayah_to ?? count, count)) throw new ApiError(400, 'validation_failed', 'Ayah is outside this passage');
    const now = Date.now();
    await run(c.env,
      `INSERT INTO quran_reading_session_positions (session_id,user_id,surah,ayah,share_position,updated_at) VALUES (?,?,?,?,?,?)
       ON CONFLICT(session_id,user_id) DO UPDATE SET surah=excluded.surah, ayah=excluded.ayah, share_position=excluded.share_position, updated_at=excluded.updated_at`,
      row.id, userId, row.surah, input.ayah, input.sharePosition ? 1 : 0, now);
    // Reading history remains private by default; only the shared session position is visible when opted in.
    if (input.sharePosition) {
      await publishDeen(c.env, coupleId, 'deen.session.updated', userId, { sessionId: row.id, kind: 'reading', shared: true });
    }
    const fresh = await first<ReadingSessionRow>(c.env, `${readingSelect} WHERE id=?`, row.id);
    return c.json(await mapReadingSession(c.env, fresh!, userId));
  });
}
