/**
 * Layer 5: realtime distribution. A hub holds hibernating WebSockets and forwards public snapshots to them.
 *
 * - Clients connect through GET /api/v1/wave/realtime, which picks a hub at random.
 * - On "hello" a client gets one full snapshot; afterwards only deltas, and only when the global aggregator has a
 *   new version (at most every few seconds, plus a 30 second keepalive). No per-person event ever passes here.
 * - Pings are answered by the runtime without waking the object (auto response), so idle sockets cost nothing.
 * - Each message is size-checked and schema-validated; a socket that floods is closed.
 * - When full, the hub says "bye" with a pause, and the client reconnects with jitter, usually to another hub.
 */
import {
  clientMessageSchema,
  diffPresence,
  MAX_MESSAGE_BYTES,
  PRESENCE_PROTOCOL,
  type PresenceChannel,
  type PresenceDelta,
  type PresenceServerMessage,
  type PresenceSnapshot,
} from '@noor/validation';
import { DurableObject } from 'cloudflare:workers';
import type { Env } from '../env';
import { loadConfig } from './config';
import { globalAggregator, readSnapshot, registerHub, shardFor } from './routing';
import { sessionMap } from './shard';
import { tokenSecret, verifyToken } from './tokens';

interface Attachment {
  channels: PresenceChannel[];
  /** Start of the current one-minute window and messages in it. */
  window: number;
  count: number;
}

const DEFAULT_CHANNELS: PresenceChannel[] = ['global', 'status'];

/** Keeps only what a socket asked for. Applied the same way to snapshots and deltas, so they stay consistent. */
export function forChannels(snapshot: PresenceSnapshot, channels: readonly PresenceChannel[]): PresenceSnapshot {
  return { ...snapshot, waves: channels.includes('waves') ? snapshot.waves : [], regions: channels.includes('regions') ? snapshot.regions : [] };
}
function deltaFor(delta: PresenceDelta, channels: readonly PresenceChannel[]): PresenceDelta {
  const out = { ...delta };
  if (!channels.includes('waves')) delete out.waves;
  if (!channels.includes('regions')) delete out.regions;
  return out;
}

export class PresenceHub extends DurableObject<Env> {
  private name: string | null = null;
  private last: PresenceSnapshot | null = null;
  private registered = false;
  private stats = { connections: 0, refused: 0, invalid: 0, delivered: 0, bytes: 0 };

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    void ctx.blockConcurrencyWhile(async () => {
      this.name = (await ctx.storage.get<string>('name')) ?? null;
      this.last = (await ctx.storage.get<PresenceSnapshot>('last')) ?? null;
      this.registered = this.ctx.getWebSockets().length > 0;
    });
  }

  private send(ws: WebSocket, message: PresenceServerMessage) {
    const text = JSON.stringify(message);
    try {
      ws.send(text);
      this.stats.delivered++;
      this.stats.bytes += text.length;
    } catch {
      // The socket closed under us; its close handler tidies up.
    }
  }

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    const config = await loadConfig(this.env.CACHE);
    const name = request.headers.get('x-wave-hub');
    if (name && name !== this.name) {
      this.name = name;
      await this.ctx.storage.put('name', name);
    }
    const pair = new WebSocketPair();
    const [client, server] = [pair[0], pair[1]];
    this.ctx.acceptWebSocket(server);
    const open = this.ctx.getWebSockets().length;
    if (open > config.limits.socketsPerHub) {
      this.stats.refused++;
      this.send(server, { t: 'bye', retryAfterMs: 5_000 + Math.floor(Math.random() * 10_000) });
      server.close(1013, 'busy');
      return new Response(null, { status: 101, webSocket: client });
    }
    server.serializeAttachment({ channels: DEFAULT_CHANNELS, window: Date.now(), count: 0 } satisfies Attachment);
    this.stats.connections++;
    if (!this.registered && this.name) {
      this.registered = true;
      try {
        const snapshot = await registerHub(this.env, this.name);
        if (snapshot && (!this.last || snapshot.version > this.last.version)) this.last = snapshot;
      } catch {
        this.registered = false;
      }
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, raw: string | ArrayBuffer) {
    const config = await loadConfig(this.env.CACHE);
    const size = typeof raw === 'string' ? raw.length : raw.byteLength;
    const a = (ws.deserializeAttachment() as Attachment | null) ?? { channels: DEFAULT_CHANNELS, window: Date.now(), count: 0 };
    const now = Date.now();
    if (now - a.window > 60_000) {
      a.window = now;
      a.count = 0;
    }
    a.count++;
    if (a.count > config.limits.messagesPerMinute) {
      this.send(ws, { t: 'error', code: 'rate_limited', retryAfterMs: 60_000 - (now - a.window) });
      ws.close(1008, 'rate limited');
      return;
    }
    if (size > MAX_MESSAGE_BYTES || typeof raw !== 'string') {
      this.stats.invalid++;
      ws.close(1009, 'too large');
      return;
    }
    let parsed;
    try {
      parsed = clientMessageSchema.safeParse(JSON.parse(raw));
    } catch {
      parsed = null;
    }
    if (!parsed?.success) {
      this.stats.invalid++;
      ws.serializeAttachment(a);
      this.send(ws, { t: 'error', code: 'invalid_message' });
      return;
    }
    const m = parsed.data;
    switch (m.t) {
      case 'hello':
        if (m.protocol !== PRESENCE_PROTOCOL) {
          this.send(ws, { t: 'error', code: 'protocol_unsupported' });
          ws.close(1002, 'protocol');
          return;
        }
        a.channels = m.channels.length ? m.channels : DEFAULT_CHANNELS;
        ws.serializeAttachment(a);
        await this.sendSnapshot(ws, a.channels, m.version);
        return;
      case 'sub':
        a.channels = m.channels.length ? m.channels : DEFAULT_CHANNELS;
        ws.serializeAttachment(a);
        await this.sendSnapshot(ws, a.channels, null);
        return;
      case 'sync':
        ws.serializeAttachment(a);
        await this.sendSnapshot(ws, a.channels, null);
        return;
      case 'hb': {
        ws.serializeAttachment(a);
        const secret = tokenSecret(this.env);
        const claims = secret ? await verifyToken(m.token, secret) : null;
        const map = sessionMap(m.session);
        const shard = claims && map !== null ? shardFor(this.env, claims.k, map) : null;
        if (!claims || !shard) {
          this.send(ws, { t: 'error', code: 'unauthorized' });
          return;
        }
        const result = await shard.stub.renew(claims.p, m.session, m.phase);
        this.send(ws, result.ok ? { t: 'session', session: result.data } : { t: 'error', code: result.code });
        return;
      }
    }
  }

  private async sendSnapshot(ws: WebSocket, channels: readonly PresenceChannel[], held: number | null) {
    let last = this.last;
    if (!last || Date.now() - last.asOf > 30_000) {
      try {
        last = this.last = await readSnapshot(this.env);
      } catch {
        this.send(ws, { t: 'error', code: 'presence_unavailable', retryAfterMs: 15_000 });
        return;
      }
    }
    if (held === last.version) return;
    this.send(ws, { t: 'snapshot', snapshot: forChannels(last, channels) });
  }

  /** Called by the global aggregator with each new version. Sends one delta to every socket. */
  async publish(next: PresenceSnapshot) {
    const previous = this.last;
    if (previous && next.version <= previous.version) return 0;
    this.last = next;
    await this.ctx.storage.put('last', next);
    const sockets = this.ctx.getWebSockets();
    if (sockets.length === 0) {
      this.registered = false;
      if (this.name) await globalAggregator(this.env).unregisterHub(this.name);
      return 0;
    }
    const delta = previous ? diffPresence(previous, next) : null;
    // One encoded message per distinct channel set, not per socket.
    const encoded = new Map<string, string>();
    for (const ws of sockets) {
      const a = ws.deserializeAttachment() as Attachment | null;
      const channels = a?.channels ?? DEFAULT_CHANNELS;
      const key = channels.join(',');
      let text = encoded.get(key);
      if (!text) {
        text = JSON.stringify(delta ? { t: 'delta', delta: deltaFor(delta, channels) } : { t: 'snapshot', snapshot: forChannels(next, channels) });
        encoded.set(key, text);
      }
      try {
        ws.send(text);
        this.stats.delivered++;
        this.stats.bytes += text.length;
      } catch {
        // Closed; tidied up by its close handler.
      }
    }
    return sockets.length;
  }

  async webSocketClose(ws: WebSocket, code: number) {
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code, 'closing');
    } catch {
      // Already closed.
    }
    await this.leaveIfEmpty(ws);
  }

  async webSocketError(ws: WebSocket) {
    await this.leaveIfEmpty(ws);
  }

  private async leaveIfEmpty(closing: WebSocket) {
    if (this.ctx.getWebSockets().some((ws) => ws !== closing && ws.readyState === WebSocket.OPEN)) return;
    if (this.registered && this.name) {
      this.registered = false;
      try {
        await globalAggregator(this.env).unregisterHub(this.name);
      } catch {
        // The aggregator also forgets hubs that report no sockets.
      }
    }
  }

  async inspect() {
    return { name: this.name, sockets: this.ctx.getWebSockets().length, version: this.last?.version ?? null, ...this.stats };
  }

  /** Development fault injection: closes every socket as a restart would. */
  async restart() {
    for (const ws of this.ctx.getWebSockets()) {
      this.send(ws, { t: 'bye', retryAfterMs: 1_000 + Math.floor(Math.random() * 4_000) });
      ws.close(1012, 'restart');
    }
    this.registered = false;
    return true;
  }
}
