import { runHousekeeping } from '@noor-together/background-jobs';
import { describe, expect, it } from 'vitest';
import { call, invite, newSpace, newUser, pair, testEnv } from './helpers';

const members = (coupleId: string) =>
  testEnv.DB.prepare("SELECT COUNT(*) AS n FROM couple_members WHERE couple_id=? AND status='active'").bind(coupleId).first<{ n: number }>().then((r) => r!.n);

describe('pairing', () => {
  it('links two accounts only after the inviter accepts', async () => {
    const a = await newUser('Aisha');
    const b = await newUser('Bilal');
    const coupleId = await newSpace(a);
    const inv = await invite(a);
    expect(inv.link).toContain(inv.code);
    const join = await call('POST', '/invitations/join', { token: b.token, body: { code: inv.code.toLowerCase() } });
    expect(join.status).toBe(202);
    expect(join.body.incoming.inviterName).toBe('Aisha');
    expect(await members(coupleId)).toBe(1);
    const status = await call('GET', '/couples/status', { token: a.token });
    expect(status.body.outgoing.requester.displayName).toBe('Bilal');
    expect((await call('POST', `/invitations/${inv.id}/accept`, { token: a.token })).body.couple.status).toBe('paired');
    expect(await members(coupleId)).toBe(2);
  });

  it('supports rejection and revocation', async () => {
    const a = await newUser();
    const b = await newUser();
    await newSpace(a);
    const first = await invite(a);
    await call('POST', '/invitations/join', { token: b.token, body: { code: first.code } });
    expect((await call('POST', `/invitations/${first.id}/reject`, { token: a.token })).status).toBe(204);
    expect((await call('GET', '/couples/status', { token: b.token })).body.incoming.status).toBe('rejected');
    const second = await invite(a);
    expect((await call('DELETE', `/invitations/${second.id}`, { token: a.token })).status).toBe(204);
    expect((await call('POST', '/invitations/join', { token: b.token, body: { code: second.code } })).status).toBe(404);
  });

  it('makes codes single use and expiring', async () => {
    const a = await newUser();
    const b = await newUser();
    const c = await newUser();
    await newSpace(a);
    const inv = await invite(a);
    await call('POST', '/invitations/join', { token: b.token, body: { code: inv.code } });
    expect((await call('POST', '/invitations/join', { token: c.token, body: { code: inv.code } })).status).toBe(404);
    await testEnv.DB.prepare('UPDATE couple_invitations SET expires_at=? WHERE id=?').bind(Date.now() - 1, inv.id).run();
    expect((await call('POST', `/invitations/${inv.id}/accept`, { token: a.token })).status).toBe(404);
  });

  it('stores only a hash of the code', async () => {
    const a = await newUser();
    await newSpace(a);
    const inv = await invite(a);
    const row = await testEnv.DB.prepare('SELECT code_hash FROM couple_invitations WHERE id=?').bind(inv.id).first<{ code_hash: string }>();
    expect(row!.code_hash).not.toContain(inv.code);
  });

  it('closes the joiner\'s own unshared space', async () => {
    const a = await newUser();
    const b = await newUser();
    const coupleId = await newSpace(a);
    const own = await newSpace(b);
    const inv = await invite(a);
    await call('POST', '/invitations/join', { token: b.token, body: { code: inv.code } });
    expect((await call('POST', `/invitations/${inv.id}/accept`, { token: a.token })).status).toBe(200);
    expect(await members(coupleId)).toBe(2);
    expect(await members(own)).toBe(0);
  });

  it('never lets concurrent accepts put one person in two couples', async () => {
    const a = await newUser();
    const b = await newUser();
    const c = await newUser();
    const first = await newSpace(a);
    const second = await newSpace(b);
    const one = await invite(a);
    const two = await invite(b);
    await call('POST', '/invitations/join', { token: c.token, body: { code: one.code } });
    await call('POST', '/invitations/join', { token: c.token, body: { code: two.code } });
    const results = await Promise.all([
      call('POST', `/invitations/${one.id}/accept`, { token: a.token }),
      call('POST', `/invitations/${two.id}/accept`, { token: b.token }),
    ]);
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    const count = await testEnv.DB.prepare("SELECT COUNT(*) AS n FROM couple_members WHERE user_id=? AND status='active'").bind(c.id).first<{ n: number }>();
    expect(count!.n).toBe(1);
    expect((await members(first)) + (await members(second))).toBe(3);
  });

  it('enforces one space per user and two members per space in the database', async () => {
    const a = await newUser();
    const results = await Promise.all([1, 2].map(() => call('POST', '/couples', { token: a.token, body: { weddingDate: null } })));
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    const { coupleId } = await pair();
    const third = await newUser();
    await expect(testEnv.DB.prepare('INSERT INTO couple_members (couple_id,user_id,joined_at) VALUES (?,?,1)').bind(coupleId, third.id).run()).rejects.toThrow(/couple_full/);
  });

  it('replays an idempotent request', async () => {
    const a = await newUser();
    const headers = { 'idempotency-key': 'create-space-0001' };
    const one = await call('POST', '/couples', { token: a.token, body: { weddingDate: null }, headers });
    const two = await call('POST', '/couples', { token: a.token, body: { weddingDate: null }, headers });
    expect(two.status).toBe(201);
    expect(two.body).toEqual(one.body);
  });

  it('revokes shared access immediately on unlink, keeps both accounts, and purges later', async () => {
    const { a, b, coupleId } = await pair();
    await call('GET', '/questions/daily', { token: a.token });
    expect((await call('DELETE', '/couples/current', { token: b.token, body: { confirm: 'UNLINK' } })).status).toBe(204);
    for (const u of [a, b]) {
      expect((await call('GET', '/questions/daily', { token: u.token })).body.error.code).toBe('no_couple');
      expect((await call('GET', '/users/me', { token: u.token })).status).toBe(200);
    }
    await testEnv.DB.prepare('UPDATE couples SET purge_after=0 WHERE id=?').bind(coupleId).run();
    await runHousekeeping(testEnv);
    expect(await testEnv.DB.prepare('SELECT 1 FROM daily_questions WHERE couple_id=?').bind(coupleId).first()).toBeNull();
  });

  it('keeps the spouse account when one person deletes theirs', async () => {
    const { a, b } = await pair();
    await call('DELETE', '/auth/account', { token: a.token, body: { confirm: 'DELETE', password: a.password } });
    const me = await call('GET', '/users/me', { token: b.token });
    expect(me.status).toBe(200);
    expect(me.body.couple).toBeNull();
  });
});
