import { Hono } from 'hono';
import { dateQuerySchema } from '@sunnahfit/validation';
import { ok, parseQuery } from '../http';
import type { AppEnv } from '../env';
import { getDb, requireAuth } from '../auth';
import { buildDashboard } from '../services/dashboard';

export const dashboardRoute = new Hono<AppEnv>();
dashboardRoute.use('*', requireAuth);

dashboardRoute.get('/', async (c) => {
  const query = parseQuery(c, dateQuerySchema);
  const summary = await buildDashboard(getDb(c.env), c.get('userId'), query.localDate);
  return ok(c, summary);
});
