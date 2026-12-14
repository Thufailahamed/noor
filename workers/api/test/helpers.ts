import type { D1Migration } from 'cloudflare:test';
import { env, exports } from 'cloudflare:workers';
import type { SessionTokens } from '@noor/validation';
import type { Env } from '../src/env';

export type TestEnv = Env & { TEST_MIGRATIONS: D1Migration[]; TEST_SEED: string };
export const testEnv = env as unknown as TestEnv;

const worker = (exports as unknown as { default: { fetch(request: Request): Promise<Response> } }).default;

export async function call(method: string, path: string, options: { token?: string; body?: unknown; ip?: string } = {}) {
  const headers: Record<string, string> = { 'cf-connecting-ip': options.ip ?? crypto.randomUUID() };
  if (options.token) headers.authorization = `Bearer ${options.token}`;
  if (options.body !== undefined) headers['content-type'] = 'application/json';
  const response = await worker.fetch(
    new Request(`http://api.test${path}`, {
      method,
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
    }),
  );
  const text = await response.text();
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { status: response.status, body: (text ? JSON.parse(text) : null) as any };
}

export async function newUser() {
  const email = `u-${crypto.randomUUID()}@example.com`;
  const password = 'correct horse battery';
  const res = await call('POST', '/api/v1/auth/register', { body: { email, password } });
  if (res.status !== 201) throw new Error(`register failed: ${JSON.stringify(res.body)}`);
  return {
    email,
    password,
    id: res.body.user.id as string,
    token: (res.body.tokens as SessionTokens).accessToken,
    refresh: (res.body.tokens as SessionTokens).refreshToken,
  };
}
