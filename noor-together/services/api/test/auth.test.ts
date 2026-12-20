import { describe, expect, it } from 'vitest';
import { call, latestCode, newUser, testEnv } from './helpers';

describe('authentication', () => {
  it('registers, verifies email and signs in', async () => {
    const u = await newUser();
    expect((await call('POST', '/auth/verify-email', { token: u.token, body: { code: await latestCode(u.email) } })).status).toBe(204);
    const login = await call('POST', '/auth/login', { body: { email: u.email, password: u.password } });
    expect(login.status).toBe(200);
    expect(login.body.user.emailVerified).toBe(true);
    const stored = await testEnv.DB.prepare('SELECT password_hash FROM users WHERE id=?').bind(u.id).first<{ password_hash: string }>();
    expect(stored!.password_hash).toMatch(/^scrypt\$/);
  });

  it('rejects wrong passwords and duplicate emails', async () => {
    const u = await newUser();
    expect((await call('POST', '/auth/login', { body: { email: u.email, password: 'nope nope nope' } })).status).toBe(401);
    expect((await call('POST', '/auth/register', { body: { email: u.email, password: u.password, displayName: 'x' } })).status).toBe(409);
  });

  it('locks a verification code after five wrong guesses', async () => {
    const u = await newUser();
    const code = await latestCode(u.email);
    const wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) await call('POST', '/auth/verify-email', { token: u.token, body: { code: wrong } });
    expect((await call('POST', '/auth/verify-email', { token: u.token, body: { code } })).status).toBe(400);
  });

  it('rotates refresh tokens and revokes the family on reuse', async () => {
    const u = await newUser();
    const next = await call('POST', '/auth/refresh', { body: { refreshToken: u.refresh } });
    expect(next.status).toBe(200);
    expect((await call('POST', '/auth/refresh', { body: { refreshToken: u.refresh } })).status).toBe(401);
    expect((await call('GET', '/users/me', { token: next.body.tokens.accessToken })).status).toBe(401);
  });

  it('resets the password, ends old sessions and does not reveal unknown emails', async () => {
    const u = await newUser();
    expect((await call('POST', '/auth/forgot-password', { body: { email: 'nobody@example.com' } })).status).toBe(202);
    expect((await call('POST', '/auth/forgot-password', { body: { email: u.email } })).status).toBe(202);
    const reset = await call('POST', '/auth/reset-password', { body: { email: u.email, code: await latestCode(u.email), password: 'a brand new passphrase' } });
    expect(reset.status).toBe(204);
    expect((await call('GET', '/users/me', { token: u.token })).status).toBe(401);
    expect((await call('POST', '/auth/login', { body: { email: u.email, password: 'a brand new passphrase' } })).status).toBe(200);
  });

  it('logs out', async () => {
    const u = await newUser();
    await call('POST', '/auth/logout', { token: u.token });
    expect((await call('GET', '/users/me', { token: u.token })).status).toBe(401);
  });

  it('reports unconfigured providers instead of faking them', async () => {
    const providers = await call('GET', '/auth/providers');
    expect(providers.body.google).toBe(false);
    expect((await call('POST', '/auth/google/start', { body: { challenge: 'a'.repeat(43) } })).status).toBe(503);
  });

  it('rejects a forged Apple token', async () => {
    const res = await call('POST', '/auth/apple', { body: { identityToken: 'aaaaaaaa.bbbbbbbb.cccccccc', nonce: 'n'.repeat(32) } });
    expect(res.status).toBe(403);
  });

  it('deletes only the requesting account, and needs the password', async () => {
    const u = await newUser();
    expect((await call('DELETE', '/auth/account', { token: u.token, body: { confirm: 'DELETE', password: 'wrong' } })).status).toBe(403);
    expect((await call('DELETE', '/auth/account', { token: u.token, body: { confirm: 'DELETE', password: u.password } })).status).toBe(204);
    expect(await testEnv.DB.prepare('SELECT 1 FROM users WHERE id=?').bind(u.id).first()).toBeNull();
  });
});
