import { addDays, dateInZone, localMidnightUtc, zonedTimeToUtc, isTimeZone } from '@noor-together/shared-utils';
import type { FutureLetter, LoveNote, Stationery } from '@noor-together/types';
import {
  futureLetterSchema, futureLetterUpdateSchema, loveNoteReactionSchema, loveNoteSchema, loveNoteUpdateSchema, pageSchema,
} from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { coupleTimeZone, notifySafe, recordConnectionEvent } from '../lib/connection';
import { all, first, run, track, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { register } from '../lib/router';

interface NoteRow {
  id: string; author_id: string; title: string | null; body: string; kind: LoveNote['kind']; stationery_key: string | null;
  media_id: string | null; status: LoveNote['status']; read_at: number | null; delivered_at: number | null; opened_at: number | null;
  reply_to_id: string | null; created_at: number; updated_at: number;
  signature?: string | null; customizations?: string | null; drawing_id?: string | null;
}

const toNote = (r: NoteRow, reactions?: LoveNote['reactions']): LoveNote => ({
  id: r.id, authorId: r.author_id, title: r.title, body: r.body, kind: r.kind, stationeryKey: r.stationery_key,
  mediaId: r.media_id, status: r.status, readAt: r.read_at, deliveredAt: r.delivered_at, openedAt: r.opened_at,
  replyToId: r.reply_to_id, createdAt: r.created_at, updatedAt: r.updated_at,
  signature: r.signature ?? null, customizations: r.customizations ? JSON.parse(r.customizations) as Record<string, string | null> : null,
  drawingId: r.drawing_id ?? null, ...(reactions ? { reactions } : {}),
});

async function noteReactions(env: Env, ids: string[]) {
  if (!ids.length) return new Map<string, NonNullable<LoveNote['reactions']>>();
  const rows = await all<{ love_note_id: string; user_id: string; reaction: string; created_at: number }>(env,
    `SELECT love_note_id,user_id,reaction,created_at FROM love_note_reactions WHERE love_note_id IN (${ids.map(() => '?').join(',')}) ORDER BY created_at`, ...ids);
  const map = new Map<string, NonNullable<LoveNote['reactions']>>();
  for (const r of rows) {
    const list = map.get(r.love_note_id) ?? [];
    list.push({ userId: r.user_id, reaction: r.reaction, createdAt: r.created_at });
    map.set(r.love_note_id, list);
  }
  return map;
}

async function assertMedia(env: Env, coupleId: string, mediaId: string | null | undefined) {
  if (!mediaId) return;
  const media = await first<{ id: string }>(env, 'SELECT id FROM media_assets WHERE id=? AND couple_id=?', mediaId, coupleId);
  if (!media) throw new ApiError(400, 'invalid_media', 'That attachment is not part of your private space');
}

async function assertStationery(env: Env, key: string | null | undefined) {
  if (!key) return;
  const s = await first(env, "SELECT 1 AS ok FROM stationery_definitions WHERE key=? AND status='published'", key);
  if (!s) throw new ApiError(400, 'invalid_stationery', 'Choose an available stationery');
}

export async function sendLoveNote(env: Env, noteId: string, userId: string, coupleId: string, partnerId: string | null): Promise<NoteRow> {
  const now = Date.now();
  const res = await run(env, "UPDATE love_notes SET status='sent', delivered_at=?, updated_at=? WHERE id=? AND couple_id=? AND author_id=? AND status='draft' AND deleted_at IS NULL", now, now, noteId, coupleId, userId);
  if (!res.meta.changes) {
    const existing = await first<NoteRow>(env, 'SELECT * FROM love_notes WHERE id=? AND couple_id=? AND author_id=? AND status<>\'deleted\'', noteId, coupleId, userId);
    if (!existing) throw notFound();
    if (existing.status !== 'sent') throw new ApiError(409, 'not_draft', 'This letter has already been handled');
    return existing;
  }
  await recordConnectionEvent(env, { coupleId, actorId: userId, kind: 'love_note_sent', refId: noteId, title: 'A letter was sent' });
  await track(env, 'love_note_sent', userId, coupleId);
  await notifySafe(env, { userId: partnerId, coupleId, category: 'love_note', route: `/connect/received-letter?note=${noteId}` });
  await publish(env, coupleId, 'note.created', userId, { noteId });
  return (await first<NoteRow>(env, 'SELECT * FROM love_notes WHERE id=?', noteId))!;
}

interface FutureRow {
  id: string; author_id: string; title: string | null; body: string; stationery_key: string | null; media_id: string | null;
  status: FutureLetter['status']; deliver_on: string | null; deliver_at: number; timezone: string; delivered_at: number | null;
  opened_at: number | null; cancelled_at: number | null; created_at: number; updated_at: number;
}
const toFuture = (r: FutureRow): FutureLetter => ({
  id: r.id, authorId: r.author_id, title: r.title, body: r.body, stationeryKey: r.stationery_key, mediaId: r.media_id,
  status: r.status, deliverOn: r.deliver_on, deliverAt: r.deliver_at, timezone: r.timezone, deliveredAt: r.delivered_at,
  openedAt: r.opened_at, cancelledAt: r.cancelled_at, createdAt: r.created_at, updatedAt: r.updated_at,
});

function scheduleAt(deliverOn: string, timezone: string): number {
  if (!isTimeZone(timezone)) throw new ApiError(400, 'validation_failed', 'Unknown time zone');
  return zonedTimeToUtc(deliverOn, '09:00:00', timezone);
}

export function letterRoutes(app: Hono<AppEnv>) {
  register(app, { method: 'get', path: '/stationery', summary: 'Published letter studio templates and favorites', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const userId = c.get('userId');
    const rows = await all<{ key: string; name: string; collection: string; background: string; accent: string; ink: string; font_key: string; envelope_key: string; illustration_key: string | null; animation: string; premium: number; position: number; texture_key: string | null; border_key: string | null; floral_key: string | null; sticker_key: string | null; paper_color: string | null; envelope_style: string | null; favorite: number }>(c.env,
      `SELECT s.key,s.name,s.collection,s.background,s.accent,s.ink,s.font_key,s.envelope_key,s.illustration_key,s.animation,s.premium,s.position,
         s.texture_key,s.border_key,s.floral_key,s.sticker_key,s.paper_color,s.envelope_style,
         EXISTS (SELECT 1 FROM stationery_favorites f WHERE f.user_id=? AND f.stationery_key=s.key) AS favorite
       FROM stationery_definitions s WHERE s.status='published' ORDER BY s.position`, userId);
    return c.json({
      items: rows.map((r): Stationery => ({
        key: r.key, name: r.name, collection: r.collection, background: r.background, accent: r.accent, ink: r.ink,
        fontKey: r.font_key, envelopeKey: r.envelope_key, illustrationKey: r.illustration_key, animation: r.animation,
        premium: Boolean(r.premium), position: r.position, textureKey: r.texture_key, borderKey: r.border_key,
        floralKey: r.floral_key, stickerKey: r.sticker_key, paperColor: r.paper_color, envelopeStyle: r.envelope_style,
        favorite: Boolean(r.favorite),
      })),
    });
  });

  register(app, { method: 'get', path: '/stationery/favorites', summary: 'Your saved favorite stationery designs', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<{ key: string }>(c.env, 'SELECT stationery_key AS key FROM stationery_favorites WHERE user_id=? ORDER BY created_at DESC', c.get('userId'));
    return c.json({ keys: rows.map((r) => r.key) });
  });
  register(app, { method: 'post', path: '/stationery/:key/favorite', summary: 'Save a favorite stationery design', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const key = c.req.param('key')!;
    if (!(await first(c.env, "SELECT 1 AS ok FROM stationery_definitions WHERE key=? AND status='published'", key))) throw notFound();
    await run(c.env, 'INSERT OR IGNORE INTO stationery_favorites (user_id,stationery_key,created_at) VALUES (?,?,?)', c.get('userId'), key, Date.now());
    return c.body(null, 204);
  });
  register(app, { method: 'delete', path: '/stationery/:key/favorite', summary: 'Remove favorite stationery', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    await run(c.env, 'DELETE FROM stationery_favorites WHERE user_id=? AND stationery_key=?', c.get('userId'), c.req.param('key'));
    return c.body(null, 204);
  });

  register(app, { method: 'get', path: '/love-notes', summary: 'Love letters, received and sent, drafts only for the author', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const query = validate(pageSchema.extend({ box: z.enum(['all', 'inbox', 'sent', 'drafts', 'saved']).default('all') }), c.req.query());
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const where: string[] = ["n.couple_id=?", 'n.deleted_at IS NULL'];
    const args: unknown[] = [coupleId];
    if (query.box === 'drafts') { where.push("n.status='draft'", 'n.author_id=?'); args.push(userId); }
    else if (query.box === 'inbox') { where.push("n.status IN ('sent','delivered')", 'n.author_id<>?'); args.push(userId); }
    else if (query.box === 'sent') { where.push("n.status IN ('sent','delivered')", 'n.author_id=?'); args.push(userId); }
    else if (query.box === 'saved') { where.push("n.status IN ('sent','delivered')", "EXISTS (SELECT 1 FROM love_note_reactions r WHERE r.love_note_id=n.id AND r.reaction='saved')"); }
    else { where.push("(n.status IN ('sent','delivered') OR (n.status='draft' AND n.author_id=?))"); args.push(userId); }
    if (query.cursor) { where.push('n.rowid<?'); args.push(query.cursor); }
    const rows = await all<NoteRow & { rowid_: number }>(c.env,
      `SELECT n.rowid AS rowid_, n.id,n.author_id,n.title,n.body,n.kind,n.stationery_key,n.media_id,n.status,n.read_at,n.delivered_at,n.opened_at,n.reply_to_id,n.created_at,n.updated_at,n.signature,n.customizations,n.drawing_id
       FROM love_notes n WHERE ${where.join(' AND ')} ORDER BY n.created_at DESC LIMIT ?`, ...args, query.limit);
    const reactions = await noteReactions(c.env, rows.map((r) => r.id));
    return c.json({
      items: rows.map((r) => toNote(r, reactions.get(r.id) ?? [])),
      nextCursor: rows.length === query.limit ? String(rows.at(-1)!.rowid_) : null,
    });
  });

  register(app, { method: 'get', path: '/love-notes/:id', summary: 'Read one letter (author or spouse; drafts private)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const userId = c.get('userId');
    const row = await first<NoteRow>(c.env, "SELECT id,author_id,title,body,kind,stationery_key,media_id,status,read_at,delivered_at,opened_at,reply_to_id,created_at,updated_at,signature,customizations,drawing_id FROM love_notes WHERE id=? AND couple_id=? AND deleted_at IS NULL", c.req.param('id'), c.get('coupleId'));
    if (!row || (row.status === 'draft' && row.author_id !== userId)) throw notFound();
    const reactions = await noteReactions(c.env, [row.id]);
    const stationery = row.stationery_key ? await first(c.env, 'SELECT key,name,collection,background,accent,ink,font_key,envelope_key,illustration_key,animation,premium,position FROM stationery_definitions WHERE key=?', row.stationery_key) : null;
    return c.json({ note: toNote(row, reactions.get(row.id) ?? []), stationery });
  });

  register(app, { method: 'post', path: '/love-notes', summary: 'Write or draft a love letter', auth: 'couple', body: loveNoteSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, loveNoteSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    await assertMedia(c.env, coupleId, input.mediaId);
    await assertStationery(c.env, input.stationeryKey);
    if (input.drawingId && !(await first(c.env, "SELECT 1 AS ok FROM drawings WHERE id=? AND couple_id=? AND author_id=? AND status<>'deleted'", input.drawingId, coupleId, userId))) throw new ApiError(400, 'invalid_drawing', 'That drawing is not available');
    if (input.replyToId && !(await first(c.env, 'SELECT 1 AS ok FROM love_notes WHERE id=? AND couple_id=?', input.replyToId, coupleId))) throw notFound();
    const id = uid();
    const now = Date.now();
    const customizations = input.customizations ? JSON.stringify(input.customizations) : null;
    if (input.draft) {
      await run(c.env,
        `INSERT INTO love_notes (id,couple_id,author_id,kind,body,title,stationery_key,media_id,reply_to_id,status,created_at,updated_at,signature,customizations,drawing_id) VALUES (?,?,?,?,?,?,?,?,?,'draft',?,?,?,?,?)`,
        id, coupleId, userId, input.kind ?? 'note', input.body, input.title ?? null, input.stationeryKey ?? null, input.mediaId ?? null, input.replyToId ?? null, now, now, input.signature ?? null, customizations, input.drawingId ?? null);
      const row = (await first<NoteRow>(c.env, 'SELECT * FROM love_notes WHERE id=?', id))!;
      return c.json(toNote(row), 201);
    }
    await run(c.env,
      `INSERT INTO love_notes (id,couple_id,author_id,kind,body,title,stationery_key,media_id,reply_to_id,status,created_at,updated_at,signature,customizations,drawing_id) VALUES (?,?,?,?,?,?,?,?,?,'sent',?,?,?,?,?)`,
      id, coupleId, userId, input.kind ?? 'note', input.body, input.title ?? null, input.stationeryKey ?? null, input.mediaId ?? null, input.replyToId ?? null, now, now, input.signature ?? null, customizations, input.drawingId ?? null);
    const row = await sendLoveNote(c.env, id, userId, coupleId, c.get('partnerId'));
    return c.json(toNote(row), 201);
  });

  register(app, { method: 'patch', path: '/love-notes/:id', summary: 'Edit a draft letter', auth: 'couple', body: loveNoteUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, loveNoteUpdateSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const id = c.req.param('id')!;
    const row = await first<NoteRow>(c.env, "SELECT * FROM love_notes WHERE id=? AND couple_id=? AND author_id=? AND status='draft' AND deleted_at IS NULL", id, coupleId, userId);
    if (!row) throw notFound();
    await assertMedia(c.env, coupleId, input.mediaId);
    await assertStationery(c.env, input.stationeryKey);
    if (input.drawingId && !(await first(c.env, "SELECT 1 AS ok FROM drawings WHERE id=? AND couple_id=? AND author_id=? AND status<>'deleted'", input.drawingId, coupleId, userId))) throw new ApiError(400, 'invalid_drawing', 'That drawing is not available');
    await run(c.env,
      `UPDATE love_notes SET title=COALESCE(?,title), body=COALESCE(?,body), stationery_key=COALESCE(?,stationery_key), media_id=COALESCE(?,media_id), kind=COALESCE(?,kind), signature=COALESCE(?,signature), customizations=COALESCE(?,customizations), drawing_id=COALESCE(?,drawing_id), updated_at=? WHERE id=?`,
      input.title ?? null, input.body ?? null, input.stationeryKey ?? null, input.mediaId ?? null, input.kind ?? null, input.signature ?? null, input.customizations ? JSON.stringify(input.customizations) : null, input.drawingId ?? null, Date.now(), id);
    const updated = (await first<NoteRow>(c.env, 'SELECT * FROM love_notes WHERE id=?', id))!;
    if (input.draft === false) {
      const sent = await sendLoveNote(c.env, id, userId, coupleId, c.get('partnerId'));
      return c.json(toNote(sent));
    }
    return c.json(toNote(updated));
  });

  register(app, { method: 'post', path: '/love-notes/:id/send', summary: 'Send a draft letter', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await sendLoveNote(c.env, c.req.param('id')!, c.get('userId'), c.get('coupleId'), c.get('partnerId'));
    return c.json(toNote(row));
  });

  register(app, { method: 'post', path: '/love-notes/:id/open', summary: 'Open a received letter envelope', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const id = c.req.param('id')!;
    const row = await first<NoteRow>(c.env, "SELECT * FROM love_notes WHERE id=? AND couple_id=? AND status IN ('sent','delivered') AND deleted_at IS NULL", id, coupleId);
    if (!row) throw notFound();
    if (row.author_id !== userId && row.opened_at === null) {
      const now = Date.now();
      await run(c.env, "UPDATE love_notes SET opened_at=?, read_at=?, status='delivered', updated_at=? WHERE id=? AND opened_at IS NULL", now, now, now, id);
      await recordConnectionEvent(c.env, { coupleId, actorId: userId, kind: 'letter_opened', refId: id, title: 'Opened a letter' });
      await publish(c.env, coupleId, 'letter.opened', userId, { noteId: id });
    }
    const fresh = (await first<NoteRow>(c.env, 'SELECT * FROM love_notes WHERE id=?', id))!;
    const reactions = await noteReactions(c.env, [id]);
    return c.json(toNote(fresh, reactions.get(id) ?? []));
  });

  register(app, { method: 'post', path: '/love-notes/:id/reaction', summary: 'React to or save a letter', auth: 'couple', body: loveNoteReactionSchema }, requireUser, requireCouple(), async (c) => {
    const { reaction } = await readBody(c, loveNoteReactionSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const id = c.req.param('id')!;
    const row = await first<NoteRow>(c.env, "SELECT * FROM love_notes WHERE id=? AND couple_id=? AND status IN ('sent','delivered') AND deleted_at IS NULL", id, coupleId);
    if (!row) throw notFound();
    const now = Date.now();
    await run(c.env,
      `INSERT INTO love_note_reactions (love_note_id,user_id,reaction,created_at,updated_at) VALUES (?,?,?,?,?)
       ON CONFLICT (love_note_id,user_id) DO UPDATE SET reaction=excluded.reaction, updated_at=excluded.updated_at`, id, userId, reaction, now, now);
    if (row.author_id !== userId && row.opened_at === null) {
      await run(c.env, "UPDATE love_notes SET opened_at=?, read_at=?, status='delivered', updated_at=? WHERE id=? AND opened_at IS NULL", now, now, now, id);
    }
    await publish(c.env, coupleId, 'letter.reaction', userId, { noteId: id });
    return c.json({ noteId: id, reaction });
  });

  register(app, { method: 'delete', path: '/love-notes/:id', summary: 'Delete a letter (author only)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const res = await run(c.env, "UPDATE love_notes SET status='deleted', deleted_at=?, updated_at=? WHERE id=? AND couple_id=? AND author_id=? AND deleted_at IS NULL", Date.now(), Date.now(), c.req.param('id'), c.get('coupleId'), c.get('userId'));
    if (!res.meta.changes) throw notFound();
    await run(c.env, 'DELETE FROM connection_memories WHERE couple_id=? AND source_type=\'love_note\' AND source_id=?', c.get('coupleId'), c.req.param('id'));
    return c.body(null, 204);
  });

  // Future letters / time capsules.
  register(app, { method: 'get', path: '/future-letters', summary: 'Scheduled and delivered time capsules (author sees own drafts; recipient only after delivery)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const box = validate(z.object({ box: z.enum(['all', 'mine', 'received', 'upcoming']).default('all') }), c.req.query()).box;
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    if (box === 'upcoming') {
      // Recipient view: metadata only, never title or body before scheduled release.
      const rows = await all<{ id: string; deliver_on: string | null; deliver_at: number; stationery_key: string | null; timezone: string }>(c.env,
        "SELECT id,deliver_on,deliver_at,stationery_key,timezone FROM future_letters WHERE couple_id=? AND author_id<>? AND status='scheduled' AND delivered_at IS NULL ORDER BY deliver_at", coupleId, userId);
      return c.json({ items: rows.map((r) => ({ id: r.id, deliverOn: r.deliver_on, deliverAt: r.deliver_at, stationeryKey: r.stationery_key, timezone: r.timezone, locked: true })) });
    }
    const rows = await all<FutureRow>(c.env,
      `SELECT id,author_id,title,body,stationery_key,media_id,status,deliver_on,deliver_at,timezone,delivered_at,opened_at,cancelled_at,created_at,updated_at
       FROM future_letters WHERE couple_id=? AND (
         (author_id=? AND (?='all' OR ?='mine')) OR (status='delivered' AND author_id<>? AND (?='all' OR ?='received'))
       ) ORDER BY created_at DESC LIMIT 100`,
      coupleId, userId, box, box, userId, box, box);
    return c.json({ items: rows.map(toFuture) });
  });

  register(app, { method: 'get', path: '/future-letters/:id', summary: 'Open a time capsule (recipient blocked until delivery)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const userId = c.get('userId');
    const row = await first<FutureRow>(c.env, 'SELECT id,author_id,title,body,stationery_key,media_id,status,deliver_on,deliver_at,timezone,delivered_at,opened_at,cancelled_at,created_at,updated_at FROM future_letters WHERE id=? AND couple_id=?', c.req.param('id'), c.get('coupleId'));
    if (!row) throw notFound();
    if (row.author_id !== userId && row.status !== 'delivered') throw notFound();
    return c.json(toFuture(row));
  });

  register(app, { method: 'post', path: '/future-letters', summary: 'Write a future letter or save a draft', auth: 'couple', body: futureLetterSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, futureLetterSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    await assertMedia(c.env, coupleId, input.mediaId);
    await assertStationery(c.env, input.stationeryKey);
    const tz = input.timezone ?? await coupleTimeZone(c.env, coupleId);
    if (!isTimeZone(tz)) throw new ApiError(400, 'validation_failed', 'Unknown time zone');
    const draft = Boolean(input.draft) || !input.deliverOn;
    let deliverAt = 0;
    if (!draft) {
      const today = dateInZone(Date.now(), tz);
      if (!input.deliverOn || input.deliverOn <= today) throw new ApiError(400, 'invalid_schedule', 'Choose a future delivery date');
      deliverAt = scheduleAt(input.deliverOn, tz);
    }
    const id = uid();
    const now = Date.now();
    await run(c.env,
      `INSERT INTO future_letters (id,couple_id,author_id,title,body,stationery_key,media_id,status,deliver_on,deliver_at,timezone,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      id, coupleId, userId, input.title ?? null, input.body, input.stationeryKey ?? null, input.mediaId ?? null,
      draft ? 'draft' : 'scheduled', input.deliverOn ?? null, deliverAt, tz, now, now);
    if (!draft) await recordConnectionEvent(c.env, { coupleId, actorId: userId, kind: 'future_letter_scheduled', refId: id, title: 'Scheduled a future letter', detail: `For ${input.deliverOn}` });
    const row = (await first<FutureRow>(c.env, 'SELECT * FROM future_letters WHERE id=?', id))!;
    return c.json(toFuture(row), 201);
  });

  register(app, { method: 'patch', path: '/future-letters/:id', summary: 'Edit a time capsule before delivery', auth: 'couple', body: futureLetterUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, futureLetterUpdateSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const id = c.req.param('id')!;
    const row = await first<FutureRow>(c.env, 'SELECT * FROM future_letters WHERE id=? AND couple_id=? AND author_id=?', id, coupleId, userId);
    if (!row) throw notFound();
    if (!['draft', 'scheduled'].includes(row.status) || row.delivered_at !== null) throw new ApiError(409, 'locked', 'This letter can no longer be edited');
    await assertMedia(c.env, coupleId, input.mediaId);
    await assertStationery(c.env, input.stationeryKey);
    const tz = input.timezone ?? row.timezone;
    if (!isTimeZone(tz)) throw new ApiError(400, 'validation_failed', 'Unknown time zone');
    const deliverOn = input.deliverOn ?? row.deliver_on;
    let deliverAt = row.deliver_at;
    let status = row.status;
    if (input.draft === false || (deliverOn && deliverAt === 0)) {
      if (!deliverOn) throw new ApiError(400, 'invalid_schedule', 'Choose a future delivery date');
      const today = dateInZone(Date.now(), tz);
      if (deliverOn <= today) throw new ApiError(400, 'invalid_schedule', 'Choose a future delivery date');
      deliverAt = scheduleAt(deliverOn, tz);
      status = 'scheduled';
    } else if (deliverOn) {
      deliverAt = scheduleAt(deliverOn, tz);
    }
    await run(c.env,
      `UPDATE future_letters SET title=COALESCE(?,title), body=COALESCE(?,body), stationery_key=COALESCE(?,stationery_key), media_id=COALESCE(?,media_id),
         deliver_on=?, deliver_at=?, timezone=?, status=?, updated_at=? WHERE id=?`,
      input.title ?? null, input.body ?? null, input.stationeryKey ?? null, input.mediaId ?? null, deliverOn ?? null, deliverAt, tz, status, Date.now(), id);
    const fresh = (await first<FutureRow>(c.env, 'SELECT * FROM future_letters WHERE id=?', id))!;
    return c.json(toFuture(fresh));
  });

  register(app, { method: 'post', path: '/future-letters/:id/schedule', summary: 'Schedule a saved time-capsule draft', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const id = c.req.param('id')!;
    const row = await first<FutureRow>(c.env, 'SELECT * FROM future_letters WHERE id=? AND couple_id=? AND author_id=?', id, coupleId, userId);
    if (!row) throw notFound();
    if (row.status === 'scheduled') return c.json(toFuture(row));
    if (row.status !== 'draft' || !row.deliver_on) throw new ApiError(400, 'invalid_schedule', 'Choose a future delivery date first');
    const today = dateInZone(Date.now(), row.timezone);
    if (row.deliver_on <= today) throw new ApiError(400, 'invalid_schedule', 'Choose a future delivery date');
    const deliverAt = scheduleAt(row.deliver_on, row.timezone);
    await run(c.env, "UPDATE future_letters SET status='scheduled', deliver_at=?, updated_at=? WHERE id=? AND status='draft'", deliverAt, Date.now(), id);
    await recordConnectionEvent(c.env, { coupleId, actorId: userId, kind: 'future_letter_scheduled', refId: id, title: 'Scheduled a future letter', detail: `For ${row.deliver_on}` });
    return c.json(toFuture((await first<FutureRow>(c.env, 'SELECT * FROM future_letters WHERE id=?', id))!));
  });

  register(app, { method: 'post', path: '/future-letters/:id/cancel', summary: 'Cancel a time capsule before delivery', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const id = c.req.param('id')!;
    const now = Date.now();
    const res = await run(c.env, "UPDATE future_letters SET status='cancelled', cancelled_at=?, updated_at=? WHERE id=? AND couple_id=? AND author_id=? AND status IN ('draft','scheduled') AND delivered_at IS NULL", now, now, id, coupleId, userId);
    if (!res.meta.changes) throw notFound();
    await run(c.env, "INSERT INTO future_letter_delivery_events (id,future_letter_id,status,detail,created_at) VALUES (?,?,'cancelled','author_cancelled',?)", uid(), id, now);
    return c.json(toFuture((await first<FutureRow>(c.env, 'SELECT * FROM future_letters WHERE id=?', id))!));
  });

  register(app, { method: 'post', path: '/future-letters/:id/open', summary: 'Confirm opening a delivered time capsule', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const id = c.req.param('id')!;
    const row = await first<FutureRow>(c.env, 'SELECT * FROM future_letters WHERE id=? AND couple_id=?', id, coupleId);
    if (!row) throw notFound();
    if (row.author_id !== userId && row.status !== 'delivered') throw notFound();
    if (row.author_id !== userId && row.opened_at === null) {
      await run(c.env, 'UPDATE future_letters SET opened_at=?, updated_at=? WHERE id=? AND opened_at IS NULL', Date.now(), Date.now(), id);
      await recordConnectionEvent(c.env, { coupleId, actorId: userId, kind: 'future_letter_opened', refId: id, title: 'Opened a scheduled letter' });
      await publish(c.env, coupleId, 'letter.opened', userId, { futureLetterId: id });
    }
    return c.json(toFuture((await first<FutureRow>(c.env, 'SELECT * FROM future_letters WHERE id=?', id))!));
  });

  register(app, { method: 'delete', path: '/future-letters/:id', summary: 'Delete a draft time capsule', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const res = await run(c.env, "DELETE FROM future_letters WHERE id=? AND couple_id=? AND author_id=? AND status='draft'", c.req.param('id'), c.get('coupleId'), c.get('userId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });
}

export { addDays, localMidnightUtc };
