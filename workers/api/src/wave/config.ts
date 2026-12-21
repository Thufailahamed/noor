/**
 * Presence configuration. Defaults live here; operators can override the tunable numbers through the `wave:config`
 * key in the CACHE KV namespace without a deploy (docs/wave/PHASE_4_OPERATIONS.md). Anything that would weaken
 * privacy is clamped: thresholds never go below their floors, whatever KV says.
 */
import { MAX_SESSION_MINUTES, PRESENCE_PROTOCOL, type PresencePublicConfig } from '@noor/validation';
import { z } from 'zod';

export interface PresenceConfig {
  enabled: boolean;
  heartbeatMs: number;
  foregroundGraceMs: number;
  screenFreeLeaseMs: number;
  maxSessionMinutes: number;
  /** Shards hold their changes this long before reporting upward. */
  shardFlushMs: number;
  /** Aggregators forward at most this often. */
  groupFlushMs: number;
  /** The public snapshot is rebuilt at most this often. */
  globalUpdateMs: number;
  /** A reporter silent for longer than this is treated as failed, and its counts are dropped. */
  staleAfterMs: number;
  /** Reporters with something to report still report this often, so silence means failure. */
  keepaliveMs: number;
  maxSnapshotAgeMs: number;
  thresholds: {
    /** Distinct participants before the worldwide number is shown at all. */
    global: number;
    /** Before a wave's own worldwide count is shown. */
    wave: number;
    /** Before a region is shown. */
    region: number;
    /** Before a category inside a region is shown. */
    category: number;
    /** A region that is shown stays shown until it falls below `region`; it first appears at `region + hysteresis`. */
    hysteresis: number;
  };
  /** Regions never shown on their own, whatever their size. Counted in the worldwide number only. */
  suppressedRegions: string[];
  limits: {
    /** Active sessions one participant may have across devices. */
    sessionsPerParticipant: number;
    /** Joins one participant may make in ten minutes. */
    joinsPer10Min: number;
    /** Fewest milliseconds between two renewals of one session. */
    minRenewMs: number;
    /** WebSocket connections one hub accepts before it sheds load. */
    socketsPerHub: number;
    /** Messages one socket may send per minute. */
    messagesPerMinute: number;
  };
}

export const DEFAULT_CONFIG: PresenceConfig = {
  enabled: true,
  heartbeatMs: 45_000,
  foregroundGraceMs: 150_000,
  screenFreeLeaseMs: 20 * 60_000,
  maxSessionMinutes: MAX_SESSION_MINUTES,
  shardFlushMs: 5_000,
  groupFlushMs: 3_000,
  globalUpdateMs: 10_000,
  staleAfterMs: 3 * 60_000,
  keepaliveMs: 60_000,
  maxSnapshotAgeMs: 10 * 60_000,
  thresholds: { global: 10, wave: 10, region: 20, category: 20, hysteresis: 5 },
  suppressedRegions: [],
  limits: { sessionsPerParticipant: 5, joinsPer10Min: 20, minRenewMs: 10_000, socketsPerHub: 10_000, messagesPerMinute: 30 },
};

/** Floors no override can go below. */
const FLOOR = { global: 5, wave: 5, region: 20, category: 20, hysteresis: 0 };

const overrideSchema = z
  .object({
    enabled: z.boolean(),
    heartbeatMs: z.number().int().min(15_000).max(300_000),
    foregroundGraceMs: z.number().int().min(30_000).max(900_000),
    screenFreeLeaseMs: z.number().int().min(60_000).max(60 * 60_000),
    maxSessionMinutes: z.number().int().min(10).max(MAX_SESSION_MINUTES),
    shardFlushMs: z.number().int().min(1_000).max(60_000),
    groupFlushMs: z.number().int().min(500).max(60_000),
    globalUpdateMs: z.number().int().min(2_000).max(120_000),
    staleAfterMs: z.number().int().min(60_000).max(30 * 60_000),
    keepaliveMs: z.number().int().min(15_000).max(10 * 60_000),
    maxSnapshotAgeMs: z.number().int().min(60_000).max(60 * 60_000),
    thresholds: z
      .object({ global: z.number().int(), wave: z.number().int(), region: z.number().int(), category: z.number().int(), hysteresis: z.number().int().min(0).max(100) })
      .partial(),
    suppressedRegions: z.array(z.string().max(40)).max(20),
    limits: z
      .object({
        sessionsPerParticipant: z.number().int().min(1).max(20),
        joinsPer10Min: z.number().int().min(2).max(200),
        minRenewMs: z.number().int().min(1_000).max(120_000),
        socketsPerHub: z.number().int().min(100).max(32_000),
        messagesPerMinute: z.number().int().min(5).max(600),
      })
      .partial(),
  })
  .partial();

/** Merges an operator override over the defaults. Invalid overrides are ignored whole, never half applied. */
export function mergeConfig(raw: unknown): PresenceConfig {
  const parsed = overrideSchema.safeParse(raw);
  if (!parsed.success) return DEFAULT_CONFIG;
  const o = parsed.data;
  const t = { ...DEFAULT_CONFIG.thresholds, ...o.thresholds };
  return {
    ...DEFAULT_CONFIG,
    ...o,
    thresholds: {
      global: Math.max(FLOOR.global, t.global),
      wave: Math.max(FLOOR.wave, t.wave),
      region: Math.max(FLOOR.region, t.region),
      category: Math.max(FLOOR.category, t.category),
      hysteresis: Math.max(FLOOR.hysteresis, t.hysteresis),
    },
    limits: { ...DEFAULT_CONFIG.limits, ...o.limits },
    suppressedRegions: o.suppressedRegions ?? DEFAULT_CONFIG.suppressedRegions,
  };
}

export const CONFIG_KEY = 'wave:config';
const CACHE_MS = 60_000;
let cached: { at: number; config: PresenceConfig } | null = null;

/** Reads the override at most once a minute per isolate. KV failures fall back to the defaults. */
export async function loadConfig(kv: KVNamespace | undefined, now = Date.now()): Promise<PresenceConfig> {
  if (cached && now - cached.at < CACHE_MS) return cached.config;
  let raw: unknown;
  try {
    raw = kv ? await kv.get(CONFIG_KEY, 'json') : null;
  } catch {
    raw = null;
  }
  const config = raw ? mergeConfig(raw) : DEFAULT_CONFIG;
  cached = { at: now, config };
  return config;
}

/** For tests: forget the cached override. */
export const resetConfigCache = () => {
  cached = null;
};

export const publicConfig = (c: PresenceConfig, enabled: boolean): PresencePublicConfig => ({
  protocol: PRESENCE_PROTOCOL,
  enabled: enabled && c.enabled,
  heartbeatMs: c.heartbeatMs,
  foregroundGraceMs: c.foregroundGraceMs,
  screenFreeLeaseMs: c.screenFreeLeaseMs,
  maxSessionMinutes: c.maxSessionMinutes,
  globalUpdateMs: c.globalUpdateMs,
  maxSnapshotAgeMs: c.maxSnapshotAgeMs,
  thresholds: { global: c.thresholds.global, wave: c.thresholds.wave, region: c.thresholds.region, category: c.thresholds.category },
});

/**
 * How participants are spread over shards. Each map version fixes a shard count. Sessions remember the map version
 * they were made under, so raising the count (a new version) never strands a running session: old shards drain as
 * their sessions end, within MAX_SESSION_MINUTES. See "Splitting shards" in docs/wave/PHASE_4_SCALING.md.
 */
export const SHARD_MAPS: Readonly<Record<number, { shards: number; groupSize: number }>> = {
  1: { shards: 32, groupSize: 8 },
};
export const CURRENT_SHARD_MAP = 1;
/** Realtime fan-out objects. Clients pick one at random; each holds up to `limits.socketsPerHub`. */
export const HUB_COUNT = 16;
