/**
 * The only place that decides paid access.
 * A subscription belongs to its buyer and covers the spouse only while the two are linked, so unlinking,
 * expiry and refunds all take effect on the next request with nothing to clean up.
 */
import type { EntitlementCode } from '@noor-together/types';
import type { MiddlewareHandler } from 'hono';
import type { AppEnv, Env } from '../env';
import { membershipOf } from './couple';
import { all } from './db';
import { ApiError } from './http';

export async function entitlementsFor(env: Env, userId: string, now = Date.now()): Promise<EntitlementCode[]> {
  const partner = (await membershipOf(env, userId))?.partnerId ?? userId;
  const rows = await all<{ entitlements: string }>(env,
    `SELECT p.entitlements FROM subscriptions s JOIN subscription_products p ON p.id=s.product_id
     WHERE s.user_id IN (?1,?2) AND s.status IN ('active','grace') AND s.period_end>?3
     UNION ALL SELECT json_array(code) FROM entitlements WHERE user_id IN (?1,?2) AND (expires_at IS NULL OR expires_at>?3)`,
    userId, partner, now);
  return [...new Set(rows.flatMap((r) => JSON.parse(r.entitlements) as EntitlementCode[]))];
}

export const requireEntitlement = (code: EntitlementCode): MiddlewareHandler<AppEnv> => async (c, next) => {
  if (!(await entitlementsFor(c.env, c.get('userId'))).includes(code)) {
    throw new ApiError(402, 'entitlement_required', 'This is part of NOOR Together Plus');
  }
  await next();
};
