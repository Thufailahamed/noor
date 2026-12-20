/** Unified emotional interaction inbox (derived from authorized source tables + per-user archive state). */
import type { InboxItem } from '@noor-together/types';
import { inboxActionSchema } from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { all, first, run, uid } from '../lib/db';
import { notFound, readBody, validate } from '../lib/http';
import { register } from '../lib/router';

const TYPES = ['love_note', 'future_letter', 'interaction', 'appreciation', 'postcard', 'voice_letter', 'open_when', 'drawing'] as const;
type InboxType = (typeof TYPES)[number];

async function buildInbox(env: Env, coupleId: string, userId: string) {
  const [names, notes, future, interactions, appreciations, postcards, voice, openWhen, drawings, states] = await Promise.all([
    all<{ id: string; display_name: string | null }>(env, 'SELECT p.user_id AS id,p.display_name FROM couple_members m LEFT JOIN user_profiles p ON p.user_id=m.user_id WHERE m.couple_id=? AND m.status=\'active\'', coupleId),
    all<Record<string, unknown>>(env, "SELECT id,author_id,title,body,stationery_key,created_at,opened_at FROM love_notes WHERE couple_id=? AND author_id<>? AND status IN ('sent','delivered') AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 40", coupleId, userId),
    all<Record<string, unknown>>(env, "SELECT id,author_id,title,deliver_on,deliver_at,created_at,opened_at FROM future_letters WHERE couple_id=? AND author_id<>? AND status='delivered' ORDER BY created_at DESC LIMIT 40", coupleId, userId),
    all<Record<string, unknown>>(env, "SELECT id,sender_id,interaction_key,message,created_at,seen_at,reaction FROM emotional_interactions WHERE couple_id=? AND recipient_id=? AND sender_id<>? ORDER BY created_at DESC LIMIT 60", coupleId, userId, userId),
    all<Record<string, unknown>>(env, 'SELECT id,author_id,body,prompt_key,created_at FROM appreciations WHERE couple_id=? AND author_id<>? ORDER BY created_at DESC LIMIT 40', coupleId, userId),
    all<Record<string, unknown>>(env, "SELECT id,sender_id,title,message,template_key,created_at,opened_at,saved_at FROM postcards WHERE couple_id=? AND sender_id<>? AND status<>'deleted' ORDER BY created_at DESC LIMIT 40", coupleId, userId),
    all<Record<string, unknown>>(env, "SELECT id,author_id,title,cover_key,duration_ms,created_at,opened_at,saved_at FROM voice_letters WHERE couple_id=? AND author_id<>? AND status IN ('sent','opened') AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 40", coupleId, userId),
    all<Record<string, unknown>>(env, "SELECT id,author_id,title,condition_key,custom_condition,available_from,created_at,opened_at FROM open_when_letters WHERE couple_id=? AND author_id<>? AND status IN ('sent','opened') AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 40", coupleId, userId),
    all<Record<string, unknown>>(env, "SELECT id,author_id,title,created_at,opened_at,saved_at FROM drawings WHERE couple_id=? AND author_id<>? AND status='sent' ORDER BY created_at DESC LIMIT 40", coupleId, userId),
    all<{ item_type: string; item_id: string; archived_at: number | null; saved_at: number | null }>(env, 'SELECT item_type,item_id,archived_at,saved_at FROM inbox_states WHERE user_id=?', userId),
  ]);
  const nameOf = (id: unknown) => names.find((n) => n.id === id)?.display_name ?? null;
  const stateOf = (type: string, id: string) => states.find((s) => s.item_type === type && s.item_id === id);
  const items: InboxItem[] = [];
  const push = (item: InboxItem) => {
    const st = stateOf(item.type, item.sourceId);
    items.push({ ...item, archived: Boolean(st?.archived_at), saved: item.saved || Boolean(st?.saved_at) });
  };
  for (const n of notes) push({ id: `love_note:${n.id}`, type: 'love_note', sourceId: String(n.id), title: String(n.title || 'A letter for you'), preview: String(n.body).slice(0, 90), actorId: String(n.author_id), actorName: nameOf(n.author_id), createdAt: Number(n.created_at), opened: n.opened_at !== null, saved: false, archived: false, route: `/connect/received-letter?note=${n.id}` });
  for (const f of future) push({ id: `future_letter:${f.id}`, type: 'future_letter', sourceId: String(f.id), title: 'A scheduled letter arrived', preview: null, actorId: String(f.author_id), actorName: nameOf(f.author_id), createdAt: Number(f.created_at), opened: f.opened_at !== null, saved: false, archived: false, route: `/connect/received-letter?future=${f.id}`, meta: { deliverOn: f.deliver_on ? String(f.deliver_on) : null } });
  for (const i of interactions) push({ id: `interaction:${i.id}`, type: 'interaction', sourceId: String(i.id), title: String(i.interaction_key).replaceAll('-', ' '), preview: i.message ? String(i.message).slice(0, 90) : null, actorId: String(i.sender_id), actorName: nameOf(i.sender_id), createdAt: Number(i.created_at), opened: i.seen_at !== null, saved: false, archived: false, route: '/connect/send-love', meta: { interactionKey: String(i.interaction_key) } });
  for (const a of appreciations) push({ id: `appreciation:${a.id}`, type: 'appreciation', sourceId: String(a.id), title: 'An appreciation for you', preview: String(a.body).slice(0, 90), actorId: String(a.author_id), actorName: nameOf(a.author_id), createdAt: Number(a.created_at), opened: false, saved: false, archived: false, route: '/connect/appreciations' });
  for (const p of postcards) push({ id: `postcard:${p.id}`, type: 'postcard', sourceId: String(p.id), title: String(p.title || 'A postcard for you'), preview: p.opened_at ? String(p.message || '').slice(0, 90) : null, actorId: String(p.sender_id), actorName: nameOf(p.sender_id), createdAt: Number(p.created_at), opened: p.opened_at !== null, saved: p.saved_at !== null, archived: false, route: `/connect/postcard?id=${p.id}`, meta: { templateKey: String(p.template_key) } });
  for (const v of voice) push({ id: `voice_letter:${v.id}`, type: 'voice_letter', sourceId: String(v.id), title: String(v.title || 'A voice letter'), preview: `${Math.round(Number(v.duration_ms) / 1000)}s voice letter`, actorId: String(v.author_id), actorName: nameOf(v.author_id), createdAt: Number(v.created_at), opened: v.opened_at !== null, saved: v.saved_at !== null, archived: false, route: `/connect/voice-letter?id=${v.id}`, meta: { coverKey: String(v.cover_key) } });
  for (const o of openWhen) push({ id: `open_when:${o.id}`, type: 'open_when', sourceId: String(o.id), title: String(o.custom_condition || o.title || 'An Open When letter'), preview: o.condition_key ? String(o.condition_key).replaceAll('-', ' ') : null, actorId: String(o.author_id), actorName: nameOf(o.author_id), createdAt: Number(o.created_at), opened: o.opened_at !== null, saved: false, archived: false, route: `/connect/open-when?id=${o.id}`, meta: { availableFrom: o.available_from ? String(o.available_from) : null } });
  for (const d of drawings) push({ id: `drawing:${d.id}`, type: 'drawing', sourceId: String(d.id), title: String(d.title || 'A drawing for you'), preview: 'Hand-drawn note', actorId: String(d.author_id), actorName: nameOf(d.author_id), createdAt: Number(d.created_at), opened: d.opened_at !== null, saved: d.saved_at !== null, archived: false, route: `/connect/drawing?id=${d.id}` });
  items.sort((a, b) => b.createdAt - a.createdAt);
  return items;
}

export function inboxRoutes(app: Hono<AppEnv>) {
  register(app, { method: 'get', path: '/inbox', summary: 'Unified emotional interaction inbox with filters and archive state', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ type: z.enum(TYPES).optional(), archived: z.enum(['0', '1']).optional(), saved: z.enum(['1']).optional(), limit: z.coerce.number().int().min(1).max(50).default(30), cursor: z.coerce.number().int().min(0).default(0) }), c.req.query());
    const allItems = await buildInbox(c.env, c.get('coupleId'), c.get('userId'));
    const filtered = allItems.filter((i) => (!q.type || i.type === q.type) && (q.archived === '1' ? i.archived : !i.archived) && (q.saved !== '1' || i.saved));
    const unread = allItems.filter((i) => !i.opened && !i.archived).length;
    const counts = Object.fromEntries(TYPES.map((t) => [t, allItems.filter((i) => i.type === t && !i.archived && !i.opened).length]));
    return c.json({ items: filtered.slice(q.cursor, q.cursor + q.limit), nextCursor: q.cursor + q.limit < filtered.length ? String(q.cursor + q.limit) : null, total: filtered.length, unread, counts });
  });

  register(app, { method: 'post', path: '/inbox/:type/:id/action', summary: 'Archive, unarchive, save or unsave an inbox item', auth: 'couple', body: inboxActionSchema }, requireUser, requireCouple(), async (c) => {
    const type = c.req.param('type')!;
    const itemId = c.req.param('id')!;
    if (!(TYPES as readonly string[]).includes(type)) throw notFound();
    const input = await readBody(c, inboxActionSchema);
    const userId = c.get('userId');
    const existing = await first<{ id: string; archived_at: number | null; saved_at: number | null }>(c.env, 'SELECT id,archived_at,saved_at FROM inbox_states WHERE user_id=? AND item_type=? AND item_id=?', userId, type, itemId);
    const now = Date.now();
    const archivedAt = input.action === 'archive' ? now : input.action === 'unarchive' ? null : existing?.archived_at ?? null;
    const savedAt = input.action === 'save' ? now : input.action === 'unsave' ? null : existing?.saved_at ?? null;
    if (existing) await run(c.env, 'UPDATE inbox_states SET archived_at=?, saved_at=?, updated_at=? WHERE id=?', archivedAt, savedAt, now, existing.id);
    else await run(c.env, 'INSERT INTO inbox_states (id,user_id,item_type,item_id,archived_at,saved_at,updated_at) VALUES (?,?,?,?,?,?,?)', uid(), userId, type, itemId, archivedAt, savedAt, now);
    await publish(c.env, c.get('coupleId'), 'inbox.updated', userId, { type, id: itemId });
    return c.json({ ok: true, archived: archivedAt !== null, saved: savedAt !== null });
  });
}

export { buildInbox };
