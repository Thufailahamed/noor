import { revenueCatCustomers, users, type RevenueCatSubscription } from '@noor/database';
import { eq, lt, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';
import { z } from 'zod';
import type { Env } from '../env';
import { ApiError } from '../http';

const productMap = z.record(z.string().min(1), z.enum(['premium_month', 'premium_year']));
const pageSchema = z.object({
  items: z.array(z.object({
    product_id: z.string().nullable(),
    store: z.string(),
    environment: z.enum(['sandbox', 'production']),
    status: z.string(),
    gives_access: z.boolean(),
    current_period_ends_at: z.number().int().nullable(),
    ends_at: z.number().int().nullable(),
    auto_renewal_status: z.string(),
  })),
  next_page: z.string().nullable(),
});

export function revenueCatConfig(env: Env) {
  if (!env.REVENUECAT_API_KEY || !env.REVENUECAT_PROJECT_ID || !env.REVENUECAT_PRODUCTS || !env.REVENUECAT_WEBHOOK_AUTH) return null;
  try {
    const products = productMap.parse(JSON.parse(env.REVENUECAT_PRODUCTS));
    if (!Object.keys(products).length) return null;
    return { key: env.REVENUECAT_API_KEY, projectId: env.REVENUECAT_PROJECT_ID, products };
  } catch {
    return null;
  }
}

function unavailable() {
  return new ApiError(503, 'billing_unavailable', 'Subscription status could not be checked. Try again shortly.');
}

async function fetchSubscriptions(
  config: NonNullable<ReturnType<typeof revenueCatConfig>>,
  userId: string,
  environment: 'production' | 'sandbox',
  allowTestStore: boolean,
) {
  const origin = 'https://api.revenuecat.com';
  const path = `/v2/projects/${encodeURIComponent(config.projectId)}/customers/${encodeURIComponent(userId)}/subscriptions`;
  const first = new URL(path, origin);
  first.searchParams.set('environment', environment);
  first.searchParams.set('limit', '100');
  let next: URL | null = first;
  const items: RevenueCatSubscription[] = [];
  const signal = AbortSignal.timeout(8_000);

  try {
    while (next) {
      const response = await fetch(next, {
        headers: { authorization: `Bearer ${config.key}` },
        // Workers reject redirect: 'error' without a compatibility flag. A redirect comes back as a 3xx and fails below.
        redirect: 'manual',
        signal,
      });
      if (next === first && response.status === 404) return [];
      if (!response.ok) throw unavailable();

      const page = pageSchema.parse(await response.json());
      for (const sub of page.items) {
        const planId = sub.product_id && Object.hasOwn(config.products, sub.product_id) && config.products[sub.product_id];
        if (!planId || sub.environment !== environment) continue;
        const provider = sub.store === 'app_store' ? 'apple'
          : sub.store === 'play_store' ? 'google'
          : allowTestStore ? 'test_store' : null;
        if (!provider) continue;

        const currentPeriodEnd = sub.ends_at ?? sub.current_period_ends_at ?? 0;
        const status = sub.gives_access ? (sub.status === 'in_grace_period' ? 'grace' : 'active')
          : sub.status === 'in_billing_retry' ? 'billing_retry' : 'expired';
        items.push({
          planId,
          provider,
          status,
          autoRenew: ['will_renew', 'will_change_product', 'has_already_renewed'].includes(sub.auto_renewal_status),
          currentPeriodEnd,
          graceEndsAt: status === 'grace' ? sub.current_period_ends_at : null,
        });
      }
      next = page.next_page ? new URL(page.next_page, origin) : null;
      if (next && (next.origin !== origin || next.pathname !== path)) throw unavailable();
      next?.searchParams.set('environment', environment);
    }
    return items;
  } catch {
    throw unavailable();
  }
}

/** Every delivery reads current provider state. A slower, earlier read cannot overwrite a newer snapshot. */
export async function syncRevenueCat(env: Env, userId: string) {
  const config = revenueCatConfig(env);
  if (!config) throw unavailable();
  const db = drizzle(env.DB);
  const checkedAt = Date.now();
  const production = env.ENVIRONMENT === 'production';
  const sandbox = !production || userId === env.REVENUECAT_SANDBOX_REVIEW_USER_ID;
  const items = await fetchSubscriptions(config, userId, sandbox ? 'sandbox' : 'production', !production);

  // The INSERT SELECT also handles an account deleted while RevenueCat was responding.
  await db.insert(revenueCatCustomers)
    .select(db.select({
      userId: users.id,
      items: sql<string>`${JSON.stringify(items)}`.as('items'),
      checkedAt: sql<number>`${checkedAt}`.as('checked_at'),
    }).from(users).where(eq(users.id, userId)))
    .onConflictDoUpdate({
      target: revenueCatCustomers.userId,
      set: { items, checkedAt },
      setWhere: lt(revenueCatCustomers.checkedAt, checkedAt),
    });
}
