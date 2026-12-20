import { z } from 'zod';

export const APP_CONFIG = {
  name: 'Sunnah Fit',
  slug: 'sunnah-fit',
  company: 'SynapX',
  scheme: 'sunnahfit',
  bundleIdentifier: 'com.synapx.sunnahfit',
  version: '0.1.0',
  apiBasePath: '/api/v1',
  defaultApiUrl: 'http://localhost:8787',
  defaultSiteUrl: 'http://localhost:3001',
  supportEmail: 'support@synapx.example',
  websiteUrl: 'https://sunnahfit.example',
  privacyUrl: 'https://sunnahfit.example/privacy',
  termsUrl: 'https://sunnahfit.example/terms',
  /** Temporary development prices — production must use validated store products. */
  plans: {
    monthly: { id: 'monthly', priceCents: 799, currency: 'USD', interval: 'month' },
    annual: { id: 'annual', priceCents: 3999, currency: 'USD', interval: 'year' },
    ramadanPass: { id: 'ramadan_pass', priceCents: 999, currency: 'USD', interval: 'one_time' },
  },
} as const;

const runtimeEnv = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process?.env;

export const FEATURE_FLAGS = {
  demoMode: true,
  devTools: runtimeEnv?.EXPO_PUBLIC_DEV_TOOLS !== 'false',
  oauthGoogle: false,
  oauthApple: false,
  realAiProviders: false,
  storeBilling: false,
  healthKit: false,
  healthConnect: false,
  posthog: false,
  sentry: false,
  pushNotifications: false,
  locationPrayerCalculation: false,
  localNotifications: true,
} as const;

const booleanString = z
  .union([z.boolean(), z.string()])
  .transform((value) => value === true || value === 'true' || value === '1');

export const apiEnvSchema = z.object({
  ENVIRONMENT: z.enum(['local', 'test', 'staging', 'production']).default('local'),
  ALLOWED_ORIGINS: z.string().default('http://localhost:3000,http://localhost:3001'),
  ALLOW_DEMO_AUTH: booleanString.default(false),
  SESSION_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),
  RATE_LIMIT_MAX: z.coerce.number().int().min(10).max(10_000).default(300),
  RATE_LIMIT_WINDOW_SECONDS: z.coerce.number().int().min(10).max(3600).default(60),
  AI_DEFAULT_PROVIDER: z.string().default('mock'),
  AI_DEFAULT_MODEL: z.string().default('mock-coach-v1'),
  GEMINI_API_KEY: z.string().optional(),
  OPENAI_API_KEY: z.string().optional(),
  ANTHROPIC_API_KEY: z.string().optional(),
  REVENUECAT_WEBHOOK_AUTH: z.string().optional(),
  REVENUECAT_API_KEY: z.string().optional(),
  POSTHOG_API_KEY: z.string().optional(),
  SENTRY_DSN: z.string().optional(),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_PROVIDER: z.enum(['dev', 'resend']).optional(),
  EMAIL_PROVIDER_API_KEY: z.string().optional(),
  EMAIL_FROM_ADDRESS: z.string().optional(),
  AUTH_SECRET: z.string().optional(),
  AUTH_BASE_URL: z.string().optional(),
  GOOGLE_CLIENT_ID: z.string().optional(),
  GOOGLE_CLIENT_SECRET: z.string().optional(),
  GOOGLE_IOS_CLIENT_ID: z.string().optional(),
  GOOGLE_ANDROID_CLIENT_ID: z.string().optional(),
  GOOGLE_WEB_CLIENT_ID: z.string().optional(),
  APPLE_CLIENT_ID: z.string().optional(),
  APPLE_TEAM_ID: z.string().optional(),
  APPLE_KEY_ID: z.string().optional(),
  APPLE_PRIVATE_KEY: z.string().optional(),
  APPLE_BUNDLE_ID: z.string().optional(),
  FCM_SERVER_KEY: z.string().optional(),
});

export type ApiEnvConfig = z.infer<typeof apiEnvSchema>;

export function parseApiEnv(raw: Record<string, unknown>): ApiEnvConfig {
  return apiEnvSchema.parse(raw);
}

/**
 * Demo authentication is a local/test convenience only. Production always
 * rejects it even if an environment variable is misconfigured.
 */
export function isDemoAuthAllowed(env: {
  ENVIRONMENT?: string;
  ALLOW_DEMO_AUTH?: string | boolean;
}): boolean {
  if (env.ENVIRONMENT === 'production') return false;
  return env.ALLOW_DEMO_AUTH === true || env.ALLOW_DEMO_AUTH === 'true' || env.ALLOW_DEMO_AUTH === '1';
}

export function isProduction(env: { ENVIRONMENT?: string }): boolean {
  return env.ENVIRONMENT === 'production';
}

export const publicEnvSchema = z.object({
  EXPO_PUBLIC_API_URL: z.string().url().default(APP_CONFIG.defaultApiUrl),
  EXPO_PUBLIC_DEMO_MODE: booleanString.default(true),
  EXPO_PUBLIC_DEV_TOOLS: booleanString.default(true),
});

export const API_ROUTE_PREFIXES = [
  '/health',
  '/auth',
  '/users',
  '/profile',
  '/onboarding',
  '/goals',
  '/dashboard',
  '/foods',
  '/meals',
  '/nutrition',
  '/hydration',
  '/recipes',
  '/meal-plans',
  '/exercises',
  '/workouts',
  '/workout-sessions',
  '/progress',
  '/weight',
  '/fasting',
  '/prayer',
  '/ramadan',
  '/coach',
  '/ai',
  '/subscriptions',
  '/notifications',
  '/achievements',
  '/settings',
  '/preferences',
  '/account',
  '/sync',
] as const;

export const ADMIN_ROLES = [
  'super_admin',
  'admin',
  'content_manager',
  'nutrition_editor',
  'fitness_editor',
  'support_agent',
] as const;

export type AdminRole = (typeof ADMIN_ROLES)[number];

export const ADMIN_ROLE_LABELS: Record<AdminRole, string> = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  content_manager: 'Content Manager',
  nutrition_editor: 'Nutrition Editor',
  fitness_editor: 'Fitness Editor',
  support_agent: 'Support Agent',
};

export type AdminPermission =
  | 'overview:read'
  | 'users:read'
  | 'users:write'
  | 'subscriptions:read'
  | 'revenue:read'
  | 'nutrition:read'
  | 'nutrition:write'
  | 'fitness:read'
  | 'fitness:write'
  | 'content:read'
  | 'content:write'
  | 'ai:read'
  | 'challenges:read'
  | 'challenges:write'
  | 'notifications:read'
  | 'notifications:write'
  | 'support:read'
  | 'support:write'
  | 'audit:read'
  | 'settings:read'
  | 'settings:write';

export const ADMIN_ROLE_PERMISSIONS: Record<AdminRole, AdminPermission[]> = {
  super_admin: [
    'overview:read',
    'users:read',
    'users:write',
    'subscriptions:read',
    'revenue:read',
    'nutrition:read',
    'nutrition:write',
    'fitness:read',
    'fitness:write',
    'content:read',
    'content:write',
    'ai:read',
    'challenges:read',
    'challenges:write',
    'notifications:read',
    'notifications:write',
    'support:read',
    'support:write',
    'audit:read',
    'settings:read',
    'settings:write',
  ],
  admin: [
    'overview:read',
    'users:read',
    'users:write',
    'subscriptions:read',
    'revenue:read',
    'nutrition:read',
    'fitness:read',
    'content:read',
    'content:write',
    'ai:read',
    'challenges:read',
    'challenges:write',
    'notifications:read',
    'notifications:write',
    'support:read',
    'support:write',
    'audit:read',
    'settings:read',
  ],
  content_manager: [
    'overview:read',
    'nutrition:read',
    'fitness:read',
    'content:read',
    'content:write',
    'challenges:read',
    'challenges:write',
    'notifications:read',
    'notifications:write',
  ],
  nutrition_editor: ['overview:read', 'nutrition:read', 'nutrition:write', 'content:read'],
  fitness_editor: ['overview:read', 'fitness:read', 'fitness:write', 'content:read'],
  support_agent: ['overview:read', 'users:read', 'subscriptions:read', 'support:read', 'support:write'],
};

export function hasAdminPermission(role: AdminRole, permission: AdminPermission): boolean {
  return ADMIN_ROLE_PERMISSIONS[role].includes(permission);
}
