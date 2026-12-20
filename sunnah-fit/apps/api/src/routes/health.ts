import { Hono } from 'hono';
import { ok } from '../http';
import type { AppEnv } from '../env';

export const healthRoute = new Hono<AppEnv>();

healthRoute.get('/', async (c) => {
  let database: boolean;
  try {
    const row = await c.env.DB.prepare('SELECT 1 AS ok').first<{ ok: number }>();
    database = row?.ok === 1;
  } catch {
    database = false;
  }
  return ok(c, {
    status: database ? 'ok' : 'degraded',
    environment: c.env.ENVIRONMENT ?? 'unknown',
    database,
    timestamp: new Date().toISOString(),
  });
});
