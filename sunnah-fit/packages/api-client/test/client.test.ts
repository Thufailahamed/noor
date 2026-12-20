import { describe, expect, it, vi } from 'vitest';
import { ApiClientError, createApiClient } from '../src';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

describe('typed API client', () => {
  it('unwraps successful envelopes and attaches bearer tokens', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ success: true, data: { id: 'u1', displayName: 'Thufail' } }));
    const client = createApiClient({ baseUrl: 'http://api.test/', getToken: () => 'token-123', fetchImpl: fetchImpl as unknown as typeof fetch });
    const profile = await client.profile.get();
    expect(profile.displayName).toBe('Thufail');
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('http://api.test/api/v1/profile');
    expect((init.headers as Record<string, string>).authorization).toBe('Bearer token-123');
  });

  it('serializes query parameters and omits empty values', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ success: true, data: [] }));
    const client = createApiClient({ baseUrl: 'http://api.test', fetchImpl: fetchImpl as unknown as typeof fetch });
    await client.foods.list({ q: 'biryani', limit: 10, category: undefined });
    const [url] = fetchImpl.mock.calls[0] as unknown as [string];
    expect(url).toContain('/api/v1/foods?');
    expect(url).toContain('q=biryani');
    expect(url).toContain('limit=10');
    expect(url).not.toContain('category');
  });

  it('throws typed ApiClientError for failure envelopes', async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({ success: false, error: { code: 'VALIDATION_ERROR', message: 'Check fields', requestId: 'req_1', details: [{ path: 'email' }] } }, 422),
    );
    const client = createApiClient({ baseUrl: 'http://api.test', fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(client.auth.login({ email: 'bad', password: 'x' })).rejects.toMatchObject({
      name: 'ApiClientError',
      code: 'VALIDATION_ERROR',
      status: 422,
      requestId: 'req_1',
    });
    try {
      await client.profile.get();
    } catch (error) {
      expect(error).toBeInstanceOf(ApiClientError);
    }
  });

  it('throws a network error when fetch rejects', async () => {
    const fetchImpl = vi.fn(async () => {
      throw new TypeError('fetch failed');
    });
    const client = createApiClient({ baseUrl: 'http://api.test', fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(client.health()).rejects.toMatchObject({ code: 'NETWORK_ERROR', status: 0 });
  });

  it('sends JSON bodies for POST requests', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({ success: true, data: { deleted: true } }));
    const client = createApiClient({ baseUrl: 'http://api.test', fetchImpl: fetchImpl as unknown as typeof fetch });
    await client.meals.create({ localDate: '2026-12-18', mealType: 'lunch', items: [] });
    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.method).toBe('POST');
    expect(init.body).toContain('2026-12-18');
    expect((init.headers as Record<string, string>)['content-type']).toBe('application/json');
  });
});
