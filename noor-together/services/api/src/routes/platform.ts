/** Notifications, devices, rewards, subscriptions, media and the realtime handshake. */
import { deliver, type PushJob } from '@noor-together/notifications';
import type { AppNotification, Plan, RewardState } from '@noor-together/types';
import { pageSchema, pushTokenSchema } from '@noor-together/validation';
import type { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { z } from 'zod';
import { newToken, safeEqual, sha256 } from '../auth/crypto';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { membershipOf, requireCouple } from '../lib/couple';
import { entitlementsFor } from '../lib/entitlements';
import { all, first, run, stmt, track, uid } from '../lib/db';
import { ApiError, limitByIp, notFound, readBody, validate } from '../lib/http';
import { register } from '../lib/router';

const MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'audio/mp4'];
export const MAX_MEDIA_BYTES = 10 * 1024 * 1024;
const FREE_STORAGE = 200 * 1024 * 1024;
const PLUS_STORAGE = 5 * 1024 * 1024 * 1024;

const billingEvent = z.object({
  event: z.object({
    id: z.string().min(1).max(100),
    type: z.string().max(60),
    app_user_id: z.string().max(100).optional(),
    product_id: z.string().max(200).optional(),
    store: z.string().max(40).optional(),
    environment: z.enum(['SANDBOX', 'PRODUCTION']).optional(),
    event_timestamp_ms: z.number().int(),
    expiration_at_ms: z.number().int().nullish(),
    grace_period_expiration_at_ms: z.number().int().nullish(),
    cancel_reason: z.string().nullish(),
  }),
});
type BillingEvent = z.infer<typeof billingEvent>['event'];

/** Maps a store event to subscription state. Returns null for events that change nothing. */
export function subscriptionChange(e: BillingEvent): { status: string; periodEnd: number } | null {
  const end = e.expiration_at_ms ?? 0;
  switch (e.type) {
    case 'INITIAL_PURCHASE': case 'RENEWAL': case 'UNCANCELLATION': case 'PRODUCT_CHANGE': return { status: 'active', periodEnd: end };
    case 'CANCELLATION': return e.cancel_reason === 'CUSTOMER_SUPPORT' ? { status: 'refunded', periodEnd: e.event_timestamp_ms } : { status: 'active', periodEnd: end };
    case 'BILLING_ISSUE': return e.grace_period_expiration_at_ms ? { status: 'grace', periodEnd: e.grace_period_expiration_at_ms } : { status: 'billing_retry', periodEnd: end };
    case 'EXPIRATION': return { status: 'expired', periodEnd: end };
    default: return null;
  }
}

async function applyBilling(env: Env, e: BillingEvent): Promise<'applied' | 'ignored' | 'duplicate'> {
  if (await first(env, 'SELECT 1 AS ok FROM webhook_events WHERE id=?', e.id)) return 'duplicate';
  let products: Record<string, string>;
  try {
    products = z.record(z.string(), z.enum(['plus_month', 'plus_year'])).parse(JSON.parse(env.REVENUECAT_PRODUCTS ?? ''));
  } catch {
    throw new ApiError(503, 'billing_unavailable', 'Billing is not configured');
  }
  const change = subscriptionChange(e);
  const plan = e.product_id ? products[e.product_id] : undefined;
  const sandboxInProduction = env.ENVIRONMENT === 'production' && e.environment !== 'PRODUCTION';
  const user = e.app_user_id ? await first<{ id: string }>(env, 'SELECT id FROM users WHERE id=?', e.app_user_id) : null;
  const now = Date.now();
  const record = stmt(env, 'INSERT OR IGNORE INTO webhook_events (id,provider,type,created_at) VALUES (?,?,?,?)', e.id, 'revenuecat', e.type, now);
  if (!change || !plan || !user || sandboxInProduction) {
    await record.run();
    return 'ignored';
  }
  const store = e.store ?? 'unknown';
  await env.DB.batch([
    record,
    // One row per buyer and store. An older event delivered late cannot overwrite a newer state.
    stmt(env,
      `INSERT INTO subscriptions (id,user_id,product_id,store,environment,status,period_end,last_event_at,created_at,updated_at)
       VALUES (?1,?2,?3,?4,?5,?6,?7,?8,?9,?9)
       ON CONFLICT (id) DO UPDATE SET product_id=excluded.product_id, status=excluded.status, period_end=excluded.period_end,
         last_event_at=excluded.last_event_at, updated_at=excluded.updated_at WHERE excluded.last_event_at >= subscriptions.last_event_at`,
      `${user.id}:${store}`, user.id, plan, store, e.environment ?? 'SANDBOX', change.status, change.periodEnd, e.event_timestamp_ms, now),
    stmt(env, 'INSERT INTO billing_events (id,user_id,webhook_id,type,created_at) VALUES (?,?,?,?,?)', uid(), user.id, e.id, e.type, now),
  ]);
  return 'applied';
}

export function platformRoutes(app: Hono<AppEnv>) {
  register(app, { method: 'get', path: '/notifications', summary: 'Notification center', auth: 'user' }, requireUser, async (c) => {
    const { cursor, limit } = validate(pageSchema, c.req.query());
    const rows = await all<{ rowid: number; id: string; category: string; route: string | null; read_at: number | null; created_at: number }>(c.env,
      'SELECT rowid,* FROM notifications WHERE user_id=? AND (? IS NULL OR rowid<?) ORDER BY rowid DESC LIMIT ?', c.get('userId'), cursor ?? null, cursor ?? null, limit);
    return c.json({
      items: rows.map((r): AppNotification => ({ id: r.id, category: r.category, route: r.route, readAt: r.read_at, createdAt: r.created_at })),
      nextCursor: rows.length === limit ? String(rows.at(-1)!.rowid) : null,
    });
  });

  register(app, { method: 'post', path: '/notifications/:id/read', summary: 'Mark one read', auth: 'user' }, requireUser, async (c) => {
    const res = await run(c.env, 'UPDATE notifications SET read_at=COALESCE(read_at,?) WHERE id=? AND user_id=?', Date.now(), c.req.param('id'), c.get('userId'));
    if (!res.meta.changes) throw notFound();
    await track(c.env, 'notification_opened', c.get('userId'));
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/notifications/read-all', summary: 'Mark all read', auth: 'user' }, requireUser, async (c) => {
    await run(c.env, 'UPDATE notifications SET read_at=? WHERE user_id=? AND read_at IS NULL', Date.now(), c.get('userId'));
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/notifications/devices', summary: 'Register a push token', auth: 'user', body: pushTokenSchema }, requireUser, async (c) => {
    const { token, platform } = await readBody(c, pushTokenSchema);
    // A device moves with whoever signed in on it last.
    await run(c.env, 'INSERT INTO push_tokens (token,user_id,platform,updated_at) VALUES (?,?,?,?) ON CONFLICT (token) DO UPDATE SET user_id=excluded.user_id, updated_at=excluded.updated_at', token, c.get('userId'), platform, Date.now());
    return c.body(null, 204);
  });

  register(app, { method: 'delete', path: '/notifications/devices', summary: 'Remove push tokens on sign out', auth: 'user' }, requireUser, async (c) => {
    await run(c.env, 'DELETE FROM push_tokens WHERE user_id=?', c.get('userId'));
    return c.body(null, 204);
  });

  register(app, { method: 'get', path: '/rewards', summary: 'Server ledger balance and history', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const account = await first<{ coins: number; xp: number }>(c.env, 'SELECT coins,xp FROM reward_accounts WHERE couple_id=?', c.get('coupleId'));
    const tx = await all<{ id: string; currency: string; amount: number; reason: string; created_at: number }>(c.env,
      'SELECT * FROM reward_transactions WHERE couple_id=? ORDER BY created_at DESC LIMIT 50', c.get('coupleId'));
    return c.json<RewardState>({ coins: account?.coins ?? 0, xp: account?.xp ?? 0, transactions: tx.map((t) => ({ id: t.id, currency: t.currency, amount: t.amount, reason: t.reason, createdAt: t.created_at })) });
  });

  register(app, { method: 'get', path: '/subscriptions/plans', summary: 'Plans', auth: 'public' }, async (c) => {
    const rows = await all<{ id: string; period: 'month' | 'year'; price_usd_cents: number; entitlements: string }>(c.env, 'SELECT * FROM subscription_products WHERE active=1');
    return c.json({ items: rows.map((r): Plan => ({ id: r.id, period: r.period, priceUsd: r.price_usd_cents / 100, entitlements: JSON.parse(r.entitlements) })) });
  });

  register(app, { method: 'get', path: '/subscriptions/entitlements', summary: 'Server-calculated access', auth: 'user' }, requireUser, async (c) =>
    c.json({ entitlements: await entitlementsFor(c.env, c.get('userId')) }));

  register(app, { method: 'post', path: '/subscriptions/webhooks/revenuecat', summary: 'Verified, idempotent store events', auth: 'webhook', body: billingEvent }, limitByIp, async (c) => {
    const secret = c.env.REVENUECAT_WEBHOOK_AUTH;
    if (!secret) throw new ApiError(503, 'billing_unavailable', 'Billing is not configured');
    if (!safeEqual(c.req.header('authorization') ?? '', secret)) throw new ApiError(401, 'unauthorized', 'Invalid webhook authorization');
    const { event } = await readBody(c, billingEvent);
    return c.json({ result: await applyBilling(c.env, event) });
  });

  register(app, { method: 'post', path: '/media', summary: 'Upload private media. ?scope=avatar or couple', auth: 'user' }, requireUser,
    bodyLimit({ maxSize: MAX_MEDIA_BYTES, onError: () => { throw new ApiError(413, 'payload_too_large', 'Files can be up to 10 MB'); } }),
    async (c) => {
      const userId = c.get('userId');
      const mime = c.req.header('content-type') ?? '';
      if (!MEDIA_TYPES.includes(mime)) throw new ApiError(415, 'unsupported_media_type', 'That file type is not supported');
      const avatar = c.req.query('scope') === 'avatar';
      const membership = avatar ? null : await membershipOf(c.env, userId);
      if (!avatar && !membership) throw new ApiError(403, 'no_couple', 'Create or join a couple space first');
      const data = await c.req.arrayBuffer();
      if (!data.byteLength) throw new ApiError(400, 'validation_failed', 'The file is empty');
      const used = await first<{ total: number }>(c.env, membership
        ? 'SELECT COALESCE(SUM(bytes),0) AS total FROM media_assets WHERE couple_id=?'
        : 'SELECT COALESCE(SUM(bytes),0) AS total FROM media_assets WHERE owner_id=? AND couple_id IS NULL', membership?.coupleId ?? userId);
      const quota = (await entitlementsFor(c.env, userId)).includes('media.expanded') ? PLUS_STORAGE : FREE_STORAGE;
      if ((used?.total ?? 0) + data.byteLength > quota) throw new ApiError(402, 'storage_full', 'Your media storage is full');
      const id = uid();
      const key = `${membership?.coupleId ?? 'personal'}/${userId}/${id}`;
      await c.env.MEDIA.put(key, data, { httpMetadata: { contentType: mime } });
      await run(c.env, 'INSERT INTO media_assets (id,couple_id,owner_id,r2_key,mime,bytes,created_at) VALUES (?,?,?,?,?,?,?)', id, membership?.coupleId ?? null, userId, key, mime, data.byteLength, Date.now());
      if (avatar) await run(c.env, 'UPDATE user_profiles SET avatar_media_id=? WHERE user_id=?', id, userId);
      return c.json({ id, mime, bytes: data.byteLength }, 201);
    });

  register(app, { method: 'get', path: '/media/:id', summary: 'Authorized download. There are no public URLs', auth: 'user' }, requireUser, async (c) => {
    const userId = c.get('userId');
    const m = await membershipOf(c.env, userId);
    // Own files, the active couple's files, or the current spouse's picture.
    const row = await first<{ r2_key: string; mime: string; bytes: number }>(c.env,
      `SELECT r2_key,mime,bytes FROM media_assets a WHERE a.id=?1 AND (
         (a.couple_id IS NULL AND a.owner_id=?2)
         OR (a.couple_id=?3 AND a.status NOT IN ('deleted','failed','pending_deletion') AND (a.owner_id=?2 OR a.visibility='couple'))
         OR EXISTS (SELECT 1 FROM user_profiles p WHERE p.user_id=?4 AND p.avatar_media_id=a.id))`,
      c.req.param('id'), userId, m?.coupleId ?? null, m?.partnerId ?? null);
    if (!row) throw notFound();
    const headers = { 'content-type': row.mime, 'cache-control': 'private, no-store', 'accept-ranges': 'bytes' };
    const range = c.req.header('range');
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
      if (!match) return new Response(null, { status: 416, headers: { ...headers, 'content-range': `bytes */${row.bytes}` } });
      const total = row.bytes;
      let start: number;
      let end: number;
      if (match[1] === '' && match[2]) {
        const suffix = Number(match[2]);
        start = Math.max(0, total - suffix);
        end = total - 1;
      } else {
        start = Number(match[1]);
        end = match[2] ? Math.min(total - 1, Number(match[2])) : total - 1;
      }
      if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start > end || start >= total) {
        return new Response(null, { status: 416, headers: { ...headers, 'content-range': `bytes */${total}` } });
      }
      const length = end - start + 1;
      const partial = await c.env.MEDIA.get(row.r2_key, { range: { offset: start, length } });
      if (!partial) throw notFound();
      return new Response(partial.body, { status: 206, headers: { ...headers, 'content-range': `bytes ${start}-${end}/${total}`, 'content-length': String(length) } });
    }
    const object = await c.env.MEDIA.get(row.r2_key);
    if (!object) throw notFound();
    return new Response(object.body, { status: 200, headers: { ...headers, 'content-length': String(row.bytes) } });
  });

  register(app, { method: 'post', path: '/realtime/ticket', summary: 'One-time WebSocket ticket', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const ticket = newToken();
    await run(c.env, 'INSERT INTO realtime_tickets (ticket_hash,user_id,expires_at) VALUES (?,?,?)', await sha256(ticket), c.get('userId'), Date.now() + 30_000);
    return c.json({ ticket });
  });

  register(app, { method: 'get', path: '/realtime', summary: 'WebSocket upgrade, ?ticket=', auth: 'public' }, async (c) => {
    if (c.req.header('upgrade') !== 'websocket') throw new ApiError(426, 'upgrade_required', 'WebSocket only');
    const row = await first<{ user_id: string }>(c.env, 'DELETE FROM realtime_tickets WHERE ticket_hash=? AND expires_at>? RETURNING user_id', await sha256(c.req.query('ticket') ?? ''), Date.now());
    if (!row) throw new ApiError(401, 'unauthorized', 'Invalid ticket');
    // Membership is read now, not from the ticket, so an unlinked user cannot connect.
    const m = await membershipOf(c.env, row.user_id);
    if (!m) throw new ApiError(403, 'no_couple', 'No couple space');
    const account = await first<{ status: string }>(c.env, 'SELECT status FROM users WHERE id=?', row.user_id);
    if (!account || account.status !== 'active') throw new ApiError(403, 'account_inactive', 'Account is not active');
    return c.env.COUPLE_CHANNEL.getByName(m.coupleId).fetch(new Request('https://channel/', { headers: { upgrade: 'websocket', 'x-user-id': row.user_id } }));
  });
}

export async function consumePush(batch: MessageBatch<PushJob>, env: Env) {
  for (const message of batch.messages) {
    try {
      await deliver(env, message.body);
      message.ack();
    } catch {
      message.retry({ delaySeconds: 60 });
    }
  }
}
