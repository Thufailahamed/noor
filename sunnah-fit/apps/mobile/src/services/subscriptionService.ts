import {
  SUBSCRIPTION_PLANS,
  type MembershipTier,
  type SubscriptionPlan,
  type SubscriptionState,
} from '@sunnahfit/shared';
import { resolveUiTier, isPremiumTier } from './devTools';

export type PurchaseResult =
  | { status: 'unavailable'; code: 'BILLING_NOT_CONFIGURED'; message: string }
  | { status: 'purchased'; tier: MembershipTier; validatedBy: 'store' | 'server' };

export interface SubscriptionService {
  getPlans(): Promise<SubscriptionPlan[]>;
  getCurrent(): Promise<SubscriptionState>;
  purchase(planId: MembershipTier): Promise<PurchaseResult>;
  restore(): Promise<PurchaseResult>;
  getEntitlementTier(): Promise<MembershipTier>;
}

export interface PreviewSubscriptionOptions {
  /** Base tier from a validated server/store record. Always Free in this phase. */
  baseTier?: MembershipTier;
  /** Development-only UI simulation; ignored when devToolsEnabled is false. */
  simulatedTier?: MembershipTier;
  devToolsEnabled: boolean;
  isDemo?: boolean;
}

/**
 * Phase 2 subscription service. It exposes the real plan catalogue and the
 * entitlement interface, but purchases/restores always return a typed
 * unavailable result instead of faking success.
 */
export function createPreviewSubscriptionService(options: PreviewSubscriptionOptions): SubscriptionService {
  const baseTier = options.baseTier ?? 'free';
  return {
    async getPlans() {
      return SUBSCRIPTION_PLANS;
    },
    async getCurrent() {
      const tier = resolveUiTier(baseTier, options.simulatedTier ?? 'free', options.devToolsEnabled);
      return {
        tier,
        status: 'active',
        provider: 'demo',
        autoRenew: false,
        isSimulated: true,
      };
    },
    async purchase() {
      return {
        status: 'unavailable',
        code: 'BILLING_NOT_CONFIGURED',
        message:
          'Store purchases are not connected yet. No payment was taken and no premium entitlement was granted.',
      };
    },
    async restore() {
      return {
        status: 'unavailable',
        code: 'BILLING_NOT_CONFIGURED',
        message: 'Store billing is not connected yet, so there are no purchases to restore.',
      };
    },
    async getEntitlementTier() {
      return resolveUiTier(baseTier, options.simulatedTier ?? 'free', options.devToolsEnabled);
    },
  };
}

export function isEntitled(tier: MembershipTier): boolean {
  return isPremiumTier(tier);
}

export function annualSavingsPercent(monthlyCents: number, annualCents: number): number {
  const fullYear = monthlyCents * 12;
  if (fullYear <= 0) return 0;
  return Math.max(0, Math.round(((fullYear - annualCents) / fullYear) * 100));
}
