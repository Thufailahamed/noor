import { describe, expect, it } from 'vitest';
import {
  ADMIN_ROLE_PERMISSIONS,
  ADMIN_ROLE_LABELS,
  FEATURE_FLAGS,
  hasAdminPermission,
  isDemoAuthAllowed,
  isProduction,
  parseApiEnv,
} from '../src';

describe('environment and demo isolation', () => {
  it('never allows demo auth in production even if the flag is true', () => {
    expect(isDemoAuthAllowed({ ENVIRONMENT: 'production', ALLOW_DEMO_AUTH: 'true' })).toBe(false);
    expect(isDemoAuthAllowed({ ENVIRONMENT: 'production', ALLOW_DEMO_AUTH: true })).toBe(false);
    expect(isDemoAuthAllowed({ ENVIRONMENT: 'local', ALLOW_DEMO_AUTH: 'true' })).toBe(true);
    expect(isDemoAuthAllowed({ ENVIRONMENT: 'test', ALLOW_DEMO_AUTH: true })).toBe(true);
    expect(isDemoAuthAllowed({ ENVIRONMENT: 'staging', ALLOW_DEMO_AUTH: 'false' })).toBe(false);
    expect(isProduction({ ENVIRONMENT: 'production' })).toBe(true);
  });

  it('parses API environment with safe defaults and typed numbers', () => {
    const env = parseApiEnv({ ENVIRONMENT: 'local', ALLOW_DEMO_AUTH: 'true', RATE_LIMIT_MAX: '120' });
    expect(env.ENVIRONMENT).toBe('local');
    expect(env.ALLOW_DEMO_AUTH).toBe(true);
    expect(env.RATE_LIMIT_MAX).toBe(120);
    expect(env.RATE_LIMIT_WINDOW_SECONDS).toBe(60);
    expect(env.SESSION_TTL_DAYS).toBe(30);
    expect(env.AI_DEFAULT_PROVIDER).toBe('mock');
    expect(() => parseApiEnv({ ENVIRONMENT: 'unknown' })).toThrow();
  });

  it('keeps paid integrations disabled in Phase 1 feature flags', () => {
    expect(FEATURE_FLAGS.realAiProviders).toBe(false);
    expect(FEATURE_FLAGS.storeBilling).toBe(false);
    expect(FEATURE_FLAGS.oauthGoogle).toBe(false);
    expect(FEATURE_FLAGS.oauthApple).toBe(false);
    expect(FEATURE_FLAGS.healthKit).toBe(false);
    expect(FEATURE_FLAGS.locationPrayerCalculation).toBe(false);
  });
});

describe('admin role-based access', () => {
  it('defines all six roles with permissions', () => {
    expect(Object.keys(ADMIN_ROLE_PERMISSIONS)).toHaveLength(6);
    expect(Object.values(ADMIN_ROLE_LABELS)).toContain('Super Admin');
    expect(Object.values(ADMIN_ROLE_LABELS)).toContain('Support Agent');
  });

  it('scopes permissions by role', () => {
    expect(hasAdminPermission('super_admin', 'settings:write')).toBe(true);
    expect(hasAdminPermission('admin', 'settings:write')).toBe(false);
    expect(hasAdminPermission('nutrition_editor', 'nutrition:write')).toBe(true);
    expect(hasAdminPermission('nutrition_editor', 'fitness:write')).toBe(false);
    expect(hasAdminPermission('fitness_editor', 'fitness:write')).toBe(true);
    expect(hasAdminPermission('fitness_editor', 'users:read')).toBe(false);
    expect(hasAdminPermission('support_agent', 'support:write')).toBe(true);
    expect(hasAdminPermission('support_agent', 'revenue:read')).toBe(false);
    expect(hasAdminPermission('content_manager', 'content:write')).toBe(true);
  });
});
