import type { PushJob } from '@noor-together/notifications';
import type { CoupleChannel } from '@noor-together/realtime';

export interface MemoryJob {
  jobKind: 'memory';
  kind: 'capsule_ready' | 'export' | 'cleanup';
  id: string;
  coupleId?: string;
}

export interface RateLimiter {
  limit(options: { key: string }): Promise<{ success: boolean }>;
}

export interface Env {
  DB: D1Database;
  MEDIA: R2Bucket;
  COUPLE_CHANNEL: DurableObjectNamespace<CoupleChannel>;
  PUSH_QUEUE?: Queue<PushJob>;
  MEMORY_QUEUE?: Queue<MemoryJob>;
  AUTH_LIMITER: RateLimiter;
  API_LIMITER: RateLimiter;
  JOIN_LIMITER: RateLimiter;
  ENVIRONMENT: 'local' | 'staging' | 'production' | 'test';
  ALLOWED_ORIGINS: string;
  INVITE_BASE_URL: string;
  REQUIRE_VERIFIED_EMAIL: string;
  EXPO_PUSH_ENABLED?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_REDIRECT_URI?: string;
  APPLE_BUNDLE_ID?: string;
  RESEND_API_KEY?: string;
  EMAIL_FROM?: string;
  REVENUECAT_WEBHOOK_AUTH?: string;
  REVENUECAT_PRODUCTS?: string;
  // Optional Quran Foundation Content API credentials for live recitation metadata and tafsir.
  QF_CLIENT_ID?: string;
  QF_CLIENT_SECRET?: string;
  QF_ENVIRONMENT?: 'prelive' | 'production';
  QF_SCOPE?: string;
}

export type AppEnv = {
  Bindings: Env;
  Variables: { requestId: string; userId: string; familyId: string; coupleId: string; partnerId: string | null };
};
