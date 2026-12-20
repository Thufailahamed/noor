/**
 * What the Wave screens may ask for, whoever answers. Phase 1 answers from the device or says "unavailable".
 * Later phases add network adapters behind these same types, and the screens stay as they are.
 *
 * Rules for every adapter:
 * - It never throws. Failure is a `Failure` with a reason the interface can explain.
 * - It honours `signal`: a cancelled call answers `cancelled` and has no further effect.
 * - It never invents data. With nothing to say it answers `unavailable`.
 */
import type {
  CircleInvitation,
  CirclePreferences,
  CircleType,
  DuaRipple,
  DuaTemplateId,
  GlobeTheme,
  LanternCircle,
  PresenceSnapshot,
  PrayerWindow,
  RegionBucket,
  SeasonalEvent,
  SessionRecord,
  SubscriptionEntitlement,
  WaveAvailability,
  WaveDefinition,
  WaveId,
  WavePrivacyPreferences,
  WaveSession,
  DurationOption,
} from '../types';

export type FailureReason =
  /** Not built, or switched off in this version. Trying again will not help. */
  | 'unavailable'
  | 'offline'
  | 'timeout'
  | 'cancelled'
  | 'signed-out'
  | 'rate-limited'
  | 'not-allowed'
  | 'failed';

export interface Failure {
  ok: false;
  reason: FailureReason;
  /** For `rate-limited`: how long to wait. */
  retryAfterMs?: number;
}
export type Result<T> = { ok: true; data: T } | Failure;
export type Reply<T> = Promise<Result<T>>;

export interface CallOptions {
  signal?: AbortSignal;
}

/** Who may call a service, what it may send, and how to repeat it. Read by tests and by network adapters. */
export interface ServicePolicy {
  auth: 'none' | 'account';
  /** The only personal fields that may leave the device. */
  sends: readonly ('wave-id' | 'region-bucket' | 'participation-mode' | 'session-length' | 'dua-template' | 'circle-content' | 'circle-name')[];
  /** Reads repeat safely. Writes repeat only with the same request id. */
  retry: 'safe' | 'idempotent' | 'never';
  offline: 'works' | 'last-known' | 'unavailable';
}

// On the device -------------------------------------------------------

export interface WaveCatalogService {
  list(): readonly WaveDefinition[];
  get(id: WaveId): WaveDefinition | undefined;
}

export interface SessionService {
  current(): WaveSession | null;
  start(id: WaveId, minutes: DurationOption): WaveSession;
  pause(): void;
  resume(): void;
  end(): void;
}

export interface PrayerIntelligenceService {
  availability(id: WaveId, now: Date): WaveAvailability;
  /** Phase 3 adds prayer bands around the Earth. Phase 1 knows only the reader's own place. */
  window(now: Date): PrayerWindow | null;
}

export interface SeasonalService {
  upcoming(now: Date): SeasonalEvent[];
}

export interface HistoryService {
  list(): readonly SessionRecord[];
  clear(): void;
}

export interface ThemeService {
  list(): readonly GlobeTheme[];
  canUse(theme: GlobeTheme): boolean;
}

export interface EntitlementService {
  current(): SubscriptionEntitlement;
}

export interface PrivacyService {
  current(): WavePrivacyPreferences;
  update(patch: Partial<WavePrivacyPreferences>): void;
}

export interface NotificationService {
  /** Reschedules through the app's one reminder scheduler. Resolves with how many reminders are planned. */
  refresh(): Promise<number>;
}

// Over the network ----------------------------------------------------

/**
 * Superseded in Phase 4 by ../presence (participation, identity and realtime), which has idempotent joins, leases and
 * screen-free sessions. Kept so the Phase 1 adapters and fixtures still type-check.
 */
export interface PresenceService {
  join(input: { waveId: WaveId; region: RegionBucket | null }, options?: CallOptions): Reply<{ token: string; heartbeatMs: number }>;
  heartbeat(token: string, options?: CallOptions): Reply<null>;
  leave(token: string, options?: CallOptions): Reply<null>;
}

export interface SnapshotService {
  /** Null asks for every wave together. */
  snapshot(waveId: WaveId | null, options?: CallOptions): Reply<PresenceSnapshot>;
}

export interface RegionService {
  regions(waveId: WaveId | null, options?: CallOptions): Reply<PresenceSnapshot['regions']>;
}

export interface DuaService {
  /** Phase 7. `requestId` makes a repeated send count once. */
  send(input: { template: DuaTemplateId; requestId: string }, options?: CallOptions): Reply<{ sentAt: number }>;
  incoming(options?: CallOptions): Reply<DuaRipple[]>;
  ameen(id: string, options?: CallOptions): Reply<null>;
}

export interface CircleService {
  /** Phase 8. */
  list(options?: CallOptions): Reply<LanternCircle[]>;
  publish(input: { name: string; type: CircleType; intention: string }, options?: CallOptions): Reply<LanternCircle>;
  setPreferences(id: string, patch: Partial<CirclePreferences>, options?: CallOptions): Reply<null>;
  removeMember(id: string, memberId: string, options?: CallOptions): Reply<null>;
  leave(id: string, options?: CallOptions): Reply<null>;
}

export interface InvitationService {
  create(circleId: string, options?: CallOptions): Reply<CircleInvitation>;
  accept(code: string, displayName: string, options?: CallOptions): Reply<LanternCircle>;
}

/** The services that will have a server. */
export interface RemoteServices {
  presence: PresenceService;
  snapshots: SnapshotService;
  regions: RegionService;
  duas: DuaService;
  circles: CircleService;
  invitations: InvitationService;
}

export interface LocalServices {
  catalog: WaveCatalogService;
  session: SessionService;
  prayer: PrayerIntelligenceService;
  seasons: SeasonalService;
  history: HistoryService;
  themes: ThemeService;
  entitlements: EntitlementService;
  privacy: PrivacyService;
  notifications: NotificationService;
}

export const POLICIES: Readonly<Record<keyof RemoteServices, ServicePolicy>> = {
  // Anonymous participation token, never the account token. The chosen session length is sent so the server can end
  // a screen-free session on time; it is kept only while the session is active.
  presence: { auth: 'none', sends: ['wave-id', 'region-bucket', 'participation-mode', 'session-length'], retry: 'idempotent', offline: 'unavailable' },
  snapshots: { auth: 'none', sends: ['wave-id'], retry: 'safe', offline: 'unavailable' },
  regions: { auth: 'none', sends: ['wave-id'], retry: 'safe', offline: 'unavailable' },
  duas: { auth: 'none', sends: ['dua-template'], retry: 'idempotent', offline: 'unavailable' },
  circles: { auth: 'account', sends: ['circle-content', 'circle-name'], retry: 'idempotent', offline: 'last-known' },
  invitations: { auth: 'account', sends: ['circle-name'], retry: 'never', offline: 'unavailable' },
};
