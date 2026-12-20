import {worldRoutes} from './routes/world';
import { homeRoutes } from './routes/home';
import { runHousekeeping, sendConnectionReminders } from '@noor-together/background-jobs';
import { deliver, type PushJob } from '@noor-together/notifications';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import { secureHeaders } from 'hono/secure-headers';
import type { AppEnv, Env, MemoryJob } from './env';
import { ApiError, clientIp, limit } from './lib/http';
import { sendDeenReminders } from './lib/deen-reminders';
import { processMemoryJob, runMemoryScheduledJobs } from './lib/memories';
import { memoriesCrudRoutes, memoriesRoutes } from './routes/memories';
import { creativeRoutes } from './routes/creative';
import { creativeFilmRoutes } from './routes/creative-films';
import { lifeCoreRoutes } from './routes/life-core';
import { lifeCalendarRoutes } from './routes/life-calendar';
import { lifeTaskRoutes } from './routes/life-tasks';
import { lifeShoppingRoutes } from './routes/life-shopping';
import { lifeMealRoutes } from './routes/life-meals';
import { lifeFinanceRoutes } from './routes/life-finances';
import { lifeFutureRoutes } from './routes/life-future';
import { lifeTravelRoutes } from './routes/life-travel';
import { lifeCollabRoutes } from './routes/life-collab';
import { lifeSyncRoutes } from './routes/life-sync';
import { lifePlannerRoutes } from './routes/life-planner';
import { lifeAutomationRoutes } from './routes/life-automation';
import { lifeGroceryRoutes } from './routes/life-grocery';
import { lifeFinancePlusRoutes } from './routes/life-finance-plus';
import { lifeProjectRoutes } from './routes/life-projects';
import { lifeCelebrationRoutes } from './routes/life-celebrations';
import { lifeExperienceRoutes } from './routes/life-experience';
import { runIntelligentLifeTick } from './lib/intelligent-life';
import { ensureLifeSystemReminders, sendLifeReminders } from './lib/life-reminders';
import { deliverDueGifts } from './lib/creative';
import { memoriesMediaRoutes } from './routes/memories-media';
import { memoriesAlbumRoutes } from './routes/memories-albums';
import { memoriesScrapbookRoutes } from './routes/memories-scrapbooks';
import { memoriesHomeRoutes } from './routes/memories-home';
import { docs, openApi, PREFIX } from './lib/router';
import { adminRoutes } from './routes/admin';
import { authRoutes } from './routes/auth';
import { connectRoutes } from './routes/connect';
import { dateIdeaRoutes } from './routes/date-ideas';
import { coupleRoutes } from './routes/couples';
import { gameRoutes } from './routes/games';
import { deenRoutes } from './routes/deen';
import { deenQuranRoutes } from './routes/deen-quran';
import { deenDuaRoutes } from './routes/deen-duas';
import { deenRamadanRoutes } from './routes/deen-ramadan';
import { deenV2Routes } from './routes/deen-v2';
import { deenLearningRoutes } from './routes/deen-learning';
import { googleRoutes } from './routes/google';
import { historyRoutes } from './routes/history';
import { inboxRoutes } from './routes/inbox';
import { interactionRoutes } from './routes/interactions';
import { journeyRoutes } from './routes/journeys';
import { letterRoutes } from './routes/letters';
import { studioRoutes } from './routes/letter-studio';
import { longDistanceRoutes } from './routes/long-distance';
import { messagingRoutes } from './routes/messaging';
import { moodRoutes } from './routes/moods';
import { mountPlanned } from './routes/planned';
import { platformRoutes } from './routes/platform';
import { preferenceRoutes } from './routes/preferences';
import { questionLibraryRoutes } from './routes/question-library';
import { recapRoutes } from './routes/recap';
import { ritualRoutes } from './routes/rituals';
import { togetherRoutes } from './routes/together';
import { userRoutes } from './routes/users';
import { widgetRoutes } from './routes/widgets';
import { academyRoutes } from './routes/academy';
import { academyImmersiveRoutes } from './routes/academy-immersive';
import { academyWorkshopRoutes } from './routes/academy-workshops';

export { CoupleChannel } from '@noor-together/realtime';

export const app = new Hono<AppEnv>();

app.use('*', async (c, next) => {
  c.set('requestId', c.req.header('cf-ray') ?? crypto.randomUUID());
  const started = Date.now();
  await next();
  // Path only: query strings, bodies and user identifiers stay out of logs.
  console.log(JSON.stringify({ requestId: c.get('requestId'), method: c.req.method, path: c.req.path, status: c.res.status, ms: Date.now() - started }));
  if (c.res.status !== 101) c.header('x-request-id', c.get('requestId'));
});
const security = secureHeaders();
app.use('*', (c, next) => (c.req.header('upgrade') === 'websocket' ? next() : security(c, next)));
app.use('*', (c, next) =>
  c.req.header('upgrade') === 'websocket' ? next() : cors({
    origin: c.env.ALLOWED_ORIGINS.split(',').filter(Boolean),
    allowMethods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    allowHeaders: ['authorization', 'content-type', 'idempotency-key'],
    maxAge: 600,
  })(c, next));
const jsonLimit = bodyLimit({ maxSize: 64 * 1024, onError: () => { throw new ApiError(413, 'payload_too_large', 'The request is too large'); } });
const creativeJsonLimit = bodyLimit({ maxSize: 2 * 1024 * 1024, onError: () => { throw new ApiError(413, 'payload_too_large', 'The creative document is too large. Consider simplifying pages or splitting the project.'); } });
const importPaths = new Set([`${PREFIX}/admin/questions/import`]);
const isRawMemoryUpload = (path: string) =>
  (path.startsWith(`${PREFIX}/memories/media/upload-sessions/`) && path.endsWith('/content')) ||
  /^\/api\/v1\/memories\/media\/[^/]+\/variants$/.test(path);
const isCreativeJsonPath = (path: string) => path.startsWith(`${PREFIX}/creative/`) || path.startsWith(`${PREFIX}/admin/creative/`);
app.use('*', (c, next) => (isCreativeJsonPath(c.req.path) ? creativeJsonLimit(c, next) : next()));
app.use('*', (c, next) => (c.req.path === `${PREFIX}/media` || c.req.path === `${PREFIX}/admin/furniture/image` || importPaths.has(c.req.path) || isRawMemoryUpload(c.req.path) || isCreativeJsonPath(c.req.path) ? next() : jsonLimit(c, next)));
app.use(`${PREFIX}/*`, async (c, next) => {
  await limit(c.env.API_LIMITER, clientIp(c));
  await next();
});

app.get('/health', async (c) => {
  const db = await c.env.DB.prepare('SELECT 1 AS ok').first<{ ok: number }>();
  return c.json({ ok: db?.ok === 1, environment: c.env.ENVIRONMENT });
});

authRoutes(app);
googleRoutes(app);
userRoutes(app);
coupleRoutes(app);
connectRoutes(app);
questionLibraryRoutes(app);
moodRoutes(app);
letterRoutes(app);
studioRoutes(app);
interactionRoutes(app);
journeyRoutes(app);
ritualRoutes(app);
preferenceRoutes(app);
messagingRoutes(app);
togetherRoutes(app);
longDistanceRoutes(app);
dateIdeaRoutes(app);
inboxRoutes(app);
recapRoutes(app);
historyRoutes(app);
platformRoutes(app);
adminRoutes(app);
homeRoutes(app);
worldRoutes(app);
gameRoutes(app);
deenRoutes(app);
deenQuranRoutes(app);
deenDuaRoutes(app);
deenRamadanRoutes(app);
deenV2Routes(app);
deenLearningRoutes(app);
memoriesMediaRoutes(app);
memoriesRoutes(app);
memoriesAlbumRoutes(app);
memoriesScrapbookRoutes(app);
memoriesHomeRoutes(app);
creativeRoutes(app);
creativeFilmRoutes(app);
lifeCoreRoutes(app);
lifeCalendarRoutes(app);
lifeTaskRoutes(app);
lifeShoppingRoutes(app);
lifeMealRoutes(app);
lifeFinanceRoutes(app);
lifeFutureRoutes(app);
lifeTravelRoutes(app);
lifeCollabRoutes(app);
lifeSyncRoutes(app);
lifePlannerRoutes(app);
lifeAutomationRoutes(app);
lifeGroceryRoutes(app);
lifeFinancePlusRoutes(app);
lifeProjectRoutes(app);
lifeCelebrationRoutes(app);
lifeExperienceRoutes(app);
widgetRoutes(app);
academyRoutes(app);
academyImmersiveRoutes(app);
academyWorkshopRoutes(app);
// Dynamic /memories/:id routes are mounted last so they never shadow static /memories/... routes.
memoriesCrudRoutes(app);
mountPlanned(app);
app.get(`${PREFIX}/openapi.json`, (c) => c.json(openApi()));
export { docs };

app.notFound((c) => c.json({ error: { code: 'not_found', message: 'Not found', requestId: c.get('requestId') } }, 404));

app.onError((error, c) => {
  if (error instanceof ApiError) {
    return c.json({ error: { code: error.code, message: error.message, requestId: c.get('requestId'), details: error.details } }, error.status);
  }
  // Name and stack only. Error messages from the database can echo values.
  console.error(JSON.stringify({ requestId: c.get('requestId'), error: error.name, stack: error.stack?.split('\n').slice(1, 8) }));
  return c.json({ error: { code: 'internal_error', message: 'Something went wrong', requestId: c.get('requestId') } }, 500);
});

async function consumeQueue(batch: MessageBatch<PushJob | MemoryJob>, env: Env) {
  for (const message of batch.messages) {
    const body = message.body as PushJob | MemoryJob;
    try {
      if ('jobKind' in body && body.jobKind === 'memory') await processMemoryJob(env, body);
      else await deliver(env, body as PushJob);
      message.ack();
    } catch {
      message.retry({ delaySeconds: 60 });
    }
  }
}

export default {
  fetch: app.fetch,
  queue: consumeQueue,
  scheduled: async (controller, env, ctx) => {
    if (controller.cron === '0 * * * *') {
      ctx.waitUntil(Promise.all([
        sendConnectionReminders(env),
        sendDeenReminders(env).catch((error) => console.error(JSON.stringify({ job: 'deen_reminders', error: String(error) }))),
        runMemoryScheduledJobs(env).catch((error) => console.error(JSON.stringify({ job: 'memory_schedule', error: String(error) }))),
        deliverDueGifts(env).catch((error) => console.error(JSON.stringify({ job: 'creative_gift_schedule', error: String(error) }))),
        sendLifeReminders(env).catch((error) => console.error(JSON.stringify({ job: 'life_reminders', error: String(error) }))),
        runIntelligentLifeTick(env).catch((error) => console.error(JSON.stringify({ job: 'intelligent_life_tick', error: String(error) }))),
      ]));
    } else {
      ctx.waitUntil(runHousekeeping(env));
      ctx.waitUntil(runMemoryScheduledJobs(env).catch(() => undefined));
      ctx.waitUntil(deliverDueGifts(env).catch(() => undefined));
      ctx.waitUntil(ensureLifeSystemReminders(env, new Date().toISOString().slice(0, 10)).catch((error) => console.error(JSON.stringify({ job: 'life_system_reminders', error: String(error) }))));
      ctx.waitUntil(runIntelligentLifeTick(env).catch((error) => console.error(JSON.stringify({ job: 'intelligent_life_tick', error: String(error) }))));
    }
  },
} satisfies ExportedHandler<Env, PushJob | MemoryJob>;
export { consumePush } from './routes/platform';
