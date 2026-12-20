/** Couple channel. One Durable Object per couple id; D1 stays the source of truth. */
import { REALTIME_VERSION, type RealtimeEvent, type ServerEventType } from '@noor-together/types';
import { DurableObject } from 'cloudflare:workers';

const MAX_SOCKETS_PER_USER = 4;

export class CoupleChannel extends DurableObject {
  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env as never);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  /** Only the API Worker can reach this, after it has verified the ticket and membership. */
  override async fetch(request: Request): Promise<Response> {
    const userId = request.headers.get('x-user-id');
    if (request.headers.get('upgrade') !== 'websocket' || !userId) return new Response(null, { status: 426 });

    const existing = this.ctx.getWebSockets(userId);
    for (const old of existing.slice(0, Math.max(0, existing.length - MAX_SOCKETS_PER_USER + 1))) {
      old.close(4001, 'too_many_connections');
    }
    const pair = new WebSocketPair();
    this.ctx.acceptWebSocket(pair[1], [userId]);
    this.announce(userId, true);
    for (const socket of this.ctx.getWebSockets()) {
      const other = this.ctx.getTags(socket)[0];
      if (other && other !== userId) pair[1].send(this.encode('presence.changed', other, { online: true }));
    }
    return new Response(null, { status: 101, webSocket: pair[0] });
  }

  // Clients only send heartbeats. All writes go through the authorized REST API.
  override webSocketMessage(): void {}

  override webSocketClose(socket: WebSocket, code: number): void {
    const userId = this.ctx.getTags(socket)[0];
    try {
      socket.close(code === 1005 || code === 1006 ? 1000 : code);
    } catch {
      // already closed
    }
    if (userId && !this.ctx.getWebSockets(userId).some((s) => s !== socket && s.readyState === WebSocket.OPEN)) {
      this.announce(userId, false);
    }
  }

  async publish(type: ServerEventType, actorId: string | null, data: RealtimeEvent['data'] = {}): Promise<void> {
    this.send(this.encode(type, actorId, data));
  }

  async disconnectAll(): Promise<void> {
    this.send(this.encode('couple.dissolved', null, {}));
    for (const socket of this.ctx.getWebSockets()) socket.close(4003, 'unlinked');
  }

  private announce(userId: string, online: boolean): void {
    this.send(this.encode('presence.changed', userId, { online }), userId);
  }

  private encode(type: ServerEventType, actorId: string | null, data: RealtimeEvent['data']): string {
    const event: RealtimeEvent = { v: REALTIME_VERSION, id: crypto.randomUUID(), type, at: Date.now(), actorId, data };
    return JSON.stringify(event);
  }

  private send(message: string, exceptUser?: string): void {
    for (const socket of this.ctx.getWebSockets()) {
      if (exceptUser && this.ctx.getTags(socket)[0] === exceptUser) continue;
      try {
        socket.send(message);
      } catch {
        // closed between listing and sending
      }
    }
  }
}
