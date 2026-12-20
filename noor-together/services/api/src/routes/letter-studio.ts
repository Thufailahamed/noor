/** Letter studio extension: drawings, voice letters, postcards and Open When letters. */
import { dateInZone } from '@noor-together/shared-utils';
import { drawingSchema, openWhenSchema, postcardSchema, voiceLetterSchema } from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { notifySafe, recordConnectionEvent } from '../lib/connection';
import { all, first, run, track, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { register } from '../lib/router';

async function coupleTimezone(env: Env, coupleId: string): Promise<string> {
  const r = await first<{ time_zone: string | null; creator_tz: string | null }>(env,
    'SELECT c.time_zone, p.time_zone AS creator_tz FROM couples c LEFT JOIN user_profiles p ON p.user_id=c.created_by WHERE c.id=?', coupleId);
  return r?.time_zone || r?.creator_tz || 'UTC';
}

async function assertAudioMedia(env: Env, coupleId: string, mediaId: string | null | undefined) {
  if (!mediaId) return null;
  const m = await first<{ id: string; mime: string; bytes: number }>(env, 'SELECT id,mime,bytes FROM media_assets WHERE id=? AND couple_id=?', mediaId, coupleId);
  if (!m) throw new ApiError(400, 'invalid_media', 'That recording is not part of your private space');
  if (!m.mime.startsWith('audio/')) throw new ApiError(415, 'unsupported_attachment', 'Only audio recordings can be used here');
  if (m.bytes > 10 * 1024 * 1024) throw new ApiError(413, 'payload_too_large', 'Voice letters can be up to 10 MB');
  return m;
}
async function assertImageMedia(env: Env, coupleId: string, mediaId: string | null | undefined) {
  if (!mediaId) return;
  const m = await first<{ id: string; mime: string }>(env, 'SELECT id,mime FROM media_assets WHERE id=? AND couple_id=?', mediaId, coupleId);
  if (!m) throw new ApiError(400, 'invalid_media', 'That photo is not part of your private space');
  if (!m.mime.startsWith('image/')) throw new ApiError(415, 'unsupported_attachment', 'Only photos can be attached here');
}
async function assertDrawing(env: Env, coupleId: string, drawingId: string | null | undefined, userId?: string) {
  if (!drawingId) return;
  const row = userId
    ? await first(env, "SELECT 1 AS ok FROM drawings WHERE id=? AND couple_id=? AND author_id=? AND status<>'deleted'", drawingId, coupleId, userId)
    : await first(env, "SELECT 1 AS ok FROM drawings WHERE id=? AND couple_id=? AND status<>'deleted'", drawingId, coupleId);
  if (!row) throw new ApiError(400, 'invalid_drawing', 'That drawing is not available');
}
async function assertVoiceLetter(env: Env, coupleId: string, id: string | null | undefined, userId?: string) {
  if (!id) return;
  const row = userId
    ? await first(env, "SELECT 1 AS ok FROM voice_letters WHERE id=? AND couple_id=? AND author_id=? AND status<>'deleted'", id, coupleId, userId)
    : await first(env, "SELECT 1 AS ok FROM voice_letters WHERE id=? AND couple_id=? AND status<>'deleted'", id, coupleId);
  if (!row) throw new ApiError(400, 'validation_failed', 'That voice letter is not available');
}

export async function sendVoiceLetter(env: Env, id: string, userId: string, coupleId: string, partnerId: string | null) {
  const now = Date.now();
  const res = await run(env, "UPDATE voice_letters SET status='sent', sent_at=COALESCE(sent_at,?), updated_at=? WHERE id=? AND couple_id=? AND author_id=? AND status='draft'", now, now, id, coupleId, userId);
  if (res.meta.changes || (await first(env, "SELECT 1 AS ok FROM voice_letters WHERE id=? AND status='sent'", id))) {
    await recordConnectionEvent(env, { coupleId, actorId: userId, kind: 'voice_letter_sent', refId: id, title: 'Sent a voice letter' });
    await track(env, 'voice_letter_sent', userId, coupleId);
    if (res.meta.changes) {
      await notifySafe(env, { userId: partnerId, coupleId, category: 'voice_letter', route: `/connect/voice-letter?id=${id}` });
      await publish(env, coupleId, 'voice_letter.created', userId, { voiceLetterId: id });
    }
  }
  return (await first<Record<string, unknown>>(env, 'SELECT * FROM voice_letters WHERE id=?', id))!;
}

export function studioRoutes(app: Hono<AppEnv>) {
  /* Drawings ----------------------------------------------------------------------------------------------- */
  const toDrawing = (r: Record<string, unknown> & { strokes: string }) => ({ ...r, strokes: JSON.parse(r.strokes) });
  register(app, { method: 'get', path: '/drawings', summary: 'Your drawings and sent drawings for this couple', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<Record<string, unknown> & { strokes: string; author_id: string; status: string }>(c.env,
      "SELECT id,author_id,title,strokes,background,width,height,status,opened_at,saved_at,created_at,updated_at FROM drawings WHERE couple_id=? AND status<>'deleted' AND (author_id=? OR status='sent') ORDER BY created_at DESC LIMIT 60",
      c.get('coupleId'), c.get('userId'));
    return c.json({ items: rows.map((r) => toDrawing({ ...r, authorId: r.author_id, createdAt: r.created_at, updatedAt: r.updated_at })) });
  });
  register(app, { method: 'post', path: '/drawings', summary: 'Save a drawing draft (vector strokes)', auth: 'couple', body: drawingSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, drawingSchema);
    const id = uid();
    const now = Date.now();
    await run(c.env, 'INSERT INTO drawings (id,couple_id,author_id,title,strokes,background,width,height,status,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,\'draft\',?,?)',
      id, c.get('coupleId'), c.get('userId'), input.title ?? null, JSON.stringify(input.strokes), input.background, input.width, input.height, now, now);
    await track(c.env, 'drawing_created', c.get('userId'), c.get('coupleId'));
    const row = (await first<Record<string, unknown> & { strokes: string }>(c.env, 'SELECT id,author_id,title,strokes,background,width,height,status,opened_at,saved_at,created_at,updated_at FROM drawings WHERE id=?', id))!;
    return c.json(toDrawing({ ...row, authorId: row.author_id }), 201);
  });
  register(app, { method: 'get', path: '/drawings/:id', summary: 'Read an authorized drawing', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await first<Record<string, unknown> & { strokes: string; author_id: string; status: string }>(c.env, "SELECT id,author_id,title,strokes,background,width,height,status,opened_at,saved_at,created_at,updated_at FROM drawings WHERE id=? AND couple_id=? AND status<>'deleted'", c.req.param('id'), c.get('coupleId'));
    if (!row || (row.status === 'draft' && row.author_id !== c.get('userId'))) throw notFound();
    return c.json(toDrawing({ ...row, authorId: row.author_id }));
  });
  register(app, { method: 'patch', path: '/drawings/:id', summary: 'Update a drawing draft (author only)', auth: 'couple', body: drawingSchema.partial() }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, drawingSchema.partial());
    const id = c.req.param('id')!;
    const row = await first<{ id: string; strokes: string; background: string; width: number; height: number; title: string | null }>(c.env, "SELECT id,strokes,background,width,height,title FROM drawings WHERE id=? AND couple_id=? AND author_id=? AND status<>'deleted'", id, c.get('coupleId'), c.get('userId'));
    if (!row) throw notFound();
    await run(c.env, 'UPDATE drawings SET title=?, strokes=?, background=?, width=?, height=?, updated_at=? WHERE id=?',
      input.title !== undefined ? input.title : row.title, input.strokes ? JSON.stringify(input.strokes) : row.strokes, input.background ?? row.background, input.width ?? row.width, input.height ?? row.height, Date.now(), id);
    const fresh = (await first<Record<string, unknown> & { strokes: string }>(c.env, 'SELECT id,author_id,title,strokes,background,width,height,status,opened_at,saved_at,created_at,updated_at FROM drawings WHERE id=?', id))!;
    return c.json(toDrawing({ ...fresh, authorId: fresh.author_id }));
  });
  register(app, { method: 'post', path: '/drawings/:id/send', summary: 'Send a drawing to your spouse inbox', auth: 'couple' }, requireUser, requireCouple(true), async (c) => {
    const id = c.req.param('id')!;
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const row = await first<{ id: string }>(c.env, "SELECT id FROM drawings WHERE id=? AND couple_id=? AND author_id=? AND status<>'deleted'", id, coupleId, userId);
    if (!row) throw notFound();
    const now = Date.now();
    await run(c.env, "UPDATE drawings SET status='sent', updated_at=? WHERE id=? AND status='draft'", now, id);
    await recordConnectionEvent(c.env, { coupleId, actorId: userId, kind: 'drawing_sent', refId: id, title: 'Sent a drawing' });
    await track(c.env, 'drawing_sent', userId, coupleId);
    await notifySafe(c.env, { userId: c.get('partnerId'), coupleId, category: 'studio', route: `/connect/drawing?id=${id}` });
    await publish(c.env, coupleId, 'drawing.created', userId, { drawingId: id });
    const fresh = (await first<Record<string, unknown> & { strokes: string }>(c.env, 'SELECT id,author_id,title,strokes,background,width,height,status,opened_at,saved_at,created_at,updated_at FROM drawings WHERE id=?', id))!;
    return c.json(toDrawing({ ...fresh, authorId: fresh.author_id }));
  });
  register(app, { method: 'post', path: '/drawings/:id/open', summary: 'Recipient opens a sent drawing', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const id = c.req.param('id')!;
    const row = await first<{ author_id: string; status: string; opened_at: number | null }>(c.env, "SELECT author_id,status,opened_at FROM drawings WHERE id=? AND couple_id=? AND status<>'deleted'", id, c.get('coupleId'));
    if (!row || row.status !== 'sent') throw notFound();
    if (row.author_id !== c.get('userId') && row.opened_at === null) {
      await run(c.env, 'UPDATE drawings SET opened_at=?, updated_at=? WHERE id=?', Date.now(), Date.now(), id);
      await publish(c.env, c.get('coupleId'), 'inbox.updated', c.get('userId'), { type: 'drawing', id });
    }
    const fresh = (await first<Record<string, unknown> & { strokes: string }>(c.env, 'SELECT id,author_id,title,strokes,background,width,height,status,opened_at,saved_at,created_at,updated_at FROM drawings WHERE id=?', id))!;
    return c.json(toDrawing({ ...fresh, authorId: fresh.author_id }));
  });
  register(app, { method: 'delete', path: '/drawings/:id', summary: 'Delete your drawing', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const res = await run(c.env, "UPDATE drawings SET status='deleted', deleted_at=?, updated_at=? WHERE id=? AND couple_id=? AND author_id=? AND status<>'deleted'", Date.now(), Date.now(), c.req.param('id'), c.get('coupleId'), c.get('userId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  /* Voice letters ----------------------------------------------------------------------------------------- */
  const voiceSelect = 'SELECT id,author_id,title,media_id,cover_key,duration_ms,waveform,status,created_at,sent_at,opened_at,saved_at FROM voice_letters';
  const toVoice = (r: Record<string, unknown>) => ({ ...r, authorId: r.author_id, mediaId: r.media_id, coverKey: r.cover_key, durationMs: r.duration_ms, waveform: JSON.parse(String(r.waveform ?? '[]')), createdAt: r.created_at, sentAt: r.sent_at, openedAt: r.opened_at, savedAt: r.saved_at });
  register(app, { method: 'get', path: '/voice-letters', summary: 'Voice letters, respecting draft privacy', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const box = validate(z.object({ box: z.enum(['all', 'received', 'sent', 'drafts']).default('all') }), c.req.query()).box;
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    let where = "couple_id=? AND status<>'deleted'";
    const args: unknown[] = [coupleId];
    if (box === 'drafts') { where += " AND author_id=? AND status='draft'"; args.push(userId); }
    else if (box === 'received') { where += " AND author_id<>? AND status IN ('sent','opened')"; args.push(userId); }
    else if (box === 'sent') { where += " AND author_id=? AND status IN ('sent','opened')"; args.push(userId); }
    const rows = await all<Record<string, unknown>>(c.env, `${voiceSelect} WHERE ${where} ORDER BY created_at DESC LIMIT 60`, ...args);
    return c.json({ items: rows.map(toVoice) });
  });
  register(app, { method: 'get', path: '/voice-letters/:id', summary: 'Read one voice letter', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await first<Record<string, unknown> & { author_id: string; status: string }>(c.env, `${voiceSelect} WHERE id=? AND couple_id=? AND status<>'deleted'`, c.req.param('id'), c.get('coupleId'));
    if (!row || (row.status === 'draft' && row.author_id !== c.get('userId'))) throw notFound();
    return c.json(toVoice(row));
  });
  register(app, { method: 'post', path: '/voice-letters', summary: 'Record and optionally send a voice letter', auth: 'couple', body: voiceLetterSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, voiceLetterSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    await assertAudioMedia(c.env, coupleId, input.mediaId);
    const id = uid();
    const now = Date.now();
    const draft = Boolean(input.draft) || !input.mediaId;
    await run(c.env,
      'INSERT INTO voice_letters (id,couple_id,author_id,title,media_id,cover_key,duration_ms,waveform,status,created_at,sent_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)',
      id, coupleId, userId, input.title ?? null, input.mediaId ?? null, input.coverKey, input.durationMs, JSON.stringify(input.waveform), draft ? 'draft' : 'sent', now, draft ? null : now);
    if (!draft) {
      await recordConnectionEvent(c.env, { coupleId, actorId: userId, kind: 'voice_letter_sent', refId: id, title: 'Sent a voice letter' });
      await track(c.env, 'voice_letter_sent', userId, coupleId);
      await notifySafe(c.env, { userId: c.get('partnerId'), coupleId, category: 'voice_letter', route: `/connect/voice-letter?id=${id}` });
      await publish(c.env, coupleId, 'voice_letter.created', userId, { voiceLetterId: id });
    }
    const row = (await first<Record<string, unknown>>(c.env, `${voiceSelect} WHERE id=?`, id))!;
    return c.json(toVoice(row), 201);
  });
  register(app, { method: 'patch', path: '/voice-letters/:id', summary: 'Edit a voice letter draft', auth: 'couple', body: voiceLetterSchema.partial() }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, voiceLetterSchema.partial());
    const id = c.req.param('id')!;
    const row = await first<{ id: string; media_id: string | null; title: string | null; cover_key: string; duration_ms: number; waveform: string }>(c.env, "SELECT id,media_id,title,cover_key,duration_ms,waveform FROM voice_letters WHERE id=? AND couple_id=? AND author_id=? AND status='draft'", id, c.get('coupleId'), c.get('userId'));
    if (!row) throw notFound();
    await assertAudioMedia(c.env, c.get('coupleId'), input.mediaId);
    await run(c.env, 'UPDATE voice_letters SET title=?, media_id=?, cover_key=?, duration_ms=?, waveform=?, updated_at=? WHERE id=?',
      input.title !== undefined ? input.title : row.title, input.mediaId !== undefined ? input.mediaId : row.media_id, input.coverKey ?? row.cover_key, input.durationMs ?? row.duration_ms, input.waveform ? JSON.stringify(input.waveform) : row.waveform, Date.now(), id);
    const fresh = (await first<Record<string, unknown>>(c.env, `${voiceSelect} WHERE id=?`, id))!;
    return c.json(toVoice(fresh));
  });
  register(app, { method: 'post', path: '/voice-letters/:id/send', summary: 'Send a voice letter draft', auth: 'couple' }, requireUser, requireCouple(true), async (c) => {
    const id = c.req.param('id')!;
    const row = await first<{ media_id: string | null; status: string }>(c.env, "SELECT media_id,status FROM voice_letters WHERE id=? AND couple_id=? AND author_id=? AND status<>'deleted'", id, c.get('coupleId'), c.get('userId'));
    if (!row) throw notFound();
    if (!row.media_id) throw new ApiError(400, 'validation_failed', 'Record audio before sending');
    const fresh = await sendVoiceLetter(c.env, id, c.get('userId'), c.get('coupleId'), c.get('partnerId'));
    return c.json(toVoice(fresh));
  });
  register(app, { method: 'post', path: '/voice-letters/:id/open', summary: 'Recipient opens a voice letter', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const id = c.req.param('id')!;
    const row = await first<{ author_id: string; status: string; opened_at: number | null }>(c.env, "SELECT author_id,status,opened_at FROM voice_letters WHERE id=? AND couple_id=? AND status<>'deleted'", id, c.get('coupleId'));
    if (!row || row.status === 'draft') throw notFound();
    if (row.author_id !== c.get('userId') && row.opened_at === null) {
      await run(c.env, 'UPDATE voice_letters SET opened_at=?, updated_at=? WHERE id=?', Date.now(), Date.now(), id);
      await publish(c.env, c.get('coupleId'), 'inbox.updated', c.get('userId'), { type: 'voice_letter', id });
    }
    return c.json(toVoice((await first<Record<string, unknown>>(c.env, `${voiceSelect} WHERE id=?`, id))!));
  });
  register(app, { method: 'post', path: '/voice-letters/:id/save', summary: 'Save a received voice letter', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const id = c.req.param('id')!;
    const row = await first<{ author_id: string }>(c.env, "SELECT author_id FROM voice_letters WHERE id=? AND couple_id=? AND status IN ('sent','opened')", id, c.get('coupleId'));
    if (!row) throw notFound();
    await run(c.env, 'UPDATE voice_letters SET saved_at=COALESCE(saved_at,?), updated_at=? WHERE id=?', Date.now(), Date.now(), id);
    await publish(c.env, c.get('coupleId'), 'inbox.updated', c.get('userId'), { type: 'voice_letter', id, saved: true });
    return c.json({ saved: true });
  });
  register(app, { method: 'delete', path: '/voice-letters/:id', summary: 'Delete your voice letter', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const res = await run(c.env, "UPDATE voice_letters SET status='deleted', deleted_at=?, updated_at=? WHERE id=? AND couple_id=? AND author_id=? AND status<>'deleted'", Date.now(), Date.now(), c.req.param('id'), c.get('coupleId'), c.get('userId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  /* Postcards ---------------------------------------------------------------------------------------------- */
  const postcardSelect = 'SELECT id,couple_id,sender_id,recipient_id,template_key,title,message,media_id,drawing_id,stamp_key,location_label,date_label,status,opened_at,saved_at,created_at,updated_at FROM postcards';
  const toPostcard = (r: Record<string, unknown>) => ({ ...r, senderId: r.sender_id, recipientId: r.recipient_id, templateKey: r.template_key, mediaId: r.media_id, drawingId: r.drawing_id, stampKey: r.stamp_key, locationLabel: r.location_label, dateLabel: r.date_label, openedAt: r.opened_at, savedAt: r.saved_at, createdAt: r.created_at, updatedAt: r.updated_at });
  register(app, { method: 'get', path: '/postcard-templates', summary: 'Original postcard designs', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<Record<string, unknown>>(c.env, 'SELECT key,name,collection,description,background,accent,ink,artwork_key,stamp_key,position FROM postcard_templates WHERE active=1 ORDER BY position');
    return c.json({ items: rows.map((r) => ({ key: r.key, name: r.name, collection: r.collection, description: r.description, background: r.background, accent: r.accent, ink: r.ink, artworkKey: r.artwork_key, stampKey: r.stamp_key, position: r.position })) });
  });
  register(app, { method: 'get', path: '/postcards', summary: 'Received and sent postcards', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const box = validate(z.object({ box: z.enum(['all', 'received', 'sent']).default('all') }), c.req.query()).box;
    const userId = c.get('userId');
    const rows = await all<Record<string, unknown>>(c.env, `${postcardSelect} WHERE couple_id=? AND status<>'deleted' AND (?='all' OR (?='received' AND sender_id<>?) OR (?='sent' AND sender_id=?)) ORDER BY created_at DESC LIMIT 60`,
      c.get('coupleId'), box, box, userId, box, userId);
    return c.json({ items: rows.map(toPostcard) });
  });
  register(app, { method: 'get', path: '/postcards/:id', summary: 'Read one postcard', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await first<Record<string, unknown>>(c.env, `${postcardSelect} WHERE id=? AND couple_id=? AND status<>'deleted'`, c.req.param('id'), c.get('coupleId'));
    if (!row) throw notFound();
    return c.json(toPostcard(row));
  });
  register(app, { method: 'post', path: '/postcards', summary: 'Send an illustrated postcard', auth: 'couple', body: postcardSchema }, requireUser, requireCouple(true), async (c) => {
    const input = await readBody(c, postcardSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const template = await first<{ key: string; stamp_key: string; name: string }>(c.env, 'SELECT key,stamp_key,name FROM postcard_templates WHERE key=? AND active=1', input.templateKey);
    if (!template) throw new ApiError(400, 'validation_failed', 'Choose an available postcard design');
    await assertImageMedia(c.env, coupleId, input.mediaId);
    await assertDrawing(c.env, coupleId, input.drawingId, userId);
    if (!input.message?.trim() && !input.mediaId && !input.drawingId) throw new ApiError(400, 'validation_failed', 'Write a short message or add a photo or drawing');
    const id = uid();
    const now = Date.now();
    await run(c.env,
      `INSERT INTO postcards (id,couple_id,sender_id,recipient_id,template_key,title,message,media_id,drawing_id,stamp_key,location_label,date_label,status,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'sent',?,?)`,
      id, coupleId, userId, c.get('partnerId'), template.key, input.title ?? null, input.message ?? '', input.mediaId ?? null, input.drawingId ?? null,
      input.stampKey ?? template.stamp_key, input.locationLabel ?? null, input.dateLabel ?? null, now, now);
    await recordConnectionEvent(c.env, { coupleId, actorId: userId, kind: 'postcard_sent', refId: id, title: 'Sent a postcard' });
    await track(c.env, 'postcard_sent', userId, coupleId);
    await notifySafe(c.env, { userId: c.get('partnerId'), coupleId, category: 'postcard', route: `/connect/postcard?id=${id}` });
    await publish(c.env, coupleId, 'postcard.created', userId, { postcardId: id });
    return c.json(toPostcard((await first<Record<string, unknown>>(c.env, `${postcardSelect} WHERE id=?`, id))!), 201);
  });
  register(app, { method: 'post', path: '/postcards/:id/open', summary: 'Open a received postcard', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const id = c.req.param('id')!;
    const row = await first<{ sender_id: string; opened_at: number | null; status: string }>(c.env, "SELECT sender_id,opened_at,status FROM postcards WHERE id=? AND couple_id=? AND status<>'deleted'", id, c.get('coupleId'));
    if (!row) throw notFound();
    if (row.sender_id !== c.get('userId') && row.opened_at === null) {
      await run(c.env, "UPDATE postcards SET opened_at=?, status='opened', updated_at=? WHERE id=?", Date.now(), Date.now(), id);
      await recordConnectionEvent(c.env, { coupleId: c.get('coupleId'), actorId: c.get('userId'), kind: 'postcard_opened', refId: id, title: 'Opened a postcard' });
      await publish(c.env, c.get('coupleId'), 'inbox.updated', c.get('userId'), { type: 'postcard', id });
    }
    return c.json(toPostcard((await first<Record<string, unknown>>(c.env, `${postcardSelect} WHERE id=?`, id))!));
  });
  register(app, { method: 'post', path: '/postcards/:id/save', summary: 'Save a received postcard to your collection', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const id = c.req.param('id')!;
    if (!(await first(c.env, "SELECT 1 AS ok FROM postcards WHERE id=? AND couple_id=? AND status<>'deleted'", id, c.get('coupleId')))) throw notFound();
    await run(c.env, 'UPDATE postcards SET saved_at=COALESCE(saved_at,?), updated_at=? WHERE id=?', Date.now(), Date.now(), id);
    await publish(c.env, c.get('coupleId'), 'inbox.updated', c.get('userId'), { type: 'postcard', id, saved: true });
    return c.json({ saved: true });
  });
  register(app, { method: 'delete', path: '/postcards/:id', summary: 'Delete your postcard', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const res = await run(c.env, "UPDATE postcards SET status='deleted', updated_at=? WHERE id=? AND couple_id=? AND sender_id=?", Date.now(), c.req.param('id'), c.get('coupleId'), c.get('userId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });

  /* Open When letters -------------------------------------------------------------------------------------- */
  register(app, { method: 'get', path: '/open-when-templates', summary: 'Open When letter conditions', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<Record<string, unknown>>(c.env, 'SELECT key,condition,title,description,icon_key FROM open_when_templates WHERE active=1 ORDER BY position');
    return c.json({ items: rows.map((r) => ({ key: r.key, condition: r.condition, title: r.title, description: r.description, iconKey: r.icon_key })) });
  });
  const openSelect = 'SELECT id,author_id,condition_key,custom_condition,title,body,stationery_key,media_id,voice_letter_id,drawing_id,available_from,status,opened_at,created_at,updated_at FROM open_when_letters';
  const toOpenWhen = (r: Record<string, unknown>, viewerId: string, tz: string) => {
    const authorId = String(r.author_id);
    const mine = authorId === viewerId;
    const opened = r.status === 'opened' || mine;
    const locked = !mine && r.status !== 'opened' && Boolean(r.available_from) && String(r.available_from) > dateInZone(Date.now(), tz);
    const base = {
      id: r.id, authorId, conditionKey: r.condition_key, customCondition: r.custom_condition, title: r.title,
      stationeryKey: r.stationery_key, availableFrom: r.available_from, status: r.status, openedAt: r.opened_at,
      createdAt: r.created_at, updatedAt: r.updated_at, isMine: mine, locked,
    };
    if (opened && !locked) return { ...base, body: r.body, mediaId: r.media_id, voiceLetterId: r.voice_letter_id, drawingId: r.drawing_id };
    return base;
  };
  register(app, { method: 'get', path: '/open-when-letters', summary: 'Open When letters, sealed until the recipient opens them', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const tz = await coupleTimezone(c.env, coupleId);
    const rows = await all<Record<string, unknown>>(c.env, `${openSelect} WHERE couple_id=? AND status<>'deleted' AND (author_id=? OR status IN ('sent','opened')) ORDER BY created_at DESC LIMIT 60`, coupleId, userId);
    return c.json({ items: rows.map((r) => toOpenWhen(r, userId, tz)) });
  });
  register(app, { method: 'get', path: '/open-when-letters/:id', summary: 'Read an Open When letter if opened or authored by you', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const userId = c.get('userId');
    const row = await first<Record<string, unknown>>(c.env, `${openSelect} WHERE id=? AND couple_id=? AND status<>'deleted'`, c.req.param('id'), c.get('coupleId'));
    if (!row) throw notFound();
    const authorId = String(row.author_id);
    if (authorId !== userId && row.status === 'draft') throw notFound();
    if (authorId !== userId && row.status !== 'opened') throw new ApiError(403, 'sealed', 'Open this letter when the moment feels right');
    const tz = await coupleTimezone(c.env, c.get('coupleId'));
    return c.json(toOpenWhen(row, userId, tz));
  });
  register(app, { method: 'post', path: '/open-when-letters', summary: 'Write an Open When letter', auth: 'couple', body: openWhenSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, openWhenSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    if (input.conditionKey && !(await first(c.env, 'SELECT 1 AS ok FROM open_when_templates WHERE key=? AND active=1', input.conditionKey))) throw new ApiError(400, 'validation_failed', 'Choose an available condition');
    if (!input.conditionKey && !input.customCondition?.trim()) throw new ApiError(400, 'validation_failed', 'Choose when this letter should be opened');
    await assertStationery(c.env, input.stationeryKey);
    await assertImageMedia(c.env, coupleId, input.mediaId);
    await assertDrawing(c.env, coupleId, input.drawingId, userId);
    await assertVoiceLetter(c.env, coupleId, input.voiceLetterId, userId);
    if (!input.body.trim() && !input.mediaId && !input.voiceLetterId && !input.drawingId) throw new ApiError(400, 'validation_failed', 'Write a few words or add something to open');
    const id = uid();
    const now = Date.now();
    const draft = Boolean(input.draft);
    await run(c.env,
      `INSERT INTO open_when_letters (id,couple_id,author_id,condition_key,custom_condition,title,body,stationery_key,media_id,voice_letter_id,drawing_id,available_from,status,created_at,updated_at)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      id, coupleId, userId, input.conditionKey ?? null, input.customCondition ?? null, input.title ?? null, input.body ?? '', input.stationeryKey ?? null,
      input.mediaId ?? null, input.voiceLetterId ?? null, input.drawingId ?? null, input.availableFrom ?? null, draft ? 'draft' : 'sent', now, now);
    if (!draft) {
      await recordConnectionEvent(c.env, { coupleId, actorId: userId, kind: 'open_when_sent', refId: id, title: 'Wrote an Open When letter' });
      await track(c.env, 'open_when_sent', userId, coupleId);
      await notifySafe(c.env, { userId: c.get('partnerId'), coupleId, category: 'open_when', route: `/connect/open-when?id=${id}` });
      await publish(c.env, coupleId, 'open_when.created', userId, { letterId: id });
    }
    const row = (await first<Record<string, unknown>>(c.env, `${openSelect} WHERE id=?`, id))!;
    return c.json(toOpenWhen(row, userId, await coupleTimezone(c.env, coupleId)), 201);
  });
  register(app, { method: 'patch', path: '/open-when-letters/:id', summary: 'Edit an Open When letter before it is opened', auth: 'couple', body: openWhenSchema.partial() }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, openWhenSchema.partial());
    const id = c.req.param('id')!;
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const row = await first<Record<string, unknown>>(c.env, `${openSelect} WHERE id=? AND couple_id=? AND author_id=? AND status<>'deleted'`, id, coupleId, userId);
    if (!row) throw notFound();
    if (!['draft', 'sent'].includes(String(row.status))) throw new ApiError(409, 'locked', 'This letter can no longer be edited');
    await assertStationery(c.env, input.stationeryKey);
    await assertImageMedia(c.env, coupleId, input.mediaId);
    await assertDrawing(c.env, coupleId, input.drawingId, userId);
    await assertVoiceLetter(c.env, coupleId, input.voiceLetterId, userId);
    const nextStatus = input.draft === false ? 'sent' : row.status;
    await run(c.env,
      `UPDATE open_when_letters SET condition_key=?, custom_condition=?, title=?, body=?, stationery_key=?, media_id=?, voice_letter_id=?, drawing_id=?, available_from=?, status=?, updated_at=? WHERE id=?`,
      input.conditionKey !== undefined ? input.conditionKey : row.condition_key, input.customCondition !== undefined ? input.customCondition : row.custom_condition,
      input.title !== undefined ? input.title : row.title, input.body !== undefined ? input.body : row.body, input.stationeryKey !== undefined ? input.stationeryKey : row.stationery_key,
      input.mediaId !== undefined ? input.mediaId : row.media_id, input.voiceLetterId !== undefined ? input.voiceLetterId : row.voice_letter_id,
      input.drawingId !== undefined ? input.drawingId : row.drawing_id, input.availableFrom !== undefined ? input.availableFrom : row.available_from, nextStatus, Date.now(), id);
    if (nextStatus === 'sent' && row.status === 'draft') {
      await notifySafe(c.env, { userId: c.get('partnerId'), coupleId, category: 'open_when', route: `/connect/open-when?id=${id}` });
      await publish(c.env, coupleId, 'open_when.created', userId, { letterId: id });
    }
    const fresh = (await first<Record<string, unknown>>(c.env, `${openSelect} WHERE id=?`, id))!;
    return c.json(toOpenWhen(fresh, userId, await coupleTimezone(c.env, coupleId)));
  });
  register(app, { method: 'post', path: '/open-when-letters/:id/open', summary: 'Recipient opens a sealed letter when ready', auth: 'couple', body: z.object({ confirm: z.literal(true).optional() }).partial().optional() }, requireUser, requireCouple(), async (c) => {
    const id = c.req.param('id')!;
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const row = await first<Record<string, unknown> & { author_id: string; status: string; available_from: string | null; opened_at: number | null }>(c.env, `${openSelect} WHERE id=? AND couple_id=? AND status<>'deleted'`, id, coupleId);
    if (!row) throw notFound();
    if (row.author_id === userId) {
      return c.json(toOpenWhen(row, userId, await coupleTimezone(c.env, coupleId)));
    }
    if (row.status === 'draft') throw notFound();
    if (row.status !== 'opened') {
      const tz = await coupleTimezone(c.env, coupleId);
      if (row.available_from && row.available_from > dateInZone(Date.now(), tz)) throw new ApiError(403, 'locked_until', `This letter opens on ${row.available_from}`);
      const now = Date.now();
      await run(c.env, "UPDATE open_when_letters SET status='opened', opened_at=?, updated_at=? WHERE id=? AND status='sent'", now, now, id);
      await recordConnectionEvent(c.env, { coupleId, actorId: userId, kind: 'open_when_opened', refId: id, title: 'Opened an Open When letter' });
      await publish(c.env, coupleId, 'inbox.updated', userId, { type: 'open_when', id });
    }
    const fresh = (await first<Record<string, unknown>>(c.env, `${openSelect} WHERE id=?`, id))!;
    return c.json(toOpenWhen(fresh, userId, await coupleTimezone(c.env, coupleId)));
  });
  register(app, { method: 'delete', path: '/open-when-letters/:id', summary: 'Delete your Open When letter', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const res = await run(c.env, "UPDATE open_when_letters SET status='deleted', deleted_at=?, updated_at=? WHERE id=? AND couple_id=? AND author_id=? AND status IN ('draft','sent')", Date.now(), Date.now(), c.req.param('id'), c.get('coupleId'), c.get('userId'));
    if (!res.meta.changes) throw notFound();
    return c.body(null, 204);
  });
}

async function assertStationery(env: Env, key: string | null | undefined) {
  if (!key) return;
  if (!(await first(env, "SELECT 1 AS ok FROM stationery_definitions WHERE key=? AND status='published'", key))) throw new ApiError(400, 'invalid_stationery', 'Choose an available stationery');
}
