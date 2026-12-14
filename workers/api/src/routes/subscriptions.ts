import { timingSafeEqual } from 'node:crypto';
import { revenueCatCustomers, subscriptionPlans, subscriptions as subs, users } from '@noor/database';
import { desc, eq, inArray } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import { getEntitlements, getUsage } from '../billing/entitlements';
import { revenueCatConfig, syncRevenueCat } from '../billing/revenuecat';
import type { AppEnv } from '../env';
import { ApiError, rateLimit, readBody } from '../http';

export const subscriptions = new Hono<AppEnv>();

subscriptions.get('/plans', async (c) => {
  const config = revenueCatConfig(c.env);
  const plans = await drizzle(c.env.DB).select().from(subscriptionPlans).where(eq(subscriptionPlans.active, true));
  const purchasable = new Set<string>(Object.values(config?.products ?? {}));
  return c.json({
    plans,
    purchasingAvailable: plans.some((plan) => purchasable.has(plan.id)),
  });
});

subscriptions.get('/current', requireUser, async (c) => {
  const db = drizzle(c.env.DB);
  const userId = c.get('userId');
  const [legacy, customer] = await db.batch([
    db.select({
      planId: subs.planId,
      provider: subs.provider,
      status: subs.status,
      autoRenew: subs.autoRenew,
      currentPeriodEnd: subs.currentPeriodEnd,
    }).from(subs).where(eq(subs.userId, userId)).orderBy(desc(subs.currentPeriodEnd)),
    db.select().from(revenueCatCustomers).where(eq(revenueCatCustomers.userId, userId)),
  ]);
  const items = [...legacy, ...(customer[0]?.items ?? [])].sort((a, b) => b.currentPeriodEnd - a.currentPeriodEnd);
  return c.json({ items });
});

subscriptions.get('/entitlements', requireUser, async (c) =>
  c.json(await getEntitlements(c.env.DB, c.get('userId'))),
);

subscriptions.get('/usage', requireUser, async (c) => c.json(await getUsage(c.env.DB, c.get('userId'))));

for (const path of ['/verify', '/restore']) {
  subscriptions.post(
    path,
    requireUser,
    rateLimit((c) => c.env.AUTH_LIMITER, (c) => `billing:${c.get('userId')}`),
    async (c) => {
      if (!revenueCatConfig(c.env)) throw new ApiError(501, 'not_available', 'Purchases are not configured');
      const userId = c.get('userId');
      await syncRevenueCat(c.env, userId);
      return c.json(await getEntitlements(c.env.DB, userId));
    },
  );
}

const webhook = z.object({
  event: z.object({
    type: z.string(),
    environment: z.string().optional(),
    app_user_id: z.string().optional(),
    original_app_user_id: z.string().optional(),
    aliases: z.array(z.string()).default([]),
    transferred_from: z.array(z.string()).default([]),
    transferred_to: z.array(z.string()).default([]),
  }),
});

subscriptions.post('/webhook', async (c) => {
  const secret = c.env.REVENUECAT_WEBHOOK_AUTH;
  if (!secret || !revenueCatConfig(c.env)) throw new ApiError(503, 'billing_unavailable', 'Billing is not configured');
  const expected = Buffer.from(secret);
  const received = Buffer.from(c.req.header('authorization') ?? '');
  if (expected.length !== received.length || !timingSafeEqual(expected, received)) {
    throw new ApiError(401, 'unauthorized', 'Invalid webhook authorization');
  }

  const { event } = await readBody(c, webhook);
  if (event.type === 'TEST') {
    return c.json({ ok: true });
  }
  const ids = [...new Set([
    event.app_user_id, event.original_app_user_id, ...event.aliases, ...event.transferred_from, ...event.transferred_to,
  ].filter((id): id is string => typeof id === 'string' && z.uuid().safeParse(id).success))].filter(
    (id) => c.env.ENVIRONMENT !== 'production' || event.environment !== 'SANDBOX' || id === c.env.REVENUECAT_SANDBOX_REVIEW_USER_ID,
  );
  const db = drizzle(c.env.DB);
  // Resolve only local accounts. RevenueCat's anonymous IDs and accounts from another environment are ignored.
  for (let offset = 0; offset < ids.length; offset += 50) {
    const accounts = await db.select({ id: users.id }).from(users).where(inArray(users.id, ids.slice(offset, offset + 50)));
    await Promise.all(accounts.map(({ id }) => syncRevenueCat(c.env, id)));
  }
  return c.json({ ok: true });
});
