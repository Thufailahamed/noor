/**
 * Phase 4 client presence: the participation state machine, what the screens may show, the realtime connection's
 * recovery, the participation controller and the anonymous identity. All without a network: the server is faked.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { diffPresence, PRESENCE_PROTOCOL, type PresenceSession, type PresenceSnapshot } from '@noor/validation';
import { isActive, isSettled, mayBeCounted, transition, type ParticipationState } from '../src/wave/presence/machine';
import { beaconSize, beaconsFrom, counterState, freshness, LIVE_MS, regionSummary } from '../src/wave/presence/view';
import { backoff, createRealtime, PING_MS, type SocketLike } from '../src/wave/presence/realtime';
import { createParticipation, EMPTY_PARTICIPATION, JOIN_WINDOW_MS, type ParticipationData } from '../src/wave/presence/participation';
import { createIdentity, type SecretStore } from '../src/wave/presence/identity';
import { failure } from '../src/wave/services/remote';
import type { PresenceApi } from '../src/wave/presence/api';

(globalThis as { __DEV__?: boolean }).__DEV__ = true;

const T0 = Date.UTC(2026, 11, 20, 9, 0, 0);

function snapshot(over: Partial<PresenceSnapshot> = {}): PresenceSnapshot {
  return {
    protocol: PRESENCE_PROTOCOL,
    version: 1,
    asOf: T0,
    status: 'ok',
    global: { anyone: true, participants: 1200, sessions: 1300, foreground: 900, screenFree: 400 },
    waves: [{ wave: 'global-quran', participants: 400 }],
    regions: [
      {
        region: 'south-asia',
        centroid: [22, 79],
        resolution: 'region',
        participants: 500,
        categories: [
          { category: 'quran', participants: 300 },
          { category: 'salah', participants: 150 },
        ],
        intensity: 0.6,
      },
      { region: 'west-africa', centroid: [11, -3], resolution: 'region', participants: 40, categories: [], intensity: 0.2 },
    ],
    ...over,
  };
}

function session(over: Partial<PresenceSession> = {}): PresenceSession {
  return {
    id: 'ws1_0123456789abcdef',
    wave: 'global-quran',
    mode: 'global',
    region: null,
    state: 'active',
    phase: 'foreground',
    startedAt: T0,
    plannedEndAt: null,
    expiresAt: T0 + 150_000,
    endedAt: null,
    version: 1,
    heartbeatMs: 45_000,
    serverTime: T0,
    ...over,
  };
}

// ------------------------------------------------------------------ machine

describe('participation state machine', () => {
  const ALL: ParticipationState[] = ['idle', 'joining', 'active-foreground', 'active-screen-free', 'reconnecting', 'ending', 'ended', 'expired', 'failed'];

  it('is counted only after the server confirms', () => {
    expect(mayBeCounted('joining')).toBe(false);
    expect(mayBeCounted('idle')).toBe(false);
    expect(mayBeCounted('active-foreground')).toBe(true);
    expect(mayBeCounted('active-screen-free')).toBe(true);
    expect(transition('idle', { type: 'join' })).toBe('joining');
    expect(transition('joining', { type: 'confirmed', foreground: false })).toBe('active-screen-free');
    expect(transition('joining', { type: 'failed' })).toBe('failed');
  });

  it('moves between screen and screen free, and recovers a lost connection', () => {
    expect(transition('active-foreground', { type: 'background' })).toBe('active-screen-free');
    expect(transition('active-screen-free', { type: 'foreground' })).toBe('active-foreground');
    expect(transition('active-foreground', { type: 'connection-lost' })).toBe('reconnecting');
    // A screen-free session needs no connection, so losing it changes nothing.
    expect(transition('active-screen-free', { type: 'connection-lost' })).toBeNull();
    expect(transition('reconnecting', { type: 'restored', foreground: true })).toBe('active-foreground');
  });

  it('ends idempotently and never joins twice at once', () => {
    expect(transition('active-foreground', { type: 'end' })).toBe('ending');
    expect(transition('ending', { type: 'ended' })).toBe('ended');
    expect(transition('ended', { type: 'end' })).toBeNull();
    expect(transition('ended', { type: 'ended' })).toBeNull();
    expect(transition('joining', { type: 'join' })).toBeNull();
    expect(transition('active-foreground', { type: 'join' })).toBeNull();
  });

  it('has a settled state reachable from every state, and every settled state can reset', () => {
    for (const s of ALL) {
      const out = ['end', 'expired', 'failed', 'ended'].map((type) => transition(s, { type } as never)).filter(Boolean) as ParticipationState[];
      const settles = isSettled(s) || out.some((n) => isSettled(n) || transition(n, { type: 'ended' }) !== null);
      expect(settles, s).toBe(true);
      if (isSettled(s)) expect(transition(s, { type: 'reset' })).toBe('idle');
      else expect(transition(s, { type: 'reset' })).toBeNull();
    }
    expect(ALL.filter(isActive)).toEqual(['active-foreground', 'active-screen-free', 'reconnecting']);
  });
});

// ------------------------------------------------------------------ view

describe('what the screens may show', () => {
  const max = 10 * 60_000;

  it('ages snapshots by the server clock, and drops stale ones', () => {
    expect(freshness({ asOf: T0 }, T0 + 10_000, 0, max)).toBe('live');
    expect(freshness({ asOf: T0 }, T0 + LIVE_MS + 1, 0, max)).toBe('delayed');
    expect(freshness({ asOf: T0 }, T0 + max + 1, 0, max)).toBe('stale');
    // A device clock five minutes slow does not make a delayed picture look live.
    expect(freshness({ asOf: T0 }, T0 - 5 * 60_000 + 2 * 60_000, 5 * 60_000, max)).toBe('delayed');
  });

  it('never shows a number the server did not send', () => {
    const live = 'live' as const;
    expect(counterState({ connection: 'live', snapshot: snapshot(), freshness: live })).toEqual({ kind: 'available', participants: 1200, delayed: false });
    const few = snapshot({ global: { anyone: true, participants: null, sessions: null, foreground: null, screenFree: null } });
    expect(counterState({ connection: 'live', snapshot: few, freshness: live })).toEqual({ kind: 'few', delayed: false });
    const none = snapshot({ global: { anyone: false, participants: null, sessions: null, foreground: null, screenFree: null } });
    expect(counterState({ connection: 'live', snapshot: none, freshness: live })).toEqual({ kind: 'zero', delayed: false });
    expect(counterState({ connection: 'connecting', snapshot: null, freshness: null })).toEqual({ kind: 'loading' });
    expect(counterState({ connection: 'offline', snapshot: null, freshness: null })).toEqual({ kind: 'offline' });
    expect(counterState({ connection: 'offline', snapshot: snapshot(), freshness: 'stale' })).toEqual({ kind: 'offline' });
    expect(counterState({ connection: 'reconnecting', snapshot: snapshot(), freshness: 'delayed' })).toMatchObject({ kind: 'available', delayed: true });
    expect(counterState({ connection: 'live', snapshot: snapshot({ status: 'unavailable' }), freshness: live })).toEqual({ kind: 'unavailable' });
  });

  it('draws one beacon per approved region, filtered, and none from a stale picture', () => {
    const all = beaconsFrom(snapshot(), 'all', 'live');
    expect(all.map((b) => b.region)).toEqual(['south-asia', 'west-africa']);
    expect(all[0]).toMatchObject({ category: 'quran', approximate: 500, animated: true });
    const quran = beaconsFrom(snapshot(), 'quran', 'live');
    expect(quran).toHaveLength(1);
    expect(quran[0]).toMatchObject({ region: 'south-asia', approximate: 300 });
    expect(beaconsFrom(snapshot(), 'fajr', 'live')).toEqual([]);
    expect(beaconsFrom(snapshot(), 'all', 'stale')).toEqual([]);
    const delayed = beaconsFrom(snapshot(), 'all', 'delayed');
    expect(delayed.every((b) => !b.animated && b.opacity! < 0.9)).toBe(true);
  });

  it('keeps beacon sizes bounded', () => {
    expect(beaconSize(0)).toBe(7);
    expect(beaconSize(1)).toBe(20);
    expect(beaconSize(5)).toBe(20);
    expect(beaconSize(-1)).toBe(7);
  });

  it('finds a region only among approved ones', () => {
    expect(regionSummary(snapshot(), 'south-asia')?.participants).toBe(500);
    expect(regionSummary(snapshot(), 'europe')).toBeNull();
    expect(regionSummary(null, 'south-asia')).toBeNull();
  });
});

// ------------------------------------------------------------------ realtime

class FakeSocket implements SocketLike {
  static all: FakeSocket[] = [];
  readyState = 0;
  sent: string[] = [];
  closed = false;
  onopen: ((e: unknown) => void) | null = null;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onclose: ((e: { code?: number }) => void) | null = null;
  onerror: ((e: unknown) => void) | null = null;
  constructor(public url: string) {
    FakeSocket.all.push(this);
  }
  send(data: string) {
    this.sent.push(data);
  }
  close() {
    this.closed = true;
    this.readyState = 3;
  }
  open() {
    this.readyState = 1;
    this.onopen?.({});
  }
  receive(message: unknown) {
    this.onmessage?.({ data: typeof message === 'string' ? message : JSON.stringify(message) });
  }
  fail() {
    this.readyState = 3;
    this.onclose?.({ code: 1006 });
  }
}

describe('realtime connection', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(T0);
    FakeSocket.all = [];
  });
  afterEach(() => vi.useRealTimers());

  const make = (over: { url?: string | null; snapshot?: () => Promise<unknown> } = {}) => {
    const states: string[] = [];
    const poll = vi.fn(over.snapshot ?? (async () => ({ ok: true, data: { snapshot: snapshot({ version: 3 }) } })));
    const rt = createRealtime({
      url: over.url === undefined ? 'wss://api.example/api/v1/wave/realtime' : over.url,
      createSocket: (u) => new FakeSocket(u),
      api: { snapshot: poll as unknown as PresenceApi['snapshot'] },
      onChange: (s) => states.push(s.connection),
      random: () => 0.5,
    });
    return { rt, states, poll };
  };

  it('spreads reconnects with capped, jittered backoff', () => {
    expect(backoff(0, () => 0)).toBe(500);
    expect(backoff(0, () => 1)).toBe(1000);
    expect(backoff(3, () => 0.5)).toBe(6000);
    expect(backoff(20, () => 1)).toBe(60_000);
  });

  it('connects only while wanted, says hello and applies snapshot then deltas', () => {
    const { rt } = make();
    expect(FakeSocket.all).toHaveLength(0);
    rt.setWanted(true);
    const s = FakeSocket.all[0]!;
    s.open();
    expect(JSON.parse(s.sent[0]!)).toMatchObject({ t: 'hello', protocol: PRESENCE_PROTOCOL, version: null });
    const first = snapshot();
    s.receive({ t: 'snapshot', snapshot: first });
    expect(rt.state.connection).toBe('live');
    const next = snapshot({ version: 2, asOf: T0 + 10_000, global: { ...first.global, participants: 1300 } });
    s.receive({ t: 'delta', delta: diffPresence(first, next) });
    expect(rt.state.snapshot?.global.participants).toBe(1300);
    expect(rt.state.snapshot?.version).toBe(2);
  });

  it('drops duplicates and out-of-order deltas, and asks for a snapshot after a gap', () => {
    const { rt } = make();
    rt.setWanted(true);
    const s = FakeSocket.all[0]!;
    s.open();
    const v1 = snapshot();
    const v2 = snapshot({ version: 2, global: { ...v1.global, participants: 1300 } });
    const v3 = snapshot({ version: 3, global: { ...v1.global, participants: 1400 } });
    s.receive({ t: 'snapshot', snapshot: v1 });
    s.receive({ t: 'delta', delta: diffPresence(v1, v2) });
    s.receive({ t: 'delta', delta: diffPresence(v1, v2) });
    expect(rt.state.stats.dropped).toBe(1);
    // v3 → v4 arrives while we hold v2: a gap.
    const v4 = snapshot({ version: 4, global: { ...v1.global, participants: 1500 } });
    s.receive({ t: 'delta', delta: diffPresence(v3, v4) });
    expect(rt.state.stats.gaps).toBe(1);
    expect(rt.state.snapshot?.version).toBe(2);
    expect(s.sent.map((m) => JSON.parse(m === 'ping' ? '"ping"' : m))).toContainEqual({ t: 'sync' });
    // Garbage is ignored, never trusted.
    s.receive('{"t":"snapshot","snapshot":{"version":"x"}}');
    s.receive('not json');
    expect(rt.state.snapshot?.version).toBe(2);
  });

  it('reconnects with backoff, honours a server bye, and falls back to polling', async () => {
    const { rt, poll } = make();
    rt.setWanted(true);
    for (let i = 0; i < 4; i++) {
      FakeSocket.all.at(-1)!.fail();
      expect(rt.state.connection).toBe('reconnecting');
      await vi.advanceTimersByTimeAsync(61_000);
    }
    expect(poll).toHaveBeenCalled();
    expect(rt.state.snapshot?.version).toBe(3);
    const s = FakeSocket.all.at(-1)!;
    s.open();
    s.receive({ t: 'bye', retryAfterMs: 20_000 });
    expect(s.closed).toBe(true);
    const before = FakeSocket.all.length;
    await vi.advanceTimersByTimeAsync(19_000);
    expect(FakeSocket.all.length).toBe(before);
    await vi.advanceTimersByTimeAsync(12_000);
    expect(FakeSocket.all.length).toBe(before + 1);
  });

  it('treats a missing pong as a dead socket', async () => {
    const { rt } = make();
    rt.setWanted(true);
    const s = FakeSocket.all[0]!;
    s.open();
    await vi.advanceTimersByTimeAsync(PING_MS);
    expect(s.sent).toContain('ping');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(s.closed).toBe(true);
  });

  it('lingers after nobody watches, and never runs offline or in the background', async () => {
    const { rt } = make();
    rt.setWanted(true);
    const s = FakeSocket.all[0]!;
    s.open();
    rt.setWanted(false);
    await vi.advanceTimersByTimeAsync(29_000);
    expect(s.closed).toBe(false);
    await vi.advanceTimersByTimeAsync(2_000);
    expect(s.closed).toBe(true);
    rt.setWanted(true);
    rt.setActive(false);
    expect(FakeSocket.all.at(-1)!.closed).toBe(true);
    const count = FakeSocket.all.length;
    rt.setOnline(false);
    rt.setActive(true);
    expect(rt.state.connection).toBe('offline');
    expect(FakeSocket.all.length).toBe(count);
  });

  it('says unavailable when the build has no server', () => {
    const { rt } = make({ url: null });
    rt.setWanted(true);
    expect(rt.state.connection).toBe('unavailable');
    expect(FakeSocket.all).toHaveLength(0);
  });

  it('relays a heartbeat over the socket, and answers null when it cannot', async () => {
    const { rt } = make();
    expect(await rt.heartbeat('ws1_0123456789abcdef', 'token', 'foreground')).toBeNull();
    rt.setWanted(true);
    const s = FakeSocket.all[0]!;
    s.open();
    const answer = rt.heartbeat('ws1_0123456789abcdef', 'token', 'foreground');
    expect(JSON.parse(s.sent.at(-1)!)).toMatchObject({ t: 'hb', session: 'ws1_0123456789abcdef' });
    s.receive({ t: 'session', session: session({ version: 2 }) });
    expect((await answer)?.version).toBe(2);
    const late = rt.heartbeat('ws1_0123456789abcdef', 'token', 'foreground');
    await vi.advanceTimersByTimeAsync(8_000);
    expect(await late).toBeNull();
  });

  it('recovers from injected faults in development', () => {
    const { rt } = make();
    rt.setWanted(true);
    const s = FakeSocket.all[0]!;
    s.open();
    const v1 = snapshot();
    s.receive({ t: 'snapshot', snapshot: v1 });
    rt.inject({ dropNext: 1 });
    const v2 = snapshot({ version: 2, global: { ...v1.global, participants: 1300 } });
    const v3 = snapshot({ version: 3, global: { ...v1.global, participants: 1400 } });
    s.receive({ t: 'delta', delta: diffPresence(v1, v2) });
    s.receive({ t: 'delta', delta: diffPresence(v2, v3) });
    expect(rt.state.stats.gaps).toBe(1);
    s.receive({ t: 'snapshot', snapshot: v3 });
    expect(rt.state.snapshot?.global.participants).toBe(1400);
  });
});

// ------------------------------------------------------------------ participation

type Answer<T> = { ok: true; data: T; status?: number } | (ReturnType<typeof failure> & { status?: number; code?: string });

function fakeApi(over: Partial<Record<keyof PresenceApi, (...args: never[]) => Promise<unknown>>> = {}) {
  const calls: { name: string; args: unknown[] }[] = [];
  const record =
    <T>(name: string, fn: (...args: never[]) => Promise<T>) =>
    (...args: never[]) => {
      calls.push({ name, args });
      return fn(...args);
    };
  const base = {
    createIdentity: async () => ({ ok: true, data: { credential: 'wpc1.x', token: 'tok-new', tokenExpiresAt: Date.now() + 15 * 60_000 } }),
    token: async () => ({ ok: true, data: { token: 'tok', tokenExpiresAt: Date.now() + 15 * 60_000 } }),
    forget: async () => ({ ok: true, data: null }),
    join: async () => ({ ok: true, data: { session: session() } }),
    current: async () => ({ ok: true, data: { session: session() } }),
    renew: async (_t: string, _id: string, phase: string) =>
      ({ ok: true, data: { session: session({ phase: phase as PresenceSession['phase'], version: 2, heartbeatMs: phase === 'foreground' ? 45_000 : 0 }) } }) as Answer<{ session: PresenceSession }>,
    end: async () => ({ ok: true, data: { session: session({ state: 'ended', endedAt: Date.now() }) } }),
    snapshot: async () => failure('unavailable'),
    config: async () => failure('unavailable'),
    ...over,
  };
  const api = Object.fromEntries(Object.entries(base).map(([k, fn]) => [k, record(k, fn as never)])) as unknown as PresenceApi;
  return { api, calls };
}

function harness(api: PresenceApi, options: { active?: boolean } = {}) {
  let data: ParticipationData = { ...EMPTY_PARTICIPATION };
  let active = options.active ?? true;
  let n = 0;
  const identity = { token: async () => ({ ok: true as const, data: 'tok' }), invalidate: vi.fn(), forget: vi.fn(), exists: vi.fn() };
  const p = createParticipation({
    api,
    identity: identity as never,
    realtime: null,
    get: () => data,
    set: (patch) => {
      data = { ...data, ...patch };
    },
    uuid: () => `00000000-0000-4000-8000-00000000000${n++}`,
    appActive: () => active,
    random: () => 0.5,
    sleep: async (ms) => {
      await vi.advanceTimersByTimeAsync(ms);
    },
  });
  return {
    p,
    get data() {
      return data;
    },
    setActive(next: boolean) {
      active = next;
    },
  };
}

const JOIN = { wave: 'global-quran' as const, mode: 'global' as const, region: null, durationMinutes: null, localSessionId: 'local-1' };

describe('participation controller', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(T0);
  });
  afterEach(() => vi.useRealTimers());

  it('is counted only once the server confirms, and heartbeats only on screen', async () => {
    const { api, calls } = fakeApi();
    const h = harness(api);
    const joined = h.p.join(JOIN);
    expect(h.data.state).toBe('joining');
    await joined;
    expect(h.data.state).toBe('active-foreground');
    expect(calls.filter((c) => c.name === 'join')).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(50_000);
    expect(calls.filter((c) => c.name === 'renew').length).toBe(1);
    expect(h.data.heartbeats).toBe(1);
    // Put away: one screen-free renewal, then no traffic at all.
    h.setActive(false);
    await h.p.setPhase('screen-free');
    expect(h.data.state).toBe('active-screen-free');
    const renews = calls.filter((c) => c.name === 'renew').length;
    await vi.advanceTimersByTimeAsync(30 * 60_000);
    expect(calls.filter((c) => c.name === 'renew').length).toBe(renews);
    h.p.stop();
  });

  it('retries a join with the same request id, and gives up after the join window', async () => {
    let tries = 0;
    const { api, calls } = fakeApi({ join: async () => (++tries < 3 ? failure('offline') : { ok: true, data: { session: session() } }) });
    const h = harness(api);
    await h.p.join(JOIN);
    expect(h.data.state).toBe('active-foreground');
    const ids = new Set(calls.filter((c) => c.name === 'join').map((c) => (c.args[1] as { requestId: string }).requestId));
    expect(ids.size).toBe(1);
    h.p.stop();

    const never = fakeApi({ join: async () => failure('offline') });
    const h2 = harness(never.api);
    await h2.p.join(JOIN);
    expect(h2.data.state).toBe('failed');
    expect(h2.data.session).toBeNull();
    expect(Date.now() - T0).toBeLessThanOrEqual(JOIN_WINDOW_MS + 60_000);
  });

  it('does not retry a refused join', async () => {
    const { api, calls } = fakeApi({ join: async () => failure('rate-limited') });
    const h = harness(api);
    await h.p.join(JOIN);
    expect(h.data.state).toBe('failed');
    expect(calls.filter((c) => c.name === 'join')).toHaveLength(1);
  });

  it('ends idempotently, and remembers an end the server missed', async () => {
    let offline = true;
    const { api, calls } = fakeApi({ end: async () => (offline ? failure('offline') : { ok: true, data: { session: session({ state: 'ended' }) } }) });
    const h = harness(api);
    await h.p.join(JOIN);
    await h.p.end();
    expect(h.data.state).toBe('ended');
    expect(h.data.endPending).toBe(session().id);
    await h.p.end();
    expect(calls.filter((c) => c.name === 'end')).toHaveLength(1);
    offline = false;
    await h.p.reconcile();
    expect(h.data.endPending).toBeNull();
  });

  it('ends a join that lands after the person already ended', async () => {
    let release: (v: unknown) => void = () => undefined;
    const { api, calls } = fakeApi({ join: () => new Promise((r) => (release = r)) });
    const h = harness(api);
    const joined = h.p.join(JOIN);
    await vi.advanceTimersByTimeAsync(0);
    await h.p.end();
    expect(h.data.state).toBe('ended');
    release({ ok: true, data: { session: session() } });
    await joined;
    expect(calls.filter((c) => c.name === 'end')).toHaveLength(1);
    expect(h.data.state).toBe('ended');
  });

  it('restores from the server after a restart, and expires what the server forgot', async () => {
    const { api } = fakeApi({ current: async () => ({ ok: true, data: { session: null } }) });
    const h = harness(api);
    await h.p.join(JOIN);
    h.p.stop();
    await h.p.restore();
    expect(h.data.state).toBe('expired');
  });

  it('never publishes a join asked for long ago', async () => {
    const { api, calls } = fakeApi();
    // The app was closed mid-join three minutes ago.
    let state: ParticipationData = EMPTY_PARTICIPATION;
    const pending = { requestId: '00000000-0000-4000-8000-000000000009', ...JOIN, at: T0 - 3 * 60_000 };
    const restored = createParticipation({
      api,
      identity: { token: async () => ({ ok: true as const, data: 'tok' }), invalidate: vi.fn() } as never,
      realtime: null,
      get: () => state,
      set: (patch) => {
        state = { ...state, ...patch };
      },
      uuid: () => 'x',
      appActive: () => true,
    });
    state = { ...EMPTY_PARTICIPATION, state: 'joining', pending };
    await restored.restore();
    expect(state.state).toBe('failed');
    expect(calls.filter((c) => c.name === 'join')).toHaveLength(0);
  });

  it('settles when the server says the session already ended', async () => {
    const { api } = fakeApi({ renew: async () => ({ ok: true, data: { session: session({ state: 'expired' }) } }) });
    const h = harness(api);
    await h.p.join(JOIN);
    await h.p.setPhase('screen-free');
    expect(h.data.state).toBe('expired');
  });

  it('renews the token once when the server refuses it', async () => {
    let first = true;
    const { api, calls } = fakeApi({
      join: async () => {
        if (first) {
          first = false;
          return { ...failure('signed-out'), status: 401 };
        }
        return { ok: true, data: { session: session() } };
      },
    });
    const h = harness(api);
    await h.p.join(JOIN);
    expect(h.data.state).toBe('active-foreground');
    expect(calls.filter((c) => c.name === 'join')).toHaveLength(2);
    h.p.stop();
  });
});

// ------------------------------------------------------------------ identity

describe('anonymous identity', () => {
  const memory = (): SecretStore & { data: Map<string, string> } => {
    const data = new Map<string, string>();
    return {
      data,
      get: async (k) => data.get(k) ?? null,
      set: async (k, v) => void data.set(k, v),
      remove: async (k) => void data.delete(k),
    };
  };

  it('is made only on first use, stored securely, and shared by concurrent callers', async () => {
    const store = memory();
    const { api, calls } = fakeApi();
    const id = createIdentity({ api, store, account: async () => undefined });
    expect(await id.exists()).toBe(false);
    const [a, b] = await Promise.all([id.token(), id.token()]);
    expect(a).toEqual(b);
    expect(calls.filter((c) => c.name === 'createIdentity')).toHaveLength(1);
    expect([...store.data.values()]).toEqual(['wpc1.x']);
    await id.token();
    expect(calls.filter((c) => c.name === 'token' || c.name === 'createIdentity')).toHaveLength(1);
  });

  it('replaces a revoked credential, but keeps it through passing trouble', async () => {
    const store = memory();
    await store.set('noor.wave.participation', 'wpc1.old');
    const revoked = fakeApi({ token: async () => ({ ...failure('signed-out'), status: 401, code: 'invalid_credential' }) });
    await createIdentity({ api: revoked.api, store, account: async () => undefined }).token();
    expect(store.data.get('noor.wave.participation')).toBe('wpc1.x');

    await store.set('noor.wave.participation', 'wpc1.old');
    const offline = fakeApi({ token: async () => failure('offline') });
    const r = await createIdentity({ api: offline.api, store, account: async () => undefined }).token();
    expect(r.ok).toBe(false);
    expect(store.data.get('noor.wave.participation')).toBe('wpc1.old');
  });

  it('forgets locally even when the server cannot be told', async () => {
    const store = memory();
    const { api } = fakeApi({ forget: async () => failure('offline') });
    const id = createIdentity({ api, store, account: async () => undefined });
    await id.token();
    await id.forget();
    expect(store.data.size).toBe(0);
  });
});
