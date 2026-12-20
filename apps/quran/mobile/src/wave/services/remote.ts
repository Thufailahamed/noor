/** Phase 1 has no Wave server. Every networked service says so, truthfully and at once. */
import type { CallOptions, Failure, FailureReason, RemoteServices, Result } from './contracts';

export const failure = (reason: FailureReason, retryAfterMs?: number): Failure => ({ ok: false, reason, ...(retryAfterMs === undefined ? null : { retryAfterMs }) });

const unavailable = async (): Promise<Failure> => failure('unavailable');

export const UNAVAILABLE: RemoteServices = {
  presence: { join: unavailable, heartbeat: unavailable, leave: unavailable },
  snapshots: { snapshot: unavailable },
  regions: { regions: unavailable },
  duas: { send: unavailable, incoming: unavailable, ameen: unavailable },
  circles: { list: unavailable, publish: unavailable, setPreferences: unavailable, removeMember: unavailable, leave: unavailable },
  invitations: { create: unavailable, accept: unavailable },
};

/** Failures that passing time can fix. */
const PASSING: readonly FailureReason[] = ['offline', 'timeout', 'failed'];

/**
 * Runs a call that is safe to repeat: passing failures are tried again after a growing pause. A cancelled signal
 * stops it, also in the middle of a pause. An adapter that throws counts as `failed`.
 */
export async function withRetry<T>(
  call: (options: CallOptions) => Promise<Result<T>>,
  { signal, attempts = 3, baseMs = 400 }: CallOptions & { attempts?: number; baseMs?: number } = {},
): Promise<Result<T>> {
  for (let attempt = 1; ; attempt++) {
    if (signal?.aborted) return failure('cancelled');
    const result = await call({ signal }).catch(() => failure('failed'));
    if (signal?.aborted) return failure('cancelled');
    if (result.ok || attempt >= attempts || !PASSING.includes(result.reason)) return result;
    await new Promise<void>((resolve) => {
      const done = () => {
        clearTimeout(timer);
        signal?.removeEventListener('abort', done);
        resolve();
      };
      const timer = setTimeout(done, baseMs * 2 ** (attempt - 1));
      signal?.addEventListener('abort', done);
    });
  }
}
