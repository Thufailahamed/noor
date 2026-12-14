/** Central entitlement service. The only place that decides what a user may do. */
import { entitlements, planEntitlements, revenueCatCustomers, subscriptions, usagePeriods } from '@noor/database';
import { and, eq, gt, lt, sql } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/d1';

export interface SubscriptionState {
  planId: string;
  status: 'active' | 'grace' | 'billing_retry' | 'expired' | 'refunded';
  currentPeriodEnd: number;
  graceEndsAt: number | null;
}

/**
 * Access rules: active until the paid period ends (cancelled subscriptions stay active until then),
 * grace until the store's grace deadline. Billing retry, expiry and refunds grant nothing.
 */
export function grantsAccess(s: SubscriptionState, now: number): boolean {
  if (s.status === 'active') return s.currentPeriodEnd > now;
  if (s.status === 'grace') return (s.graceEndsAt ?? 0) > now;
  return false;
}

/** Merge the free plan with every live subscription, keeping the most generous allowance. */
export async function getEntitlements(d1: D1Database, userId: string, now = Date.now()) {
  const db = drizzle(d1);
  const [subs, customer] = await db.batch([
    db.select().from(subscriptions).where(eq(subscriptions.userId, userId)),
    db.select().from(revenueCatCustomers).where(eq(revenueCatCustomers.userId, userId)),
  ]);
  const live = [...subs, ...(customer[0]?.items ?? [])].filter((s) => grantsAccess(s, now));
  const planIds = [...new Set(['free', ...live.map((s) => s.planId)])];

  const rows = await db
    .select({ planId: planEntitlements.planId, code: entitlements.code, allowance: planEntitlements.allowance })
    .from(planEntitlements)
    .innerJoin(entitlements, eq(entitlements.id, planEntitlements.entitlementId));

  const result: Record<string, number> = {};
  for (const row of rows) {
    if (planIds.includes(row.planId)) result[row.code] = Math.max(result[row.code] ?? 0, row.allowance);
  }
  return { planIds, entitlements: result };
}

/** Quotas reset on the first of each month, UTC. */
export function usageWindow(now: number): { start: number; end: number } {
  const d = new Date(now);
  return {
    start: Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1),
    end: Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1),
  };
}

/** Atomically spend quota. Returns false when the allowance is exhausted; safe under concurrency. */
export async function consume(d1: D1Database, userId: string, code: string, amount = 1, now = Date.now()) {
  if (!Number.isInteger(amount) || amount < 1) throw new RangeError('amount must be a positive integer');
  const allowance = (await getEntitlements(d1, userId, now)).entitlements[code] ?? 0;
  if (amount > allowance) return false;

  const db = drizzle(d1);
  const { start, end } = usageWindow(now);
  const updated = await db
    .insert(usagePeriods)
    .values({ userId, entitlementId: code, periodStart: start, periodEnd: end, usageCount: amount })
    .onConflictDoUpdate({
      target: [usagePeriods.userId, usagePeriods.entitlementId, usagePeriods.periodStart],
      set: { usageCount: sql`${usagePeriods.usageCount} + ${amount}` },
      setWhere: lt(usagePeriods.usageCount, allowance - amount + 1),
    })
    .returning({ used: usagePeriods.usageCount });
  return updated.length > 0;
}

/** Give back quota spent on a request that then failed. */
export async function refund(d1: D1Database, userId: string, code: string, now = Date.now()) {
  await drizzle(d1)
    .update(usagePeriods)
    .set({ usageCount: sql`${usagePeriods.usageCount} - 1` })
    .where(
      and(
        eq(usagePeriods.userId, userId),
        eq(usagePeriods.entitlementId, code),
        eq(usagePeriods.periodStart, usageWindow(now).start),
        gt(usagePeriods.usageCount, 0),
      ),
    );
}

export async function getUsage(d1: D1Database, userId: string, now = Date.now()) {
  const { start, end } = usageWindow(now);
  const rows = await drizzle(d1)
    .select({ code: usagePeriods.entitlementId, used: usagePeriods.usageCount })
    .from(usagePeriods)
    .where(and(eq(usagePeriods.userId, userId), eq(usagePeriods.periodStart, start)));
  return { periodStart: start, periodEnd: end, usage: Object.fromEntries(rows.map((r) => [r.code, r.used])) };
}
