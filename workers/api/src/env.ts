import type { PresenceAggregator } from './wave/aggregator';
import type { PresenceHub } from './wave/hub';
import type { PresenceShard } from './wave/shard';
import type { ParticipationClaims } from './wave/tokens';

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
  IMMERSIVE_EDITOR_IDS?: string;
  IMMERSIVE_REVIEWER_IDS?: string;
  REVENUECAT_API_KEY?: string;
  REVENUECAT_PROJECT_ID?: string;
  REVENUECAT_PRODUCTS?: string;
  REVENUECAT_WEBHOOK_AUTH?: string;
  REVENUECAT_SANDBOX_REVIEW_USER_ID?: string;
  // NOOR Wave presence (Phase 4)
  PRESENCE_SHARD: DurableObjectNamespace<PresenceShard>;
  PRESENCE_AGGREGATOR: DurableObjectNamespace<PresenceAggregator>;
  PRESENCE_HUB: DurableObjectNamespace<PresenceHub>;
  WAVE_LIMITER: RateLimiter;
  /** "off" turns shared presence off everywhere without a deploy of the app. */
  WAVE_PRESENCE?: string;
  /** HMAC key for participation tokens, at least 32 characters. Required outside local and test. */
  WAVE_TOKEN_SECRET?: string;
  /** Bearer token for /api/v1/wave/admin/*. Unset means those routes do not exist. */
  WAVE_ADMIN_TOKEN?: string;
  /** Lets load tests mint synthetic identities. Refused in production whatever its value. */
  WAVE_SYNTHETIC_KEY?: string;
}

export type AppEnv = {
  Bindings: Env;
  Variables: { requestId: string; userId: string; sessionFamilyId: string; claims: ParticipationClaims };
};
