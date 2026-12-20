/** Pure queue rules for analytics, kept free of React Native so they can be tested. */
import type { AnalyticsEvent } from '@noor/validation';

export const QUEUE = {
  /** Oldest events are dropped past this, so an offline device never grows the queue without end. */
  maxQueued: 500,
  /** The server accepts at most 50 per request. */
  batchSize: 50,
  /** Send once this many are waiting… */
  flushAt: 20,
  /** …or once the oldest has waited this long. */
  flushAfterMs: 60_000,
  /** The server rejects events older than 30 days; drop them a little sooner. */
  maxAgeMs: 29 * 86_400_000,
} as const;

export function enqueue(queue: AnalyticsEvent[], event: AnalyticsEvent): AnalyticsEvent[] {
  const next = [...queue, event];
  return next.length > QUEUE.maxQueued ? next.slice(next.length - QUEUE.maxQueued) : next;
}

/** Events still worth sending: too old or from a clock far ahead would make the server reject the batch. */
export function fresh(queue: AnalyticsEvent[], now: number): AnalyticsEvent[] {
  return queue.filter((e) => e.occurredAt >= now - QUEUE.maxAgeMs && e.occurredAt <= now + 86_400_000);
}

export function nextBatch(queue: AnalyticsEvent[]): AnalyticsEvent[] {
  return queue.slice(0, QUEUE.batchSize);
}

export function withoutIds(queue: AnalyticsEvent[], ids: readonly string[]): AnalyticsEvent[] {
  const sent = new Set(ids);
  return queue.filter((e) => !sent.has(e.id));
}

export function shouldFlush(queue: AnalyticsEvent[], now: number): boolean {
  const oldest = queue[0];
  if (!oldest) return false;
  return queue.length >= QUEUE.flushAt || now - oldest.occurredAt >= QUEUE.flushAfterMs;
}

/** What to do with a batch after the server answered. */
export function afterSend(status: number | null): 'drop' | 'keep' {
  // Accepted, or refused as invalid (retrying the same bytes would fail forever): drop it.
  if (status !== null && ((status >= 200 && status < 300) || status === 400 || status === 413)) return 'drop';
  // Offline, rate limited, server error: keep it for the next try.
  return 'keep';
}

/** A new session starts on launch or after this long in the background. */
export const SESSION_GAP_MS = 30 * 60_000;
