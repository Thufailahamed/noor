import type { D1Migration } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import type { Env } from '../src/env';

export type TestEnv = Env & { TEST_MIGRATIONS: D1Migration[]; TEST_SEED: string };
export const testEnv = env as unknown as TestEnv;
export const worker = (exports as unknown as { default: { fetch(request: Request): Promise<Response> } }).default;

export async function call(method: string, path: string, options: { token?: string; body?: unknown; headers?: Record<string, string> } = {}) {
  const headers: Record<string, string> = { 'cf-connecting-ip': crypto.randomUUID(), ...options.headers };
  if (options.token) headers.authorization = `Bearer ${options.token}`;
  if (options.body !== undefined) headers['content-type'] ??= 'application/json';
  const body = options.body === undefined ? undefined : options.body instanceof Uint8Array ? options.body : JSON.stringify(options.body);
  const response = await worker.fetch(new Request(`http://api.test/api/v1${path}`, { method, headers, body }));
  const text = await response.text();
  const json = response.headers.get('content-type')?.includes('json') && text ? JSON.parse(text) : text || null;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { status: response.status, body: json as any };
}

export async function newUser(name = 'Test') {
  const email = `u-${crypto.randomUUID()}@example.com`;
  const password = 'correct horse battery';
  const res = await call('POST', '/auth/register', { body: { email, password, displayName: name } });
  if (res.status !== 201) throw new Error(`register failed: ${JSON.stringify(res.body)}`);
  return { email, password, id: res.body.user.id as string, token: res.body.tokens.accessToken as string, refresh: res.body.tokens.refreshToken as string };
}

export async function latestCode(email: string) {
  const row = await testEnv.DB.prepare('SELECT code FROM dev_outbox WHERE recipient=? ORDER BY rowid DESC').bind(email).first<{ code: string }>();
  return row!.code;
}

export async function newSpace(user: { token: string }) {
  const res = await call('POST', '/couples', { token: user.token, body: { weddingDate: '2020-05-01' } });
  return res.body.couple.id as string;
}

export async function invite(user: { token: string }) {
  const res = await call('POST', '/invitations', { token: user.token });
  return res.body as { id: string; code: string; link: string };
}

export async function pair() {
  const a = await newUser('Aisha');
  const b = await newUser('Bilal');
  const coupleId = await newSpace(a);
  const inv = await invite(a);
  await call('POST', '/invitations/join', { token: b.token, body: { code: inv.code } });
  const res = await call('POST', `/invitations/${inv.id}/accept`, { token: a.token });
  if (res.status !== 200) throw new Error(`pair failed: ${JSON.stringify(res.body)}`);
  return { a, b, coupleId };
}
