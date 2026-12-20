/**
 * NOOR Wave presence protocol (Phase 4), shared by the API worker and the mobile app.
 *
 * Everything that crosses the network about anonymous participation is defined here once: which waves exist, the
 * coarse regions that are the finest place ever shared, the request bodies, the public snapshot and its deltas, and
 * the realtime messages. Both sides validate with these schemas, so a field that is not here cannot be sent.
 *
 * Nothing here describes a person. A public snapshot holds only rounded counts of groups that met the privacy
 * thresholds on the server. See docs/wave/PHASE_4_PRESENCE.md.
 */
import { z } from 'zod';

/** Bumped when a message changes in a way an older client cannot read. */
export const PRESENCE_PROTOCOL = 1;

export const WAVE_IDS = [
  'fajr-awakening',
  'dhuhr',
  'asr',
  'maghrib',
  'isha',
  'morning-adhkar',
  'evening-adhkar',
  'post-salah-dhikr',
  'global-quran',
  'friday-kahf',
  'quran-listening',
  'physical-mushaf',
  'tahajjud',
  'qiyam-reflection',
  'night-dua',
  'ramadan',
  'suhoor',
  'iftar',
  'taraweeh',
  'last-ten-nights',
  'dhul-hijjah',
  'arafah',
  'silent-sanctuary',
  'private-dua',
  'quiet-reflection',
] as const;
export type PresenceWaveId = (typeof WAVE_IDS)[number];

/** Coarse parts of the world. Worked out on the device from the chosen prayer place's country, never from GPS. */
export const REGION_BUCKETS = [
  'north-america',
  'latin-america',
  'western-europe',
  'eastern-europe',
  'north-africa',
  'west-africa',
  'east-africa',
  'southern-africa',
  'middle-east',
  'central-asia',
  'south-asia',
  'southeast-asia',
  'east-asia',
  'oceania',
] as const;
export type PresenceRegion = (typeof REGION_BUCKETS)[number];

/**
 * Approved centre of each region, as [latitude, longitude]. A beacon is drawn here. It is a fixed point chosen for
 * the map, never an average of where participants are.
 */
export const REGION_CENTROIDS: Readonly<Record<PresenceRegion, readonly [number, number]>> = {
  'north-america': [42, -100],
  'latin-america': [-12, -60],
  'western-europe': [48, 7],
  'eastern-europe': [51, 32],
  'north-africa': [27, 13],
  'west-africa': [9, 0],
  'east-africa': [3, 37],
  'southern-africa': [-23, 25],
  'middle-east': [27, 45],
  'central-asia': [42, 66],
  'south-asia': [23, 78],
  'southeast-asia': [5, 107],
  'east-asia': [37, 117],
  oceania: [-25, 140],
};

/** Public kinds of participation. Wider than waves, so that more groups reach the privacy threshold. */
export const PRESENCE_CATEGORIES = ['salah', 'fajr', 'quran', 'kahf', 'tahajjud', 'adhkar', 'ramadan', 'seasonal', 'silent'] as const;
export type PresenceCategory = (typeof PRESENCE_CATEGORIES)[number];

/**
 * The public category of each wave. Null means the wave is never part of public participation: a private dua stays
 * private whatever the person's settings say.
 */
export const WAVE_CATEGORY: Readonly<Record<PresenceWaveId, PresenceCategory | null>> = {
  'fajr-awakening': 'fajr',
  dhuhr: 'salah',
  asr: 'salah',
  maghrib: 'salah',
  isha: 'salah',
  'morning-adhkar': 'adhkar',
  'evening-adhkar': 'adhkar',
  'post-salah-dhikr': 'adhkar',
  'global-quran': 'quran',
  'friday-kahf': 'kahf',
  'quran-listening': 'quran',
  'physical-mushaf': 'quran',
  tahajjud: 'tahajjud',
  'qiyam-reflection': 'tahajjud',
  'night-dua': 'tahajjud',
  ramadan: 'ramadan',
  suhoor: 'ramadan',
  iftar: 'ramadan',
  taraweeh: 'ramadan',
  'last-ten-nights': 'ramadan',
  'dhul-hijjah': 'seasonal',
  arafah: 'seasonal',
  'silent-sanctuary': 'silent',
  'private-dua': null,
  'quiet-reflection': 'silent',
};

export const isPublicWave = (wave: PresenceWaveId): boolean => WAVE_CATEGORY[wave] !== null;

/**
 * How a joined session may be counted.
 * - region: in the worldwide count, its wave's count, and its coarse region.
 * - global: in the worldwide count and its wave's count only. No place is sent.
 * A private session never reaches the server at all: it is the device's own timer.
 */
export const PARTICIPATION_MODES = ['region', 'global'] as const;
export type ParticipationMode = (typeof PARTICIPATION_MODES)[number];

/** Whether the app is on screen for this session, or the person has put the phone down. */
export type PresencePhase = 'foreground' | 'screen-free';

/** Longest a session can stay active, timed or open ended. Matches the device's own limit. */
export const MAX_SESSION_MINUTES = 240;

// --------------------------------------------------------------- requests

const waveId = z.enum(WAVE_IDS);
const region = z.enum(REGION_BUCKETS);

export const presenceJoinSchema = z
  .object({
    /** Made by the client before the first attempt and reused for every retry, so a join counts once. */
    requestId: z.uuid(),
    wave: waveId,
    mode: z.enum(PARTICIPATION_MODES),
    region: region.nullable(),
    /** Null is open ended, kept alive by a bounded lease. */
    durationMinutes: z.number().int().min(1).max(MAX_SESSION_MINUTES).nullable(),
    phase: z.enum(['foreground', 'screen-free']).default('foreground'),
  })
  .strict()
  .refine((v) => (v.mode === 'region') === (v.region !== null), {
    message: 'A region is sent only with region participation',
    path: ['region'],
  });
export type PresenceJoinRequest = z.infer<typeof presenceJoinSchema>;

export const presenceRenewSchema = z.object({ phase: z.enum(['foreground', 'screen-free']) }).strict();
export const presenceTokenRequestSchema = z.object({ credential: z.string().min(40).max(120) }).strict();

// --------------------------------------------------------------- sessions

/** The owner's view of their own session. Never public. */
export const presenceSessionSchema = z.object({
  id: z.string().min(8).max(80),
  wave: waveId,
  mode: z.enum(PARTICIPATION_MODES),
  region: region.nullable(),
  state: z.enum(['active', 'ended', 'expired', 'replaced']),
  phase: z.enum(['foreground', 'screen-free']),
  startedAt: z.number(),
  /** Server time a timed session finishes. Null when open ended. */
  plannedEndAt: z.number().nullable(),
  /** The session stays counted until here unless renewed. */
  expiresAt: z.number(),
  endedAt: z.number().nullable(),
  version: z.number().int().nonnegative(),
  /** How often to renew while on screen. Zero when no renewal is needed. */
  heartbeatMs: z.number().int().nonnegative(),
  /** Server clock when this was written, so the device can correct for its own clock. */
  serverTime: z.number(),
});
export type PresenceSession = z.infer<typeof presenceSessionSchema>;

// --------------------------------------------------------------- snapshots

/**
 * A rounded count. Null when the group is below its privacy threshold: the interface says "a few" or shows nothing,
 * never a small number.
 */
const publicCount = z.number().int().nonnegative().nullable();

export const regionalSummarySchema = z.object({
  region,
  centroid: z.tuple([z.number(), z.number()]),
  resolution: z.literal('region'),
  participants: z.number().int().positive(),
  /** Only categories that met the threshold on their own. Never adds up to a hidden remainder below threshold. */
  categories: z.array(z.object({ category: z.enum(PRESENCE_CATEGORIES), participants: z.number().int().positive() })),
  /** 0 to 1, bounded and logarithmic, for the beacon's glow. */
  intensity: z.number().min(0).max(1),
});
export type RegionalSummary = z.infer<typeof regionalSummarySchema>;

export const waveSummarySchema = z.object({ wave: waveId, participants: z.number().int().positive() });
export type WaveSummary = z.infer<typeof waveSummarySchema>;

export const globalSummarySchema = z.object({
  /**
   * Whether anyone at all is participating. Lets the app tell "no one yet" from "a few" without a small number.
   * Worldwide only: it is never given for a wave or a region.
   */
  anyone: z.boolean(),
  /** Distinct people with an active public session, under the counting rules. */
  participants: publicCount,
  /** Active public sessions. One person on two devices is two sessions and one participant. */
  sessions: publicCount,
  /** Of those sessions, how many have the app on screen now, and how many are screen free. */
  foreground: publicCount,
  screenFree: publicCount,
});
export type GlobalSummary = z.infer<typeof globalSummarySchema>;

export const SERVICE_STATES = ['ok', 'degraded', 'unavailable'] as const;
export type PresenceServiceState = (typeof SERVICE_STATES)[number];

export const presenceSnapshotSchema = z.object({
  protocol: z.literal(PRESENCE_PROTOCOL),
  /** Grows by one each time the public content changes. */
  version: z.number().int().nonnegative(),
  asOf: z.number(),
  status: z.enum(SERVICE_STATES),
  global: globalSummarySchema,
  waves: z.array(waveSummarySchema),
  regions: z.array(regionalSummarySchema),
});
export type PresenceSnapshot = z.infer<typeof presenceSnapshotSchema>;

/** Changes from `base` to `version`. A client that does not hold `base` asks for a full snapshot instead. */
export const presenceDeltaSchema = z.object({
  protocol: z.literal(PRESENCE_PROTOCOL),
  base: z.number().int().nonnegative(),
  version: z.number().int().nonnegative(),
  asOf: z.number(),
  status: z.enum(SERVICE_STATES).optional(),
  global: globalSummarySchema.optional(),
  waves: z.array(waveSummarySchema).optional(),
  regions: z.object({ upsert: z.array(regionalSummarySchema), remove: z.array(region) }).optional(),
});
export type PresenceDelta = z.infer<typeof presenceDeltaSchema>;

export const EMPTY_GLOBAL: GlobalSummary = { anyone: false, participants: null, sessions: null, foreground: null, screenFree: null };

/** Applies a delta, or returns null when it does not follow from the snapshot held. */
export function applyPresenceDelta(held: PresenceSnapshot, delta: PresenceDelta): PresenceSnapshot | null {
  if (delta.base !== held.version || delta.version <= held.version) return null;
  let regions = held.regions;
  if (delta.regions) {
    const gone = new Set<string>([...delta.regions.remove, ...delta.regions.upsert.map((r) => r.region)]);
    regions = [...held.regions.filter((r) => !gone.has(r.region)), ...delta.regions.upsert];
    regions.sort((a, b) => REGION_BUCKETS.indexOf(a.region) - REGION_BUCKETS.indexOf(b.region));
  }
  return {
    ...held,
    version: delta.version,
    asOf: delta.asOf,
    status: delta.status ?? held.status,
    global: delta.global ?? held.global,
    waves: delta.waves ?? held.waves,
    regions,
  };
}

/** The smallest delta that turns `from` into `to`. */
export function diffPresence(from: PresenceSnapshot, to: PresenceSnapshot): PresenceDelta {
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const delta: PresenceDelta = { protocol: PRESENCE_PROTOCOL, base: from.version, version: to.version, asOf: to.asOf };
  if (from.status !== to.status) delta.status = to.status;
  if (!same(from.global, to.global)) delta.global = to.global;
  if (!same(from.waves, to.waves)) delta.waves = to.waves;
  const before = new Map(from.regions.map((r) => [r.region, r]));
  const upsert = to.regions.filter((r) => !same(before.get(r.region), r));
  const kept = new Set(to.regions.map((r) => r.region));
  const remove = from.regions.filter((r) => !kept.has(r.region)).map((r) => r.region);
  if (upsert.length || remove.length) delta.regions = { upsert, remove };
  return delta;
}

// --------------------------------------------------------------- realtime

/** Channels a client may follow. There is no channel for a person, a place finer than a region, or raw events. */
export const PRESENCE_CHANNELS = ['global', 'waves', 'regions', 'status'] as const;
export type PresenceChannel = (typeof PRESENCE_CHANNELS)[number];

export const clientMessageSchema = z.discriminatedUnion('t', [
  z.object({ t: z.literal('hello'), protocol: z.number().int(), channels: z.array(z.enum(PRESENCE_CHANNELS)).max(PRESENCE_CHANNELS.length), version: z.number().int().nonnegative().nullable() }).strict(),
  z.object({ t: z.literal('sub'), channels: z.array(z.enum(PRESENCE_CHANNELS)).max(PRESENCE_CHANNELS.length) }).strict(),
  z.object({ t: z.literal('sync') }).strict(),
  /** A foreground heartbeat for the sender's own session. */
  z.object({ t: z.literal('hb'), session: z.string().min(8).max(80), token: z.string().min(20).max(600), phase: z.enum(['foreground', 'screen-free']) }).strict(),
]);
export type PresenceClientMessage = z.infer<typeof clientMessageSchema>;

export const serverMessageSchema = z.discriminatedUnion('t', [
  z.object({ t: z.literal('snapshot'), snapshot: presenceSnapshotSchema }),
  z.object({ t: z.literal('delta'), delta: presenceDeltaSchema }),
  z.object({ t: z.literal('session'), session: presenceSessionSchema.nullable() }),
  z.object({ t: z.literal('error'), code: z.string().max(60), retryAfterMs: z.number().optional() }),
  /** The server is shedding load or restarting: reconnect after the pause, with jitter. */
  z.object({ t: z.literal('bye'), retryAfterMs: z.number() }),
]);
export type PresenceServerMessage = z.infer<typeof serverMessageSchema>;

/** Largest message either side accepts. */
export const MAX_MESSAGE_BYTES = 8 * 1024;

// --------------------------------------------------------------- config

/** What the server tells clients about timing. Changing these needs no app release. */
export const presencePublicConfigSchema = z.object({
  protocol: z.literal(PRESENCE_PROTOCOL),
  enabled: z.boolean(),
  heartbeatMs: z.number().int().positive(),
  /** A foreground open-ended session is counted for this long after its last heartbeat. */
  foregroundGraceMs: z.number().int().positive(),
  /** An open-ended session put away is counted for at most this long, unless the app comes back. */
  screenFreeLeaseMs: z.number().int().positive(),
  maxSessionMinutes: z.number().int().positive(),
  /** How often public snapshots may change. */
  globalUpdateMs: z.number().int().positive(),
  /** Oldest snapshot the app may show, labelled as delayed. */
  maxSnapshotAgeMs: z.number().int().positive(),
  thresholds: z.object({ global: z.number().int(), wave: z.number().int(), region: z.number().int(), category: z.number().int() }),
});
export type PresencePublicConfig = z.infer<typeof presencePublicConfigSchema>;
