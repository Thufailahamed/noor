import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import { secureHeaders } from 'hono/secure-headers';
import { parseApiEnv } from '@sunnahfit/config';
import type { AppEnv } from './env';
import { ApiError, fail } from './http';
import { healthRoute } from './routes/health';
import { authRoute } from './routes/auth';
import {
  goalsRoute,
  onboardingRoute,
  profileRoute,
  settingsRoute,
  usersRoute,
} from './routes/profile';
import { dashboardRoute } from './routes/dashboard';
import {
  foodsRoute,
  hydrationRoute,
  mealPlansRoute,
  mealsRoute,
  nutritionRoute,
  recipesRoute,
} from './routes/nutrition';
import { exercisesRoute, workoutSessionsRoute, workoutsRoute } from './routes/fitness';
import { progressRoute, weightRoute } from './routes/progress';
import { fastingRoute, prayerRoute, ramadanRoute } from './routes/islamic';
import { aiRoute, coachRoute } from './routes/ai';
import { achievementsRoute, notificationsRoute, subscriptionsRoute } from './routes/account';
import { accountCenterRoute } from './routes/account-center';
import { preferencesRoute } from './routes/preferences';
import { syncRoute } from './routes/sync';

export const app = new Hono<AppEnv>();

const memoryRateLimits = new Map<string, { count: number; resetAt: number }>();

app.use('*', async (c, next) => {
  const incoming = c.req.header('x-request-id');
  const requestId = incoming && /^[A-Za-z0-9_-]{8,80}$/.test(incoming) ? incoming : crypto.randomUUID();
  c.set('requestId', requestId);
  const started = Date.now();
  await next();
  c.header('x-request-id', requestId);
  // Privacy: never log query strings, bodies, tokens, health values or user identifiers.
  const safePath = c.req.path.replace(/(\/api\/v1\/account\/export\/)[A-Fa-f0-9]+/, '$1[redacted]');
  console.log(
    JSON.stringify({
      level: 'info',
      requestId,
      method: c.req.method,
      path: safePath,
      status: c.res.status,
      durationMs: Date.now() - started,
    }),
  );
});

app.use('*', async (c, next) => {
  try {
    c.set('config', parseApiEnv(c.env as Record<string, unknown>));
  } catch {
    throw new ApiError(500, 'CONFIGURATION_ERROR', 'Server configuration is invalid.');
  }
  await next();
});

app.use('*', secureHeaders());

app.use('*', async (c, next) => {
  const allowed = (c.env.ALLOWED_ORIGINS ?? 'http://localhost:3000,http://localhost:3001')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  return cors({
    origin: (origin) => (allowed.includes(origin) ? origin : null),
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowHeaders: ['authorization', 'content-type', 'x-request-id'],
    exposeHeaders: ['x-request-id'],
    maxAge: 600,
  })(c, next);
});

app.use('/api/v1/profile/avatar', async (c, next) => {
  if (c.req.method !== 'POST') {
    await next();
    return;
  }
  return bodyLimit({
    maxSize: 3 * 1024 * 1024,
    onError: () => {
      throw new ApiError(413, 'PAYLOAD_TOO_LARGE', 'Profile photographs must be 2 MB or smaller.');
    },
  })(c, next);
});

app.use('/api/v1/*', async (c, next) => {
  if (c.req.path === '/api/v1/profile/avatar' && c.req.method === 'POST') {
    await next();
    return;
  }
  return bodyLimit({
    maxSize: 128 * 1024,
    onError: () => {
      throw new ApiError(413, 'PAYLOAD_TOO_LARGE', 'The request body is too large.');
    },
  })(c, next);
});

// Rate limit architecture: Cloudflare's rate-limit binding when available,
// with a fixed-window in-memory fallback for local dev and tests.
app.use('/api/v1/*', async (c, next) => {
  if (c.req.path === '/api/v1/health') {
    await next();
    return;
  }
  const config = c.get('config');
  const ip =
    c.req.header('cf-connecting-ip') ??
    c.req.header('x-forwarded-for')?.split(',')[0]?.trim() ??
    'local';
  const routeGroup = c.req.path.split('/').slice(0, 4).join('/');
  const key = `${ip}:${routeGroup}`;
  if (c.env.API_LIMITER) {
    const result = await c.env.API_LIMITER.limit({ key });
    if (!result.success) {
      c.header('retry-after', String(config.RATE_LIMIT_WINDOW_SECONDS));
      throw new ApiError(429, 'RATE_LIMITED', 'Too many requests. Please slow down and try again shortly.');
    }
  } else {
    const now = Date.now();
    const windowMs = config.RATE_LIMIT_WINDOW_SECONDS * 1000;
    const bucket = memoryRateLimits.get(key);
    if (!bucket || bucket.resetAt <= now) {
      memoryRateLimits.set(key, { count: 1, resetAt: now + windowMs });
    } else if (bucket.count >= config.RATE_LIMIT_MAX) {
      c.header('retry-after', String(Math.ceil((bucket.resetAt - now) / 1000)));
      throw new ApiError(429, 'RATE_LIMITED', 'Too many requests. Please slow down and try again shortly.');
    } else {
      bucket.count += 1;
    }
    if (memoryRateLimits.size > 5000) {
      for (const [bucketKey, value] of memoryRateLimits) {
        if (value.resetAt <= now) memoryRateLimits.delete(bucketKey);
      }
    }
  }
  await next();
});

app.route('/health', healthRoute);
app.route('/api/v1/health', healthRoute);
app.route('/api/v1/auth', authRoute);
app.route('/api/v1/users', usersRoute);
app.route('/api/v1/profile', profileRoute);
app.route('/api/v1/onboarding', onboardingRoute);
app.route('/api/v1/goals', goalsRoute);
app.route('/api/v1/settings', settingsRoute);
app.route('/api/v1/preferences', preferencesRoute);
app.route('/api/v1/account', accountCenterRoute);
app.route('/api/v1/sync', syncRoute);
app.route('/api/v1/dashboard', dashboardRoute);
app.route('/api/v1/foods', foodsRoute);
app.route('/api/v1/meals', mealsRoute);
app.route('/api/v1/nutrition', nutritionRoute);
app.route('/api/v1/hydration', hydrationRoute);
app.route('/api/v1/recipes', recipesRoute);
app.route('/api/v1/meal-plans', mealPlansRoute);
app.route('/api/v1/exercises', exercisesRoute);
app.route('/api/v1/workouts', workoutsRoute);
app.route('/api/v1/workout-sessions', workoutSessionsRoute);
app.route('/api/v1/progress', progressRoute);
app.route('/api/v1/weight', weightRoute);
app.route('/api/v1/fasting', fastingRoute);
app.route('/api/v1/prayer', prayerRoute);
app.route('/api/v1/ramadan', ramadanRoute);
app.route('/api/v1/coach', coachRoute);
app.route('/api/v1/ai', aiRoute);
app.route('/api/v1/subscriptions', subscriptionsRoute);
app.route('/api/v1/notifications', notificationsRoute);
app.route('/api/v1/achievements', achievementsRoute);

app.notFound((c) => fail(c, 404, 'NOT_FOUND', 'The requested route does not exist.'));

app.onError((error, c) => {
  if (error instanceof ApiError) {
    return fail(c, error.status, error.code, error.message, error.details);
  }
  if (c.env.ENVIRONMENT !== 'production') {
    // Test/local diagnostics only; never includes request bodies or secrets.
    console.error(
      JSON.stringify({
        level: 'error',
        requestId: c.get('requestId'),
        errorName: error instanceof Error ? error.name : 'UnknownError',
        errorMessage: error instanceof Error ? error.message : String(error),
      }),
    );
  }
  // Do not echo internal error messages (they may contain sensitive SQL or data).
  return fail(c, 500, 'INTERNAL_ERROR', 'An unexpected error occurred. Please try again.');
});

export default app;
