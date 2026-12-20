import type { ApiEnvConfig } from '@sunnahfit/config';

export interface RateLimiterBinding {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface Env {
  DB: D1Database;
  CACHE?: KVNamespace;
  MEDIA?: R2Bucket;
  API_LIMITER?: RateLimiterBinding;
  AUTH_LIMITER?: RateLimiterBinding;
  ENVIRONMENT?: string;
  ALLOWED_ORIGINS?: string;
  ALLOW_DEMO_AUTH?: string;
  SESSION_TTL_DAYS?: string;
  RATE_LIMIT_MAX?: string;
  RATE_LIMIT_WINDOW_SECONDS?: string;
  AI_DEFAULT_PROVIDER?: string;
  AI_DEFAULT_MODEL?: string;
  GEMINI_API_KEY?: string;
  OPENAI_API_KEY?: string;
  ANTHROPIC_API_KEY?: string;
  REVENUECAT_WEBHOOK_AUTH?: string;
  REVENUECAT_API_KEY?: string;
  POSTHOG_API_KEY?: string;
  SENTRY_DSN?: string;
  RESEND_API_KEY?: string;
  EMAIL_PROVIDER?: string;
  EMAIL_PROVIDER_API_KEY?: string;
  EMAIL_FROM_ADDRESS?: string;
  AUTH_SECRET?: string;
  AUTH_BASE_URL?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_IOS_CLIENT_ID?: string;
  GOOGLE_ANDROID_CLIENT_ID?: string;
  GOOGLE_WEB_CLIENT_ID?: string;
  APPLE_CLIENT_ID?: string;
  APPLE_TEAM_ID?: string;
  APPLE_KEY_ID?: string;
  APPLE_PRIVATE_KEY?: string;
  APPLE_BUNDLE_ID?: string;
  FCM_SERVER_KEY?: string;
  [key: string]: unknown;
}

export type AppEnv = {
  Bindings: Env;
  Variables: {
    requestId: string;
    config: ApiEnvConfig;
    userId: string;
    sessionId: string;
    isDemo: boolean;
    sessionCreatedAt: number;
  };
};
