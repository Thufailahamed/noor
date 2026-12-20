/**
 * This device's public participation: join, renew, end, restore and reconcile, around the state machine.
 *
 * The local session (../store.ts) is the person's own timer and keeps going whatever happens here. Public
 * participation is an optional layer on top that the person chose for this one session:
 * - Joining is confirmed by the server before anything says "counted". Retries reuse one request id.
 * - A join that cannot reach the server within two minutes is given up, and the session simply stays private. It is
 *   never published later behind the person's back.
 * - Ending is recorded at once on the device; if the server cannot be told, it is told when the app is next online.
 *   Until then the server's own expiry (the planned end, or a short lease) stops the count.
 * - On screen, open-ended sessions renew every `heartbeatMs`. Put away, they get one bounded screen-free lease and
 *   no background traffic at all. Timed sessions need no renewal to stay counted until their planned end.
 */
import { MAX_SESSION_MINUTES, type ParticipationMode, type PresencePhase, type PresenceRegion, type PresenceSession, type PresenceWaveId } from '@noor/validation';
import type { FailureReason, Result } from '../services/contracts';
import { failure } from '../services/remote';
import type { PresenceApi } from './api';
import type { ParticipationIdentity } from './identity';
import { isActive, isSettled, mayBeCounted, transition, type ParticipationEvent, type ParticipationState } from './machine';
import { backoff, type Realtime } from './realtime';

/** A join is attempted for at most this long after the person asked. */
export const JOIN_WINDOW_MS = 2 * 60_000;
export const DEFAULT_HEARTBEAT_MS = 45_000;

export interface PendingJoin {
  requestId: string;
  wave: PresenceWaveId;
  mode: ParticipationMode;
  region: PresenceRegion | null;
  durationMinutes: number | null;
  localSessionId: string;
  at: number;
}

export interface ParticipationData {
  state: ParticipationState;
  pending: PendingJoin | null;
  session: PresenceSession | null;
  localSessionId: string | null;
  /** A session whose end has not reached the server yet. */
  endPending: string | null;
  /** Server clock minus device clock, from the last server answer. */
  skew: number;
  failure: FailureReason | null;
  lastHeartbeatAt: number | null;
  heartbeats: number;
  missedHeartbeats: number;
}

export const EMPTY_PARTICIPATION: ParticipationData = {
  state: 'idle',
  pending: null,
  session: null,
  localSessionId: null,
  endPending: null,
  skew: 0,
  failure: null,
  lastHeartbeatAt: null,
  heartbeats: 0,
  missedHeartbeats: 0,
};

export interface ParticipationDeps {
  api: PresenceApi;
  identity: ParticipationIdentity;
  realtime: Pick<Realtime, 'heartbeat'> | null;
  get(): ParticipationData;
  set(patch: Partial<ParticipationData>): void;
  uuid(): string;
  appActive(): boolean;
  now?: () => number;
  random?: () => number;
  sleep?: (ms: number) => Promise<void>;
}

const PASSING: readonly FailureReason[] = ['offline', 'timeout', 'failed'];

export function createParticipation(deps: ParticipationDeps) {
  const now = deps.now ?? Date.now;
  const random = deps.random ?? Math.random;
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  let heartbeat: ReturnType<typeof setTimeout> | null = null;

  const go = (event: ParticipationEvent): boolean => {
    const next = transition(deps.get().state, event);
    if (next === null) return false;
    deps.set({ state: next });
    return true;
  };

  const serverNow = () => now() + deps.get().skew;

  /** Runs a call with a valid token, renewing the token once if the server refused it. */
  async function withToken<T>(call: (token: string) => Promise<Result<T> & { status?: number }>): Promise<Result<T> & { status?: number }> {
    for (let attempt = 0; attempt < 2; attempt++) {
      const token = await deps.identity.token();
      if (!token.ok) return token;
      const answer = await call(token.data);
      if (answer.ok || answer.status !== 401) return answer;
      deps.identity.invalidate();
    }
    return failure('signed-out');
  }

  function adopt(session: PresenceSession) {
    deps.set({ session, skew: session.serverTime - now(), failure: null });
  }

  /** Applies the server's view of a session that is no longer active. */
  function settleFromServer(session: PresenceSession) {
    adopt(session);
    stopHeartbeat();
    if (session.state === 'expired') go({ type: 'expired' });
    else go({ type: 'ended' });
  }

  function stopHeartbeat() {
    if (heartbeat) clearTimeout(heartbeat);
    heartbeat = null;
  }

  function planHeartbeat() {
    stopHeartbeat();
    const { state, session } = deps.get();
    if (!session || !deps.appActive() || (state !== 'active-foreground' && state !== 'reconnecting')) return;
    // A screen-free session's own interval is zero; once back on screen it beats at the usual pace.
    const every = session.heartbeatMs || DEFAULT_HEARTBEAT_MS;
    // A little jitter, so many phones opened together do not beat together.
    heartbeat = setTimeout(() => void beat(), Math.round(every * (0.9 + random() * 0.2)));
  }

  /** One foreground heartbeat: over the open socket when there is one, otherwise HTTPS. */
  async function beat(): Promise<void> {
    heartbeat = null;
    const { session } = deps.get();
    if (!session || !deps.appActive()) return;
    if (serverNow() >= session.expiresAt && session.plannedEndAt !== null) {
      go({ type: 'expired' });
      return;
    }
    const token = await deps.identity.token();
    let next: PresenceSession | null = null;
    let reason: FailureReason | null = null;
    if (token.ok && deps.realtime) next = await deps.realtime.heartbeat(session.id, token.data, 'foreground');
    if (!next) {
      const answer = await withToken((t) => deps.api.renew(t, session.id, 'foreground'));
      if (answer.ok) next = answer.data.session;
      else reason = answer.reason;
    }
    const s = deps.get();
    if (s.session?.id !== session.id) return;
    if (next) {
      deps.set({ lastHeartbeatAt: now(), heartbeats: s.heartbeats + 1 });
      if (next.state !== 'active') return settleFromServer(next);
      adopt(next);
      go({ type: 'restored', foreground: true });
    } else {
      deps.set({ missedHeartbeats: s.missedHeartbeats + 1 });
      if (reason && PASSING.includes(reason)) go({ type: 'connection-lost' });
      if (reason === 'not-allowed') {
        // The server no longer knows this session (revoked, or long expired).
        stopHeartbeat();
        go({ type: 'expired' });
        return;
      }
    }
    planHeartbeat();
  }

  async function attemptJoin(p: PendingJoin): Promise<Result<PresenceSession>> {
    for (let attempt = 0; ; attempt++) {
      const answer = await withToken((t) =>
        deps.api.join(t, {
          requestId: p.requestId,
          wave: p.wave,
          mode: p.mode,
          region: p.mode === 'region' ? p.region : null,
          durationMinutes: p.durationMinutes,
          phase: deps.appActive() ? 'foreground' : 'screen-free',
        }),
      );
      // The person ended or replaced this join meanwhile.
      if (deps.get().pending?.requestId !== p.requestId) {
        if (answer.ok) await withToken((t) => deps.api.end(t, answer.data.session.id));
        return failure('cancelled');
      }
      if (answer.ok) return { ok: true, data: answer.data.session };
      const waited = now() - p.at;
      const left = JOIN_WINDOW_MS - waited;
      // Under a second left is not worth another try (and never a zero wait that spins).
      if (!PASSING.includes(answer.reason) || left < 1000) return answer;
      await sleep(Math.min(backoff(attempt, random), left));
    }
  }

  async function runJoin(p: PendingJoin): Promise<Result<PresenceSession>> {
    const result = await attemptJoin(p);
    if (deps.get().pending?.requestId !== p.requestId) return result;
    if (!result.ok) {
      deps.set({ pending: null, failure: result.reason });
      go({ type: 'failed' });
      return result;
    }
    deps.set({ pending: null, localSessionId: p.localSessionId });
    adopt(result.data);
    if (result.data.state !== 'active') {
      go({ type: 'failed' });
      return failure('failed');
    }
    go({ type: 'confirmed', foreground: result.data.phase === 'foreground' });
    planHeartbeat();
    return result;
  }

  const api = {
    /** Joins public participation for the local session that has just started. */
    async join(input: { wave: PresenceWaveId; mode: ParticipationMode; region: PresenceRegion | null; durationMinutes: number | null; localSessionId: string }): Promise<Result<PresenceSession>> {
      const s = deps.get();
      if (mayBeCounted(s.state) || s.state === 'joining') await api.end();
      if (!go({ type: 'join' })) {
        deps.set({ state: 'idle' });
        go({ type: 'join' });
      }
      const pending: PendingJoin = {
        requestId: deps.uuid(),
        ...input,
        region: input.mode === 'region' ? input.region : null,
        durationMinutes: input.durationMinutes === null ? null : Math.min(MAX_SESSION_MINUTES, Math.max(1, Math.round(input.durationMinutes))),
        at: now(),
      };
      deps.set({ pending, session: null, failure: null, endPending: s.endPending, heartbeats: 0, missedHeartbeats: 0, lastHeartbeatAt: null });
      return runJoin(pending);
    },

    /** Ends public participation. Safe to call twice, offline, or while a join is still on its way. */
    async end(): Promise<void> {
      stopHeartbeat();
      const s = deps.get();
      if (s.state === 'joining') {
        // The join, if it lands, is ended at once by attemptJoin.
        deps.set({ pending: null, state: 'ended', localSessionId: null });
        return;
      }
      if (!s.session || !mayBeCounted(s.state)) return;
      go({ type: 'end' });
      const id = s.session.id;
      const answer = await withToken((t) => deps.api.end(t, id));
      if (answer.ok) {
        adopt(answer.data.session);
        deps.set({ endPending: null });
      } else if (answer.reason !== 'not-allowed') {
        deps.set({ endPending: id });
      }
      if (deps.get().state === 'ending') go({ type: 'ended' });
      deps.set({ localSessionId: null });
    },

    /** Brings the device's view in line with the server's after a restart or a long absence. */
    async restore(): Promise<void> {
      await api.reconcile();
      const s = deps.get();
      if (s.state === 'joining' && s.pending) {
        // Asked for moments ago (the app was closed mid-join): finish it with the same request id. Any older and
        // the person is no longer here to have chosen it now, so it stays private.
        if (now() - s.pending.at < JOIN_WINDOW_MS) {
          await runJoin(s.pending);
          return;
        }
        deps.set({ pending: null, failure: 'timeout' });
        go({ type: 'failed' });
        return;
      }
      if (s.state === 'ending') {
        go({ type: 'ended' });
        return;
      }
      if (!s.session || !isActive(s.state)) return;
      if (serverNow() >= s.session.expiresAt) {
        stopHeartbeat();
        go({ type: 'expired' });
        return;
      }
      const answer = await withToken((t) => deps.api.current(t));
      if (!answer.ok) {
        if (PASSING.includes(answer.reason)) go({ type: 'connection-lost' });
        return;
      }
      const current = answer.data.session;
      if (!current || current.id !== s.session.id) {
        stopHeartbeat();
        go({ type: 'expired' });
        return;
      }
      if (current.state !== 'active') return settleFromServer(current);
      adopt(current);
      await api.setPhase(deps.appActive() ? 'foreground' : 'screen-free');
    },

    /** Tells the server about an end it missed while offline. */
    async reconcile(): Promise<void> {
      const id = deps.get().endPending;
      if (!id) return;
      const answer = await withToken((t) => deps.api.end(t, id));
      if (answer.ok || answer.reason === 'not-allowed') deps.set({ endPending: null });
    },

    /** The app came to the foreground or went away. Background: one screen-free renewal, then silence. */
    async setPhase(phase: PresencePhase): Promise<void> {
      const s = deps.get();
      if (!s.session || !isActive(s.state)) return;
      stopHeartbeat();
      if (serverNow() >= s.session.expiresAt) {
        go({ type: 'expired' });
        return;
      }
      go(phase === 'foreground' ? { type: 'foreground' } : { type: 'background' });
      const id = s.session.id;
      const answer = await withToken((t) => deps.api.renew(t, id, phase));
      if (deps.get().session?.id !== id) return;
      if (answer.ok) {
        if (answer.data.session.state !== 'active') return settleFromServer(answer.data.session);
        adopt(answer.data.session);
        go({ type: 'restored', foreground: phase === 'foreground' });
      } else if (phase === 'foreground') {
        // Keeps trying on the heartbeat until the server answers.
        go({ type: 'connection-lost' });
      }
      if (phase === 'foreground') planHeartbeat();
    },

    /** Clears a finished participation so the next session starts clean. */
    reset() {
      stopHeartbeat();
      const s = deps.get();
      if (isSettled(s.state)) deps.set({ ...EMPTY_PARTICIPATION, endPending: s.endPending, skew: s.skew });
    },

    stop: stopHeartbeat,
    /** For diagnostics and tests. */
    beat,
  };
  return api;
}

export type Participation = ReturnType<typeof createParticipation>;
