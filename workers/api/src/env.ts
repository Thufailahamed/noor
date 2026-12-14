export interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface Env {
  DB: D1Database;
  CACHE: KVNamespace;
  MEDIA: R2Bucket;
  AUTH_LIMITER: RateLimiter;
  API_LIMITER: RateLimiter;
  ENVIRONMENT: 'local' | 'staging' | 'production' | 'test';
  ALLOWED_ORIGINS: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_REDIRECT_URI?: string;
  QF_ENVIRONMENT: 'prelive' | 'production';
  QF_CLIENT_ID?: string;
  QF_CLIENT_SECRET?: string;
  QF_SCOPE?: string;
  /** Without it, AI Study answers 503. */
  ANTHROPIC_API_KEY?: string;
  REVENUECAT_API_KEY?: string;
  REVENUECAT_PROJECT_ID?: string;
  REVENUECAT_PRODUCTS?: string;
  REVENUECAT_WEBHOOK_AUTH?: string;
  REVENUECAT_SANDBOX_REVIEW_USER_ID?: string;
}

export type AppEnv = {
  Bindings: Env;
  Variables: { requestId: string; userId: string; sessionFamilyId: string };
};
