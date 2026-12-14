import { afterEach, expect, it, vi } from 'vitest';
import { sha256 } from '../src/auth/crypto';
import type { Env } from '../src/env';
import app from '../src/index';
import { newUser, testEnv } from './helpers';

const base = 'https://noor.test/api/v1/auth';
const env: Env = {
  ...testEnv,
  GOOGLE_CLIENT_ID: 'test-client',
  GOOGLE_CLIENT_SECRET: 'test-secret',
  GOOGLE_REDIRECT_URI: `${base}/google/callback`,
};

function request(path: string, options: { method?: string; body?: object; token?: string } = {}, bindings = env) {
  return app.fetch(new Request(`${base}${path}`, {
    method: options.method ?? 'POST',
    headers: {
      'content-type': 'application/json',
      'cf-connecting-ip': crypto.randomUUID(),
      ...(options.token ? { authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  }), bindings);
}

async function authorize(email: string, subject: string, verified = true) {
  const verifier = crypto.randomUUID().replaceAll('-', '').repeat(2);
  const res = await request('/google/start', { body: { challenge: await sha256(verifier) } });
  expect(res.status).toBe(200);
  const { state, url } = await res.json() as { state: string; url: string };
  const authorization = new URL(url);
  expect(authorization.origin).toBe('https://accounts.google.com');
  expect(authorization.searchParams.get('state')).toBe(state);
  expect(authorization.searchParams.get('redirect_uri')).toBe(env.GOOGLE_REDIRECT_URI);
  const provider = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    if (input === 'https://oauth2.googleapis.com/token') {
      const body = init?.body as URLSearchParams;
      expect(body.get('redirect_uri')).toBe(env.GOOGLE_REDIRECT_URI);
      expect(await sha256(body.get('code_verifier')!)).toBe(authorization.searchParams.get('code_challenge'));
      return Response.json({ access_token: 'google-access-token' });
    }
    expect(input).toBe('https://openidconnect.googleapis.com/v1/userinfo');
    expect(new Headers(init?.headers).get('authorization')).toBe('Bearer google-access-token');
    return Response.json({ sub: subject, email, email_verified: verified });
  });
  const path = `/google/callback?state=${state}&code=provider-code`;
  const callback = await request(path, { method: 'GET' });
  expect(callback.status).toBe(302);
  expect(callback.headers.get('location')).toBe(`noor://account?googleState=${state}&googleResult=${verified ? 'complete' : 'failed'}`);
  expect((await request(path, { method: 'GET' })).status).toBe(403);
  expect(provider).toHaveBeenCalledTimes(2);
  provider.mockRestore();
  return { state, verifier };
}

afterEach(() => vi.restoreAllMocks());

it('creates a Noor session once and requires a fresh matching Google identity to delete the account', async () => {
  const email = 'new-reader@example.com';
  const proof = await authorize(email, 'new-google-user');
  expect((await request('/google/finish', { body: { ...proof, verifier: 'f'.repeat(64) } })).status).toBe(403);
  const registered = await request('/google/finish', { body: proof });
  expect(registered.status).toBe(201);
  const result = await registered.json() as { user: { id: string; passwordEnabled: boolean }; tokens: { accessToken: string } };
  expect(result.user.passwordEnabled).toBe(false);
  expect((await request('/google/finish', { body: proof })).status).toBe(403);
  const returning = await request('/google/finish', { body: await authorize(email, 'new-google-user') });
  expect(returning.status).toBe(200);
  expect((await returning.json() as typeof result).user.id).toBe(result.user.id);

  const token = result.tokens.accessToken;
  const wrong = await authorize('different@example.com', 'different-google-user');
  expect((await request('/me', { method: 'DELETE', token, body: { google: wrong } })).status).toBe(403);
  const fresh = await authorize(email, 'new-google-user');
  expect((await request('/me', { method: 'DELETE', token, body: { google: fresh } })).status).toBe(204);
  expect((await request('/me', { method: 'GET', token })).status).toBe(401);
});

it('requires the existing Noor session before linking a verified matching email', async () => {
  const existing = await newUser();
  const conflict = await authorize(existing.email, 'existing-google-user');
  expect((await request('/google/finish', { body: conflict })).status).toBe(409);
  const proof = await authorize(existing.email, 'existing-google-user');
  expect((await request('/google/link', { body: proof })).status).toBe(401);
  expect((await request('/google/link', { token: existing.token, body: proof })).status).toBe(204);
  const signedIn = await request('/google/finish', { body: await authorize(existing.email, 'existing-google-user') });
  expect(signedIn.status).toBe(200);
  expect(await signedIn.json()).toMatchObject({ user: { id: existing.id, passwordEnabled: true } });
  expect((await request('/login', { body: { email: existing.email, password: existing.password } })).status).toBe(200);
});

it('refuses unverified Google email and reports missing configuration', async () => {
  const proof = await authorize('unverified@example.com', 'unverified-google-user', false);
  expect((await request('/google/finish', { body: proof })).status).toBe(403);
  expect((await request('/google/start', { body: { challenge: 'x'.repeat(43) } }, {
    ...env,
    GOOGLE_CLIENT_SECRET: undefined,
  })).status).toBe(503);
});
