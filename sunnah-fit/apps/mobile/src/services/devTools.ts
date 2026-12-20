import type { MembershipTier } from '@sunnahfit/shared';

/**
 * Development tools are only available when the build is a development build
 * AND the explicit public flag is not disabled. Production builds never expose
 * simulated entitlements or destructive demo controls.
 */
export function isDevToolsAvailable(isDevBuild: boolean, envFlag: string | undefined): boolean {
  return isDevBuild && envFlag !== 'false';
}

/**
 * Resolves the effective UI tier. A locally simulated tier can never apply
 * outside development builds; production entitlement must come from a
 * validated server/store record.
 */
export function resolveUiTier(
  baseTier: MembershipTier,
  simulatedTier: MembershipTier,
  devToolsEnabled: boolean,
): MembershipTier {
  return devToolsEnabled ? simulatedTier : baseTier;
}

export function isPremiumTier(tier: MembershipTier): boolean {
  return tier !== 'free';
}

export function canUseDemoTools(environment: string, allowDemoAuth: boolean): boolean {
  return environment !== 'production' && allowDemoAuth;
}
