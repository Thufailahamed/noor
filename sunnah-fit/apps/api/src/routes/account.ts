import { Hono } from 'hono';
import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import {
  achievements,
  notifications,
  subscriptions,
  userAchievements,
} from '@sunnahfit/database';
import {
  SUBSCRIPTION_PLANS,
  type Achievement,
  type MembershipTier,
  type NotificationItem,
  type SubscriptionState,
  type UserAchievement,
} from '@sunnahfit/shared';
import {
  notificationReadSchema,
  subscriptionSelectSchema,
} from '@sunnahfit/validation';
import { ApiError, ok, parseJson } from '../http';
import type { AppEnv } from '../env';
import { getDb, requireAuth } from '../auth';

export const subscriptionsRoute = new Hono<AppEnv>();
subscriptionsRoute.use('*', requireAuth);

subscriptionsRoute.get('/plans', (c) => ok(c, SUBSCRIPTION_PLANS));

subscriptionsRoute.get('/current', async (c) => {
  const db = getDb(c.env);
  const rows = await db
    .select()
    .from(subscriptions)
    .where(eq(subscriptions.userId, c.get('userId')))
    .orderBy(desc(subscriptions.updatedAt))
    .limit(1)
    .all();
  const row = rows[0];
  const state: SubscriptionState = row
    ? {
        tier: row.plan as MembershipTier,
        status: row.status,
        provider: row.provider,
        currentPeriodEnd: row.currentPeriodEnd ? new Date(row.currentPeriodEnd).toISOString() : undefined,
        autoRenew: row.autoRenew,
        isSimulated: row.provider === 'demo',
      }
    : {
        tier: 'free',
        status: 'active',
        provider: 'none',
        autoRenew: false,
        isSimulated: true,
      };
  return ok(c, state);
});

subscriptionsRoute.post('/select', async (c) => {
  await parseJson(c, subscriptionSelectSchema);
  throw new ApiError(
    501,
    'BILLING_NOT_CONFIGURED',
    'Store purchases are not connected in Phase 1. No payment was taken and no entitlement was granted.',
  );
});

subscriptionsRoute.post('/restore', () => {
  throw new ApiError(
    501,
    'BILLING_NOT_CONFIGURED',
    'Store purchases are not connected in Phase 1, so there is nothing to restore.',
  );
});

export const notificationsRoute = new Hono<AppEnv>();
notificationsRoute.use('*', requireAuth);

notificationsRoute.get('/', async (c) => {
  const db = getDb(c.env);
  const rows = await db
    .select()
    .from(notifications)
    .where(eq(notifications.userId, c.get('userId')))
    .orderBy(desc(notifications.createdAt))
    .limit(50)
    .all();
  const items: NotificationItem[] = rows.map((row) => ({
    id: row.id,
    title: row.title,
    body: row.body,
    category: row.category,
    createdAt: new Date(row.createdAt).toISOString(),
    readAt: row.readAt ? new Date(row.readAt).toISOString() : undefined,
    isSample: true,
  }));
  return ok(c, items);
});

notificationsRoute.post('/read', async (c) => {
  const input = await parseJson(c, notificationReadSchema);
  const db = getDb(c.env);
  const userId = c.get('userId');
  const now = Date.now();
  const base = and(eq(notifications.userId, userId), isNull(notifications.readAt));
  if (!input.all && (!input.ids || input.ids.length === 0)) {
    return ok(c, { updated: 0 });
  }
  const whereClause =
    input.all || !input.ids || input.ids.length === 0
      ? base
      : and(base, inArray(notifications.id, input.ids));
  const result = await db.update(notifications).set({ readAt: now }).where(whereClause).run();
  return ok(c, { updated: Number(result.meta.changes ?? 0) });
});

export const achievementsRoute = new Hono<AppEnv>();
achievementsRoute.use('*', requireAuth);

achievementsRoute.get('/', async (c) => {
  const db = getDb(c.env);
  const userId = c.get('userId');
  const [achievementRows, userRows] = await Promise.all([
    db.select().from(achievements).all(),
    db.select().from(userAchievements).where(eq(userAchievements.userId, userId)).all(),
  ]);
  const progressByAchievement = new Map(userRows.map((row) => [row.achievementId, row]));
  return ok(
    c,
    achievementRows.map((row) => {
      const achievement: Achievement = {
        id: row.id,
        slug: row.slug,
        title: row.title,
        description: row.description,
        category: row.category,
        icon: row.icon,
        threshold: row.threshold,
      };
      const progressRow = progressByAchievement.get(row.id);
      const progress: UserAchievement = {
        achievementId: row.id,
        unlockedAt: progressRow?.unlockedAt ? new Date(progressRow.unlockedAt).toISOString() : undefined,
        progress: progressRow?.progress ?? 0,
        target: row.threshold,
      };
      return { achievement, progress };
    }),
  );
});
