/**
 * The Wave presence API over HTTPS. Every call has a timeout, never throws, and answers with the shared failure
 * reasons. Responses are validated against the shared schemas; anything unexpected is a failure, never trusted.
 *
 * What is sent is exactly what ../services/contracts.ts allows: a wave id, a participation mode and, only for region
 * participation, a coarse region bucket. Never coordinates, a city, an account id or what is being read.
 */
import {
  presenceSessionSchema,
  presencePublicConfigSchema,
  presenceSnapshotSchema,
  type PresenceJoinRequest,
  type PresencePhase,
  type PresencePublicConfig,
  type PresenceSession,
  type PresenceSnapshot,
} from '@noor/validation';
import { z } from 'zod';
import type { FailureReason, Result } from '../services/contracts';
import { failure } from '../services/remote';

export interface PresenceTransport {
  /** Base URL of the API, or null when this build has none. */
  base: string | null;
  fetch: (url: string, init?: RequestInit) => Promise<Response>;
}

const TIMEOUT_MS = 12_000;

function reasonFor(status: number, code: string | undefined): FailureReason {
  if (status === 401) return 'signed-out';
  if (status === 403) return 'not-allowed';
  if (status === 429) return 'rate-limited';
  if (status === 503 || code === 'presence_unavailable') return 'unavailable';
  if (status === 404) return 'not-allowed';
  return 'failed';
}

export async function request<T>(
  t: PresenceTransport,
  method: string,
  path: string,
  schema: z.ZodType<T>,
  options: { body?: unknown; token?: string; account?: string; signal?: AbortSignal } = {},
): Promise<Result<T> & { status?: number; code?: string }> {
  if (!t.base) return failure('unavailable');
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), TIMEOUT_MS);
  const stop = () => abort.abort();
  options.signal?.addEventListener('abort', stop);
  try {
    const response = await t.fetch(`${t.base}/api/v1/wave${path}`, {
      method,
      signal: abort.signal,
      headers: {
        ...(options.body === undefined ? null : { 'content-type': 'application/json' }),
        ...(options.token ? { 'x-wave-token': options.token } : null),
        ...(options.account ? { authorization: `Bearer ${options.account}` } : null),
      },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    });
    const text = await response.text();
    let json: unknown = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    if (!response.ok) {
      const code = (json as { error?: { code?: string } } | null)?.error?.code;
      const retry = Number(response.headers.get('retry-after'));
      return { ...failure(reasonFor(response.status, code), Number.isFinite(retry) && retry > 0 ? retry * 1000 : undefined), status: response.status, code };
    }
    const parsed = schema.safeParse(json);
    return parsed.success ? { ok: true, data: parsed.data, status: response.status } : failure('failed');
  } catch {
    if (options.signal?.aborted) return failure('cancelled');
    return failure(abort.signal.aborted ? 'timeout' : 'offline');
  } finally {
    clearTimeout(timer);
    options.signal?.removeEventListener('abort', stop);
  }
}

const sessionBody = z.object({ session: presenceSessionSchema });
const currentBody = z.object({ session: presenceSessionSchema.nullable() });
const identityBody = z.object({ credential: z.string(), token: z.string(), tokenExpiresAt: z.number() });
const tokenBody = z.object({ token: z.string(), tokenExpiresAt: z.number() });
const snapshotBody = z.object({ snapshot: presenceSnapshotSchema });
const configBody = z.object({ config: presencePublicConfigSchema });
const nothing = z.null();

export function presenceApi(t: PresenceTransport) {
  return {
    createIdentity: (account?: string) => request(t, 'POST', '/identity', identityBody, { account }),
    token: (credential: string, account?: string) => request(t, 'POST', '/identity/token', tokenBody, { body: { credential }, account }),
    forget: (token: string) => request(t, 'DELETE', '/identity', nothing, { token }),
    join: (token: string, body: PresenceJoinRequest, signal?: AbortSignal) =>
      request<{ session: PresenceSession }>(t, 'POST', '/sessions', sessionBody, { token, body, signal }),
    current: (token: string) => request<{ session: PresenceSession | null }>(t, 'GET', '/sessions/current', currentBody, { token }),
    renew: (token: string, id: string, phase: PresencePhase) =>
      request<{ session: PresenceSession }>(t, 'POST', `/sessions/${encodeURIComponent(id)}/renew`, sessionBody, { token, body: { phase } }),
    end: (token: string, id: string) => request<{ session: PresenceSession }>(t, 'POST', `/sessions/${encodeURIComponent(id)}/end`, sessionBody, { token }),
    snapshot: (signal?: AbortSignal) => request<{ snapshot: PresenceSnapshot }>(t, 'GET', '/presence', snapshotBody, { signal }),
    config: () => request<{ config: PresencePublicConfig }>(t, 'GET', '/config', configBody),
  };
}

export type PresenceApi = ReturnType<typeof presenceApi>;
