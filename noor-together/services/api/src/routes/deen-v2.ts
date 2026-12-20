/**
 * Our Deen V2 — Ramadan Journey, private journal, Dua Letters, Dua Garden, Our Spiritual Journey,
 * Islamic Discovery and Ramadan Together session templates.
 *
 * Privacy: journal entries, Dua Letter drafts/scheduled letters, private Dua Garden markers and
 * private journey timeline entries are visible only to their owner. Shared items require explicit
 * visibility and an active couple. Nothing here exposes worship records or creates religious scores.
 */
import { GARDEN_CATEGORIES, GARDEN_CATEGORY_KEYS, GARDEN_FLOWERS, clampJourneyDay, personalizationSections, ramadanContext } from '@noor-together/deen';
import type {
  DeenJournalEntryDto, DiscoveryCardDto, DuaGardenMarkerDto, DuaLetterDto, RamadanJourneyOverviewDto, SpiritualJourneyEntryDto,
} from '@noor-together/types';
import {
  discoveryProgressSchema, duaGardenMarkerSchema, duaGardenMarkerUpdateSchema, duaLetterScheduleSchema, duaLetterSchema, duaLetterUpdateSchema,
  journalEntrySchema, journalEntryUpdateSchema, spiritualJourneyEntrySchema, spiritualJourneyEntryUpdateSchema,
} from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { membershipOf, requireCouple } from '../lib/couple';
import { ensureDeenPrefs, mediaOwnedBy, notifyDeen, prefsToDto, publishDeen, safeJson } from '../lib/deen';
import { all, first, run, track, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { journeyDayRow, journeyDayDto, sourcedDua } from '../lib/journey';
import { register } from '../lib/router';
import { todayIn } from '../lib/deen';

// ---- Local types & mappers --------------------------------------------------------------------------------------
interface JournalRow { id: string; user_id: string; context: DeenJournalEntryDto['context']; ref_key: string | null; title: string | null; body: string; created_at: number; updated_at: number }
const toJournal = (r: JournalRow): DeenJournalEntryDto => ({ id: r.id, context: r.context, refKey: r.ref_key, title: r.title, body: r.body, createdAt: r.created_at, updatedAt: r.updated_at });

interface StationeryRow { key: string; name: string; collection: string; description: string; palette: string; motif: string; premium_hint: number }

interface LetterRow {
  id: string; sender_id: string; recipient_id: string | null; couple_id: string | null; title: string | null; body: string;
  letter_kind: 'personal' | 'sourced_dua' | 'mixed'; stationery_key: string; dua_content_id: string | null; voice_media_id: string | null;
  status: DuaLetterDto['status']; scheduled_for: number | null; sent_at: number | null; opened_at: number | null; saved_keepsake: number;
  created_at: number; updated_at: number; deleted_at: number | null;
}

async function mapLetter(env: Env, row: LetterRow, userId: string): Promise<DuaLetterDto> {
  const [stationery, dua] = await Promise.all([
    first<{ name: string }>(env, 'SELECT name FROM deen_dua_letter_stationery WHERE key=?', row.stationery_key),
    row.dua_content_id ? sourcedDua(env, row.dua_content_id) : Promise.resolve(null),
  ]);
  return {
    id: row.id, senderId: row.sender_id, recipientId: row.recipient_id, title: row.title, body: row.body, letterKind: row.letter_kind,
    stationeryKey: row.stationery_key, stationeryName: stationery?.name, duaContentId: row.dua_content_id,
    sourcedDua: dua ? { id: dua.id, title: dua.title?.en ?? 'Supplication', arabic: dua.arabic, meaning: dua.meaning, source: dua.source } : null,
    voiceMediaId: row.voice_media_id, status: row.status, scheduledFor: row.scheduled_for, sentAt: row.sent_at, openedAt: row.opened_at,
    savedKeepsake: Boolean(row.saved_keepsake), mine: row.sender_id === userId, createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

async function validateLetterRefs(env: Env, userId: string, input: { stationeryKey?: string; duaContentId?: string | null; voiceMediaId?: string | null }) {
  if (input.stationeryKey) {
    const s = await first<{ key: string }>(env, "SELECT key FROM deen_dua_letter_stationery WHERE key=? AND status='published'", input.stationeryKey);
    if (!s) throw new ApiError(400, 'validation_failed', 'Unknown stationery design');
  }
  if (input.duaContentId) {
    const id = input.duaContentId.startsWith('dua:') ? input.duaContentId : `dua:${input.duaContentId}`;
    const d = await first<{ id: string }>(env, "SELECT id FROM islamic_content WHERE id=? AND content_type IN ('dua','dhikr') AND publication_status='published' AND review_status='approved'", id);
    if (!d) throw new ApiError(400, 'validation_failed', 'Choose a published sourced dua');
  }
  if (input.voiceMediaId && !(await mediaOwnedBy(env, userId, input.voiceMediaId))) throw new ApiError(400, 'validation_failed', 'That voice recording is not yours');
}

// ---- Local discovery category metadata -------------------------------------------------------------------------
const DISCOVERY_CATEGORIES = [
  { key: 'quran', title: 'Quran knowledge', description: 'Structure, preservation and reading habits.' },
  { key: 'seerah', title: 'Seerah', description: 'The life and context of the Prophet ﷺ, without depiction.' },
  { key: 'history', title: 'Islamic history', description: 'Short timelines and historical context.' },
  { key: 'civilization', title: 'Islamic civilisation', description: 'Learning, science, books and craft.' },
  { key: 'manners', title: 'Islamic manners', description: 'Everyday adab for home and neighbours.' },
  { key: 'marriage_family', title: 'Marriage & family', description: 'Editorial relationship guidance; not religious rulings.' },
  { key: 'ramadan', title: 'Ramadan', description: 'Context and practice of the month.' },
  { key: 'hajj_umrah', title: 'Hajj & Umrah', description: 'Places and practical preparation; official sources linked.' },
  { key: 'arabic', title: 'Arabic vocabulary', description: 'Everyday words with root letters and meanings.' },
];

export function deenV2Routes(app: Hono<AppEnv>) {
  // ---- Ramadan Journey (29 or 30 days; no locks, no completion requirements) -------------------------------------
  register(app, { method: 'get', path: '/deen/ramadan/journey', summary: 'Ramadan Journey overview covering the actual 29 or 30 days without locks', auth: 'user' }, requireUser, async (c) => {
    const userId = c.get('userId');
    const prefs = prefsToDto(await ensureDeenPrefs(c.env, userId));
    const today = todayIn(prefs.timeZone);
    const ctx = ramadanContext(today, prefs.hijriMethod, prefs.hijriOffsetDays);
    const length = (ctx.dates.length === 30 ? 30 : 29) as 29 | 30;
    const todayDay = clampJourneyDay(ctx.dayNumber, length);
    const rows = await all<{ ramadan_day: number; slug: string; title: string; theme: string; environment_key: string; quran_surah: number; quran_from: number; quran_to: number }>(c.env,
      "SELECT ramadan_day,slug,title,theme,environment_key,quran_surah,quran_from,quran_to FROM deen_ramadan_journey_days WHERE content_status='published' AND ramadan_day<=? ORDER BY ramadan_day", length);
    const journaled = new Set((await all<{ ref_key: string | null }>(c.env, "SELECT ref_key FROM deen_journal_entries WHERE user_id=? AND context='ramadan_journey' AND deleted_at IS NULL", userId)).map((j) => j.ref_key));
    const dateByDay = new Map(ctx.dates.days.map((d) => [d.night, d.day]));
    const data: RamadanJourneyOverviewDto & { countdownEnabled: boolean; daysUntil: number; start: string } = {
      year: ctx.year, phase: ctx.phase, length, today, todayDay, start: ctx.dates.start, end: ctx.dates.end,
      countdownEnabled: prefs.ramadanCountdownEnabled, daysUntil: ctx.daysUntil,
      days: rows.map((r) => ({
        ramadanDay: r.ramadan_day, slug: r.slug, title: r.title, theme: r.theme, environmentKey: r.environment_key,
        date: dateByDay.get(r.ramadan_day) ?? '', quran: { surah: r.quran_surah, from: r.quran_from, to: r.quran_to },
        isToday: todayDay === r.ramadan_day, isPast: Boolean(todayDay && r.ramadan_day < todayDay),
        journaled: journaled.has(`ramadan-journey:${r.ramadan_day}`),
      })),
      notice: 'Every day is open to revisit at any time. Nothing is locked behind worship activities, and the Journey never measures spiritual progress. Local Hijri adjustments in settings shift the dates.',
    };
    return c.json(data);
  });

  register(app, { method: 'get', path: '/deen/ramadan/journey/:day', summary: 'One Ramadan Journey day with verified Quran passage, sourced dua, editorial reflection and optional journal', auth: 'user' }, requireUser, async (c) => {
    const userId = c.get('userId');
    const dayParam = Number(c.req.param('day'));
    if (!Number.isInteger(dayParam) || dayParam < 1 || dayParam > 30) throw new ApiError(400, 'validation_failed', 'Day must be between 1 and 30');
    const prefs = prefsToDto(await ensureDeenPrefs(c.env, userId));
    const today = todayIn(prefs.timeZone);
    const ctx = ramadanContext(today, prefs.hijriMethod, prefs.hijriOffsetDays);
    const length = ctx.dates.length === 30 ? 30 : 29;
    if (dayParam > length) throw new ApiError(404, 'not_found', `This Ramadan has ${length} days, so day ${dayParam} is not part of it`);
    const row = await journeyDayRow(c.env, dayParam);
    if (!row) throw notFound();
    const keys = prefs.quranTranslationKey ? [prefs.quranTranslationKey] : ['english_saheeh'];
    const data = await journeyDayDto(c.env, row, userId, keys);
    return c.json({
      ...data,
      journey: { year: ctx.year, length, todayDay: clampJourneyDay(ctx.dayNumber, length), date: ctx.dates.days.find((d) => d.night === dayParam)?.day ?? null },
      activitySuggestion: { title: row.activity_title, body: row.activity_body },
    });
  });

  // ---- Private journal entries ------------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/deen/journal', summary: 'Your private Our Deen journal entries', auth: 'user' }, requireUser, async (c) => {
    const q = validate(z.object({ context: z.enum(['ramadan_journey', 'last_ten', 'general']).optional(), limit: z.coerce.number().int().min(1).max(100).default(50) }), c.req.query());
    const rows = await all<JournalRow>(c.env,
      `SELECT id,user_id,context,ref_key,title,body,created_at,updated_at FROM deen_journal_entries WHERE user_id=? AND deleted_at IS NULL
       ${q.context ? 'AND context=?' : ''} ORDER BY updated_at DESC LIMIT ?`, ...(q.context ? [c.get('userId'), q.context, q.limit] : [c.get('userId'), q.limit]));
    return c.json({ items: rows.map(toJournal), privacy: 'Journal entries are private to you. They are never shared automatically with your spouse, notifications, realtime events or administrators.' });
  });

  register(app, { method: 'post', path: '/deen/journal', summary: 'Write a private journal entry', auth: 'user', body: journalEntrySchema }, requireUser, async (c) => {
    const input = await readBody(c, journalEntrySchema);
    const m = await membershipOf(c.env, c.get('userId'));
    const id = uid();
    const now = Date.now();
    await run(c.env, 'INSERT INTO deen_journal_entries (id,user_id,couple_id,context,ref_key,title,body,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)',
      id, c.get('userId'), m?.coupleId ?? null, input.context, input.refKey ?? null, input.title ?? null, input.body, now, now);
    const row = await first<JournalRow>(c.env, 'SELECT id,user_id,context,ref_key,title,body,created_at,updated_at FROM deen_journal_entries WHERE id=?', id);
    return c.json(toJournal(row!), 201);
  });

  register(app, { method: 'patch', path: '/deen/journal/:id', summary: 'Edit your private journal entry', auth: 'user', body: journalEntryUpdateSchema }, requireUser, async (c) => {
    const input = await readBody(c, journalEntryUpdateSchema);
    const row = await first<JournalRow>(c.env, 'SELECT id,user_id,context,ref_key,title,body,created_at,updated_at FROM deen_journal_entries WHERE id=? AND user_id=? AND deleted_at IS NULL', c.req.param('id')!, c.get('userId'));
    if (!row) throw notFound();
    await run(c.env, 'UPDATE deen_journal_entries SET title=?, body=?, ref_key=?, updated_at=? WHERE id=? AND user_id=?',
      input.title === undefined ? row.title : input.title, input.body ?? row.body, input.refKey === undefined ? row.ref_key : input.refKey, Date.now(), row.id, c.get('userId'));
    const fresh = await first<JournalRow>(c.env, 'SELECT id,user_id,context,ref_key,title,body,created_at,updated_at FROM deen_journal_entries WHERE id=?', row.id);
    return c.json(toJournal(fresh!));
  });

  register(app, { method: 'delete', path: '/deen/journal/:id', summary: 'Delete your private journal entry', auth: 'user' }, requireUser, async (c) => {
    const res = await run(c.env, 'UPDATE deen_journal_entries SET deleted_at=?, updated_at=? WHERE id=? AND user_id=? AND deleted_at IS NULL', Date.now(), Date.now(), c.req.param('id')!, c.get('userId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  // ---- Dua Letters ------------------------------------------------------------------------------------------------
  register(app, { method: 'get', path: '/deen/dua-letters/stationery', summary: 'Original Dua Letter stationery collections', auth: 'user' }, requireUser, async (c) => {
    const rows = await all<StationeryRow>(c.env, "SELECT key,name,collection,description,palette,motif,premium_hint FROM deen_dua_letter_stationery WHERE status='published' ORDER BY position,key");
    return c.json({
      items: rows.map((r) => ({ key: r.key, name: r.name, collection: r.collection, description: r.description, palette: safeJson<string[]>(r.palette, []), motif: r.motif, premiumHint: Boolean(r.premium_hint) })),
      notice: 'All stationery designs are original NOOR artwork available without any purchase. Personal supplications are clearly distinguished from Quranic or transmitted duas.',
    });
  });

  register(app, { method: 'get', path: '/deen/dua-letters', summary: 'Your Dua Letters, scheduled letters and letters received from your spouse', auth: 'user' }, requireUser, async (c) => {
    const userId = c.get('userId');
    const m = await membershipOf(c.env, userId);
    const outgoing = await all<LetterRow>(c.env, 'SELECT * FROM deen_dua_letters WHERE sender_id=? AND deleted_at IS NULL ORDER BY updated_at DESC LIMIT 80', userId);
    let incoming: LetterRow[] = [];
    if (m?.partnerId) {
      incoming = await all<LetterRow>(c.env,
        "SELECT * FROM deen_dua_letters WHERE couple_id=? AND recipient_id=? AND sender_id=? AND status IN ('sent','opened') AND deleted_at IS NULL ORDER BY COALESCE(sent_at, created_at) DESC LIMIT 80",
        m.coupleId, userId, m.partnerId);
    }
    return c.json({
      outgoing: await Promise.all(outgoing.map((r) => mapLetter(c.env, r, userId))),
      incoming: await Promise.all(incoming.map((r) => mapLetter(c.env, r, userId))),
      paired: Boolean(m?.partnerId),
      notice: 'Drafts and scheduled letters are visible only to you. A letter becomes visible to your spouse only after it is sent or delivered. Cancelled scheduled letters are never delivered.',
    });
  });

  register(app, { method: 'post', path: '/deen/dua-letters', summary: 'Create a private Dua Letter draft', auth: 'user', body: duaLetterSchema }, requireUser, async (c) => {
    const input = await readBody(c, duaLetterSchema);
    const userId = c.get('userId');
    await validateLetterRefs(c.env, userId, input);
    const m = await membershipOf(c.env, userId);
    const id = uid();
    const now = Date.now();
    await run(c.env,
      `INSERT INTO deen_dua_letters (id,sender_id,couple_id,title,body,letter_kind,stationery_key,dua_content_id,voice_media_id,status,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,'draft',?,?)`,
      id, userId, m?.coupleId ?? null, input.title ?? null, input.body ?? '', input.letterKind, input.stationeryKey,
      input.duaContentId ? (input.duaContentId.startsWith('dua:') ? input.duaContentId : `dua:${input.duaContentId}`) : null,
      input.voiceMediaId ?? null, now, now);
    const row = await first<LetterRow>(c.env, 'SELECT * FROM deen_dua_letters WHERE id=?', id);
    return c.json(await mapLetter(c.env, row!, userId), 201);
  });

  register(app, { method: 'get', path: '/deen/dua-letters/:id', summary: 'Read one of your Dua Letters or a letter sent to you', auth: 'user' }, requireUser, async (c) => {
    const userId = c.get('userId');
    const row = await first<LetterRow>(c.env, 'SELECT * FROM deen_dua_letters WHERE id=? AND deleted_at IS NULL', c.req.param('id')!);
    if (!row) throw notFound();
    if (row.sender_id === userId) return c.json(await mapLetter(c.env, row, userId));
    if (row.recipient_id === userId && ['sent', 'opened'].includes(row.status)) {
      const m = await membershipOf(c.env, userId);
      if (m && row.couple_id === m.coupleId) return c.json(await mapLetter(c.env, row, userId));
    }
    throw notFound();
  });

  register(app, { method: 'patch', path: '/deen/dua-letters/:id', summary: 'Edit your Dua Letter draft', auth: 'user', body: duaLetterUpdateSchema }, requireUser, async (c) => {
    const input = await readBody(c, duaLetterUpdateSchema);
    const userId = c.get('userId');
    const row = await first<LetterRow>(c.env, 'SELECT * FROM deen_dua_letters WHERE id=? AND sender_id=? AND deleted_at IS NULL', c.req.param('id')!, userId);
    if (!row) throw notFound();
    if (row.status !== 'draft') throw new ApiError(409, 'invalid_state', 'Only drafts can be edited. Cancel a scheduled letter first.');
    await validateLetterRefs(c.env, userId, input);
    const duaContentId = input.duaContentId === undefined ? row.dua_content_id : input.duaContentId ? (input.duaContentId.startsWith('dua:') ? input.duaContentId : `dua:${input.duaContentId}`) : null;
    await run(c.env,
      'UPDATE deen_dua_letters SET title=?, body=?, letter_kind=?, stationery_key=?, dua_content_id=?, voice_media_id=?, updated_at=? WHERE id=? AND sender_id=?',
      input.title === undefined ? row.title : input.title, input.body ?? row.body, input.letterKind ?? row.letter_kind,
      input.stationeryKey ?? row.stationery_key, duaContentId, input.voiceMediaId === undefined ? row.voice_media_id : input.voiceMediaId, Date.now(), row.id, userId);
    const fresh = await first<LetterRow>(c.env, 'SELECT * FROM deen_dua_letters WHERE id=?', row.id);
    return c.json(await mapLetter(c.env, fresh!, userId));
  });

  register(app, { method: 'delete', path: '/deen/dua-letters/:id', summary: 'Delete your own Dua Letter draft, cancelled letter or keepsake', auth: 'user' }, requireUser, async (c) => {
    const row = await first<LetterRow>(c.env, 'SELECT * FROM deen_dua_letters WHERE id=? AND sender_id=? AND deleted_at IS NULL', c.req.param('id')!, c.get('userId'));
    if (!row) throw notFound();
    if (!['draft', 'cancelled'].includes(row.status) && !row.saved_keepsake) throw new ApiError(409, 'invalid_state', 'Sent letters can be kept as a keepsake; drafts and cancelled letters can be deleted.');
    await run(c.env, 'UPDATE deen_dua_letters SET deleted_at=?, scheduled_for=NULL, updated_at=? WHERE id=? AND sender_id=?', Date.now(), Date.now(), row.id, c.get('userId'));
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/deen/dua-letters/:id/send', summary: 'Send a Dua Letter to your spouse immediately', auth: 'paired' }, requireUser, requireCouple(true), async (c) => {
    const userId = c.get('userId');
    const row = await first<LetterRow>(c.env, 'SELECT * FROM deen_dua_letters WHERE id=? AND sender_id=? AND deleted_at IS NULL', c.req.param('id')!, userId);
    if (!row) throw notFound();
    if (row.status !== 'draft') throw new ApiError(409, 'invalid_state', 'Only drafts can be sent. Cancel a scheduled delivery first.');
    if (!row.body.trim() && !row.dua_content_id && !row.voice_media_id) throw new ApiError(400, 'validation_failed', 'Add a message, a sourced dua or a voice note first');
    const now = Date.now();
    await run(c.env, "UPDATE deen_dua_letters SET status='sent', recipient_id=?, couple_id=?, sent_at=?, scheduled_for=NULL, updated_at=? WHERE id=? AND sender_id=? AND status='draft'",
      c.get('partnerId'), c.get('coupleId'), now, now, row.id, userId);
    await notifyDeen(c.env, { userId: c.get('partnerId'), coupleId: c.get('coupleId'), category: 'dua', route: '/deen/dua-letters' });
    await publishDeen(c.env, c.get('coupleId'), 'deen.letter.sent', userId, { letterId: row.id });
    await track(c.env, 'deen_dua_letter_sent', userId, c.get('coupleId'));
    const fresh = await first<LetterRow>(c.env, 'SELECT * FROM deen_dua_letters WHERE id=?', row.id);
    return c.json(await mapLetter(c.env, fresh!, userId));
  });

  register(app, { method: 'post', path: '/deen/dua-letters/:id/schedule', summary: 'Schedule a Dua Letter for later delivery while keeping it private until then', auth: 'paired', body: duaLetterScheduleSchema }, requireUser, requireCouple(true), async (c) => {
    const input = await readBody(c, duaLetterScheduleSchema);
    const userId = c.get('userId');
    const row = await first<LetterRow>(c.env, 'SELECT * FROM deen_dua_letters WHERE id=? AND sender_id=? AND deleted_at IS NULL', c.req.param('id')!, userId);
    if (!row) throw notFound();
    if (row.status !== 'draft') throw new ApiError(409, 'invalid_state', 'Only drafts can be scheduled');
    if (!row.body.trim() && !row.dua_content_id && !row.voice_media_id) throw new ApiError(400, 'validation_failed', 'Add a message, a sourced dua or a voice note first');
    const now = Date.now();
    if (input.scheduledFor <= now + 30_000) throw new ApiError(400, 'validation_failed', 'Choose a delivery time at least a minute in the future');
    if (input.scheduledFor > now + 366 * 86_400_000) throw new ApiError(400, 'validation_failed', 'Scheduled delivery can be at most one year ahead');
    await run(c.env, "UPDATE deen_dua_letters SET status='scheduled', recipient_id=?, couple_id=?, scheduled_for=?, updated_at=? WHERE id=? AND sender_id=? AND status='draft'",
      c.get('partnerId'), c.get('coupleId'), input.scheduledFor, now, row.id, userId);
    const fresh = await first<LetterRow>(c.env, 'SELECT * FROM deen_dua_letters WHERE id=?', row.id);
    return c.json(await mapLetter(c.env, fresh!, userId));
  });

  register(app, { method: 'post', path: '/deen/dua-letters/:id/cancel-schedule', summary: 'Cancel a scheduled Dua Letter before delivery and return it to a private draft', auth: 'user' }, requireUser, async (c) => {
    const userId = c.get('userId');
    const row = await first<LetterRow>(c.env, 'SELECT * FROM deen_dua_letters WHERE id=? AND sender_id=? AND deleted_at IS NULL', c.req.param('id')!, userId);
    if (!row) throw notFound();
    if (row.status !== 'scheduled') throw new ApiError(409, 'invalid_state', 'This letter is not scheduled');
    await run(c.env, "UPDATE deen_dua_letters SET status='draft', scheduled_for=NULL, recipient_id=NULL, updated_at=? WHERE id=? AND sender_id=? AND status='scheduled'", Date.now(), row.id, userId);
    const fresh = await first<LetterRow>(c.env, 'SELECT * FROM deen_dua_letters WHERE id=?', row.id);
    return c.json({ cancelled: true, letter: await mapLetter(c.env, fresh!, userId) });
  });

  register(app, { method: 'post', path: '/deen/dua-letters/:id/keepsake', summary: 'Save or remove a sent Dua Letter as a shared keepsake', auth: 'user', body: z.object({ saved: z.boolean() }) }, requireUser, async (c) => {
    const input = await readBody(c, z.object({ saved: z.boolean() }));
    const userId = c.get('userId');
    const row = await first<LetterRow>(c.env, 'SELECT * FROM deen_dua_letters WHERE id=? AND deleted_at IS NULL', c.req.param('id')!, );
    if (!row) throw notFound();
    const m = await membershipOf(c.env, userId);
    const participant = row.sender_id === userId || (row.recipient_id === userId && row.couple_id === m?.coupleId);
    if (!participant) throw notFound();
    if (input.saved && row.status !== 'sent' && row.status !== 'opened') throw new ApiError(409, 'invalid_state', 'Only sent letters can be saved as keepsakes');
    await run(c.env, 'UPDATE deen_dua_letters SET saved_keepsake=?, updated_at=? WHERE id=?', input.saved ? 1 : 0, Date.now(), row.id);
    const fresh = await first<LetterRow>(c.env, 'SELECT * FROM deen_dua_letters WHERE id=?', row.id);
    return c.json(await mapLetter(c.env, fresh!, userId));
  });

  register(app, { method: 'post', path: '/deen/dua-letters/:id/open', summary: 'Open a Dua Letter sent to you (recipient only)', auth: 'user' }, requireUser, async (c) => {
    const userId = c.get('userId');
    const row = await first<LetterRow>(c.env, 'SELECT * FROM deen_dua_letters WHERE id=? AND recipient_id=? AND deleted_at IS NULL', c.req.param('id')!, userId);
    if (!row) throw notFound();
    const m = await membershipOf(c.env, userId);
    if (!m || row.couple_id !== m.coupleId) throw notFound();
    if (!['sent', 'opened'].includes(row.status)) throw new ApiError(409, 'invalid_state', 'This letter is not available to open');
    const now = Date.now();
    if (row.status === 'sent') {
      await run(c.env, "UPDATE deen_dua_letters SET status='opened', opened_at=?, updated_at=? WHERE id=? AND recipient_id=? AND status='sent'", now, now, row.id, userId);
      await publishDeen(c.env, m.coupleId, 'deen.letter.opened', userId, { letterId: row.id });
    }
    const fresh = await first<LetterRow>(c.env, 'SELECT * FROM deen_dua_letters WHERE id=?', row.id);
    return c.json(await mapLetter(c.env, fresh!, userId));
  });

  // ---- Dua Garden (visual organisation only; no growth, scores or religious signals) ------------------------------
  interface GardenRow { id: string; user_id: string; couple_id: string | null; title: string; category: DuaGardenMarkerDto['category']; note: string | null; flower_key: string; visibility: 'private' | 'shared'; archived: number; created_at: number; updated_at: number }
  const toMarker = (r: GardenRow, userId: string, partnerName?: string | null): DuaGardenMarkerDto => ({
    id: r.id, title: r.title, category: r.category, note: r.note, flowerKey: r.flower_key, visibility: r.visibility,
    archived: Boolean(r.archived), mine: r.user_id === userId, authorDisplayName: r.user_id === userId ? undefined : partnerName ?? null,
    createdAt: r.created_at, updatedAt: r.updated_at,
  });
  register(app, { method: 'get', path: '/deen/dua-garden', summary: 'Your Dua Garden markers plus markers explicitly shared by your spouse', auth: 'user' }, requireUser, async (c) => {
    const userId = c.get('userId');
    const m = await membershipOf(c.env, userId);
    const mine = await all<GardenRow>(c.env, 'SELECT * FROM deen_dua_garden_markers WHERE user_id=? AND archived=0 ORDER BY updated_at DESC LIMIT 200', userId);
    let shared: GardenRow[] = [];
    let partnerName: string | null = null;
    if (m?.partnerId) {
      shared = await all<GardenRow>(c.env, "SELECT * FROM deen_dua_garden_markers WHERE couple_id=? AND user_id=? AND visibility='shared' AND archived=0 ORDER BY updated_at DESC LIMIT 100", m.coupleId, m.partnerId);
      const p = await first<{ display_name: string | null }>(c.env, 'SELECT display_name FROM user_profiles WHERE user_id=?', m.partnerId);
      partnerName = p?.display_name ?? null;
    }
    return c.json({
      categories: GARDEN_CATEGORIES, flowers: GARDEN_FLOWERS,
      mine: mine.map((r) => toMarker(r, userId)), shared: shared.map((r) => toMarker(r, userId, partnerName)),
      notice: 'The Dua Garden is a calm visual way to organise supplications. Flowers never grow from frequency, duas are never marked accepted or rejected, and no score or currency is involved. Private markers stay private until you explicitly share them.',
    });
  });
  register(app, { method: 'post', path: '/deen/dua-garden', summary: 'Create a private (or explicitly shared) Dua Garden marker', auth: 'user', body: duaGardenMarkerSchema }, requireUser, async (c) => {
    const input = await readBody(c, duaGardenMarkerSchema);
    const userId = c.get('userId');
    if (!GARDEN_CATEGORY_KEYS.includes(input.category)) throw new ApiError(400, 'validation_failed', 'Unknown garden category');
    const flower = input.flowerKey && (GARDEN_FLOWERS as readonly string[]).includes(input.flowerKey) ? input.flowerKey : GARDEN_CATEGORIES.find((g) => g.key === input.category)?.flower ?? 'jasmine';
    const m = await membershipOf(c.env, userId);
    if (input.visibility === 'shared' && !m?.partnerId) throw new ApiError(403, 'no_couple', 'Join a couple space before sharing garden markers');
    const id = uid();
    const now = Date.now();
    await run(c.env, 'INSERT INTO deen_dua_garden_markers (id,user_id,couple_id,title,category,note,flower_key,visibility,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)',
      id, userId, m?.coupleId ?? null, input.title, input.category, input.note ?? null, flower, input.visibility, now, now);
    const row = await first<GardenRow>(c.env, 'SELECT * FROM deen_dua_garden_markers WHERE id=?', id);
    return c.json(toMarker(row!, userId), 201);
  });
  register(app, { method: 'patch', path: '/deen/dua-garden/:id', summary: 'Edit your Dua Garden marker or its visibility', auth: 'user', body: duaGardenMarkerUpdateSchema }, requireUser, async (c) => {
    const input = await readBody(c, duaGardenMarkerUpdateSchema);
    const userId = c.get('userId');
    const row = await first<GardenRow>(c.env, 'SELECT * FROM deen_dua_garden_markers WHERE id=? AND user_id=?', c.req.param('id')!, userId);
    if (!row) throw notFound();
    const m = await membershipOf(c.env, userId);
    const visibility = input.visibility ?? row.visibility;
    if (visibility === 'shared' && !m?.partnerId) throw new ApiError(403, 'no_couple', 'Join a couple space before sharing garden markers');
    if (input.category && !GARDEN_CATEGORY_KEYS.includes(input.category)) throw new ApiError(400, 'validation_failed', 'Unknown garden category');
    const flower = input.flowerKey && (GARDEN_FLOWERS as readonly string[]).includes(input.flowerKey) ? input.flowerKey : row.flower_key;
    await run(c.env, 'UPDATE deen_dua_garden_markers SET title=?, category=?, note=?, flower_key=?, visibility=?, archived=?, updated_at=? WHERE id=? AND user_id=?',
      input.title ?? row.title, input.category ?? row.category, input.note === undefined ? row.note : input.note, flower, visibility,
      input.archived === undefined ? row.archived : input.archived ? 1 : 0, Date.now(), row.id, userId);
    const fresh = await first<GardenRow>(c.env, 'SELECT * FROM deen_dua_garden_markers WHERE id=?', row.id);
    return c.json(toMarker(fresh!, userId));
  });
  register(app, { method: 'delete', path: '/deen/dua-garden/:id', summary: 'Delete your Dua Garden marker', auth: 'user' }, requireUser, async (c) => {
    const res = await run(c.env, 'DELETE FROM deen_dua_garden_markers WHERE id=? AND user_id=?', c.req.param('id')!, c.get('userId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  // ---- Our Spiritual Journey (voluntary shared timeline; private default) ----------------------------------------
  interface JourneyRow { id: string; user_id: string; couple_id: string | null; title: string; body: string | null; category: SpiritualJourneyEntryDto['category']; entry_date: string; visibility: 'private' | 'shared'; photo_media_id: string | null; created_at: number; updated_at: number }
  const toSpiritualEntry = (r: JourneyRow, userId: string, partnerName?: string | null): SpiritualJourneyEntryDto => ({
    id: r.id, title: r.title, body: r.body, category: r.category, entryDate: r.entry_date, visibility: r.visibility, photoMediaId: r.photo_media_id,
    mine: r.user_id === userId, authorDisplayName: r.user_id === userId ? undefined : partnerName ?? null, createdAt: r.created_at, updatedAt: r.updated_at,
  });
  async function journeyEntriesFor(env: Env, userId: string): Promise<SpiritualJourneyEntryDto[]> {
    const m = await membershipOf(env, userId);
    const mine = await all<JourneyRow>(env, 'SELECT * FROM deen_spiritual_journey_entries WHERE user_id=? ORDER BY entry_date DESC, created_at DESC LIMIT 300', userId);
    let shared: JourneyRow[] = [];
    let partnerName: string | null = null;
    if (m?.partnerId) {
      shared = await all<JourneyRow>(env, "SELECT * FROM deen_spiritual_journey_entries WHERE couple_id=? AND user_id=? AND visibility='shared' ORDER BY entry_date DESC, created_at DESC LIMIT 200", m.coupleId, m.partnerId);
      const p = await first<{ display_name: string | null }>(env, 'SELECT display_name FROM user_profiles WHERE user_id=?', m.partnerId);
      partnerName = p?.display_name ?? null;
    }
    return [...mine.map((r) => toSpiritualEntry(r, userId)), ...shared.map((r) => toSpiritualEntry(r, userId, partnerName))].sort((a, b) => (a.entryDate < b.entryDate ? 1 : a.entryDate > b.entryDate ? -1 : b.createdAt - a.createdAt));
  }
  register(app, { method: 'get', path: '/deen/spiritual-journey', summary: 'Voluntary shared timeline of meaningful Islamic experiences (private unless shared)', auth: 'user' }, requireUser, async (c) => {
    const items = await journeyEntriesFor(c.env, c.get('userId'));
    return c.json({
      items,
      categories: ['first_ramadan', 'quran_session', 'reflection', 'learning', 'hajj_umrah', 'eid', 'family_milestone', 'charity', 'gratitude', 'other'],
      notice: 'A gentle memory timeline you choose to add to — never created automatically from private worship records, and never a measure of faith. Entries are private unless you explicitly share them. Export is available for your own records and Phase 7 scrapbooks.',
    });
  });
  register(app, { method: 'get', path: '/deen/spiritual-journey/export', summary: 'Export your own Spiritual Journey entries as JSON or plain text', auth: 'user' }, requireUser, async (c) => {
    const q = validate(z.object({ format: z.enum(['json', 'text']).default('json') }), c.req.query());
    const items = await journeyEntriesFor(c.env, c.get('userId'));
    if (q.format === 'json') return c.json({ format: 'json', exportedAt: Date.now(), items });
    const content = items.map((i) => `[${i.entryDate}] ${i.title} (${i.category.replaceAll('_', ' ')})\n${i.body ?? ''}`).join('\n\n');
    return c.json({ format: 'text', exportedAt: Date.now(), count: items.length, content });
  });
  register(app, { method: 'post', path: '/deen/spiritual-journey', summary: 'Add a memorable entry to Our Spiritual Journey', auth: 'user', body: spiritualJourneyEntrySchema }, requireUser, async (c) => {
    const input = await readBody(c, spiritualJourneyEntrySchema);
    const userId = c.get('userId');
    const m = await membershipOf(c.env, userId);
    if (input.visibility === 'shared' && !m?.partnerId) throw new ApiError(403, 'no_couple', 'Join a couple space before sharing timeline entries');
    if (input.photoMediaId) {
      const ok = await mediaOwnedBy(c.env, userId, input.photoMediaId);
      const asset = await first<{ couple_id: string | null; owner_id: string }>(c.env, 'SELECT couple_id,owner_id FROM media_assets WHERE id=?', input.photoMediaId);
      if (!ok || !asset || (m && asset.couple_id && asset.couple_id !== m.coupleId)) throw new ApiError(400, 'validation_failed', 'That photo is not available to your space');
    }
    const id = uid();
    const now = Date.now();
    await run(c.env, 'INSERT INTO deen_spiritual_journey_entries (id,user_id,couple_id,title,body,category,entry_date,visibility,photo_media_id,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
      id, userId, m?.coupleId ?? null, input.title, input.body ?? null, input.category, input.entryDate, input.visibility, input.photoMediaId ?? null, now, now);
    const row = await first<JourneyRow>(c.env, 'SELECT * FROM deen_spiritual_journey_entries WHERE id=?', id);
    return c.json(toSpiritualEntry(row!, userId), 201);
  });
  register(app, { method: 'patch', path: '/deen/spiritual-journey/:id', summary: 'Edit your Spiritual Journey entry or privacy', auth: 'user', body: spiritualJourneyEntryUpdateSchema }, requireUser, async (c) => {
    const input = await readBody(c, spiritualJourneyEntryUpdateSchema);
    const userId = c.get('userId');
    const row = await first<JourneyRow>(c.env, 'SELECT * FROM deen_spiritual_journey_entries WHERE id=? AND user_id=?', c.req.param('id')!, userId);
    if (!row) throw notFound();
    const m = await membershipOf(c.env, userId);
    const visibility = input.visibility ?? row.visibility;
    if (visibility === 'shared' && !m?.partnerId) throw new ApiError(403, 'no_couple', 'Join a couple space before sharing timeline entries');
    if (input.photoMediaId) {
      const asset = await first<{ couple_id: string | null; owner_id: string }>(c.env, 'SELECT couple_id,owner_id FROM media_assets WHERE id=?', input.photoMediaId);
      if (!asset || (asset.owner_id !== userId && asset.couple_id !== m?.coupleId)) throw new ApiError(400, 'validation_failed', 'That photo is not available to your space');
    }
    await run(c.env, 'UPDATE deen_spiritual_journey_entries SET title=?, body=?, category=?, entry_date=?, visibility=?, photo_media_id=?, updated_at=? WHERE id=? AND user_id=?',
      input.title ?? row.title, input.body === undefined ? row.body : input.body, input.category ?? row.category, input.entryDate ?? row.entry_date,
      visibility, input.photoMediaId === undefined ? row.photo_media_id : input.photoMediaId, Date.now(), row.id, userId);
    const fresh = await first<JourneyRow>(c.env, 'SELECT * FROM deen_spiritual_journey_entries WHERE id=?', row.id);
    return c.json(toSpiritualEntry(fresh!, userId));
  });
  register(app, { method: 'delete', path: '/deen/spiritual-journey/:id', summary: 'Delete your own Spiritual Journey entry', auth: 'user' }, requireUser, async (c) => {
    const res = await run(c.env, 'DELETE FROM deen_spiritual_journey_entries WHERE id=? AND user_id=?', c.req.param('id')!, c.get('userId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  // ---- Islamic Discovery (editorial cards; source notes; no fabrication) -----------------------------------------
  interface DiscoveryRow { id: string; category: DiscoveryCardDto['category']; kind: DiscoveryCardDto['kind']; title: string; summary: string; body: string; payload: string; art_key: string; source_note: string }
  async function mapDiscovery(env: Env, row: DiscoveryRow, userId: string): Promise<DiscoveryCardDto> {
    const p = await first<{ saved: number; completed: number }>(env, 'SELECT saved,completed FROM deen_discovery_progress WHERE user_id=? AND card_id=?', userId, row.id);
    return { id: row.id, category: row.category, kind: row.kind, title: row.title, summary: row.summary, body: row.body, payload: safeJson<Record<string, unknown>>(row.payload, {}), artKey: row.art_key, sourceNote: row.source_note, saved: Boolean(p?.saved), completed: Boolean(p?.completed) };
  }
  register(app, { method: 'get', path: '/deen/discovery', summary: 'Islamic Discovery cards, timelines, vocabulary and private knowledge checks', auth: 'user' }, requireUser, async (c) => {
    const q = validate(z.object({ category: z.string().max(40).optional(), saved: z.enum(['1', 'true']).optional() }), c.req.query());
    const rows = await all<DiscoveryRow>(c.env,
      `SELECT id,category,kind,title,summary,body,payload,art_key,source_note FROM deen_discovery_cards WHERE status='published' ${q.category ? 'AND category=?' : ''} ORDER BY position,id`,
      ...(q.category ? [q.category] : []));
    let items = await Promise.all(rows.map((r) => mapDiscovery(c.env, r, c.get('userId'))));
    if (q.saved) items = items.filter((i) => i.saved);
    return c.json({
      items, categories: DISCOVERY_CATEGORIES,
      notice: 'Discovery content is original NOOR editorial education with source notes. It is not a religious ruling, tafsir or authenticity grading. Sensitive religious material requires qualified review before publication; nothing is fabricated.',
    });
  });
  register(app, { method: 'get', path: '/deen/discovery/:id', summary: 'One Islamic Discovery card with your private progress', auth: 'user' }, requireUser, async (c) => {
    const row = await first<DiscoveryRow>(c.env, "SELECT id,category,kind,title,summary,body,payload,art_key,source_note FROM deen_discovery_cards WHERE id=? AND status='published'", c.req.param('id')!);
    if (!row) throw notFound();
    const now = Date.now();
    await run(c.env,
      `INSERT INTO deen_discovery_progress (user_id,card_id,saved,completed,last_viewed_at,updated_at) VALUES (?,?,0,0,?,?)
       ON CONFLICT(user_id,card_id) DO UPDATE SET last_viewed_at=excluded.last_viewed_at, updated_at=excluded.updated_at`,
      c.get('userId'), row.id, now, now);
    return c.json(await mapDiscovery(c.env, row, c.get('userId')));
  });
  register(app, { method: 'put', path: '/deen/discovery/:id/progress', summary: 'Save or mark an Islamic Discovery card as read (private)', auth: 'user', body: discoveryProgressSchema }, requireUser, async (c) => {
    const input = await readBody(c, discoveryProgressSchema);
    const row = await first<DiscoveryRow>(c.env, "SELECT id,category,kind,title,summary,body,payload,art_key,source_note FROM deen_discovery_cards WHERE id=? AND status='published'", c.req.param('id')!);
    if (!row) throw notFound();
    const existing = await first<{ saved: number; completed: number }>(c.env, 'SELECT saved,completed FROM deen_discovery_progress WHERE user_id=? AND card_id=?', c.get('userId'), row.id);
    const saved = input.saved === undefined ? Boolean(existing?.saved) : input.saved;
    const completed = input.completed === undefined ? Boolean(existing?.completed) : input.completed;
    const now = Date.now();
    await run(c.env,
      `INSERT INTO deen_discovery_progress (user_id,card_id,saved,completed,last_viewed_at,updated_at) VALUES (?,?,?,?,?,?)
       ON CONFLICT(user_id,card_id) DO UPDATE SET saved=excluded.saved, completed=excluded.completed, updated_at=excluded.updated_at`,
      c.get('userId'), row.id, saved ? 1 : 0, completed ? 1 : 0, now, now);
    return c.json(await mapDiscovery(c.env, row, c.get('userId')));
  });

  // ---- Curated Ramadan Together session templates ----------------------------------------------------------------
  register(app, { method: 'get', path: '/deen/sessions/templates', summary: 'Curated Ramadan and Eid Together Time session templates', auth: 'user' }, requireUser, async (c) => {
    const rows = await all<{ key: string; title: string; description: string; session_kind: string; duration_minutes: number; steps: string; season: 'ramadan' | 'eid' | 'general' }>(c.env,
      "SELECT key,title,description,session_kind,duration_minutes,steps,season FROM deen_session_templates WHERE status='published' ORDER BY position,key");
    return c.json({
      items: rows.map((r) => ({ key: r.key, title: r.title, description: r.description, sessionKind: r.session_kind, durationMinutes: r.duration_minutes, steps: safeJson(r.steps, []), season: r.season })),
      notice: 'Every activity is optional. Either spouse can pause, skip an activity or leave at any time; sessions never require completion or create religious performance scores.',
    });
  });

  // ---- Discovery of private journal usage for daily personalisation ----------------------------------------------
  // Small helper endpoint used by the dashboard personalisation settings preview.
  register(app, { method: 'get', path: '/deen/personalization', summary: 'Deterministic dashboard personalisation options based on explicit preferences only', auth: 'user' }, requireUser, async (c) => {
    const prefs = prefsToDto(await ensureDeenPrefs(c.env, c.get('userId')));
    return c.json({
      enabled: prefs.personalizationEnabled,
      topics: prefs.personalizationTopics,
      sections: personalizationSections(prefs.personalizationEnabled, prefs.personalizationTopics),
      notice: 'Personalisation uses only topics you explicitly choose. It never infers religiosity, school of thought, spiritual status or private beliefs, never uses prayer/fasting records, and can be disabled entirely.',
    });
  });
}

