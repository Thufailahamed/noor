import type { ChatMessage, MessageAttachment, MessagePage } from '@noor-together/types';
import { messageDeleteSchema, messageReactionSchema, messageSchema } from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { ensureConversation, notifySafe } from '../lib/connection';
import { all, first, run, stmt, track, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { register } from '../lib/router';

interface MsgRow {
  id: string; sender_id: string; client_id: string | null; kind: ChatMessage['kind']; subtype?: string | null; reference_id?: string | null; body: string | null; reply_to_id: string | null;
  created_at: number; edited_at: number | null; delivered_at: number | null; read_at: number | null; deleted_at: number | null;
}

async function hydrate(env: Env, rows: MsgRow[]): Promise<ChatMessage[]> {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const marks = ids.map(() => '?').join(',');
  const [atts, reactions] = await Promise.all([
    all<{ id: string; message_id: string; media_id: string; kind: 'photo' | 'voice'; mime: string; bytes: number; duration_ms: number | null }>(env,
      `SELECT id,message_id,media_id,kind,mime,bytes,duration_ms FROM message_attachments WHERE message_id IN (${marks}) ORDER BY created_at`, ...ids),
    all<{ message_id: string; user_id: string; reaction: string }>(env, `SELECT message_id,user_id,reaction FROM message_reactions WHERE message_id IN (${marks})`, ...ids),
  ]);
  const attMap = new Map<string, MessageAttachment[]>();
  for (const a of atts) {
    const list = attMap.get(a.message_id) ?? [];
    list.push({ id: a.id, mediaId: a.media_id, kind: a.kind, mime: a.mime, bytes: a.bytes, durationMs: a.duration_ms });
    attMap.set(a.message_id, list);
  }
  const reactMap = new Map<string, { userId: string; reaction: string }[]>();
  for (const r of reactions) {
    const list = reactMap.get(r.message_id) ?? [];
    list.push({ userId: r.user_id, reaction: r.reaction });
    reactMap.set(r.message_id, list);
  }
  return rows.map((r) => ({
    id: r.id, senderId: r.sender_id, clientId: r.client_id, kind: r.kind, subtype: r.subtype ?? null, referenceId: r.reference_id ?? null, body: r.deleted_at ? null : r.body, replyToId: r.reply_to_id,
    createdAt: r.created_at, editedAt: r.edited_at, deliveredAt: r.delivered_at, readAt: r.read_at, deletedAt: r.deleted_at,
    attachments: r.deleted_at ? [] : (attMap.get(r.id) ?? []), reactions: r.deleted_at ? [] : (reactMap.get(r.id) ?? []),
  }));
}

async function readReceiptSetting(env: Env, userId: string | null): Promise<boolean> {
  if (!userId) return false;
  const p = await first<{ read_receipts: number }>(env, 'SELECT read_receipts FROM user_preferences WHERE user_id=?', userId);
  return p?.read_receipts !== 0;
}

export function messagingRoutes(app: Hono<AppEnv>) {
  register(app, { method: 'get', path: '/messages', summary: 'Private couple conversation page (newest first cursor)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const query = validate(z.object({ cursor: z.coerce.number().int().positive().optional(), limit: z.coerce.number().int().min(1).max(50).default(30) }), c.req.query());
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const conversationId = await ensureConversation(c.env, coupleId);
    const rows = await all<MsgRow & { rowid_: number }>(c.env,
      `SELECT m.rowid AS rowid_, m.id,m.sender_id,m.client_id,m.kind,m.subtype,m.reference_id,m.body,m.reply_to_id,m.created_at,m.edited_at,m.delivered_at,m.read_at,m.deleted_at
       FROM messages m WHERE m.conversation_id=? AND (? IS NULL OR m.rowid<?)
         AND NOT EXISTS (SELECT 1 FROM message_deletions d WHERE d.message_id=m.id AND d.user_id=? AND d.scope='me')
       ORDER BY m.rowid DESC LIMIT ?`, conversationId, query.cursor ?? null, query.cursor ?? null, userId, query.limit);
    const ordered = [...rows].reverse();
    const items = await hydrate(c.env, ordered);
    const partnerReads = await readReceiptSetting(c.env, c.get('partnerId'));
    return c.json<MessagePage>({
      items, nextCursor: rows.length === query.limit ? String(rows[rows.length - 1]!.rowid_) : null, readReceiptsEnabled: partnerReads,
    });
  });

  register(app, { method: 'get', path: '/messages/search', summary: 'Search your private conversation', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const { q } = validate(z.object({ q: z.string().trim().min(1).max(80) }), c.req.query());
    const userId = c.get('userId');
    const conversationId = await ensureConversation(c.env, c.get('coupleId'));
    const escaped = q.replaceAll('\\', '\\\\').replaceAll('%', '\\%').replaceAll('_', '\\_');
    const rows = await all<MsgRow>(c.env,
      `SELECT m.id,m.sender_id,m.client_id,m.kind,m.subtype,m.reference_id,m.body,m.reply_to_id,m.created_at,m.edited_at,m.delivered_at,m.read_at,m.deleted_at
       FROM messages m WHERE m.conversation_id=? AND m.deleted_at IS NULL AND m.body LIKE ? ESCAPE '\\'
         AND NOT EXISTS (SELECT 1 FROM message_deletions d WHERE d.message_id=m.id AND d.user_id=? AND d.scope='me')
       ORDER BY m.created_at DESC LIMIT 50`, conversationId, `%${escaped}%`, userId);
    return c.json({ items: await hydrate(c.env, rows) });
  });

  register(app, { method: 'get', path: '/messages/media', summary: 'Shared media gallery (photos by default, optional voice)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const query = validate(z.object({ kind: z.enum(['photo', 'voice']).default('photo'), limit: z.coerce.number().int().min(1).max(50).default(30), cursor: z.coerce.number().int().positive().optional() }), c.req.query());
    const userId = c.get('userId');
    const rows = await all<{ rowid_: number; id: string; message_id: string; media_id: string; kind: 'photo' | 'voice'; mime: string; bytes: number; duration_ms: number | null; created_at: number; sender_id: string }>(c.env,
      `SELECT a.rowid AS rowid_, a.id, a.message_id, a.media_id, a.kind, a.mime, a.bytes, a.duration_ms, m.created_at, m.sender_id
       FROM message_attachments a JOIN messages m ON m.id=a.message_id
       WHERE m.couple_id=? AND m.deleted_at IS NULL AND a.kind=? AND (? IS NULL OR a.rowid<?)
         AND NOT EXISTS (SELECT 1 FROM message_deletions d WHERE d.message_id=m.id AND d.user_id=? AND d.scope='me')
       ORDER BY a.rowid DESC LIMIT ?`, c.get('coupleId'), query.kind, query.cursor ?? null, query.cursor ?? null, userId, query.limit);
    return c.json({
      items: rows.map((r) => ({ id: r.id, messageId: r.message_id, mediaId: r.media_id, kind: r.kind, mime: r.mime, bytes: r.bytes, durationMs: r.duration_ms, createdAt: r.created_at, senderId: r.sender_id })),
      nextCursor: rows.length === query.limit ? String(rows[rows.length - 1]!.rowid_) : null,
    });
  });

  register(app, { method: 'post', path: '/messages/delivered', summary: 'Acknowledge delivery of received messages', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const body = await readBody(c, z.object({ ids: z.array(z.string().min(1).max(64)).max(100).optional() }));
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const conversationId = await ensureConversation(c.env, coupleId);
    const now = Date.now();
    const res = body.ids?.length
      ? await run(c.env, `UPDATE messages SET delivered_at=COALESCE(delivered_at,?) WHERE conversation_id=? AND sender_id<>? AND delivered_at IS NULL AND id IN (${body.ids.map(() => '?').join(',')})`, now, conversationId, userId, ...body.ids)
      : await run(c.env, 'UPDATE messages SET delivered_at=COALESCE(delivered_at,?) WHERE conversation_id=? AND sender_id<>? AND delivered_at IS NULL', now, conversationId, userId);
    return c.json({ updated: res.meta.changes });
  });

  register(app, { method: 'post', path: '/messages', summary: 'Send a private message, photo or voice note (idempotent by clientId)', auth: 'paired', body: messageSchema }, requireUser, requireCouple(true), async (c) => {
    const input = await readBody(c, messageSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const partnerId = c.get('partnerId')!;
    const conversationId = await ensureConversation(c.env, coupleId);
    const text = input.body?.trim() ?? '';
    const mediaIds = input.mediaIds ?? [];
    const recentCount = await first<{ n: number }>(c.env, 'SELECT COUNT(*) AS n FROM messages WHERE sender_id=? AND created_at>?', userId, Date.now() - 60_000);
    if ((recentCount?.n ?? 0) >= 60) throw new ApiError(429, 'rate_limited', 'You are sending messages very quickly. Try again shortly.');
    if (input.clientId) {
      const previous = await first<MsgRow>(c.env, 'SELECT id,sender_id,client_id,kind,subtype,reference_id,body,reply_to_id,created_at,edited_at,delivered_at,read_at,deleted_at FROM messages WHERE sender_id=? AND client_id=?', userId, input.clientId);
      if (previous) return c.json((await hydrate(c.env, [previous]))[0]!, 200);
    }
    const subtype = input.subtype ?? null;
    const referenceId = input.referenceId ?? null;
    if (subtype) {
      if (!referenceId && !['interaction', 'gift', 'love_note'].includes(subtype)) throw new ApiError(400, 'validation_failed', 'Choose what you are sharing');
      if (referenceId) {
        const checks: Record<string, string> = {
          drawing: "SELECT 1 AS ok FROM drawings WHERE id=? AND couple_id=? AND status='sent'",
          postcard: "SELECT 1 AS ok FROM postcards WHERE id=? AND couple_id=? AND status<>'deleted'",
          voice_letter: "SELECT 1 AS ok FROM voice_letters WHERE id=? AND couple_id=? AND status IN ('sent','opened') AND deleted_at IS NULL",
          appreciation: 'SELECT 1 AS ok FROM appreciations WHERE id=? AND couple_id=?',
          love_note: "SELECT 1 AS ok FROM love_notes WHERE id=? AND couple_id=? AND status IN ('sent','delivered') AND deleted_at IS NULL",
          open_when: "SELECT 1 AS ok FROM open_when_letters WHERE id=? AND couple_id=? AND status IN ('sent','opened') AND deleted_at IS NULL",
          future_letter: 'SELECT 1 AS ok FROM future_letters WHERE id=? AND couple_id=?',
          question_followup: 'SELECT 1 AS ok FROM daily_questions WHERE id=? AND couple_id=? AND revealed_at IS NOT NULL',
          interaction: 'SELECT 1 AS ok FROM emotional_interactions WHERE id=? AND couple_id=?',
        };
        const sql = checks[subtype];
        if (sql && !(await first(c.env, sql, referenceId, coupleId))) throw new ApiError(400, 'invalid_reference', 'That shared item is not available');
      }
    }
    if (input.replyToId) {
      const reply = await first(c.env, 'SELECT 1 AS ok FROM messages WHERE id=? AND conversation_id=? AND deleted_at IS NULL', input.replyToId, conversationId);
      if (!reply) throw new ApiError(400, 'validation_failed', 'The message you replied to is unavailable');
    }
    if (!text && !mediaIds.length && !subtype) throw new ApiError(400, 'validation_failed', 'Write a message or add a photo');
    const media: { id: string; mime: string; bytes: number }[] = mediaIds.length
      ? await all<{ id: string; mime: string; bytes: number }>(c.env, `SELECT id,mime,bytes FROM media_assets WHERE couple_id=? AND id IN (${mediaIds.map(() => '?').join(',')})`, coupleId, ...mediaIds)
      : [];
    if (media.length !== mediaIds.length) throw new ApiError(400, 'invalid_attachment', 'An attachment does not belong to your private space');
    for (const m of media) {
      const image = m.mime.startsWith('image/');
      const voice = m.mime === 'audio/mp4' || m.mime.startsWith('audio/');
      if (!image && !voice) throw new ApiError(415, 'unsupported_attachment', 'Only photos and voice notes can be attached');
    }
    const subtypeBaseKind: Record<string, ChatMessage['kind']> = { drawing: 'photo', postcard: 'photo', voice_letter: 'voice', appreciation: 'gift', question_followup: 'love_note', open_when: 'love_note', future_letter: 'love_note', love_note: 'love_note', interaction: 'interaction', gift: 'gift' };
    const kind = input.kind ?? (subtype ? subtypeBaseKind[subtype] ?? 'love_note' : media.some((m) => m.mime.startsWith('audio/')) ? 'voice' : media.length ? 'photo' : 'text');
    if ((kind === 'photo' || kind === 'voice') && !media.length && !subtype) throw new ApiError(400, 'validation_failed', 'Add an attachment for this message type');
    const id = uid();
    const now = Date.now();
    const statements = [
      stmt(c.env,
        `INSERT INTO messages (id,conversation_id,couple_id,sender_id,client_id,kind,subtype,reference_id,body,reply_to_id,created_at,delivered_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
        id, conversationId, coupleId, userId, input.clientId ?? null, kind, subtype, referenceId, text || null, input.replyToId ?? null, now, now),
      ...media.map((m) => stmt(c.env,
        'INSERT INTO message_attachments (id,message_id,media_id,kind,mime,bytes,duration_ms,created_at) VALUES (?,?,?,?,?,?,?,?)',
        uid(), id, m.id, m.mime.startsWith('audio/') ? 'voice' : 'photo', m.mime, m.bytes, input.durationMs ?? null, now)),
      stmt(c.env, 'UPDATE couple_conversations SET updated_at=? WHERE id=?', now, conversationId),
    ];
    try {
      await c.env.DB.batch(statements);
    } catch (error) {
      // Concurrent retry with the same clientId: return the message that won.
      if (input.clientId) {
        const previous = await first<MsgRow>(c.env, 'SELECT id,sender_id,client_id,kind,subtype,reference_id,body,reply_to_id,created_at,edited_at,delivered_at,read_at,deleted_at FROM messages WHERE sender_id=? AND client_id=?', userId, input.clientId);
        if (previous) return c.json((await hydrate(c.env, [previous]))[0]!, 200);
      }
      throw error;
    }
    const row = (await first<MsgRow>(c.env, 'SELECT id,sender_id,client_id,kind,subtype,reference_id,body,reply_to_id,created_at,edited_at,delivered_at,read_at,deleted_at FROM messages WHERE id=?', id))!;
    const message = (await hydrate(c.env, [row]))[0]!;
    await track(c.env, 'message_sent', userId, coupleId);
    if (!subtype) await notifySafe(c.env, { userId: partnerId, coupleId, category: 'message', route: '/connect/chat' });
    await publish(c.env, coupleId, 'message.received', userId, { conversationId, messageId: id, kind });
    return c.json(message, 201);
  });

  register(app, { method: 'patch', path: '/messages/:id', summary: 'Edit your own message', auth: 'couple', body: z.object({ body: z.string().trim().min(1).max(4000) }) }, requireUser, requireCouple(), async (c) => {
    const { body } = await readBody(c, z.object({ body: z.string().trim().min(1).max(4000) }));
    const userId = c.get('userId');
    const id = c.req.param('id')!;
    const res = await run(c.env, 'UPDATE messages SET body=?, edited_at=? WHERE id=? AND couple_id=? AND sender_id=? AND deleted_at IS NULL', body, Date.now(), id, c.get('coupleId'), userId);
    if (!res.meta.changes) throw notFound();
    const row = (await first<MsgRow>(c.env, 'SELECT id,sender_id,client_id,kind,subtype,reference_id,body,reply_to_id,created_at,edited_at,delivered_at,read_at,deleted_at FROM messages WHERE id=?', id))!;
    await publish(c.env, c.get('coupleId'), 'message.updated', userId, { messageId: id });
    return c.json((await hydrate(c.env, [row]))[0]!);
  });

  register(app, { method: 'post', path: '/messages/:id/read', summary: 'Mark a received message as read (respects recipient read-receipt choice)', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const id = c.req.param('id')!;
    const row = await first<{ id: string; sender_id: string }>(c.env, 'SELECT id,sender_id FROM messages WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
    if (!row) throw notFound();
    if (row.sender_id === userId) return c.json({ read: true, shared: false });
    const now = Date.now();
    const share = await readReceiptSetting(c.env, userId);
    await run(c.env,
      `INSERT INTO message_delivery_records (id,message_id,user_id,delivered_at,read_at) VALUES (?,?,?,?,?)
       ON CONFLICT (message_id,user_id) DO UPDATE SET delivered_at=COALESCE(message_delivery_records.delivered_at,excluded.delivered_at), read_at=COALESCE(message_delivery_records.read_at,excluded.read_at)`,
      uid(), id, userId, now, now);
    if (share) {
      await run(c.env, 'UPDATE messages SET delivered_at=COALESCE(delivered_at,?), read_at=COALESCE(read_at,?) WHERE id=?', now, now, id);
      await publish(c.env, coupleId, 'message.updated', userId, { messageId: id });
    }
    return c.json({ read: true, shared: share });
  });

  register(app, { method: 'post', path: '/messages/:id/reactions', summary: 'React to a message', auth: 'couple', body: messageReactionSchema }, requireUser, requireCouple(), async (c) => {
    const { reaction } = await readBody(c, messageReactionSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const id = c.req.param('id')!;
    const row = await first(c.env, 'SELECT 1 AS ok FROM messages WHERE id=? AND couple_id=? AND deleted_at IS NULL', id, coupleId);
    if (!row) throw notFound();
    await run(c.env, 'INSERT INTO message_reactions (message_id,user_id,reaction,created_at) VALUES (?,?,?,?) ON CONFLICT (message_id,user_id) DO UPDATE SET reaction=excluded.reaction, created_at=excluded.created_at', id, userId, reaction, Date.now());
    await publish(c.env, coupleId, 'message.reaction', userId, { messageId: id });
    return c.json({ messageId: id, reaction });
  });

  register(app, { method: 'delete', path: '/messages/:id/reactions', summary: 'Remove your reaction', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const id = c.req.param('id')!;
    if (!(await first(c.env, 'SELECT 1 AS ok FROM messages WHERE id=? AND couple_id=?', id, c.get('coupleId')))) throw notFound();
    await run(c.env, 'DELETE FROM message_reactions WHERE message_id=? AND user_id=?', id, c.get('userId'));
    await publish(c.env, c.get('coupleId'), 'message.reaction', c.get('userId'), { messageId: id });
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/messages/:id/delete', summary: 'Delete a message for everyone (author) or only for yourself', auth: 'couple', body: messageDeleteSchema }, requireUser, requireCouple(), async (c) => {
    const { scope } = await readBody(c, messageDeleteSchema);
    const userId = c.get('userId');
    const coupleId = c.get('coupleId');
    const id = c.req.param('id')!;
    const row = await first<{ id: string; sender_id: string }>(c.env, 'SELECT id,sender_id FROM messages WHERE id=? AND couple_id=?', id, coupleId);
    if (!row) throw notFound();
    const now = Date.now();
    if (scope === 'everyone') {
      if (row.sender_id !== userId) throw new ApiError(403, 'forbidden', 'Only the sender can delete a message for everyone');
      await c.env.DB.batch([
        stmt(c.env, 'UPDATE messages SET deleted_at=?, body=NULL WHERE id=?', now, id),
        stmt(c.env, "INSERT OR IGNORE INTO message_deletions (id,message_id,user_id,scope,created_at) VALUES (?,?,?,'everyone',?)", uid(), id, userId, now),
      ]);
      await publish(c.env, coupleId, 'message.deleted', userId, { messageId: id });
    } else {
      await run(c.env, "INSERT OR IGNORE INTO message_deletions (id,message_id,user_id,scope,created_at) VALUES (?,?,?,'me',?)", uid(), id, userId, now);
    }
    return c.body(null, 204);
  });
}
