import { describe, expect, it } from 'vitest';
import { ANALYTICS_RETENTION_DAYS, pruneAnalytics } from '../src/routes/events';
import { call, testEnv } from './helpers';

const E = '/api/v1/events';
const today = new Date().toISOString().slice(0, 10);

const batch = (events: unknown[], over: Record<string, unknown> = {}) => ({
  installId: crypto.randomUUID(),
  platform: 'ios',
  appVersion: '0.1.0',
  language: 'en',
  events,
  ...over,
});
const event = (over: Record<string, unknown> = {}) => ({
  id: crypto.randomUUID(),
  name: 'app_opened',
  day: today,
  occurredAt: Date.now(),
  ...over,
});

const rows = (installId: string) =>
  testEnv.DB.prepare('SELECT * FROM analytics_events WHERE install_id = ? ORDER BY occurred_at')
    .bind(installId)
    .all()
    .then((r) => r.results);

describe('analytics events', () => {
  it('stores a batch without sign-in, and a retried batch once', async () => {
    const body = batch([event(), event({ name: 'reader_opened', props: { mode: 'mushaf' } })]);
    const first = await call('POST', E, { body });
    expect(first.status).toBe(202);
    expect(first.body.accepted).toBe(2);
    expect((await call('POST', E, { body })).status).toBe(202);

    const stored = await rows(body.installId);
    expect(stored).toHaveLength(2);
    expect(stored.map((r) => r.name)).toEqual(['app_opened', 'reader_opened']);
    expect(JSON.parse(String(stored[1]?.props))).toEqual({ mode: 'mushaf' });
    expect(stored[0]).toMatchObject({ platform: 'ios', app_version: '0.1.0', language: 'en', day: today });
  });

  it('stores no address or account even when one is sent', async () => {
    const body = batch([event()]);
    await call('POST', E, { body, ip: '203.0.113.9' });
    const stored = await rows(body.installId);
    expect(JSON.stringify(stored)).not.toContain('203.0.113.9');
    expect(Object.keys(stored[0] ?? {})).not.toContain('user_id');
  });

  it('rejects events and properties outside the allow-list', async () => {
    const unknown = await call('POST', E, { body: batch([event({ name: 'email_typed' })]) });
    expect(unknown.status).toBe(400);
    const freeText = await call('POST', E, { body: batch([event({ props: { note: 'my private reflection' } })]) });
    expect(freeText.status).toBe(400);
    const tooMany = await call('POST', E, {
      body: batch([event({ props: Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`k${i}`, i])) })]),
    });
    expect(tooMany.status).toBe(400);
  });

  it('rejects bad batches', async () => {
    expect((await call('POST', E, { body: batch([]) })).status).toBe(400);
    expect((await call('POST', E, { body: batch(Array.from({ length: 51 }, () => event())) })).status).toBe(400);
    expect((await call('POST', E, { body: batch([event()], { installId: 'me@example.com' }) })).status).toBe(400);
    const old = await call('POST', E, { body: batch([event({ occurredAt: Date.now() - 31 * 86_400_000 })]) });
    expect(old.status).toBe(400);
  });

  it('prunes events past the retention period', async () => {
    const body = batch([event()]);
    await call('POST', E, { body });
    const later = Date.now() + (ANALYTICS_RETENTION_DAYS + 1) * 86_400_000;
    await pruneAnalytics(testEnv.DB, later);
    expect(await rows(body.installId)).toHaveLength(0);
  });
});
