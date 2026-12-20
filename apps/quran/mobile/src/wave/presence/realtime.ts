/**
 * The realtime connection: one WebSocket while somebody is looking at live presence, none otherwise.
 *
 * - Connects only while wanted (the globe or a counter is on screen, the app is active and online) and lingers 30
 *   seconds after, so switching tabs does not reconnect. Never in the background.
 * - Exponential backoff with jitter, capped, and a server "bye" pause honoured, so a restart or reconnect storm does
 *   not turn into a thundering herd.
 * - Applies deltas only on top of the version they were made from. A gap, a duplicate or an out-of-order message is
 *   detected; a gap asks for a full snapshot, the others are dropped.
 * - A ping every 25 seconds, answered by the server without waking it; no pong in 10 seconds means a dead socket.
 * - After repeated WebSocket failures it falls back to reading the cached REST snapshot every 30 seconds.
 *
 * It knows nothing about the person's own session beyond relaying a heartbeat they asked for.
 */
import {
  applyPresenceDelta,
  PRESENCE_PROTOCOL,
  serverMessageSchema,
  type PresenceChannel,
  type PresencePhase,
  type PresenceSession,
  type PresenceSnapshot,
} from '@noor/validation';
import type { PresenceApi } from './api';
import type { Connection } from './view';

export interface SocketLike {
  readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
  onopen: ((e: unknown) => void) | null;
  onmessage: ((e: { data: unknown }) => void) | null;
  onclose: ((e: { code?: number }) => void) | null;
  onerror: ((e: unknown) => void) | null;
}

export interface RealtimeStats {
  connects: number;
  reconnects: number;
  messagesIn: number;
  bytesIn: number;
  bytesOut: number;
  gaps: number;
  dropped: number;
  lastMessageAt: number | null;
  lastSnapshotLatencyMs: number | null;
  attempts: number;
  transport: 'websocket' | 'polling' | 'none';
}

export interface RealtimeState {
  connection: Connection;
  snapshot: PresenceSnapshot | null;
  /** Device time the snapshot arrived. */
  receivedAt: number | null;
  stats: RealtimeStats;
}

/** Development fault injection, from the diagnostics panel. */
export interface Faults {
  dropNext?: number;
  duplicateNext?: number;
  delayMs?: number;
  reorderNext?: boolean;
}

export interface RealtimeDeps {
  /** wss:// URL of /api/v1/wave/realtime, or null when this build has no server. */
  url: string | null;
  createSocket: (url: string) => SocketLike;
  api: Pick<PresenceApi, 'snapshot'>;
  onChange: (state: RealtimeState) => void;
  channels?: readonly PresenceChannel[];
  random?: () => number;
  now?: () => number;
}

export const PING_MS = 25_000;
const PONG_MS = 10_000;
const LINGER_MS = 30_000;
const POLL_MS = 30_000;
const MAX_BACKOFF_MS = 60_000;
/** WebSocket failures in a row before reading REST snapshots instead (while still retrying the socket). */
const POLL_AFTER = 4;

/** Full jitter on an exponential base: spreads a crowd of reconnecting phones evenly. */
export function backoff(attempt: number, random: () => number): number {
  const base = Math.min(MAX_BACKOFF_MS, 1000 * 2 ** Math.max(0, attempt));
  return Math.round(base / 2 + (random() * base) / 2);
}

export function createRealtime(deps: RealtimeDeps) {
  const random = deps.random ?? Math.random;
  const now = deps.now ?? Date.now;
  const channels = deps.channels ?? ['global', 'regions', 'waves', 'status'];
  const state: RealtimeState = {
    connection: 'idle',
    snapshot: null,
    receivedAt: null,
    stats: { connects: 0, reconnects: 0, messagesIn: 0, bytesIn: 0, bytesOut: 0, gaps: 0, dropped: 0, lastMessageAt: null, lastSnapshotLatencyMs: null, attempts: 0, transport: 'none' },
  };
  let socket: SocketLike | null = null;
  let wanted = false;
  let online = true;
  let active = true;
  let failures = 0;
  let timers: { retry?: ReturnType<typeof setTimeout>; ping?: ReturnType<typeof setInterval>; pong?: ReturnType<typeof setTimeout>; linger?: ReturnType<typeof setTimeout>; poll?: ReturnType<typeof setInterval> } = {};
  let pendingHeartbeat: { resolve: (s: PresenceSession | null) => void; timer: ReturnType<typeof setTimeout> } | null = null;
  let syncRequestedAt = 0;
  const faults: Faults = {};
  let held: unknown = null;

  const emit = () => deps.onChange({ ...state, stats: { ...state.stats } });
  const set = (connection: Connection) => {
    if (state.connection === connection) return;
    state.connection = connection;
    emit();
  };
  const clear = (key: keyof typeof timers) => {
    const t = timers[key];
    if (t !== undefined) {
      clearTimeout(t as ReturnType<typeof setTimeout>);
      clearInterval(t as ReturnType<typeof setInterval>);
    }
    timers = { ...timers, [key]: undefined };
  };

  const shouldRun = () => wanted && online && active && deps.url !== null;

  function send(message: unknown) {
    if (!socket || socket.readyState !== 1) return false;
    const text = typeof message === 'string' ? message : JSON.stringify(message);
    try {
      socket.send(text);
      state.stats.bytesOut += text.length;
      return true;
    } catch {
      return false;
    }
  }

  function accept(snapshot: PresenceSnapshot) {
    // Never step back to an older picture.
    if (state.snapshot && snapshot.version < state.snapshot.version && snapshot.asOf <= state.snapshot.asOf) {
      state.stats.dropped++;
      return;
    }
    state.snapshot = snapshot;
    state.receivedAt = now();
    state.stats.lastSnapshotLatencyMs = Math.max(0, now() - snapshot.asOf);
    emit();
  }

  function requestSync() {
    // At most one full snapshot request every five seconds.
    if (now() - syncRequestedAt < 5_000) return;
    syncRequestedAt = now();
    send({ t: 'sync' });
  }

  function handle(raw: unknown) {
    if (raw === 'pong') {
      clear('pong');
      return;
    }
    if (typeof raw !== 'string') return;
    state.stats.messagesIn++;
    state.stats.bytesIn += raw.length;
    state.stats.lastMessageAt = now();
    let parsed;
    try {
      parsed = serverMessageSchema.safeParse(JSON.parse(raw));
    } catch {
      parsed = null;
    }
    if (!parsed?.success) {
      state.stats.dropped++;
      return;
    }
    const m = parsed.data;
    switch (m.t) {
      case 'snapshot':
        failures = 0;
        set('live');
        accept(m.snapshot);
        return;
      case 'delta': {
        if (!state.snapshot) return requestSync();
        if (m.delta.version <= state.snapshot.version) {
          // A duplicate or a message overtaken by a newer one.
          state.stats.dropped++;
          return;
        }
        const next = applyPresenceDelta(state.snapshot, m.delta);
        if (!next) {
          state.stats.gaps++;
          return requestSync();
        }
        set('live');
        accept(next);
        return;
      }
      case 'session':
        if (pendingHeartbeat) {
          clearTimeout(pendingHeartbeat.timer);
          pendingHeartbeat.resolve(m.session);
          pendingHeartbeat = null;
        }
        return;
      case 'error':
        if (m.code === 'presence_unavailable') set('unavailable');
        if (pendingHeartbeat && (m.code === 'unauthorized' || m.code === 'session_not_found')) {
          clearTimeout(pendingHeartbeat.timer);
          pendingHeartbeat.resolve(null);
          pendingHeartbeat = null;
        }
        return;
      case 'bye':
        drop(m.retryAfterMs);
        return;
    }
  }

  function deliver(raw: unknown) {
    if (__DEV__ && faults.dropNext) {
      faults.dropNext--;
      return;
    }
    if (__DEV__ && faults.duplicateNext) {
      faults.duplicateNext--;
      handle(raw);
    }
    if (__DEV__ && faults.reorderNext && typeof raw === 'string') {
      faults.reorderNext = false;
      const previous = held;
      held = raw;
      if (previous !== null) handle(previous);
      return;
    }
    if (__DEV__ && faults.delayMs) {
      setTimeout(() => handle(raw), faults.delayMs);
      return;
    }
    handle(raw);
  }

  async function poll() {
    const answer = await deps.api.snapshot();
    if (!shouldRun()) return;
    if (answer.ok) {
      state.stats.transport = socket?.readyState === 1 ? 'websocket' : 'polling';
      accept(answer.data.snapshot);
      if (state.connection !== 'live') set(answer.data.snapshot.status === 'unavailable' ? 'unavailable' : 'reconnecting');
    } else if (answer.reason === 'unavailable') set('unavailable');
  }

  function startPolling() {
    if (timers.poll !== undefined) return;
    state.stats.transport = 'polling';
    void poll();
    timers = { ...timers, poll: setInterval(() => void poll(), POLL_MS) };
  }

  function connect() {
    clear('retry');
    if (!shouldRun() || socket) return;
    state.stats.attempts++;
    set(state.stats.connects ? 'reconnecting' : 'connecting');
    let s: SocketLike;
    try {
      s = deps.createSocket(deps.url!);
    } catch {
      return scheduleRetry();
    }
    socket = s;
    s.onopen = () => {
      state.stats.connects++;
      state.stats.transport = 'websocket';
      clear('poll');
      send({ t: 'hello', protocol: PRESENCE_PROTOCOL, channels, version: state.snapshot?.version ?? null });
      if (state.snapshot) set('live');
      clear('ping');
      timers = {
        ...timers,
        ping: setInterval(() => {
          if (send('ping') && timers.pong === undefined) timers = { ...timers, pong: setTimeout(() => drop(), PONG_MS) };
        }, PING_MS),
      };
    };
    s.onmessage = (e) => deliver(e.data);
    s.onerror = () => undefined;
    s.onclose = () => {
      if (socket !== s) return;
      socket = null;
      clear('ping');
      clear('pong');
      if (pendingHeartbeat) {
        clearTimeout(pendingHeartbeat.timer);
        pendingHeartbeat.resolve(null);
        pendingHeartbeat = null;
      }
      if (shouldRun()) scheduleRetry();
    };
  }

  function scheduleRetry(pause?: number) {
    socket = null;
    failures++;
    state.stats.reconnects++;
    if (failures >= POLL_AFTER) startPolling();
    if (!shouldRun()) return;
    if (state.connection !== 'unavailable') set('reconnecting');
    clear('retry');
    const wait = pause !== undefined ? Math.round(pause * (1 + random() * 0.5)) : backoff(failures - 1, random);
    timers = { ...timers, retry: setTimeout(connect, wait) };
  }

  /** Closes the socket, then reconnects after the pause (a "bye") or backoff (a dead socket). */
  function drop(pause?: number) {
    const s = socket;
    socket = null;
    clear('ping');
    clear('pong');
    try {
      s?.close(1000, 'reconnect');
    } catch {
      // Already closed.
    }
    if (shouldRun()) scheduleRetry(pause);
  }

  function shutdown(connection: Connection) {
    clear('retry');
    clear('ping');
    clear('pong');
    clear('poll');
    clear('linger');
    const s = socket;
    socket = null;
    try {
      s?.close(1000, 'idle');
    } catch {
      // Already closed.
    }
    state.stats.transport = 'none';
    set(connection);
  }

  function update() {
    if (deps.url === null) return set('unavailable');
    if (!online) return shutdown('offline');
    if (!active) return shutdown('idle');
    if (wanted) {
      clear('linger');
      if (!socket && timers.retry === undefined) connect();
      return;
    }
    if (timers.linger === undefined && (socket || timers.retry !== undefined || timers.poll !== undefined)) {
      timers = { ...timers, linger: setTimeout(() => shutdown('idle'), LINGER_MS) };
    }
  }

  return {
    get state(): RealtimeState {
      return state;
    },
    setWanted(next: boolean) {
      wanted = next;
      update();
    },
    setOnline(next: boolean) {
      if (online === next) return;
      online = next;
      // Coming back online is a fresh start, not the next step of an old backoff.
      if (next) failures = 0;
      update();
    },
    setActive(next: boolean) {
      if (active === next) return;
      active = next;
      if (next) failures = 0;
      update();
    },
    /** Relays a foreground heartbeat over the open socket. Null when there is none, or no answer in 8 seconds. */
    heartbeat(session: string, token: string, phase: PresencePhase): Promise<PresenceSession | null> {
      if (!socket || socket.readyState !== 1 || pendingHeartbeat) return Promise.resolve(null);
      return new Promise((resolve) => {
        const timer = setTimeout(() => {
          pendingHeartbeat = null;
          resolve(null);
        }, 8_000);
        pendingHeartbeat = { resolve, timer };
        if (!send({ t: 'hb', session, token, phase })) {
          clearTimeout(timer);
          pendingHeartbeat = null;
          resolve(null);
        }
      });
    },
    sync: requestSync,
    /** Development only: disturb the next messages, to watch recovery. */
    inject(next: Faults) {
      if (__DEV__) Object.assign(faults, next);
    },
    /** Development only: drop the socket as a network change would. */
    interrupt() {
      if (__DEV__) drop();
    },
    stop: () => shutdown('idle'),
  };
}

export type Realtime = ReturnType<typeof createRealtime>;
