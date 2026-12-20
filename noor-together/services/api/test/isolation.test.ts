import { describe, expect, it } from 'vitest';
import { call, newUser, pair, testEnv } from './helpers';

const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);

describe('answer visibility', () => {
  it('hides the spouse answer until both have answered, on every read path', async () => {
    const { a, b } = await pair();
    const daily = (await call('GET', '/questions/daily', { token: a.token })).body;
    expect((await call('GET', '/questions/daily', { token: b.token })).body.id).toBe(daily.id);
    await call('POST', `/answers/${daily.id}`, { token: a.token, body: { body: 'SECRET-FROM-A' } });
    for (const path of ['/questions/daily', '/questions/history', '/privacy/export']) {
      const res = await call('GET', path, { token: b.token });
      expect(JSON.stringify(res.body)).not.toContain('SECRET-FROM-A');
    }
    expect((await call('GET', '/questions/daily', { token: b.token })).body.partner).toEqual({ answered: true, body: null });
    const reveal = await call('POST', `/answers/${daily.id}`, { token: b.token, body: { body: 'from B' } });
    expect(reveal.body.partner.body).toBe('SECRET-FROM-A');
    expect(reveal.body.revealed).toBe(true);
    expect((await call('POST', `/answers/${daily.id}`, { token: b.token, body: { body: 'again' } })).status).toBe(409);
    const rewards = (await call('GET', '/rewards', { token: a.token })).body;
    expect(rewards.xp).toBe(10);
    expect(rewards.transactions).toHaveLength(1);
  });
});

describe('couple isolation', () => {
  it('keeps one couple out of another', async () => {
    const one = await pair();
    const two = await pair();
    const daily = (await call('GET', '/questions/daily', { token: one.a.token })).body;
    expect((await call('POST', `/answers/${daily.id}`, { token: two.a.token, body: { body: 'x' } })).status).toBe(404);
    await call('POST', '/moods', { token: one.a.token, body: { mood: 'calm', note: 'PRIVATE-NOTE' } });
    expect(JSON.stringify((await call('GET', '/moods', { token: two.a.token })).body)).not.toContain('PRIVATE-NOTE');
    const media = await call('POST', '/media', { token: one.a.token, body: png, headers: { 'content-type': 'image/png' } });
    expect(media.status).toBe(201);
    expect((await call('GET', `/media/${media.body.id}`, { token: one.b.token })).status).toBe(200);
    expect((await call('GET', `/media/${media.body.id}`, { token: two.a.token })).status).toBe(404);
    expect((await call('GET', `/media/${media.body.id}`)).status).toBe(401);
    await call('DELETE', '/couples/current', { token: one.a.token, body: { confirm: 'UNLINK' } });
    expect((await call('GET', `/media/${media.body.id}`, { token: one.b.token })).status).toBe(404);
  });

  it('honours the mood sharing setting', async () => {
    const { a, b } = await pair();
    await call('PATCH', '/settings/preferences', { token: a.token, body: { shareMood: false } });
    await call('POST', '/moods', { token: a.token, body: { mood: 'sad' } });
    expect((await call('GET', '/moods', { token: b.token })).body.items).toHaveLength(0);
    expect((await call('GET', '/moods', { token: a.token })).body.items).toHaveLength(1);
  });

  it('keeps role and theme personal to each spouse', async () => {
    const { a, b } = await pair();
    const fresh = (await call('GET', '/users/me', { token: a.token })).body.preferences;
    expect(fresh).toMatchObject({ role: null, palette: 'auto' });
    const saved = await call('PATCH', '/settings/preferences', { token: a.token, body: { role: 'wife', palette: 'ocean' } });
    expect(saved.body.preferences).toMatchObject({ role: 'wife', palette: 'ocean' });
    const spouse = (await call('GET', '/users/me', { token: b.token })).body;
    expect(spouse.preferences).toMatchObject({ role: null, palette: 'auto' });
    expect(spouse.couple.partner).toMatchObject({ role: 'wife' });
    expect(spouse.couple.partner).not.toHaveProperty('palette');
    expect((await call('PATCH', '/settings/preferences', { token: a.token, body: { palette: 'green' } })).status).toBe(400);
    expect((await call('PATCH', '/settings/preferences', { token: a.token, body: { role: null } })).body.preferences.role).toBeNull();
  });

  it('accepts current and legacy moods', async () => {
    const { a } = await pair();
    for (const mood of ['missing', 'peaceful', 'joyful']) expect((await call('POST', '/moods', { token: a.token, body: { mood } })).status).toBe(201);
    expect((await call('POST', '/moods', { token: a.token, body: { mood: 'angry' } })).status).toBe(400);
  });

  it('cannot mark another user\'s notification read', async () => {
    const { a } = await pair();
    const stranger = await newUser();
    const list = (await call('GET', '/notifications', { token: a.token })).body.items;
    expect(list.length).toBeGreaterThan(0);
    expect((await call('POST', `/notifications/${list[0].id}/read`, { token: stranger.token })).status).toBe(404);
  });
});

const webhook = (id: string, userId: string, type: string, extra: object = {}) =>
  call('POST', '/subscriptions/webhooks/revenuecat', {
    headers: { authorization: 'test-webhook-secret' },
    body: { event: { id, type, app_user_id: userId, product_id: 'prod_year', store: 'APP_STORE', environment: 'SANDBOX', event_timestamp_ms: Date.now(), expiration_at_ms: Date.now() + 86_400_000, ...extra } },
  });
const entitled = async (token: string) => (await call('GET', '/subscriptions/entitlements', { token })).body.entitlements as string[];

describe('entitlements', () => {
  it('covers both spouses, and ends on unlink', async () => {
    const { a, b } = await pair();
    expect(await entitled(b.token)).toEqual([]);
    expect((await webhook(`e1-${a.id}`, a.id, 'INITIAL_PURCHASE')).body.result).toBe('applied');
    expect((await webhook(`e1-${a.id}`, a.id, 'INITIAL_PURCHASE')).body.result).toBe('duplicate');
    expect(await entitled(b.token)).toContain('games.all');
    await call('DELETE', '/couples/current', { token: a.token, body: { confirm: 'UNLINK' } });
    expect(await entitled(a.token)).toContain('games.all');
    expect(await entitled(b.token)).toEqual([]);
  });

  it('removes access on refund and expiry, and ignores stale events', async () => {
    const u = await newUser();
    await webhook(`e2-${u.id}`, u.id, 'INITIAL_PURCHASE');
    await webhook(`e3-${u.id}`, u.id, 'CANCELLATION', { cancel_reason: 'CUSTOMER_SUPPORT' });
    expect(await entitled(u.token)).toEqual([]);
    await webhook(`e4-${u.id}`, u.id, 'RENEWAL', { event_timestamp_ms: 1 });
    expect(await entitled(u.token)).toEqual([]);
    await webhook(`e5-${u.id}`, u.id, 'RENEWAL', { event_timestamp_ms: Date.now() + 1000, expiration_at_ms: Date.now() - 1 });
    expect(await entitled(u.token)).toEqual([]);
  });

  it('rejects an unsigned webhook', async () => {
    const res = await call('POST', '/subscriptions/webhooks/revenuecat', { body: { event: {} } });
    expect(res.status).toBe(401);
  });
});

describe('administration', () => {
  it('requires a role, masks emails, audits, and limits by permission', async () => {
    const u = await newUser();
    expect((await call('GET', '/admin/users', { token: u.token })).status).toBe(403);
    await testEnv.DB.prepare("INSERT INTO admin_users (user_id,role_key,created_at) VALUES (?, 'support', 1)").bind(u.id).run();
    const users = await call('GET', '/admin/users', { token: u.token });
    expect(users.status).toBe(200);
    expect(JSON.stringify(users.body)).not.toContain(u.email);
    expect((await call('PUT', '/admin/flags/push.delivery', { token: u.token, body: { enabled: true } })).status).toBe(403);
    const log = await testEnv.DB.prepare('SELECT COUNT(*) AS n FROM audit_logs WHERE actor_id=?').bind(u.id).first<{ n: number }>();
    expect(log!.n).toBe(1);
  });

  it('will not publish religious content without a source and approval', async () => {
    await expect(testEnv.DB.prepare("INSERT INTO islamic_content (id,classification,title,body,language,publication_status) VALUES ('x','editorial','t','b','en','published')").run()).rejects.toThrow();
  });
});

describe('contracts', () => {
  it('answers 501 for unbuilt modules after authorization and validation', async () => {
    const { a } = await pair();
    expect((await call('GET', '/memories')).status).toBe(401);
    expect((await call('GET', '/memories', { token: a.token })).status).toBe(200);
    expect((await call('GET', '/learning', { token: a.token })).status).toBe(501);
    expect((await call('POST', '/goals', { token: a.token, body: {} })).status).toBe(400);
    expect((await call('GET', '/pets', { token: a.token })).body.pets[0].id).toBe('snow');
    const spec = (await call('GET', '/openapi.json')).body;
    expect(spec.paths['/api/v1/answers/{dailyId}']).toBeDefined();
  });
});
