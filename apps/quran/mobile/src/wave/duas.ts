/**
 * The only texts a Dua Ripple can carry. There is no free text anywhere in this feature.
 *
 * These are good wishes in NOOR's own words, not narrated supplications, and the interface says so. A sourced
 * supplication may be added only with its source, after the review in docs/wave/RELIGIOUS_REVIEW.md.
 */
import type { DuaTemplate } from './types';

export const DUA_TEMPLATES: readonly DuaTemplate[] = [
  { id: 'accept', text: 'waveDuaAccept', kind: 'wish', review: 'awaiting-review' },
  { id: 'peace', text: 'waveDuaPeace', kind: 'wish', review: 'awaiting-review' },
  { id: 'ease', text: 'waveDuaEase', kind: 'wish', review: 'awaiting-review' },
  { id: 'steadfast', text: 'waveDuaSteadfast', kind: 'wish', review: 'awaiting-review' },
  { id: 'forgive', text: 'waveDuaForgive', kind: 'wish', review: 'awaiting-review' },
];

export const duaTemplate = (id: string) => DUA_TEMPLATES.find((d) => d.id === id);

/** Most duas one person may send, so the gesture stays rare. The server will enforce it; the app explains it. */
export const DUA_LIMIT = { count: 3, perMs: 60 * 60 * 1000 } as const;

/** Milliseconds until another may be sent, or 0. */
export function duaWait(sentAt: readonly number[], now: number): number {
  const recent = sentAt.filter((t) => now - t < DUA_LIMIT.perMs).sort((a, b) => a - b);
  return recent.length < DUA_LIMIT.count ? 0 : recent[recent.length - DUA_LIMIT.count]! + DUA_LIMIT.perMs - now;
}
