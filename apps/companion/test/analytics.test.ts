import { analyticsBatchSchema, type AnalyticsEvent } from '@noor/validation';
import { describe, expect, it } from 'vitest';
import { QUEUE, afterSend, enqueue, fresh, nextBatch, shouldFlush, withoutIds } from '../src/analytics/queue';

const now = Date.UTC(2026, 11, 9, 12);
let n = 0;
const ev = (over: Partial<AnalyticsEvent> = {}): AnalyticsEvent => ({
  id: `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
  name: 'app_opened',
  day: '2026-12-09',
  occurredAt: now,
  ...over,
});

describe('analytics queue', () => {
  it('drops the oldest past the cap', () => {
    let q: AnalyticsEvent[] = [];
    const first = ev();
    q = enqueue(q, first);
    for (let i = 0; i < QUEUE.maxQueued; i++) q = enqueue(q, ev());
    expect(q).toHaveLength(QUEUE.maxQueued);
    expect(q.some((e) => e.id === first.id)).toBe(false);
  });

  it('flushes on size or age, not on an empty queue', () => {
    expect(shouldFlush([], now)).toBe(false);
    expect(shouldFlush([ev()], now)).toBe(false);
    expect(shouldFlush([ev({ occurredAt: now - QUEUE.flushAfterMs })], now)).toBe(true);
    expect(shouldFlush(Array.from({ length: QUEUE.flushAt }, () => ev()), now)).toBe(true);
  });

  it('sends batches the server accepts, dropping events it would refuse', () => {
    const stale = ev({ occurredAt: now - 30 * 86_400_000 });
    const future = ev({ occurredAt: now + 2 * 86_400_000 });
    const q = fresh([stale, ...Array.from({ length: 60 }, () => ev()), future], now);
    expect(q).toHaveLength(60);
    const batch = nextBatch(q);
    expect(batch).toHaveLength(50);
    const parsed = analyticsBatchSchema.safeParse({
      installId: '11111111-1111-4111-8111-111111111111',
      platform: 'ios',
      appVersion: '0.1.0',
      language: 'en',
      events: batch.map((e) => ({ ...e, occurredAt: Date.now() })),
    });
    expect(parsed.success).toBe(true);
    expect(withoutIds(q, batch.map((e) => e.id))).toHaveLength(10);
  });

  it('keeps a batch only when a retry could succeed', () => {
    expect(afterSend(202)).toBe('drop');
    expect(afterSend(400)).toBe('drop');
    expect(afterSend(null)).toBe('keep');
    expect(afterSend(429)).toBe('keep');
    expect(afterSend(503)).toBe('keep');
  });
});

import { eventsFromChange, type Watched } from '../src/analytics/diff';

const base: Watched = {
  onboarded: true,
  goal: 'read',
  dailyTarget: 3,
  account: null,
  bookmarks: [],
  reflections: [],
  hifz: {},
  plans: [],
  milestonesAt: {},
  totalTafsirViewed: 0,
  totalAiExplained: 0,
  readToday: null,
};
const names = (prev: Watched, next: Partial<Watched>) => eventsFromChange(prev, { ...prev, ...next });

describe('events from saved data', () => {
  it('reports nothing when nothing changed', () => {
    expect(eventsFromChange(base, base)).toEqual([]);
  });

  it('reports onboarding with the goal and target only', () => {
    expect(names({ ...base, onboarded: false }, { onboarded: true })).toEqual([
      ['onboarding_completed', { goal: 'read', target: 3 }],
    ]);
  });

  it('reports the daily goal once, when it is reached', () => {
    const two = { ...base, readToday: { day: '2026-12-09', keys: ['1:1', '1:2'] } };
    expect(names(two, { readToday: { day: '2026-12-09', keys: ['1:1', '1:2', '1:3'] } })).toEqual([
      ['daily_goal_met', { target: 3 }],
    ]);
    const three = { ...base, readToday: { day: '2026-12-09', keys: ['1:1', '1:2', '1:3'] } };
    expect(names(three, { readToday: { day: '2026-12-09', keys: ['1:1', '1:2', '1:3', '1:4'] } })).toEqual([]);
    // A new day starts from zero.
    expect(names(three, { readToday: { day: '2026-12-10', keys: ['2:1', '2:2', '2:3'] } })).toEqual([
      ['daily_goal_met', { target: 3 }],
    ]);
  });

  it('reports khatam start and finish with its length, and milestones by id', () => {
    const plan = { id: 'p', kind: 'custom', startDay: '2026-12-01', endDay: '2026-12-30' };
    expect(names(base, { plans: [plan] })).toEqual([['khatam_started', { kind: 'custom', days: 30 }]]);
    expect(names({ ...base, plans: [plan] }, { plans: [{ ...plan, completedDay: '2026-12-20' }] })).toEqual([
      ['khatam_completed', { kind: 'custom', days: 20 }],
    ]);
    expect(names(base, { milestonesAt: { first_juz: '2026-12-09' } })).toEqual([['milestone_reached', { id: 'first_juz' }]]);
  });

  it('reports a removed bookmark or edited reflection as nothing new', () => {
    const r = { ...base, bookmarks: [1, 2], reflections: [{ id: 'a' }] };
    expect(names(r, { bookmarks: [1], reflections: [{ id: 'a' }] })).toEqual([]);
  });
});
