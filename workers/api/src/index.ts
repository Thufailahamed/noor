import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import { secureHeaders } from 'hono/secure-headers';
import type { AppEnv, Env } from './env';
import { ApiError, clientIp, rateLimit } from './http';
import { auth } from './routes/auth';
import { circlesRoute } from './routes/circles';
import { events, pruneAnalytics } from './routes/events';
import { immersiveEditor } from './routes/immersive-editor';
import { immersive } from './routes/immersive';
import { progress } from './routes/progress';
import { quran } from './routes/quran';
import { reader } from './routes/reader';
import { subscriptions } from './routes/subscriptions';
import { pruneParticipants, wave } from './routes/wave';

export { PresenceAggregator } from './wave/aggregator';
export { PresenceHub } from './wave/hub';
export { PresenceShard } from './wave/shard';

export const app = new Hono<AppEnv>();

app.use('*', async (c, next) => {
  c.set('requestId', c.req.header('cf-ray') ?? crypto.randomUUID());
  const started = Date.now();
  await next();
  c.header('x-request-id', c.get('requestId'));
  // Path only: query strings, bodies and user identifiers stay out of logs. Presence session ids are replaced too.
  console.log(
    JSON.stringify({
      requestId: c.get('requestId'),
      method: c.req.method,
      path: c.req.path.replace(/\/wave\/sessions\/[^/]+/, '/wave/sessions/:id'),
      status: c.res.status,
      ms: Date.now() - started,
    }),
  );
});
app.use('*', secureHeaders());
app.use('*', (c, next) =>
  cors({
    origin: c.env.ALLOWED_ORIGINS.split(',').filter(Boolean),
    allowMethods: ['GET', 'POST', 'PUT', 'DELETE'],
    allowHeaders: ['authorization', 'content-type', 'x-wave-token'],
    maxAge: 600,
  })(c, next),
);
app.use(
  '*',
  bodyLimit({
    maxSize: 64 * 1024,
    onError: () => {
      throw new ApiError(413, 'payload_too_large', 'The request is too large');
    },
  }),
);
app.use(
  '/api/*',
  rateLimit(
    (c) => c.env.API_LIMITER,
    (c) => clientIp(c),
  ),
);

app.get('/health', async (c) => {
  const db = await c.env.DB.prepare('SELECT 1 AS ok').first<{ ok: number }>();
  return c.json({
    ok: db?.ok === 1,
    environment: c.env.ENVIRONMENT,
    contentConfigured: Boolean(c.env.QF_CLIENT_ID && c.env.QF_CLIENT_SECRET),
  });
});

app.route('/api/v1/auth', auth);
app.route('/api/v1/circles', circlesRoute);
app.route('/api/v1/events', events);
app.route('/api/v1/immersive', immersive);
app.route('/api/v1/immersive/editor', immersiveEditor);
app.route('/api/v1/progress', progress);
app.route('/api/v1/quran', quran);
app.route('/api/v1/reader', reader);
app.route('/api/v1/subscriptions', subscriptions);
app.route('/api/v1/wave', wave);

app.notFound((c) =>
  c.json({ error: { code: 'not_found', message: 'Not found', requestId: c.get('requestId') } }, 404),
);

app.onError((error, c) => {
  if (error instanceof ApiError) {
    return c.json(
      { error: { code: error.code, message: error.message, requestId: c.get('requestId'), details: error.details } },
      error.status,
    );
  }
  console.error(JSON.stringify({ requestId: c.get('requestId'), error: String(error), stack: error.stack }));
  return c.json(
    { error: { code: 'internal_error', message: 'Something went wrong', requestId: c.get('requestId') } },
    500,
  );
});

export default {
  fetch: app.fetch,
  // Daily housekeeping (wrangler.jsonc "triggers").
  scheduled: async (_controller, env, ctx) => {
    ctx.waitUntil(pruneAnalytics(env.DB));
    ctx.waitUntil(pruneParticipants(env.DB));
  },
} satisfies ExportedHandler<Env>;
