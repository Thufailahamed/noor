import { uuid, type SyncOperation } from '@sunnahfit/shared';

export interface SyncOperationDraft {
  entity: SyncOperation['entity'];
  operation: SyncOperation['operation'];
  payload: unknown;
}

/** Creates a uniquely identified queue operation; retries reuse this same id. */
export function createSyncOperation(draft: SyncOperationDraft, now = new Date()): SyncOperation {
  const iso = now.toISOString();
  return {
    id: uuid(),
    entity: draft.entity,
    operation: draft.operation,
    payload: draft.payload,
    createdAt: iso,
    updatedAt: iso,
    retryCount: 0,
    status: 'pending',
    conflictStrategy: 'last_write_wins',
  };
}

/** Exponential backoff capped at 15 minutes. */
export function retryDelayMs(retryCount: number): number {
  const capped = Math.min(Math.max(0, retryCount), 10);
  return Math.min(15 * 60_000, 1000 * 2 ** capped);
}

export function shouldRetry(operation: SyncOperation, maxRetries = 5): boolean {
  return operation.status !== 'synced' && operation.retryCount < maxRetries;
}

/**
 * Last-write-wins conflict resolution using updatedAt timestamps. A server
 * record with a newer updatedAt is kept; otherwise the local payload wins.
 */
export function resolveConflict<T extends { updatedAt: string }>(
  local: T,
  remote: T,
  strategy: SyncOperation['conflictStrategy'] = 'last_write_wins',
): T {
  if (strategy === 'server_wins') return remote;
  if (strategy === 'client_wins') return local;
  return new Date(local.updatedAt).getTime() >= new Date(remote.updatedAt).getTime() ? local : remote;
}

/** Prevents pending operations from ever syncing into a different account scope. */
export function operationsForScope(queue: SyncOperation[], activeScope: string): SyncOperation[] {
  return queue.filter((operation) => !operation.accountScope || operation.accountScope === activeScope);
}

/** Returns pending operations de-duplicated by id, oldest first. */
export function pendingOperations(queue: SyncOperation[]): SyncOperation[] {
  const seen = new Set<string>();
  return queue
    .filter((operation) => operation.status === 'pending' || operation.status === 'failed')
    .filter((operation) => {
      if (seen.has(operation.id)) return false;
      seen.add(operation.id);
      return true;
    })
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
}

export interface SyncTransport {
  send(operation: SyncOperation): Promise<void>;
}

export interface SyncFlushResult {
  attempted: number;
  synced: number;
  failed: number;
  skipped: boolean;
}

export interface SyncQueueStore {
  getSyncQueue(): Promise<SyncOperation[]>;
  markSyncResult(id: string, status: SyncOperation['status'], error?: string): Promise<void>;
}

/**
 * Flushes pending operations. Each operation id is marked syncing before send,
 * so duplicate retries cannot create duplicate server rows.
 */
export async function flushSyncQueue(
  store: SyncQueueStore,
  transport: SyncTransport,
  options: { offline?: boolean; maxRetries?: number; batchSize?: number } = {},
): Promise<SyncFlushResult> {
  if (options.offline) return { attempted: 0, synced: 0, failed: 0, skipped: true };
  const queue = await store.getSyncQueue();
  const pending = pendingOperations(queue)
    .filter((operation) => shouldRetry(operation, options.maxRetries ?? 5))
    .slice(0, options.batchSize ?? 20);
  let synced = 0;
  let failed = 0;
  for (const operation of pending) {
    await store.markSyncResult(operation.id, 'syncing');
    try {
      await transport.send(operation);
      await store.markSyncResult(operation.id, 'synced');
      synced += 1;
    } catch (error) {
      await store.markSyncResult(
        operation.id,
        'pending',
        error instanceof Error ? error.message : 'Sync failed',
      );
      failed += 1;
    }
  }
  return { attempted: pending.length, synced, failed, skipped: false };
}
