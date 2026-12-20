/** Account-specific SecureStore persistence for offline shopping queues and authorized list caches. Cleared on sign-out. */
import { readSecureDraft, saveSecureDraft } from '../../lib/local-drafts';

export interface QueuedShoppingMutation {
  id: string;
  clientMutationId: string;
  entity: 'shopping_item';
  op: 'create' | 'update' | 'complete' | 'delete';
  entityId?: string;
  payload: Record<string, unknown>;
  baseVersion: number | null;
  createdAt: number;
}

const queueKey = (userId: string) => `noor.life.shopping.queue.v1.${userId}`;
const cacheKey = (userId: string, listId: string) => `noor.life.shopping.cache.v1.${userId}.${listId}`;

export const newClientMutationId = () => `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;

export async function loadShoppingQueue(userId: string): Promise<QueuedShoppingMutation[]> {
  return (await readSecureDraft<QueuedShoppingMutation[]>(queueKey(userId))) ?? [];
}

export async function saveShoppingQueue(userId: string, queue: QueuedShoppingMutation[]): Promise<void> {
  await saveSecureDraft(queueKey(userId), queue.slice(-200));
}

export async function enqueueShoppingMutation(userId: string, mutation: QueuedShoppingMutation): Promise<QueuedShoppingMutation[]> {
  const queue = await loadShoppingQueue(userId);
  if (queue.some((m) => m.clientMutationId === mutation.clientMutationId)) return queue;
  const next = [...queue, mutation];
  await saveShoppingQueue(userId, next);
  return next;
}

export async function cacheShoppingList(userId: string, listId: string, detail: unknown): Promise<void> {
  await saveSecureDraft(cacheKey(userId, listId), detail);
}

export async function loadCachedShoppingList<T>(userId: string, listId: string): Promise<T | null> {
  return readSecureDraft<T>(cacheKey(userId, listId));
}
