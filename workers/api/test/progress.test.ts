import { describe, expect, it } from 'vitest';
import { call, newUser, testEnv } from './helpers';

const P = '/api/v1/progress';
const hifz = (key: string, data: unknown, base = 0) => ({ kind: 'hifz', key, data, base });

describe('progress sync', () => {
  it('needs sign-in', async () => {
    expect((await call('GET', P)).status).toBe(401);
    expect((await call('POST', P, { body: { changes: [hifz('1:1', { stage: 0, due: '2026-12-09' })] } })).status).toBe(401);
  });

  it('stores new records with increasing versions and returns changes since a cursor', async () => {
    const u = await newUser();
    const push = await call('POST', P, {
      token: u.token,
      body: { changes: [hifz('1:1', { stage: 0, due: '2026-12-09' }), { kind: 'goals', key: 'goals', data: { dailyTarget: 5 }, base: 0 }] },
    });
    expect(push.status).toBe(200);
    expect(push.body.applied.map((a: { version: number }) => a.version)).toEqual([1, 2]);
    expect(push.body.conflicts).toEqual([]);

    const all = await call('GET', P, { token: u.token });
    expect(all.body.records).toEqual([
      { kind: 'hifz', key: '1:1', data: { stage: 0, due: '2026-12-09' }, version: 1 },
      { kind: 'goals', key: 'goals', data: { dailyTarget: 5 }, version: 2 },
    ]);
    expect(all.body.cursor).toBe(2);
    const since = await call('GET', `${P}?since=1`, { token: u.token });
    expect(since.body.records.map((r: { key: string }) => r.key)).toEqual(['goals']);
  });

  it('refuses a write over a version it has not seen, returning the current record', async () => {
    const u = await newUser();
    await call('POST', P, { token: u.token, body: { changes: [hifz('2:255', { stage: 1, due: '2026-12-10' })] } });
    // Device B never saw version 1.
    const stale = await call('POST', P, { token: u.token, body: { changes: [hifz('2:255', { stage: 0, due: '2026-12-09' })] } });
    expect(stale.body.applied).toEqual([]);
    expect(stale.body.conflicts).toEqual([{ kind: 'hifz', key: '2:255', data: { stage: 1, due: '2026-12-10' }, version: 1 }]);
    // After merging, it writes over version 1.
    const ok = await call('POST', P, { token: u.token, body: { changes: [hifz('2:255', { stage: 2, due: '2026-12-13' }, 1)] } });
    expect(ok.body.applied).toEqual([{ kind: 'hifz', key: '2:255', version: 2 }]);
  });

  it('keeps deletions as tombstones', async () => {
    const u = await newUser();
    await call('POST', P, { token: u.token, body: { changes: [hifz('1:2', { stage: 0, due: '2026-12-09' })] } });
    await call('POST', P, { token: u.token, body: { changes: [hifz('1:2', null, 1)] } });
    const pulled = await call('GET', `${P}?since=1`, { token: u.token });
    expect(pulled.body.records).toEqual([{ kind: 'hifz', key: '1:2', data: null, version: 2 }]);
  });

  it('pages, and keeps each user separate', async () => {
    const a = await newUser();
    const b = await newUser();
    const changes = Array.from({ length: 5 }, (_, i) => ({ kind: 'day', key: `2026-12-0${i + 1}`, data: { ayahsRead: i }, base: 0 }));
    await call('POST', P, { token: a.token, body: { changes } });
    const first = await call('GET', `${P}?limit=3`, { token: a.token });
    expect(first.body).toMatchObject({ cursor: 3, more: true });
    const rest = await call('GET', `${P}?since=3&limit=3`, { token: a.token });
    expect(rest.body).toMatchObject({ cursor: 5, more: false });
    expect((await call('GET', P, { token: b.token })).body.records).toEqual([]);
    // B's counter starts at 1 regardless of A.
    const bPush = await call('POST', P, { token: b.token, body: { changes: [changes[0]] } });
    expect(bPush.body.applied[0].version).toBe(1);
  });

  it('rejects bad changes and deletes everything with the account', async () => {
    const u = await newUser();
    const bad = [
      { kind: 'secrets', key: 'x', data: 1, base: 0 },
      { kind: 'hifz', key: 'has space', data: 1, base: 0 },
      { kind: 'plan', key: 'p', data: { marks: 'f'.repeat(5000) }, base: 0 },
    ];
    for (const change of bad) expect((await call('POST', P, { token: u.token, body: { changes: [change] } })).status).toBe(400);

    await call('POST', P, { token: u.token, body: { changes: [hifz('1:3', { stage: 0, due: '2026-12-09' })] } });
    expect((await call('DELETE', '/api/v1/auth/me', { token: u.token, body: { password: u.password } })).status).toBe(204);
    const left = await testEnv.DB.prepare('SELECT COUNT(*) AS n FROM progress_records WHERE user_id = ?').bind(u.id).first<{ n: number }>();
    expect(left?.n).toBe(0);
  });
});
