import { INVITE_ALPHABET, INVITE_LENGTH } from '@noor/validation';
import { describe, expect, it } from 'vitest';
import { newInviteCode } from '../src/routes/circles';
import { call, newUser, testEnv } from './helpers';

const C = '/api/v1/circles';
const today = () => new Date().toISOString().slice(0, 10);
const addDays = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

async function khatamCircle(owner: { token: string }, name = 'Family khatam') {
  const res = await call('POST', C, { token: owner.token, body: { kind: 'khatam', name, displayName: 'Mum' } });
  expect(res.status).toBe(201);
  return res.body;
}

async function join(user: { token: string }, code: string, displayName = 'Aisha') {
  return call('POST', `${C}/join`, { token: user.token, body: { code, displayName } });
}

describe('circles', () => {
  it('makes readable invite codes', () => {
    for (let i = 0; i < 50; i++) {
      const code = newInviteCode();
      expect(code).toHaveLength(INVITE_LENGTH);
      for (const ch of code) expect(INVITE_ALPHABET).toContain(ch);
    }
  });

  it('creates a circle with 30 free juz and the creator as owner', async () => {
    const owner = await newUser();
    const body = await khatamCircle(owner);
    expect(body.circle.kind).toBe('khatam');
    expect(body.circle.inviteCode).toMatch(/^[A-Z0-9]{8}$/);
    expect(body.juz).toHaveLength(30);
    expect(body.juz.every((j: { memberId: string | null }) => j.memberId === null)).toBe(true);
    expect(body.me.role).toBe('owner');
    expect(body.members).toEqual([expect.objectContaining({ displayName: 'Mum', role: 'owner' })]);
    // Members are never told each other's account IDs or emails.
    expect(JSON.stringify(body)).not.toContain(owner.id);
  });

  it('hides a circle from anyone who is not in it', async () => {
    const [owner, stranger] = [await newUser(), await newUser()];
    const { circle } = await khatamCircle(owner);
    expect((await call('GET', `${C}/${circle.id}`, { token: stranger.token })).status).toBe(404);
    expect((await call('POST', `${C}/${circle.id}/juz/1/claim`, { token: stranger.token })).status).toBe(404);
    expect((await call('GET', `${C}/${circle.id}`)).status).toBe(401);
  });

  it('joins with a code typed loosely, once', async () => {
    const [owner, member] = [await newUser(), await newUser()];
    const { circle } = await khatamCircle(owner);
    const loose = `${circle.inviteCode.slice(0, 4).toLowerCase()} - ${circle.inviteCode.slice(4)}`;
    const first = await join(member, loose);
    expect(first.status).toBe(201);
    expect(first.body.me.role).toBe('member');
    const again = await join(member, circle.inviteCode);
    expect(again.status).toBe(200);
    expect(again.body.members).toHaveLength(2);
    expect((await join(member, 'ZZZZZZZZ')).status).toBe(404);
    expect((await join(member, 'short')).status).toBe(400);
  });

  it('splits the juz: take, read, give back, and no taking from others', async () => {
    const [owner, a, b] = [await newUser(), await newUser(), await newUser()];
    const { circle } = await khatamCircle(owner);
    await join(a, circle.inviteCode, 'A');
    const bJoin = await join(b, circle.inviteCode, 'B');
    const base = `${C}/${circle.id}/juz`;

    const taken = await call('POST', `${base}/5/claim`, { token: a.token });
    const aId = taken.body.me.memberId;
    expect(taken.body.juz[4].memberId).toBe(aId);
    expect((await call('POST', `${base}/5/claim`, { token: b.token })).status).toBe(409);
    // Someone else's juz: neither released nor marked by another member.
    expect((await call('DELETE', `${base}/5/claim`, { token: b.token })).status).toBe(403);
    expect((await call('POST', `${base}/5/complete`, { token: b.token })).status).toBe(403);

    const read = await call('POST', `${base}/5/complete`, { token: a.token });
    expect(read.body.juz[4]).toMatchObject({ memberId: aId, completed: true });
    expect((await call('DELETE', `${base}/5/claim`, { token: a.token })).status).toBe(409);

    // A free juz marked read goes to whoever read it.
    const free = await call('POST', `${base}/6/complete`, { token: b.token });
    expect(free.body.juz[5]).toMatchObject({ memberId: bJoin.body.me.memberId, completed: true });

    const undone = await call('DELETE', `${base}/6/complete`, { token: b.token });
    expect(undone.body.juz[5].completed).toBe(false);
    const released = await call('DELETE', `${base}/6/claim`, { token: b.token });
    expect(released.body.juz[5].memberId).toBeNull();

    expect((await call('POST', `${base}/31/claim`, { token: a.token })).status).toBe(400);
  });

  it('lets the owner give a juz to a member and manage the circle', async () => {
    const [owner, a, b] = [await newUser(), await newUser(), await newUser()];
    const { circle } = await khatamCircle(owner);
    const aJoin = await join(a, circle.inviteCode, 'A');
    await join(b, circle.inviteCode, 'B');
    const aId = aJoin.body.me.memberId;

    const given = await call('POST', `${C}/${circle.id}/juz/9/claim`, { token: owner.token, body: { memberId: aId } });
    expect(given.body.juz[8].memberId).toBe(aId);
    expect((await call('POST', `${C}/${circle.id}/juz/10/claim`, { token: b.token, body: { memberId: aId } })).status).toBe(403);
    expect((await call('POST', `${C}/${circle.id}/juz/9/complete`, { token: owner.token })).body.juz[8].completed).toBe(true);

    expect((await call('PUT', `${C}/${circle.id}`, { token: a.token, body: { name: 'x' } })).status).toBe(403);
    expect((await call('PUT', `${C}/${circle.id}`, { token: owner.token, body: { name: 'Our khatam' } })).body.circle.name).toBe(
      'Our khatam',
    );

    const rotated = await call('POST', `${C}/${circle.id}/invite`, { token: owner.token });
    expect(rotated.body.circle.inviteCode).not.toBe(circle.inviteCode);
    expect((await join(await newUser(), circle.inviteCode)).status).toBe(404);

    const renamed = await call('PUT', `${C}/${circle.id}/me`, { token: a.token, body: { displayName: 'Aunt A' } });
    expect(renamed.body.me.displayName).toBe('Aunt A');

    const removed = await call('DELETE', `${C}/${circle.id}/members/${aId}`, { token: owner.token });
    expect(removed.body.members).toHaveLength(2);
    // What A read stays read.
    expect(removed.body.juz[8]).toMatchObject({ memberId: null, completed: true });
    expect((await call('GET', `${C}/${circle.id}`, { token: a.token })).status).toBe(404);
  });

  it('starts a new round only when all 30 juz are read', async () => {
    const owner = await newUser();
    const { circle } = await khatamCircle(owner);
    expect((await call('POST', `${C}/${circle.id}/rounds`, { token: owner.token })).status).toBe(409);
    let last;
    for (let juz = 1; juz <= 30; juz++) last = await call('POST', `${C}/${circle.id}/juz/${juz}/complete`, { token: owner.token });
    expect(last!.body.juz.every((j: { completed: boolean }) => j.completed)).toBe(true);
    const next = await call('POST', `${C}/${circle.id}/rounds`, { token: owner.token });
    expect(next.body.circle).toMatchObject({ round: 2, roundsCompleted: 1 });
    expect(next.body.juz.every((j: { completed: boolean; memberId: string | null }) => !j.completed && !j.memberId)).toBe(true);
    // A second tap does not skip a round.
    expect((await call('POST', `${C}/${circle.id}/rounds`, { token: owner.token })).status).toBe(409);
  });

  it('lists circles with counts only', async () => {
    const [owner, a] = [await newUser(), await newUser()];
    const { circle } = await khatamCircle(owner);
    await join(a, circle.inviteCode, 'A');
    await call('POST', `${C}/${circle.id}/juz/2/claim`, { token: a.token });
    await call('POST', `${C}/${circle.id}/juz/3/complete`, { token: a.token });
    const list = await call('GET', `${C}?day=${today()}`, { token: a.token });
    expect(list.body.items).toEqual([
      expect.objectContaining({ id: circle.id, memberCount: 2, juzDone: 1, myOpen: [2], myDone: [3], role: 'member' }),
    ]);
    expect(JSON.stringify(list.body)).not.toContain('Mum');
  });

  it('runs a Ramadan challenge with daily check-ins inside its dates', async () => {
    const [owner, a] = [await newUser(), await newUser()];
    const day = today();
    const created = await call('POST', C, {
      token: owner.token,
      body: { kind: 'ramadan', name: 'Ramadan with friends', displayName: 'Me', hijriYear: 1448, startDay: addDays(day, -3), endDay: addDays(day, 26) },
    });
    expect(created.status).toBe(201);
    const { circle } = created.body;
    const aJoin = await join(a, circle.inviteCode, 'A');

    const checked = await call('POST', `${C}/${circle.id}/checkins`, { token: a.token, body: { day } });
    expect(checked.body.checkins[day]).toEqual([aJoin.body.me.memberId]);
    // Repeating it is harmless.
    expect((await call('POST', `${C}/${circle.id}/checkins`, { token: a.token, body: { day } })).body.checkins[day]).toHaveLength(1);
    expect((await call('POST', `${C}/${circle.id}/checkins`, { token: a.token, body: { day: addDays(day, -2) } })).status).toBe(400);
    expect((await call('POST', `${C}/${circle.id}/checkins`, { token: a.token, body: { day: addDays(day, 2) } })).status).toBe(400);

    const list = await call('GET', `${C}?day=${day}`, { token: a.token });
    expect(list.body.items[0]).toMatchObject({ checkedInToday: 1, meCheckedIn: true });

    const undone = await call('DELETE', `${C}/${circle.id}/checkins/${day}`, { token: a.token });
    expect(undone.body.checkins[day]).toBeUndefined();

    const khatam = await khatamCircle(owner);
    expect((await call('POST', `${C}/${khatam.circle.id}/checkins`, { token: owner.token, body: { day } })).status).toBe(409);

    const outside = await call('POST', C, {
      token: owner.token,
      body: { kind: 'ramadan', name: 'Later', displayName: 'Me', hijriYear: 1449, startDay: addDays(day, 300), endDay: addDays(day, 329) },
    });
    expect((await call('POST', `${C}/${outside.body.circle.id}/checkins`, { token: owner.token, body: { day } })).status).toBe(400);
  });

  it('hands the circle on when the owner leaves, and closes it when nobody is left', async () => {
    const [owner, a] = [await newUser(), await newUser()];
    const { circle } = await khatamCircle(owner);
    await join(a, circle.inviteCode, 'A');
    await call('POST', `${C}/${circle.id}/juz/1/claim`, { token: owner.token });
    expect((await call('DELETE', `${C}/${circle.id}/members/me`, { token: owner.token })).status).toBe(204);
    const after = await call('GET', `${C}/${circle.id}`, { token: a.token });
    expect(after.body.me.role).toBe('owner');
    expect(after.body.juz[0].memberId).toBeNull();

    expect((await call('DELETE', `${C}/${circle.id}/members/me`, { token: a.token })).status).toBe(204);
    const left = await testEnv.DB.prepare('SELECT count(*) AS n FROM circles WHERE id = ?').bind(circle.id).first<{ n: number }>();
    expect(left?.n).toBe(0);
  });

  it('only the owner deletes a circle', async () => {
    const [owner, a] = [await newUser(), await newUser()];
    const { circle } = await khatamCircle(owner);
    await join(a, circle.inviteCode, 'A');
    expect((await call('DELETE', `${C}/${circle.id}`, { token: a.token })).status).toBe(403);
    expect((await call('DELETE', `${C}/${circle.id}`, { token: owner.token })).status).toBe(204);
    expect((await call('GET', `${C}/${circle.id}`, { token: a.token })).status).toBe(404);
  });

  it('keeps a circle going when its owner deletes their account, and exports memberships', async () => {
    const [owner, a] = [await newUser(), await newUser()];
    const { circle } = await khatamCircle(owner);
    await join(a, circle.inviteCode, 'A');
    const exported = await call('GET', '/api/v1/auth/me/export', { token: owner.token });
    expect(exported.body.circles.memberships).toEqual([expect.objectContaining({ circleId: circle.id, role: 'owner' })]);

    expect((await call('DELETE', '/api/v1/auth/me', { token: owner.token, body: { password: owner.password } })).status).toBe(204);
    const after = await call('GET', `${C}/${circle.id}`, { token: a.token });
    expect(after.status).toBe(200);
    expect(after.body.me.role).toBe('owner');
    expect(after.body.members).toHaveLength(1);
  });

  it('rejects bad input', async () => {
    const owner = await newUser();
    expect((await call('POST', C, { token: owner.token, body: { kind: 'khatam', name: '', displayName: 'x' } })).status).toBe(400);
    expect(
      (
        await call('POST', C, {
          token: owner.token,
          body: { kind: 'ramadan', name: 'R', displayName: 'x', hijriYear: 1448, startDay: '2027-02-08', endDay: '2027-04-08' },
        })
      ).status,
    ).toBe(400);
  });
});
