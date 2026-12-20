/**
 * NOOR Wave presence API (Phase 4). Contracts: docs/wave/PHASE_4_API.md.
 *
 * Identity:  POST /identity, POST /identity/token, DELETE /identity
 * Sessions:  POST /sessions, GET /sessions/current, POST /sessions/:id/renew, POST /sessions/:id/end
 * Public:    GET /presence, /presence/global, /presence/regions, /presence/waves, /presence/status, /config
 * Realtime:  GET /realtime (WebSocket)
 * Operators: GET /admin/metrics, POST /admin/simulate (not in production)
 *
 * Public reads are already privacy-filtered by the global aggregator and are cached for a few seconds at the edge,
 * so a flood of reads never reaches the stateful objects.
 */
import { sessions, users, waveParticipants } from '@noor/database';
import {
  presenceJoinSchema,
  presenceRenewSchema,
  presenceTokenRequestSchema,
  type PresenceSession,
  type PresenceSnapshot,
} from '@noor/validation';
import { and, eq, gt, isNull, lt } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { timingSafeEqual } from 'node:crypto';
import { sha256 } from '../auth/crypto';
import type { AppEnv, Env } from '../env';
import { ApiError, clientIp, rateLimit, readBody } from '../http';
import { emptySnapshot } from '../wave/aggregator';
import { loadConfig, publicConfig, SHARD_MAPS } from '../wave/config';
import { allShards, globalAggregator, hubFor, readSnapshot, shardFor } from '../wave/routing';
import { sessionMap, type ShardResult } from '../wave/shard';
import { countingKey, credentialParticipant, newCredential, signToken, TOKEN_TTL_MS, tokenSecret, verifyToken, type ParticipationClaims } from '../wave/tokens';

type WaveEnv = AppEnv;

export const wave = new Hono<WaveEnv>();

const DAY = 86_400_000;
/** Unused anonymous identities are deleted after this long. */
export const PARTICIPANT_RETENTION_DAYS = 90;

const presenceOn = (env: Env) => env.WAVE_PRESENCE !== 'off' && tokenSecret(env) !== null;

const unavailable = () => new ApiError(503, 'presence_unavailable', 'Shared presence is not available right now');

function secretOf(env: Env): string {
  const secret = tokenSecret(env);
  if (!secret || env.WAVE_PRESENCE === 'off') throw unavailable();
  return secret;
}

/** Synthetic load-test clients exist only outside production, and only with the load-test key. */
function synthetic(c: Context<WaveEnv>): boolean {
  const header = c.req.header('x-wave-synthetic');
  if (!header) return false;
  if (c.env.ENVIRONMENT === 'production') throw new ApiError(403, 'synthetic_forbidden', 'Synthetic clients are not allowed here');
  const key = c.env.WAVE_SYNTHETIC_KEY ?? (c.env.ENVIRONMENT === 'local' || c.env.ENVIRONMENT === 'test' ? 'local-synthetic' : '');
  if (!key || !safeEqual(header, key)) throw new ApiError(403, 'synthetic_forbidden', 'Synthetic clients are not allowed here');
  return true;
}

function safeEqual(a: string, b: string) {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** The signed-in account, if an account token is sent. An invalid one is an error, so the app can refresh it. */
async function optionalUser(c: Context<WaveEnv>): Promise<string | null> {
  const header = c.req.header('authorization');
  if (!header) return null;
  const token = header.match(/^Bearer ([\w-]{20,200})$/)?.[1];
  if (!token) throw new ApiError(401, 'unauthorized', 'Sign in again');
  const row = await drizzle(c.env.DB)
    .select({ userId: sessions.userId, status: users.accountStatus })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.accessTokenHash, await sha256(token)), gt(sessions.accessExpiresAt, Date.now()), isNull(sessions.revokedAt)))
    .get();
  if (!row || row.status !== 'active') throw new ApiError(401, 'unauthorized', 'Sign in again');
  return row.userId;
}

const dayOf = (ms: number) => Math.floor(ms / DAY) * DAY;

async function issue(env: Env, participantId: string, userId: string | null, isSynthetic: boolean) {
  const secret = secretOf(env);
  const expiresAt = Date.now() + TOKEN_TTL_MS;
  const claims: ParticipationClaims = { p: participantId, k: await countingKey(participantId, userId, secret), e: expiresAt, ...(isSynthetic ? { s: 1 as const } : null) };
  return { token: await signToken(claims, secret), tokenExpiresAt: expiresAt };
}

const limitIdentity = rateLimit(
  (c) => c.env.AUTH_LIMITER,
  (c) => `wave-identity:${clientIp(c)}`,
);

// ------------------------------------------------------------------ identity

wave.post('/identity', limitIdentity, async (c) => {
  secretOf(c.env);
  const userId = await optionalUser(c);
  const isSynthetic = synthetic(c);
  const id = crypto.randomUUID();
  const credential = newCredential(id);
  const now = Date.now();
  await drizzle(c.env.DB).insert(waveParticipants).values({ id, credentialHash: await sha256(credential), userId, createdAt: now, lastUsedAt: dayOf(now) });
  return c.json({ credential, ...(await issue(c.env, id, userId, isSynthetic)) }, 201);
});

wave.post(
  '/identity/token',
  rateLimit(
    (c) => c.env.WAVE_LIMITER,
    (c) => `wave-token:${clientIp(c)}`,
  ),
  async (c) => {
    secretOf(c.env);
    const { credential } = await readBody(c, presenceTokenRequestSchema);
    const invalid = new ApiError(401, 'invalid_credential', 'This device needs a new participation identity');
    const id = credentialParticipant(credential);
    if (!id) throw invalid;
    const db = drizzle(c.env.DB);
    const row = await db.select().from(waveParticipants).where(eq(waveParticipants.credentialHash, await sha256(credential))).get();
    if (!row || row.id !== id || row.revokedAt) throw invalid;
    // Signing in later links the identity to the account, so the account's devices count once from then on.
    const userId = row.userId ?? (await optionalUser(c));
    const today = dayOf(Date.now());
    if (row.lastUsedAt !== today || userId !== row.userId) {
      await db.update(waveParticipants).set({ lastUsedAt: today, userId }).where(eq(waveParticipants.id, id));
    }
    return c.json(await issue(c.env, id, userId, synthetic(c)));
  },
);

/** Reads and checks the participation token, then limits the participant. */
const participant: MiddlewareHandler<WaveEnv> = async (c, next) => {
  const secret = secretOf(c.env);
  const claims = await verifyToken(c.req.header('x-wave-token'), secret);
  if (!claims) throw new ApiError(401, 'invalid_token', 'Participation token missing or expired');
  if (claims.s && c.env.ENVIRONMENT === 'production') throw new ApiError(403, 'synthetic_forbidden', 'Synthetic clients are not allowed here');
  c.set('claims', claims);
  await rateLimit(
    (ctx) => ctx.env.WAVE_LIMITER,
    () => `wave-p:${claims.p}`,
  )(c, async () => {});
  await next();
};

wave.delete('/identity', participant, async (c) => {
  const claims = c.get('claims');
  await drizzle(c.env.DB).update(waveParticipants).set({ revokedAt: Date.now() }).where(eq(waveParticipants.id, claims.p));
  for (const map of Object.keys(SHARD_MAPS)) await shardFor(c.env, claims.k, Number(map))?.stub.revoke(claims.p);
  return c.body(null, 204);
});

// ------------------------------------------------------------------ sessions

function answer(c: Context<WaveEnv>, result: ShardResult<PresenceSession>, created = false) {
  if (!result.ok) throw new ApiError(result.status, result.code, result.message);
  return c.json({ session: result.data }, created ? 201 : 200);
}

function shardOfSession(c: Context<WaveEnv>, id: string) {
  const map = sessionMap(id);
  const shard = map === null ? null : shardFor(c.env, c.get('claims').k, map);
  if (!shard) throw new ApiError(404, 'session_not_found', 'No such session');
  return shard;
}

wave.post('/sessions', participant, async (c) => {
  const body = await readBody(c, presenceJoinSchema);
  const claims = c.get('claims');
  const shard = shardFor(c.env, claims.k)!;
  const result = await shard.stub.join(claims, body, shard.map, shard.index);
  return answer(c, result, result.ok && result.data.startedAt === result.data.serverTime);
});

wave.get('/sessions/current', participant, async (c) => {
  const claims = c.get('claims');
  // Newest map first; older maps only hold sessions made before a split.
  for (const map of Object.keys(SHARD_MAPS).map(Number).sort((a, b) => b - a)) {
    const session = await shardFor(c.env, claims.k, map)!.stub.current(claims.p);
    if (session) return c.json({ session });
  }
  return c.json({ session: null });
});

wave.post('/sessions/:id/renew', participant, async (c) => {
  const { phase } = await readBody(c, presenceRenewSchema);
  return answer(c, await shardOfSession(c, c.req.param('id')).stub.renew(c.get('claims').p, c.req.param('id'), phase));
});

wave.post('/sessions/:id/end', participant, async (c) => {
  return answer(c, await shardOfSession(c, c.req.param('id')).stub.end(c.get('claims').p, c.req.param('id')));
});

// ------------------------------------------------------------------ public aggregates

const SNAPSHOT_CACHE = 'https://wave-presence.internal/snapshot';

/** The public snapshot through a 5 second edge cache, so most reads never reach the aggregator. */
async function snapshot(c: Context<WaveEnv>): Promise<PresenceSnapshot> {
  if (!presenceOn(c.env)) return emptySnapshot(0, Date.now(), 'unavailable');
  const cache = typeof caches === 'undefined' ? undefined : caches.default;
  const hit = await cache?.match(SNAPSHOT_CACHE).catch(() => undefined);
  if (hit) return hit.json<PresenceSnapshot>();
  const fresh = await readSnapshot(c.env);
  const put = cache?.put(SNAPSHOT_CACHE, new Response(JSON.stringify(fresh), { headers: { 'cache-control': 'max-age=5', 'content-type': 'application/json' } }));
  if (put) c.executionCtx.waitUntil(put.catch(() => undefined));
  return fresh;
}

const publicRead: MiddlewareHandler<WaveEnv> = async (c, next) => {
  await next();
  // Shared caches may keep these briefly; they contain only privacy-filtered aggregates.
  if (c.res.ok) c.header('cache-control', 'public, max-age=5, s-maxage=5');
};

wave.get('/presence', publicRead, async (c) => c.json({ snapshot: await snapshot(c) }));
wave.get('/presence/global', publicRead, async (c) => {
  const s = await snapshot(c);
  return c.json({ protocol: s.protocol, version: s.version, asOf: s.asOf, status: s.status, global: s.global });
});
wave.get('/presence/regions', publicRead, async (c) => {
  // Fixed buckets only: there is no query by coordinates, radius or arbitrary area.
  if (Object.keys(c.req.query()).length) throw new ApiError(400, 'unsupported_query', 'Regions cannot be filtered');
  const s = await snapshot(c);
  return c.json({ protocol: s.protocol, version: s.version, asOf: s.asOf, status: s.status, regions: s.regions });
});
wave.get('/presence/waves', publicRead, async (c) => {
  const s = await snapshot(c);
  return c.json({ protocol: s.protocol, version: s.version, asOf: s.asOf, status: s.status, waves: s.waves });
});
wave.get('/presence/status', publicRead, async (c) => {
  const s = await snapshot(c);
  return c.json({ protocol: s.protocol, version: s.version, asOf: s.asOf, status: s.status, serverTime: Date.now() });
});

wave.get('/config', async (c) => {
  const config = await loadConfig(c.env.CACHE);
  c.header('cache-control', 'public, max-age=60');
  return c.json({ config: publicConfig(config, presenceOn(c.env)) });
});

// ------------------------------------------------------------------ realtime

wave.get(
  '/realtime',
  rateLimit(
    (c) => c.env.WAVE_LIMITER,
    (c) => `wave-rt:${clientIp(c)}`,
  ),
  async (c) => {
    if (!presenceOn(c.env)) throw unavailable();
    if (c.req.header('upgrade')?.toLowerCase() !== 'websocket') throw new ApiError(426, 'upgrade_required', 'Connect with a WebSocket');
    const hub = hubFor(c.env);
    const headers = new Headers(c.req.raw.headers);
    headers.set('x-wave-hub', hub.name);
    return hub.stub.fetch(new Request(c.req.raw.url, { headers }));
  },
);

// ------------------------------------------------------------------ operators

const admin: MiddlewareHandler<WaveEnv> = async (c, next) => {
  const token = c.req.header('authorization')?.match(/^Bearer (.{32,200})$/)?.[1];
  const expected = c.env.WAVE_ADMIN_TOKEN;
  if (!token || !expected || expected.length < 32 || !safeEqual(token, expected)) throw new ApiError(404, 'not_found', 'Not found');
  await next();
};

wave.get('/admin/metrics', admin, async (c) => {
  const global = globalAggregator(c.env);
  const groups = Object.entries(SHARD_MAPS).flatMap(([map, { shards, groupSize }]) =>
    Array.from({ length: Math.ceil(shards / groupSize) }, (_, g) => `g:${map}:${g}`),
  );
  const shardList = allShards(c.env);
  const [overview, groupViews, shardViews] = await Promise.all([
    global.inspect(),
    Promise.all(groups.map((name) => c.env.PRESENCE_AGGREGATOR.get(c.env.PRESENCE_AGGREGATOR.idFromName(name)).inspect())),
    Promise.all(shardList.map((s) => s.stub.inspect())),
  ]);
  const active = shardViews.map((s) => s.active);
  const hubs = await Promise.all(overview.hubs.map((name) => c.env.PRESENCE_HUB.get(c.env.PRESENCE_HUB.idFromName(name)).inspect()));
  c.header('cache-control', 'no-store');
  return c.json({
    environment: c.env.ENVIRONMENT,
    global: overview,
    groups: groupViews.map((g) => ({ role: g.role, children: g.children, lost: g.lost, oldestReportAgeMs: g.oldestReportAgeMs })),
    shards: { count: shardViews.length, activeTotal: active.reduce((a, b) => a + b, 0), activeMax: Math.max(0, ...active), writes: shardViews.reduce((a, s) => a + s.metrics.writes, 0) },
    hubs: hubs.map((h) => ({ sockets: h.sockets, delivered: h.delivered, bytes: h.bytes, refused: h.refused, invalid: h.invalid })),
  });
});

/** Fault injection for staging and development. Never in production. */
wave.post('/admin/simulate', admin, async (c) => {
  if (c.env.ENVIRONMENT === 'production') throw new ApiError(404, 'not_found', 'Not found');
  const { fault, index } = (await c.req.json().catch(() => ({}))) as { fault?: string; index?: number };
  const shard = allShards(c.env)[index ?? 0];
  if (fault === 'shard-failure' && shard) return c.json({ ok: await shard.stub.simulateFailure(true) });
  if (fault === 'shard-recover' && shard) return c.json({ ok: !(await shard.stub.simulateFailure(false)) });
  if (fault === 'hub-restart') return c.json({ ok: await hubFor(c.env, (index ?? 0) / 16).stub.restart() });
  throw new ApiError(400, 'unknown_fault', 'Unknown fault');
});

// ------------------------------------------------------------------ housekeeping

/** Deletes anonymous identities unused for the retention period. Run daily by the cron trigger. */
export async function pruneParticipants(d1: D1Database, now = Date.now()): Promise<void> {
  await drizzle(d1)
    .delete(waveParticipants)
    .where(lt(waveParticipants.lastUsedAt, now - PARTICIPANT_RETENTION_DAYS * DAY));
}

/** Ends any public session of an account that is being deleted. Its identity rows go with the account (cascade). */
export async function revokeAccountPresence(env: Env, userId: string): Promise<void> {
  const secret = tokenSecret(env);
  if (!secret) return;
  const rows = await drizzle(env.DB).select({ id: waveParticipants.id }).from(waveParticipants).where(eq(waveParticipants.userId, userId));
  for (const row of rows) {
    const k = await countingKey(row.id, userId, secret);
    for (const map of Object.keys(SHARD_MAPS)) await shardFor(env, k, Number(map))?.stub.revoke(row.id);
  }
}
