/** The presence engine end to end: worker routes, shards, aggregators and realtime hubs on workerd. */
import { listDurableObjectIds, runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { exports } from 'cloudflare:workers';
import type { PresenceSnapshot } from '@noor/validation';
import { describe, expect, it } from 'vitest';
import { groupName, type PresenceShard } from '../src/wave/shard';
import { globalAggregator, shardFor } from '../src/wave/routing';
import type { PresenceAggregator } from '../src/wave/aggregator';
import { call, newUser, testEnv } from './helpers';

const W = '/api/v1/wave';

async function waveCall(method: string, path: string, options: { token?: string; account?: string; body?: unknown; headers?: Record<string, string> } = {}) {
  const worker = (exports as unknown as { default: { fetch(request: Request): Promise<Response> } }).default;
  const headers: Record<string, string> = { 'cf-connecting-ip': crypto.randomUUID(), ...options.headers };
  if (options.token) headers['x-wave-token'] = options.token;
  if (options.account) headers.authorization = `Bearer ${options.account}`;
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  const response = await worker.fetch(new Request(`http://api.test${W}${path}`, { method, headers, body: options.body === undefined ? undefined : JSON.stringify(options.body) }));
  const text = await response.text();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { status: response.status, body: (text ? JSON.parse(text) : null) as any, text };
}

async function identity(account?: string) {
  const res = await waveCall('POST', '/identity', { account });
  expect(res.status).toBe(201);
  return res.body as { credential: string; token: string; tokenExpiresAt: number };
}

const join = (token: string, patch: Record<string, unknown> = {}) =>
  waveCall('POST', '/sessions', {
    token,
    body: { requestId: crypto.randomUUID(), wave: 'global-quran', mode: 'region', region: 'south-asia', durationMinutes: 15, ...patch },
  });

/** Claims inside a token, for finding its shard in tests. The server never reveals these. */
const claimsOf = (token: string) => JSON.parse(Buffer.from(token.split('.')[1]!, 'base64url').toString()) as { p: string; k: string };

/** Runs every alarm that is due, bottom up: shards, then groups, then the global aggregator. */
async function settle() {
  for (const ns of [testEnv.PRESENCE_SHARD, testEnv.PRESENCE_AGGREGATOR] as DurableObjectNamespace[]) {
    for (const id of await listDurableObjectIds(ns)) await runDurableObjectAlarm(ns.get(id));
  }
  // The global aggregator last, once the groups have forwarded.
  await runDurableObjectAlarm(globalAggregator(testEnv));
}

async function snapshot(): Promise<PresenceSnapshot> {
  await settle();
  // Read straight from the aggregator: the public route has a five second cache.
  return (await globalAggregator(testEnv).read()) as unknown as PresenceSnapshot;
}

describe('participation identity', () => {
  it('issues a credential and short-lived tokens, and refuses unknown credentials', async () => {
    const id = await identity();
    expect(id.credential).toMatch(/^wpc1\./);
    expect(id.tokenExpiresAt - Date.now()).toBeLessThanOrEqual(15 * 60_000);
    const renewed = await waveCall('POST', '/identity/token', { body: { credential: id.credential } });
    expect(renewed.status).toBe(200);
    expect(renewed.body.token).toMatch(/^wpt1\./);
    const forged = id.credential.slice(0, -4) + 'AAAA';
    expect((await waveCall('POST', '/identity/token', { body: { credential: forged } })).status).toBe(401);
  });

  it('stores only a hash of the credential and nothing about worship', async () => {
    const id = await identity();
    const row = await testEnv.DB.prepare('SELECT * FROM wave_participants WHERE id = ?').bind(id.credential.split('.')[1]).first();
    expect(row).toBeTruthy();
    expect(JSON.stringify(row)).not.toContain(id.credential.split('.')[2]);
    expect(Object.keys(row!).sort()).toEqual(['created_at', 'credential_hash', 'id', 'last_used_at', 'revoked_at', 'user_id']);
    expect((row!.last_used_at as number) % 86_400_000).toBe(0);
  });

  it('rejects missing, tampered and revoked tokens', async () => {
    expect((await join('')).status).toBe(401);
    const id = await identity();
    const [a, b, c] = id.token.split('.');
    const other = Buffer.from(JSON.stringify({ ...claimsOf(id.token), p: crypto.randomUUID() })).toString('base64url');
    expect((await join(`${a}.${other}.${c}`)).status).toBe(401);
    expect((await join(`${a}.${b}.${c}x`)).status).toBe(401);
    expect((await waveCall('DELETE', '/identity', { token: id.token })).status).toBe(204);
    expect((await waveCall('POST', '/identity/token', { body: { credential: id.credential } })).status).toBe(401);
  });

  it('refuses synthetic identities without the load-test key', async () => {
    expect((await waveCall('POST', '/identity', { headers: { 'x-wave-synthetic': 'guess' } })).status).toBe(403);
    expect((await waveCall('POST', '/identity', { headers: { 'x-wave-synthetic': 'local-synthetic' } })).status).toBe(201);
  });
});

describe('sessions', () => {
  it('joins, restores, renews and ends, idempotently', async () => {
    const { token } = await identity();
    const requestId = crypto.randomUUID();
    const body = { requestId, wave: 'global-quran', mode: 'region', region: 'south-asia', durationMinutes: 15 };
    const first = await waveCall('POST', '/sessions', { token, body });
    expect(first.status).toBe(201);
    const s = first.body.session;
    expect(s.state).toBe('active');
    expect(s.plannedEndAt - s.startedAt).toBe(15 * 60_000);
    expect(s.expiresAt).toBe(s.plannedEndAt);
    // A retry after a lost response: the same session, not a second one.
    const again = await waveCall('POST', '/sessions', { token, body });
    expect(again.status).toBe(200);
    expect(again.body.session.id).toBe(s.id);

    expect((await waveCall('GET', '/sessions/current', { token })).body.session.id).toBe(s.id);
    const renewed = await waveCall('POST', `/sessions/${s.id}/renew`, { token, body: { phase: 'screen-free' } });
    expect(renewed.status).toBe(200);
    expect(renewed.body.session.phase).toBe('screen-free');
    expect(renewed.body.session.heartbeatMs).toBe(0);

    const ended = await waveCall('POST', `/sessions/${s.id}/end`, { token });
    expect(ended.body.session.state).toBe('ended');
    const endedAgain = await waveCall('POST', `/sessions/${s.id}/end`, { token });
    expect(endedAgain.status).toBe(200);
    expect(endedAgain.body.session.endedAt).toBe(ended.body.session.endedAt);
  });

  it('keeps a session to its owner', async () => {
    const [owner, stranger] = [await identity(), await identity()];
    const { session } = (await join(owner.token)).body;
    expect((await waveCall('POST', `/sessions/${session.id}/end`, { token: stranger.token })).status).toBe(404);
    expect((await waveCall('POST', `/sessions/${session.id}/renew`, { token: stranger.token, body: { phase: 'foreground' } })).status).toBe(404);
    expect((await waveCall('GET', '/sessions/current', { token: owner.token })).body.session.state).toBe('active');
  });

  it('validates requests', async () => {
    const { token } = await identity();
    expect((await join(token, { region: null })).status).toBe(400);
    expect((await join(token, { mode: 'global', region: 'south-asia' })).status).toBe(400);
    expect((await join(token, { durationMinutes: 999 })).status).toBe(400);
    expect((await join(token, { wave: 'not-a-wave' })).status).toBe(400);
    expect((await join(token, { latitude: 6.9 })).status).toBe(400);
    expect((await join(token, { wave: 'private-dua', mode: 'global', region: null })).status).toBe(400);
  });

  it('replaces the previous session of the same device', async () => {
    const { token } = await identity();
    const a = (await join(token)).body.session;
    const b = (await join(token, { wave: 'tahajjud', durationMinutes: null })).body.session;
    expect(b.id).not.toBe(a.id);
    expect(b.plannedEndAt).toBeNull();
    const shard = shardFor(testEnv, claimsOf(token).k)!;
    const view = await shard.stub.inspect();
    expect(view.counts.participants).toBeGreaterThanOrEqual(1);
    const ended = await waveCall('POST', `/sessions/${a.id}/end`, { token });
    expect(ended.body.session.state).toBe('replaced');
  });

  it('counts two devices of one account as one participant', async () => {
    const user = await newUser();
    const [phone, tablet] = [await identity(user.token), await identity(user.token)];
    expect(claimsOf(phone.token).k).toBe(claimsOf(tablet.token).k);
    expect(claimsOf(phone.token).k).not.toContain(user.id);
    await join(phone.token);
    await join(tablet.token, { wave: 'fajr-awakening' });
    const shard = shardFor(testEnv, claimsOf(phone.token).k)!;
    await runInDurableObject(shard.stub as unknown as DurableObjectStub<PresenceShard>, async (instance) => {
      const view = await instance.inspect();
      const mine = [...(instance as unknown as { sessions: Map<string, { k: string; state: string }> }).sessions.values()].filter((s) => s.k === claimsOf(phone.token).k && s.state === 'active');
      expect(mine).toHaveLength(2);
      expect(view.counts.sessions).toBeGreaterThanOrEqual(2);
    });
  });

  it('expires a timed session at its planned end and an open one at its lease', async () => {
    const { token } = await identity();
    const timed = (await join(token, { durationMinutes: 5 })).body.session;
    const shard = shardFor(testEnv, claimsOf(token).k)!;
    await runInDurableObject(shard.stub as unknown as DurableObjectStub<PresenceShard>, (instance) => {
      const s = (instance as unknown as { sessions: Map<string, { plannedEndAt: number }> }).sessions.get(timed.id)!;
      s.plannedEndAt = Date.now() - 1;
    });
    await runDurableObjectAlarm(shard.stub);
    const after = (await waveCall('GET', '/sessions/current', { token })).body.session;
    expect(after.state).toBe('expired');
    // Renewing an expired session does not bring it back.
    const renew = await waveCall('POST', `/sessions/${timed.id}/renew`, { token, body: { phase: 'foreground' } });
    expect(renew.body.session.state).toBe('expired');

    const open = (await join(token, { durationMinutes: null, phase: 'screen-free' })).body.session;
    expect(open.expiresAt - open.startedAt).toBe(20 * 60_000);
  });

  it('limits rapid join spam per participant', async () => {
    const { token } = await identity();
    let refused = 0;
    for (let i = 0; i < 24; i++) if ((await join(token)).status === 429) refused++;
    expect(refused).toBeGreaterThan(0);
  });
});

describe('aggregation and privacy', () => {
  it('publishes a region only once 20 distinct people are in it, with rounded counts', async () => {
    const region = 'oceania';
    // Enough people counted worldwide only, so the rest of the world is never a tiny remainder.
    for (let i = 0; i < 30; i++) await join((await identity()).token, { mode: 'global', region: null, wave: 'silent-sanctuary' });
    const tokens: string[] = [];
    for (let i = 0; i < 24; i++) tokens.push((await identity()).token);
    for (const t of tokens.slice(0, 19)) expect((await join(t, { region, wave: 'friday-kahf' })).status).toBe(201);
    let s = await snapshot();
    expect(s.regions.find((r) => r.region === region)).toBeUndefined();

    for (const t of tokens.slice(19)) await join(t, { region, wave: 'friday-kahf' });
    // 24 is above the threshold but below threshold + hysteresis: still hidden.
    s = await snapshot();
    expect(s.regions.find((r) => r.region === region)).toBeUndefined();

    for (let i = 0; i < 3; i++) await join((await identity()).token, { region, wave: 'friday-kahf' });
    s = await snapshot();
    const shown = s.regions.find((r) => r.region === region)!;
    expect(shown).toBeTruthy();
    expect(shown.participants % 5).toBe(0);
    expect(shown.participants).toBeLessThanOrEqual(27);
    expect(shown.centroid).toEqual([-25, 140]);

    // Nothing in a public snapshot points back to a person or a session.
    const text = JSON.stringify(s);
    for (const t of tokens) {
      expect(text).not.toContain(claimsOf(t).p);
      expect(text).not.toContain(claimsOf(t).k);
    }
    expect(text).not.toMatch(/ws\d+_/);
  });

  it('serves privacy-filtered aggregates over REST, with no arbitrary geographic queries', async () => {
    const res = await waveCall('GET', '/presence/regions');
    expect(res.status).toBe(200);
    expect(res.body.regions.every((r: { participants: number }) => r.participants >= 20)).toBe(true);
    expect((await waveCall('GET', '/presence/regions?lat=6.9&lon=79.8')).status).toBe(400);
    const g = await waveCall('GET', '/presence/global');
    expect(Object.keys(g.body).sort()).toEqual(['asOf', 'global', 'protocol', 'status', 'version']);
    const config = await waveCall('GET', '/config');
    expect(config.body.config.thresholds.region).toBe(20);
    expect(config.body.config.enabled).toBe(true);
  });

  it('ignores repeated and out-of-order reports', async () => {
    const global = globalAggregator(testEnv);
    const report = { seq: 5, at: Date.now(), counts: { participants: 1, sessions: 1, foreground: 1, screenFree: 0, waves: {}, regions: {}, cells: {} }, metrics: { joins: 0, replays: 0, renewals: 0, ends: 0, expiries: 0, rejected: 0, writes: 0, peak: 0 }, reporters: 1 };
    expect(await global.report('g:test:dup', report, 'global')).toBe(true);
    expect(await global.report('g:test:dup', report, 'global')).toBe(false);
    expect(await global.report('g:test:dup', { ...report, seq: 4 }, 'global')).toBe(false);
    expect(await global.report('g:test:dup', { ...report, seq: 6, counts: { ...report.counts, participants: 0, sessions: 0 } }, 'global')).toBe(true);
  });

  it('drops a silent shard and reports degraded service until it returns', async () => {
    const { token } = await identity();
    await join(token);
    await settle();
    const shard = shardFor(testEnv, claimsOf(token).k)!;
    const group = testEnv.PRESENCE_AGGREGATOR.get(testEnv.PRESENCE_AGGREGATOR.idFromName(groupName(shard.map, shard.index))) as unknown as DurableObjectStub<PresenceAggregator>;
    await runInDurableObject(group, (instance) => {
      const children = (instance as unknown as { children: Map<string, { at: number }> }).children;
      for (const r of children.values()) r.at = Date.now() - 10 * 60_000;
    });
    await runDurableObjectAlarm(group);
    await runDurableObjectAlarm(globalAggregator(testEnv));
    const name = `s:${shard.map}:${shard.index}`;
    expect((await group.inspect()).lost).toContain(name);
    await settle();
    const s = (await globalAggregator(testEnv).read()) as unknown as PresenceSnapshot;
    expect(s.status).toBe('degraded');
    // The shard reports again on its next change, and the group is whole again.
    await waveCall('POST', '/sessions', { token, body: { requestId: crypto.randomUUID(), wave: 'tahajjud', mode: 'global', region: null, durationMinutes: 10 } });
    await settle();
    expect((await group.inspect()).lost).not.toContain(name);
  });
});

describe('realtime', () => {
  it('sends a snapshot on hello and validates messages', async () => {
    const worker = (exports as unknown as { default: { fetch(request: Request): Promise<Response> } }).default;
    const res = await worker.fetch(new Request(`http://api.test${W}/realtime`, { headers: { upgrade: 'websocket', 'cf-connecting-ip': crypto.randomUUID() } }));
    expect(res.status).toBe(101);
    const ws = res.webSocket!;
    ws.accept();
    const messages: unknown[] = [];
    const next = () =>
      new Promise<unknown>((resolve) => {
        const check = () => (messages.length ? resolve(messages.shift()) : setTimeout(check, 10));
        check();
      });
    ws.addEventListener('message', (e) => messages.push(JSON.parse(e.data as string)));
    ws.send(JSON.stringify({ t: 'hello', protocol: 1, channels: ['global', 'regions'], version: null }));
    const first = (await next()) as { t: string; snapshot: PresenceSnapshot };
    expect(first.t).toBe('snapshot');
    expect(first.snapshot.protocol).toBe(1);
    ws.send(JSON.stringify({ t: 'subscribe', channel: 'user:123' }));
    expect(((await next()) as { code: string }).code).toBe('invalid_message');
    ws.send(JSON.stringify({ t: 'hb', session: 'ws1_0123456789abcdef0123', token: 'wpt1.bad.token-value-here', phase: 'foreground' }));
    expect(((await next()) as { code: string }).code).toBe('unauthorized');

    // A foreground heartbeat over the socket renews the sender's own session.
    const { token } = await identity();
    const session = (await join(token, { durationMinutes: null })).body.session;
    await new Promise((r) => setTimeout(r, 20));
    await runInDurableObject(shardFor(testEnv, claimsOf(token).k)!.stub as unknown as DurableObjectStub<PresenceShard>, (instance) => {
      (instance as unknown as { sessions: Map<string, { lastSeen: number }> }).sessions.get(session.id)!.lastSeen -= 60_000;
    });
    ws.send(JSON.stringify({ t: 'hb', session: session.id, token, phase: 'foreground' }));
    let renewed = (await next()) as { t: string; session: { id: string; expiresAt: number } };
    // Public deltas may arrive in between; they are aggregates and never mention the session.
    while (renewed.t !== 'session') {
      expect(JSON.stringify(renewed)).not.toContain(session.id);
      renewed = (await next()) as typeof renewed;
    }
    expect(renewed.t).toBe('session');
    expect(renewed.session.id).toBe(session.id);
    ws.close(1000, 'done');
  });

  it('refuses plain HTTP on the realtime endpoint', async () => {
    expect((await waveCall('GET', '/realtime')).status).toBe(426);
  });
});

describe('account deletion', () => {
  it('ends the account’s public sessions and removes its identities', async () => {
    const user = await newUser();
    const id = await identity(user.token);
    const session = (await join(id.token)).body.session;
    const res = await call('DELETE', '/api/v1/auth/me', { token: user.token, body: { password: user.password } });
    expect(res.status).toBe(204);
    const row = await testEnv.DB.prepare('SELECT count(*) AS n FROM wave_participants WHERE user_id = ?').bind(user.id).first<{ n: number }>();
    expect(row!.n).toBe(0);
    const shard = shardFor(testEnv, claimsOf(id.token).k)!;
    const current = await shard.stub.current(claimsOf(id.token).p);
    expect(current?.id).toBe(session.id);
    expect(current?.state).toBe('ended');
  });
});
