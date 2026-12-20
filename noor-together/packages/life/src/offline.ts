/**
 * Pure helpers for the offline mutation queue. The mobile app persists queued mutations in
 * SecureStore keyed per account; these functions make retry, conflict detection and ordering testable.
 */

export type MutationOp = 'create' | 'update' | 'delete' | 'complete';

export interface PendingMutation {
  id: string;
  entity: string;
  entityId: string;
  op: MutationOp;
  payload: Record<string, unknown>;
  baseVersion: number | null;
  clientMutationId: string;
  createdAt: number;
  attempts: number;
  state: 'pending' | 'in_flight' | 'failed' | 'conflict';
  lastError?: string | null;
}

export function enqueueMutation(queue: PendingMutation[], mutation: Omit<PendingMutation, 'attempts' | 'state'>): PendingMutation[] {
  if (queue.some((m) => m.clientMutationId === mutation.clientMutationId)) return queue;
  return [...queue, { ...mutation, attempts: 0, state: 'pending' }];
}

export function nextPending(queue: PendingMutation[]): PendingMutation | null {
  return queue.find((m) => m.state === 'pending') ?? null;
}

/** Marks a mutation failed. Permanent client errors (4xx) become conflict/failure and are not retried forever. */
export function markMutationResult(queue: PendingMutation[], id: string, result: { ok: true } | { ok: false; error: string; retryable: boolean }): PendingMutation[] {
  return queue.flatMap((m) => {
    if (m.id !== id) return [m];
    if (result.ok) return [];
    if (result.retryable) return [{ ...m, attempts: m.attempts + 1, state: 'pending' as const, lastError: result.error }];
    return [{ ...m, attempts: m.attempts + 1, state: result.error === 'version_conflict' ? 'conflict' as const : 'failed' as const, lastError: result.error }];
  });
}

/** Optimistic UI merge: applies only pending mutations, newest last, without mutating cached server entities. */
export function applyPendingMutations<T extends { id: string; version?: number }>(entities: T[], queue: PendingMutation[], merge: (entity: T, mutation: PendingMutation) => T): T[] {
  let out = [...entities];
  for (const mutation of queue.filter((m) => m.state === 'pending' || m.state === 'in_flight').sort((a, b) => a.createdAt - b.createdAt)) {
    if (mutation.op === 'delete') out = out.filter((e) => e.id !== mutation.entityId);
    else if (mutation.op === 'create') {
      if (!out.some((e) => e.id === mutation.entityId)) out.push(merge({ id: mutation.entityId, version: 0 } as T, mutation));
    } else {
      out = out.map((e) => (e.id === mutation.entityId ? merge(e, mutation) : e));
    }
  }
  return out;
}

/** Conflict detection when a queued update's baseVersion is older than the server version. */
export function hasConflict(local: Pick<PendingMutation, 'baseVersion'>, serverVersion: number): boolean {
  return local.baseVersion !== null && serverVersion > local.baseVersion;
}
