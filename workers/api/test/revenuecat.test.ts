import { afterEach, expect, it, vi } from 'vitest';
import { consume, getEntitlements } from '../src/billing/entitlements';
import type { Env } from '../src/env';
import app from '../src/index';
import { newUser, testEnv } from './helpers';

const base = '/api/v1/subscriptions';
const secret = 'Bearer provider-webhook-test';
const env: Env = {
  ...testEnv,
  ENVIRONMENT: 'production',
  REVENUECAT_API_KEY: 'provider-test',
  REVENUECAT_PROJECT_ID: 'proj_test',
  REVENUECAT_PRODUCTS: '{"prod_month":"premium_month","prod_year":"premium_year"}',
  REVENUECAT_WEBHOOK_AUTH: secret,
};

const paid = (overrides = {}) => ({
  product_id: 'prod_year',
  store: 'app_store',
  environment: 'production',
  status: 'active',
  gives_access: true,
  current_period_ends_at: Date.now() + 100_000,
  ends_at: Date.now() + 100_000,
  auto_renewal_status: 'will_renew',
  ...overrides,
});

const listing = (items: object[], next_page: string | null = null) => Response.json({ items, next_page });

function request(path: string, authorization?: string, body?: object, bindings = env, method = 'POST') {
  return app.fetch(new Request(`https://noor.test${base}${path}`, {
    method,
    headers: {
      ...(authorization ? { authorization } : {}),
      'content-type': 'application/json',
      'cf-connecting-ip': crypto.randomUUID(),
    },
    body: body ? JSON.stringify(body) : undefined,
  }), bindings);
}

afterEach(() => vi.restoreAllMocks());

it('verifies only the session account and enables its existing paid quota', async () => {
  const buyer = await newUser();
  const other = await newUser();
  const provider = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => listing([paid()]));

  expect((await request('/verify')).status).toBe(401);
  expect((await request('/verify', `Bearer ${buyer.token}`, { userId: other.id, planId: 'family_year' })).status).toBe(200);
  expect(provider).toHaveBeenCalledOnce();
  const [url, options] = provider.mock.calls[0]!;
  expect(String(url)).toContain(`/customers/${buyer.id}/subscriptions?environment=production`);
  expect(new Headers(options?.headers).get('authorization')).toBe('Bearer provider-test');
  expect((await getEntitlements(testEnv.DB, buyer.id)).entitlements.ai_questions_monthly).toBe(600);
  expect((await getEntitlements(testEnv.DB, other.id)).entitlements.ai_questions_monthly).toBe(10);
  expect(await consume(testEnv.DB, buyer.id, 'ai_questions_monthly', 11)).toBe(true);
  expect(await consume(testEnv.DB, other.id, 'ai_questions_monthly', 11)).toBe(false);
});

it('reconciles both sides of a transfer across duplicate deliveries and rejects unauthorized events', async () => {
  const from = await newUser();
  const to = await newUser();
  let owner = from.id;
  const provider = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) =>
    listing([...(String(input).includes(owner) ? [paid()] : [])]),
  );
  const initial = { event: { type: 'INITIAL_PURCHASE', app_user_id: from.id } };
  expect((await request('/webhook', 'Bearer wrong', initial)).status).toBe(401);
  expect(provider).not.toHaveBeenCalled();
  expect((await request('/webhook', secret, initial)).status).toBe(200);
  expect((await getEntitlements(testEnv.DB, from.id)).planIds).toContain('premium_year');

  owner = to.id;
  const transfer = { event: { type: 'TRANSFER', transferred_from: [from.id], transferred_to: [to.id] } };
  expect((await request('/webhook', secret, transfer)).status).toBe(200);
  expect((await request('/webhook', secret, transfer)).status).toBe(200);
  expect((await getEntitlements(testEnv.DB, from.id)).planIds).toEqual(['free']);
  expect((await getEntitlements(testEnv.DB, to.id)).planIds).toEqual(['free', 'premium_year']);
});

it('keeps grace access, excludes sandbox and unmapped products, and preserves state during a provider outage', async () => {
  const buyer = await newUser();
  const authorization = `Bearer ${buyer.token}`;
  const provider = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => listing([
    paid({ product_id: 'unmapped' }),
    paid({ product_id: 'prod_month', environment: 'sandbox' }),
    paid({ status: 'in_grace_period', auto_renewal_status: 'will_not_renew' }),
  ]));
  expect((await request('/restore', authorization)).status).toBe(200);
  const response = await request('/current', authorization, undefined, env, 'GET');
  expect(await response.json()).toMatchObject({
    items: [{ planId: 'premium_year', status: 'grace', autoRenew: false }],
  });
  expect((await getEntitlements(testEnv.DB, buyer.id)).planIds).toEqual(['free', 'premium_year']);
  expect((await getEntitlements(testEnv.DB, buyer.id, Date.now() + 200_000)).planIds).toEqual(['free']);

  provider.mockImplementation(async () => new Response(null, { status: 503 }));
  expect((await request('/verify', authorization)).status).toBe(503);
  expect((await getEntitlements(testEnv.DB, buyer.id)).planIds).toEqual(['free', 'premium_year']);

  provider.mockImplementation(async () => listing([paid({ gives_access: false, status: 'expired' })]));
  expect((await request('/webhook', secret, { event: { type: 'EXPIRATION', app_user_id: buyer.id } })).status).toBe(200);
  expect((await getEntitlements(testEnv.DB, buyer.id)).planIds).toEqual(['free']);
});

it('allows sandbox subscriptions for only the configured review account in production', async () => {
  const reviewer = await newUser();
  const other = await newUser();
  const bindings = { ...env, REVENUECAT_SANDBOX_REVIEW_USER_ID: reviewer.id };
  const provider = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => listing([paid({ environment: 'sandbox' })]));
  expect((await request('/verify', `Bearer ${other.token}`, {}, bindings)).status).toBe(200);
  expect((await getEntitlements(testEnv.DB, other.id)).planIds).toEqual(['free']);
  expect((await request('/verify', `Bearer ${reviewer.token}`, {}, bindings)).status).toBe(200);
  expect(String(provider.mock.calls[1]?.[0])).toContain('environment=sandbox');
  expect((await getEntitlements(testEnv.DB, reviewer.id)).planIds).toEqual(['free', 'premium_year']);
});

it('reads all pages of a customer’s sandbox products and updates renewal through a webhook', async () => {
  const buyer = await newUser();
  const bindings: Env = { ...env, ENVIRONMENT: 'staging' };
  const path = `/v2/projects/proj_test/customers/${buyer.id}/subscriptions`;
  const provider = vi.spyOn(globalThis, 'fetch')
    .mockResolvedValueOnce(listing([], `${path}?starting_after=sub_prev`))
    .mockResolvedValueOnce(listing([
      paid({ store: 'play_store', product_id: 'prod_month', environment: 'sandbox', ends_at: Date.now() + 1_000 }),
    ]));
  expect((await request('/restore', `Bearer ${buyer.token}`, {}, bindings)).status).toBe(200);
  expect(String(provider.mock.calls[1]?.[0])).toContain('environment=sandbox');
  const later = Date.now() + 5_000;
  expect((await getEntitlements(testEnv.DB, buyer.id, later)).planIds).toEqual(['free']);
  provider.mockImplementation(async () => listing([paid({ store: 'play_store', product_id: 'prod_month', environment: 'sandbox' })]));
  const renewal = { event: { type: 'RENEWAL', environment: 'SANDBOX', app_user_id: buyer.id } };
  expect((await request('/webhook', secret, renewal, bindings)).status).toBe(200);
  expect((await getEntitlements(testEnv.DB, buyer.id, later)).planIds).toEqual(['free', 'premium_month']);
});
