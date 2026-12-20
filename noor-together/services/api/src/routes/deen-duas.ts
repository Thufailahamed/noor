/**
 * Our Deen — Dua library, Dua for My Spouse, shared Dua journal and Dhikr/Tasbih.
 *
 * Personal duas are private by default and are never labelled Quran or Hadith. Sourced supplications
 * come from the published, source-verified catalogue only. Dhikr sessions stay private; no coins,
 * points or competitive counts are produced.
 */
import { ADHKAR_CATEGORIES, DUA_CATEGORIES, DUA_CATEGORY_META, TASBIH_STYLES, dailyIndex } from '@noor-together/deen';
import type { DhikrCatalogItemDto, DhikrSessionDto, DuaCatalogItemDto, PersonalDuaDto } from '@noor-together/types';
import {
  dhikrSessionSchema, dhikrSessionUpdateSchema, duaPersonalSchema, duaPersonalUpdateSchema, duaShareSchema,
} from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { membershipOf, requireCouple } from '../lib/couple';
import { PUBLISHED_CONTENT_SQL, enableSharingScope, ensureDeenPrefs, mapSourceRow, mediaOwnedBy, notifyDeen, publishDeen, safeJson, todayIn, visibilityOrPrivate, type ContentJoinRow, type SourceRow } from '../lib/deen';
import { all, first, run, track, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { register } from '../lib/router';

interface ContentRow extends ContentJoinRow { source_title: string | null }
interface PersonalDuaRow {
  id: string; user_id: string; couple_id: string | null; kind: 'personal' | 'spouse'; title: string | null; body: string; category: string;
  for_spouse: number; visibility: 'private' | 'shared'; favorite: number; archived: number; reflection: string | null; card_key: string | null;
  voice_media_id: string | null; created_at: number; updated_at: number; deleted_at: number | null;
}

const toPersonalDua = (r: PersonalDuaRow & { author_name?: string | null }, viewerId: string): PersonalDuaDto => ({
  id: r.id, userId: r.user_id, authorDisplayName: r.author_name ?? null, kind: r.kind, title: r.title, body: r.body, category: r.category,
  forSpouse: Boolean(r.for_spouse), visibility: r.visibility, favorite: Boolean(r.favorite), archived: Boolean(r.archived),
  reflection: r.reflection, cardKey: r.card_key, voiceMediaId: r.voice_media_id, createdAt: r.created_at, updatedAt: r.updated_at, mine: r.user_id === viewerId,
});

interface CatalogMeta {
  originalId?: string; categories?: string[]; quran?: { surah: number; from: number; to: number }[]; transliteration?: string | null;
  meaning?: string | null; count?: number; source?: string; titleAr?: string | null; spouseRelevant?: boolean; virtue?: { en: string; ar: string } | null;
}

function mapDuaContent(row: ContentRow): DuaCatalogItemDto & { metadata: CatalogMeta; sourceRef: string | null; version: number } {
  const meta = safeJson<CatalogMeta>(row.metadata, {});
  const quranic = Array.isArray(meta.quran) && meta.quran.length > 0;
  return {
    id: row.id.replace(/^dua:/, ''),
    kind: quranic ? 'quranic' : 'transmitted',
    title: meta.titleAr ? { en: row.title, ar: meta.titleAr } : { en: row.title, ar: '' },
    categories: meta.categories ?? [],
    spouseRelevant: Boolean(meta.spouseRelevant),
    arabic: quranic ? null : row.body,
    transliteration: meta.transliteration ?? null,
    meaning: meta.meaning ?? null,
    quran: meta.quran ?? null,
    count: meta.count ?? 1,
    source: row.source_reference ?? '',
    review: { status: row.review_status, scholarlyReview: row.scholarly_review, note: 'Source citation verified. Scholarly authenticity review pending.' },
    metadata: meta, sourceRef: row.source_id, version: row.version,
  };
}

function mapDhikrContent(row: ContentRow): DhikrCatalogItemDto & { metadata: CatalogMeta } {
  const meta = safeJson<CatalogMeta>(row.metadata, {});
  const quranic = Array.isArray(meta.quran) && meta.quran.length > 0;
  return {
    id: row.id.replace(/^dua:/, ''), kind: quranic ? 'quranic' : 'transmitted', arabic: quranic ? null : row.body,
    transliteration: meta.transliteration ?? null, meaning: meta.meaning ?? null, prescribedCount: meta.count && meta.count > 0 ? meta.count : null,
    countIsSourced: Boolean(meta.count && meta.count > 0), source: row.source_reference ?? '', categories: meta.categories ?? [],
    virtue: meta.virtue ?? null, metadata: meta,
  };
}


/** DTO projection without internal warehouse metadata (keeps API contracts intentional). */
function publicDua(d: DuaCatalogItemDto): DuaCatalogItemDto {
  return {
    id: d.id, kind: d.kind, title: d.title, categories: d.categories, spouseRelevant: d.spouseRelevant, arabic: d.arabic,
    transliteration: d.transliteration, meaning: d.meaning, quran: d.quran, count: d.count, source: d.source, virtue: d.virtue, review: d.review,
  };
}
function publicDhikr(d: DhikrCatalogItemDto): DhikrCatalogItemDto {
  return {
    id: d.id, kind: d.kind, arabic: d.arabic, transliteration: d.transliteration, meaning: d.meaning, prescribedCount: d.prescribedCount,
    countIsSourced: d.countIsSourced, source: d.source, categories: d.categories, virtue: d.virtue,
  };
}

async function publishedDuas(env: Env): Promise<ContentRow[]> {
  return all<ContentRow>(env,
    `SELECT i.*, s.title AS source_title FROM islamic_content i LEFT JOIN content_sources s ON s.id=i.source_id
     WHERE ${PUBLISHED_CONTENT_SQL} AND i.content_type IN ('dua','dhikr') ORDER BY i.id`);
}

async function personalDuaRow(env: Env, id: string): Promise<PersonalDuaRow | null> {
  return first<PersonalDuaRow>(env, 'SELECT * FROM deen_duas WHERE id=? AND deleted_at IS NULL', id);
}

async function resolveDuaAyahs(env: Env, ranges: { surah: number; from: number; to: number }[], translationKey = 'english_saheeh') {
  const out: { surah: number; ayah: number; arabic: string; translation: string | null; translationTitle: string | null }[] = [];
  for (const range of ranges.slice(0, 8)) {
    const rows = await all<{ surah: number; ayah: number; text_uthmani: string; text: string | null; title: string | null }>(env,
      `SELECT a.surah, a.ayah, a.text_uthmani, t.text, e.title FROM quran_ayahs a
       LEFT JOIN quran_ayah_translations t ON t.edition_key=? AND t.surah=a.surah AND t.ayah=a.ayah
       LEFT JOIN quran_translation_editions e ON e.key=t.edition_key
       WHERE a.surah=? AND a.ayah BETWEEN ? AND ? ORDER BY a.ayah`, translationKey, range.surah, range.from, range.to);
    for (const r of rows) out.push({ surah: r.surah, ayah: r.ayah, arabic: r.text_uthmani, translation: r.text, translationTitle: r.title });
  }
  return out;
}

interface DhikrRow { id: string; dhikr_id: string | null; label: string; target: number; count: number; origin: 'sourced' | 'personal'; style: DhikrSessionDto['style']; completed_at: number | null; created_at: number; updated_at: number }
const toDhikr = (r: DhikrRow): DhikrSessionDto => ({
  id: r.id, dhikrId: r.dhikr_id, label: r.label, target: r.target, count: r.count, origin: r.origin, style: r.style,
  completedAt: r.completed_at, createdAt: r.created_at, updatedAt: r.updated_at,
});

export function deenDuaRoutes(app: Hono<AppEnv>) {
  // ---- Sourced Dua library ---------------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/deen/duas/catalog', summary: 'Sourced dua and adhkar catalogue (published only)', auth: 'user' }, requireUser, async (c) => {
    const q = validate(z.object({ category: z.string().max(40).optional(), search: z.string().trim().max(80).optional(), spouse: z.enum(['1', 'true']).optional(), limit: z.coerce.number().int().min(1).max(200).default(200) }), c.req.query());
    const rows = await publishedDuas(c.env);
    let items = rows.map(mapDuaContent);
    if (q.category) items = items.filter((d) => d.categories.includes(q.category!));
    if (q.spouse) items = items.filter((d) => d.spouseRelevant);
    if (q.search) {
      const needle = q.search.toLowerCase();
      items = items.filter((d) => [d.id, d.title?.en, d.title?.ar, d.transliteration, d.meaning, d.source].filter(Boolean).some((x) => String(x).toLowerCase().includes(needle)));
    }
    const favs = await all<{ dua_id: string }>(c.env, 'SELECT dua_id FROM dua_favorites WHERE user_id=?', c.get('userId'));
    const favSet = new Set(favs.map((f) => f.dua_id));
    return c.json({
      items: items.slice(0, q.limit).map((item) => ({ ...publicDua(item), favorite: favSet.has(item.id) })),
      total: items.length,
      categories: DUA_CATEGORIES.map((key) => ({ key, ...DUA_CATEGORY_META[key] })),
      notice: 'Arabic Quranic supplications are shown from the verified Tanzil text. Transmitted supplications retain their cited collection; scholarly authenticity review is pending.',
    });
  });

  register(app, { method: 'get', path: '/deen/duas/catalog/:id', summary: 'One sourced dua with resolved verified Quran text where applicable', auth: 'user' }, requireUser, async (c) => {
    const rawId = c.req.param('id')!.replace(/^dua:/, '');
    const row = await first<ContentRow>(c.env,
      `SELECT i.*, s.title AS source_title FROM islamic_content i LEFT JOIN content_sources s ON s.id=i.source_id
       WHERE i.id=? AND ${PUBLISHED_CONTENT_SQL} AND i.content_type IN ('dua','dhikr')`, `dua:${rawId}`);
    if (!row) throw notFound();
    const item = mapDuaContent(row);
    const prefs = await ensureDeenPrefs(c.env, c.get('userId'));
    const quranAyahs = item.quran?.length ? await resolveDuaAyahs(c.env, item.quran, prefs.quran_translation_key ?? 'english_saheeh') : [];
    const source = row.source_id ? await first<SourceRow>(c.env, 'SELECT * FROM content_sources WHERE id=?', row.source_id) : null;
    const favorite = Boolean(await first(c.env, 'SELECT 1 AS ok FROM dua_favorites WHERE user_id=? AND dua_id=?', c.get('userId'), rawId));
    return c.json({
      dua: { ...publicDua(item), favorite }, quranAyahs, source: source ? mapSourceRow(source) : null, version: item.version,
      contentId: row.id, review: item.review,
    });
  });

  register(app, { method: 'get', path: '/deen/duas/daily', summary: 'Deterministic daily sourced dua', auth: 'user' }, requireUser, async (c) => {
    const prefs = await ensureDeenPrefs(c.env, c.get('userId'));
    const day = todayIn(prefs.time_zone);
    const rows = await publishedDuas(c.env);
    if (!rows.length) return c.json({ day, dua: null, notice: 'No reviewed duas are published yet.' });
    const pool = rows.map(mapDuaContent).filter((d) => d.kind === 'transmitted');
    const source = pool.length ? pool : rows.map(mapDuaContent);
    const pick = source[dailyIndex(day, source.length)]!;
    return c.json({ day, dua: pick });
  });

  register(app, { method: 'post', path: '/deen/duas/catalog/:id/favorite', summary: 'Save a sourced dua to favourites', auth: 'user' }, requireUser, async (c) => {
    const rawId = c.req.param('id')!.replace(/^dua:/, '');
    const exists = await first(c.env, `SELECT 1 AS ok FROM islamic_content WHERE id=? AND ${PUBLISHED_CONTENT_SQL} AND content_type IN ('dua','dhikr')`, `dua:${rawId}`);
    if (!exists) throw notFound();
    await run(c.env, 'INSERT OR IGNORE INTO dua_favorites (user_id,dua_id,created_at) VALUES (?,?,?)', c.get('userId'), rawId, Date.now());
    return c.body(null, 204);
  });

  register(app, { method: 'delete', path: '/deen/duas/catalog/:id/favorite', summary: 'Remove a saved sourced dua', auth: 'user' }, requireUser, async (c) => {
    await run(c.env, 'DELETE FROM dua_favorites WHERE user_id=? AND dua_id=?', c.get('userId'), c.req.param('id')!.replace(/^dua:/, ''));
    return c.body(null, 204);
  });

  register(app, { method: 'get', path: '/deen/duas/favorites', summary: 'Your saved sourced duas', auth: 'user' }, requireUser, async (c) => {
    const rows = await all<ContentRow>(c.env,
      `SELECT i.*, s.title AS source_title FROM dua_favorites f JOIN islamic_content i ON i.id='dua:'||f.dua_id
       LEFT JOIN content_sources s ON s.id=i.source_id WHERE f.user_id=? AND ${PUBLISHED_CONTENT_SQL.replace(/publication_status/g, 'i.publication_status').replace(/review_status/g, 'i.review_status').replace(/workflow_status/g, 'i.workflow_status').replace(/source_id/g, 'i.source_id').replace(/content_type/g, 'i.content_type').replace(/approval_kind/g, 'i.approval_kind')}
       ORDER BY f.created_at DESC`, c.get('userId'));
    const items = rows.map(mapDuaContent).map((item) => ({ ...publicDua(item), favorite: true }));
    return c.json({ items });
  });

  // ---- Personal / Dua for My Spouse / shared Dua journal ---------------------------------------------------------
  register(app, { method: 'get', path: '/deen/duas', summary: 'Your duas and those your spouse explicitly shared (journal)', auth: 'user' }, requireUser, async (c) => {
    const q = validate(z.object({
      filter: z.enum(['all', 'mine', 'shared', 'favorites', 'archived', 'spouse']).default('all'),
      category: z.string().max(40).optional(), search: z.string().trim().max(80).optional(),
      limit: z.coerce.number().int().min(1).max(100).default(50),
    }), c.req.query());
    const userId = c.get('userId');
    const m = await membershipOf(c.env, userId);
    const rows = await all<PersonalDuaRow & { author_name: string | null }>(c.env,
      `SELECT d.*, p.display_name AS author_name FROM deen_duas d LEFT JOIN user_profiles p ON p.user_id=d.user_id
       WHERE d.deleted_at IS NULL AND (d.user_id=?1 OR (d.visibility='shared' AND d.couple_id=?2 AND d.user_id=?3))
       ORDER BY d.updated_at DESC LIMIT 200`,
      userId, m?.coupleId ?? null, m?.partnerId ?? null);
    let items = rows.map((r) => toPersonalDua(r, userId));
    if (q.filter === 'archived') items = items.filter((d) => d.mine && d.archived);
    else items = items.filter((d) => d.mine ? !d.archived : !d.archived);
    if (q.filter === 'mine') items = items.filter((d) => d.mine);
    if (q.filter === 'shared') items = items.filter((d) => d.visibility === 'shared');
    if (q.filter === 'favorites') items = items.filter((d) => d.mine && d.favorite);
    if (q.filter === 'spouse') items = items.filter((d) => d.kind === 'spouse' || d.forSpouse || d.mine);
    if (q.category) items = items.filter((d) => d.category === q.category);
    if (q.search) {
      const needle = q.search.toLowerCase();
      items = items.filter((d) => [d.title, d.body, d.reflection, d.category].filter(Boolean).some((x) => String(x).toLowerCase().includes(needle)));
    }
    return c.json({ items: items.slice(0, q.limit), categories: ['marriage', 'family', 'health', 'children', 'education', 'career', 'rizq', 'home', 'travel', 'hajj_umrah', 'growth', 'gratitude', 'other'] });
  });

  register(app, { method: 'post', path: '/deen/duas', summary: 'Write a personal dua or a dua for your spouse (private by default)', auth: 'user', body: duaPersonalSchema }, requireUser, async (c) => {
    const input = await readBody(c, duaPersonalSchema);
    const userId = c.get('userId');
    const m = await membershipOf(c.env, userId);
    if (!(await mediaOwnedBy(c.env, userId, input.voiceMediaId))) throw new ApiError(400, 'validation_failed', 'Voice recording not found');
    const visibility = visibilityOrPrivate(input.visibility);
    const now = Date.now();
    const id = uid();
    await run(c.env,
      `INSERT INTO deen_duas (id,user_id,couple_id,kind,title,body,category,for_spouse,visibility,favorite,archived,reflection,card_key,voice_media_id,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,0,?,?,?,?,?)`,
      id, userId, m?.coupleId ?? null, input.kind, input.title ?? null, input.body, input.category, (input.forSpouse ?? input.kind === 'spouse') ? 1 : 0,
      visibility, input.favorite ? 1 : 0, input.reflection ?? null, input.cardKey ?? null, input.voiceMediaId ?? null, now, now);
    await track(c.env, 'deen_dua_created', userId, m?.coupleId ?? null);
    if (visibility === 'shared' && m) {
      await enableSharingScope(c.env, userId, 'duas');
      await notifyDeen(c.env, { userId: m.partnerId, coupleId: m.coupleId, category: 'dua', route: '/deen/dua-journal' });
      await publishDeen(c.env, m.coupleId, 'deen.dua.shared', userId, { duaId: id });
    }
    const row = await personalDuaRow(c.env, id);
    return c.json(toPersonalDua(row!, userId), 201);
  });

  register(app, { method: 'get', path: '/deen/duas/export', summary: 'Export your own duas and journal entries as JSON or plain text', auth: 'user' }, requireUser, async (c) => {
    const q = validate(z.object({ format: z.enum(['json', 'text']).default('json') }), c.req.query());
    const rows = await all<PersonalDuaRow>(c.env, 'SELECT * FROM deen_duas WHERE user_id=? AND deleted_at IS NULL ORDER BY created_at', c.get('userId'));
    if (q.format === 'text') {
      const text = rows.map((r) => `[${r.kind} · ${r.category} · ${r.visibility}]\n${r.title ? `${r.title}\n` : ''}${r.body}${r.reflection ? `\nReflection: ${r.reflection}` : ''}\n`).join('\n---\n');
      return c.json({ format: 'text', content: text, count: rows.length });
    }
    return c.json({ format: 'json', items: rows.map((r) => toPersonalDua(r, c.get('userId'))) });
  });

  register(app, { method: 'get', path: '/deen/duas/shared', summary: "Duas your spouse explicitly shared with you", auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const partnerId = c.get('partnerId');
    if (!partnerId) return c.json({ items: [] });
    const rows = await all<PersonalDuaRow & { author_name: string | null }>(c.env,
      `SELECT d.*, p.display_name AS author_name FROM deen_duas d LEFT JOIN user_profiles p ON p.user_id=d.user_id
       WHERE d.user_id=? AND d.couple_id=? AND d.visibility='shared' AND d.deleted_at IS NULL ORDER BY d.updated_at DESC`, partnerId, c.get('coupleId'));
    return c.json({ items: rows.map((r) => toPersonalDua(r, c.get('userId'))) });
  });

  register(app, { method: 'get', path: '/deen/duas/:id', summary: 'Read one of your duas or a shared spouse dua', auth: 'user' }, requireUser, async (c) => {
    const row = await personalDuaRow(c.env, c.req.param('id')!);
    if (!row) throw notFound();
    const userId = c.get('userId');
    if (row.user_id !== userId) {
      const m = await membershipOf(c.env, userId);
      if (!(row.visibility === 'shared' && row.couple_id === m?.coupleId && row.user_id === m?.partnerId)) throw notFound();
    }
    const author = await first<{ display_name: string | null }>(c.env, 'SELECT display_name FROM user_profiles WHERE user_id=?', row.user_id);
    return c.json(toPersonalDua({ ...row, author_name: author?.display_name ?? null }, userId));
  });

  register(app, { method: 'patch', path: '/deen/duas/:id', summary: 'Edit your dua or journal entry', auth: 'user', body: duaPersonalUpdateSchema }, requireUser, async (c) => {
    const input = await readBody(c, duaPersonalUpdateSchema);
    const userId = c.get('userId');
    const row = await first<PersonalDuaRow>(c.env, 'SELECT * FROM deen_duas WHERE id=? AND user_id=? AND deleted_at IS NULL', c.req.param('id')!, userId);
    if (!row) throw notFound();
    if (!(await mediaOwnedBy(c.env, userId, input.voiceMediaId))) throw new ApiError(400, 'validation_failed', 'Voice recording not found');
    const visibility = input.visibility ?? row.visibility;
    const now = Date.now();
    const m = await membershipOf(c.env, userId);
    await run(c.env,
      `UPDATE deen_duas SET kind=?, title=?, body=?, category=?, for_spouse=?, visibility=?, favorite=?, archived=?, reflection=?, card_key=?, voice_media_id=?, couple_id=?, updated_at=?
       WHERE id=? AND user_id=?`,
      input.kind ?? row.kind, input.title === undefined ? row.title : input.title, input.body ?? row.body, input.category ?? row.category,
      input.forSpouse === undefined ? row.for_spouse : input.forSpouse ? 1 : 0, visibility, input.favorite === undefined ? row.favorite : input.favorite ? 1 : 0,
      input.reflection === undefined ? row.reflection : input.reflection, input.cardKey === undefined ? row.card_key : input.cardKey,
      input.voiceMediaId === undefined ? row.voice_media_id : input.voiceMediaId, m?.coupleId ?? row.couple_id, now, row.id, userId);
    if (visibility === 'shared' && row.visibility !== 'shared' && m) await publishDeen(c.env, m.coupleId, 'deen.dua.shared', userId, { duaId: row.id });
    const fresh = await personalDuaRow(c.env, row.id);
    return c.json(toPersonalDua(fresh!, userId));
  });

  register(app, { method: 'post', path: '/deen/duas/:id/share', summary: 'Explicitly share or unshare your dua with your spouse', auth: 'user', body: duaShareSchema }, requireUser, async (c) => {
    const input = await readBody(c, duaShareSchema);
    const userId = c.get('userId');
    const row = await first<PersonalDuaRow>(c.env, 'SELECT * FROM deen_duas WHERE id=? AND user_id=? AND deleted_at IS NULL', c.req.param('id')!, userId);
    if (!row) throw notFound();
    const m = await membershipOf(c.env, userId);
    if (input.visibility === 'shared' && !m?.partnerId) throw new ApiError(403, 'not_paired', 'Your spouse needs to join before you can share this');
    await run(c.env, 'UPDATE deen_duas SET visibility=?, updated_at=? WHERE id=? AND user_id=?', input.visibility, Date.now(), row.id, userId);
    if (input.visibility === 'shared' && m) {
      await enableSharingScope(c.env, userId, 'duas');
      await track(c.env, 'deen_dua_shared', userId, m.coupleId);
      if (input.sendNotification) await notifyDeen(c.env, { userId: m.partnerId, coupleId: m.coupleId, category: 'dua', route: '/deen/dua-journal' });
      await publishDeen(c.env, m.coupleId, 'deen.dua.shared', userId, { duaId: row.id });
    }
    const fresh = await personalDuaRow(c.env, row.id);
    return c.json(toPersonalDua(fresh!, userId));
  });

  register(app, { method: 'post', path: '/deen/duas/:id/card', summary: 'Choose a visual card style for your dua', auth: 'user', body: z.object({ cardKey: z.string().trim().min(1).max(60) }) }, requireUser, async (c) => {
    const { cardKey } = await readBody(c, z.object({ cardKey: z.string().trim().min(1).max(60) }));
    const userId = c.get('userId');
    const row = await first<PersonalDuaRow>(c.env, 'SELECT * FROM deen_duas WHERE id=? AND user_id=? AND deleted_at IS NULL', c.req.param('id')!, userId);
    if (!row) throw notFound();
    await run(c.env, 'UPDATE deen_duas SET card_key=?, updated_at=? WHERE id=? AND user_id=?', cardKey, Date.now(), row.id, userId);
    const fresh = await personalDuaRow(c.env, row.id);
    return c.json({ ...toPersonalDua(fresh!, userId), card: { template: cardKey, note: 'Personal supplication — not Quran or Hadith.' } });
  });

  register(app, { method: 'delete', path: '/deen/duas/:id', summary: 'Delete your dua or journal entry', auth: 'user' }, requireUser, async (c) => {
    const res = await run(c.env, 'UPDATE deen_duas SET deleted_at=?, visibility=?, archived=1, updated_at=? WHERE id=? AND user_id=? AND deleted_at IS NULL', Date.now(), 'private', Date.now(), c.req.param('id')!, c.get('userId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  // ---- Dhikr and Tasbih ------------------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/deen/dhikr/catalog', summary: 'Sourced adhkar catalogue (published only)', auth: 'user' }, requireUser, async (c) => {
    const q = validate(z.object({ category: z.string().max(40).optional(), search: z.string().trim().max(80).optional() }), c.req.query());
    const rows = await all<ContentRow>(c.env,
      `SELECT i.*, s.title AS source_title FROM islamic_content i LEFT JOIN content_sources s ON s.id=i.source_id
       WHERE ${PUBLISHED_CONTENT_SQL} AND i.content_type='dhikr' ORDER BY i.id`);
    let items = rows.map(mapDhikrContent).map(publicDhikr);
    if (q.category) items = items.filter((d) => d.categories.includes(q.category!) || d.categories.includes(q.category === 'before_sleep' ? 'sleep' : q.category!));
    if (q.search) {
      const needle = q.search.toLowerCase();
      items = items.filter((d) => [d.transliteration, d.meaning, d.source, d.arabic].filter(Boolean).some((x) => String(x).toLowerCase().includes(needle)));
    }
    return c.json({
      items,
      categories: ADHKAR_CATEGORIES.map((cat) => ({ key: cat.id, title: cat.en, titleAr: cat.ar, icon: cat.icon })),
      styles: TASBIH_STYLES,
      notice: 'Counts attributed to a source are shown with that source. Custom targets are always labelled as personal.',
    });
  });

  register(app, { method: 'get', path: '/deen/dhikr/daily', summary: 'Deterministic daily adhkar selection', auth: 'user' }, requireUser, async (c) => {
    const q = validate(z.object({ category: z.enum(['morning', 'evening']).default('morning') }), c.req.query());
    const prefs = await ensureDeenPrefs(c.env, c.get('userId'));
    const day = todayIn(prefs.time_zone);
    const rows = await all<ContentRow>(c.env,
      `SELECT i.*, s.title AS source_title FROM islamic_content i LEFT JOIN content_sources s ON s.id=i.source_id
       WHERE ${PUBLISHED_CONTENT_SQL} AND i.content_type='dhikr' ORDER BY i.id`);
    const pool = rows.map(mapDhikrContent).map(publicDhikr).filter((d) => d.categories.includes(q.category));
    if (!pool.length) return c.json({ day, category: q.category, items: [] });
    const start = dailyIndex(`${day}:${q.category}`, pool.length);
    const items = Array.from({ length: Math.min(3, pool.length) }, (_, i) => pool[(start + i) % pool.length]!);
    return c.json({ day, category: q.category, items });
  });

  register(app, { method: 'get', path: '/deen/dhikr/sessions', summary: 'Your private dhikr sessions', auth: 'user' }, requireUser, async (c) => {
    const rows = await all<DhikrRow>(c.env, 'SELECT * FROM dhikr_sessions WHERE user_id=? ORDER BY updated_at DESC LIMIT 100', c.get('userId'));
    return c.json({ items: rows.map(toDhikr) });
  });

  register(app, { method: 'post', path: '/deen/dhikr/sessions', summary: 'Save or start a private dhikr session', auth: 'user', body: dhikrSessionSchema }, requireUser, async (c) => {
    const input = await readBody(c, dhikrSessionSchema);
    const userId = c.get('userId');
    const m = await membershipOf(c.env, userId);
    if (input.origin === 'sourced' && input.dhikrId) {
      const exists = await first(c.env, `SELECT 1 AS ok FROM islamic_content WHERE id=? AND ${PUBLISHED_CONTENT_SQL} AND content_type='dhikr'`, `dua:${input.dhikrId}`);
      if (!exists) throw new ApiError(400, 'validation_failed', 'Unknown dhikr');
    }
    const now = Date.now();
    const id = uid();
    await run(c.env,
      'INSERT INTO dhikr_sessions (id,user_id,couple_id,dhikr_id,label,target,count,origin,style,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
      id, userId, m?.coupleId ?? null, input.dhikrId ?? null, input.label, input.target, input.count ?? 0, input.origin, input.style, now, now);
    const row = await first<DhikrRow>(c.env, 'SELECT * FROM dhikr_sessions WHERE id=?', id);
    return c.json(toDhikr(row!), 201);
  });

  register(app, { method: 'patch', path: '/deen/dhikr/sessions/:id', summary: 'Save progress on your private dhikr session', auth: 'user', body: dhikrSessionUpdateSchema }, requireUser, async (c) => {
    const input = await readBody(c, dhikrSessionUpdateSchema);
    const userId = c.get('userId');
    const row = await first<DhikrRow>(c.env, 'SELECT * FROM dhikr_sessions WHERE id=? AND user_id=?', c.req.param('id')!, userId);
    if (!row) throw notFound();
    const now = Date.now();
    const completedAt = input.completed ? (row.completed_at ?? now) : row.completed_at;
    await run(c.env,
      'UPDATE dhikr_sessions SET count=?, target=?, style=?, label=?, completed_at=?, updated_at=? WHERE id=? AND user_id=?',
      input.count ?? row.count, input.target ?? row.target, input.style ?? row.style, input.label ?? row.label, completedAt, now, row.id, userId);
    if (input.completed) await track(c.env, 'deen_dhikr_session_saved', userId, (await membershipOf(c.env, userId))?.coupleId ?? null);
    const fresh = await first<DhikrRow>(c.env, 'SELECT * FROM dhikr_sessions WHERE id=?', row.id);
    return c.json(toDhikr(fresh!));
  });

  register(app, { method: 'delete', path: '/deen/dhikr/sessions/:id', summary: 'Delete your dhikr session', auth: 'user' }, requireUser, async (c) => {
    const res = await run(c.env, 'DELETE FROM dhikr_sessions WHERE id=? AND user_id=?', c.req.param('id')!, c.get('userId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  register(app, { method: 'get', path: '/deen/dhikr/stats', summary: 'Private dhikr history summary (no rewards or ranking)', auth: 'user' }, requireUser, async (c) => {
    const stats = await first<{ sessions: number; saved: number | null; completed: number }>(c.env,
      'SELECT COUNT(*) AS sessions, SUM(count) AS saved, SUM(CASE WHEN completed_at IS NOT NULL THEN 1 ELSE 0 END) AS completed FROM dhikr_sessions WHERE user_id=?', c.get('userId'));
    return c.json({
      sessions: stats?.sessions ?? 0, totalCount: stats?.saved ?? 0, completedSessions: stats?.completed ?? 0,
      notice: 'Private to you. Dhikr counts never earn virtual currency and are never shared or ranked.',
    });
  });
}
