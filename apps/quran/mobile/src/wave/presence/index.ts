/**
 * NOOR Wave presence on the device: the one place screens use for anonymous participation and live aggregates.
 *
 * - `usePresenceView()` gives the public picture (counter, beacons, freshness) and keeps a realtime connection open
 *   only while some screen is using it.
 * - `useParticipation()` is this device's own public participation; `joinPublicly` and `endPublicly` change it.
 * - `watchPresence()` is started with Wave's lifecycle and ties public participation to the local session, the app's
 *   foreground state, the network, and the person's privacy settings.
 *
 * Nothing here runs, connects or stores an identity until the person opens live presence or joins publicly.
 */
import { REGION_BUCKETS, type ParticipationMode, type PresencePublicConfig, type PresenceRegion, type PresenceSnapshot, type PresenceWaveId, presenceSnapshotSchema } from '@noor/validation';
import { randomUUID } from 'expo-crypto';
import * as SecureStore from 'expo-secure-store';
import Storage from 'expo-sqlite/kv-store';
import { useEffect, useMemo } from 'react';
import { AppState } from 'react-native';
import { z } from 'zod';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import { currentAccessToken } from '../../account';
import { API_URL } from '../../config';
import { useStore } from '../../store';
import { useNow } from '../../life';
import { flagState } from '../flags';
import { regionOf } from '../regions';
import { inOrder } from '../storage';
import { useWave } from '../store';
import { presenceApi } from './api';
import { createIdentity } from './identity';
import { EMPTY_PARTICIPATION, createParticipation, type ParticipationData } from './participation';
import { createRealtime, type RealtimeState } from './realtime';
import { beaconsFrom, counterState, freshness, type GlobeMode, type PresenceFilter } from './view';

export * from './view';
export { isActive, mayBeCounted } from './machine';
export type { ParticipationState } from './machine';

/** Live presence is built into this version. The server can still turn it off (config `enabled`). */
export const presenceBuilt = () => flagState('realtimePresence') !== 'off';

// ------------------------------------------------------------------ stores

interface PublicPresence extends RealtimeState {
  config: PresencePublicConfig | null;
  /** Saved so an offline start can show the last picture, labelled as outdated, within its maximum age. */
  cached: { snapshot: PresenceSnapshot; receivedAt: number } | null;
  filter: PresenceFilter;
  mode: GlobeMode;
}

const cacheSchema = z.object({ snapshot: presenceSnapshotSchema, receivedAt: z.number() }).nullable();

export const usePublicPresence = create<PublicPresence>()(
  persist(
    (): PublicPresence => ({
      connection: 'idle',
      snapshot: null,
      receivedAt: null,
      stats: { connects: 0, reconnects: 0, messagesIn: 0, bytesIn: 0, bytesOut: 0, gaps: 0, dropped: 0, lastMessageAt: null, lastSnapshotLatencyMs: null, attempts: 0, transport: 'none' },
      config: null,
      cached: null,
      filter: 'all',
      mode: 'combined',
    }),
    {
      name: 'noor-wave-presence-public-v1',
      storage: createJSONStorage(() => inOrder(Storage)),
      partialize: (s) => ({ cached: s.cached, filter: s.filter, mode: s.mode }),
      merge: (saved, current) => {
        const p = (saved ?? {}) as Partial<PublicPresence>;
        const cached = cacheSchema.safeParse(p.cached ?? null);
        return {
          ...current,
          cached: cached.success ? cached.data : null,
          filter: p.filter ?? current.filter,
          mode: p.mode === 'prayer' || p.mode === 'presence' || p.mode === 'combined' ? p.mode : current.mode,
        };
      },
    },
  ),
);

const sessionShape = z.object({ id: z.string(), expiresAt: z.number() }).passthrough();

export const useParticipationStore = create<ParticipationData>()(
  persist(() => EMPTY_PARTICIPATION, {
    name: 'noor-wave-participation-v1',
    storage: createJSONStorage(() => inOrder(Storage)),
    partialize: (s) => ({ state: s.state, pending: s.pending, session: s.session, localSessionId: s.localSessionId, endPending: s.endPending, skew: s.skew }),
    merge: (saved, current) => {
      const p = (saved ?? {}) as Partial<ParticipationData>;
      // A damaged record starts clean rather than claiming a session it cannot prove.
      const session = p.session && sessionShape.safeParse(p.session).success ? p.session : null;
      return { ...current, ...p, session, failure: null, heartbeats: 0, missedHeartbeats: 0, lastHeartbeatAt: null } as ParticipationData;
    },
  }),
);

// ------------------------------------------------------------------ runtime

const transport = { base: API_URL as string | null, fetch: (url: string, init?: RequestInit) => fetch(url, init) };
const api = presenceApi(transport);

const secureOptions = { keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY };
export const identity = createIdentity({
  api,
  store: {
    get: (k) => SecureStore.getItemAsync(k, secureOptions),
    set: (k, v) => SecureStore.setItemAsync(k, v, secureOptions),
    remove: (k) => SecureStore.deleteItemAsync(k, secureOptions),
  },
  account: async () => (useStore.getState().account ? currentAccessToken() : undefined),
});

export const realtime = createRealtime({
  url: API_URL ? `${API_URL.replace(/^http/, 'ws')}/api/v1/wave/realtime` : null,
  createSocket: (url) => new WebSocket(url) as unknown as import('./realtime').SocketLike,
  api,
  onChange: (state) => {
    const cached = state.snapshot && state.receivedAt ? { snapshot: state.snapshot, receivedAt: state.receivedAt } : usePublicPresence.getState().cached;
    usePublicPresence.setState({ ...state, cached });
  },
});

export const participation = createParticipation({
  api,
  identity,
  realtime,
  get: () => useParticipationStore.getState(),
  set: (patch) => useParticipationStore.setState(patch),
  uuid: randomUUID,
  appActive: () => AppState.currentState === 'active',
});

let configLoad: Promise<void> | null = null;
/** Reads the server's presence settings once per launch. Until then, and without a server, presence is off. */
export function loadPresenceConfig(): Promise<void> {
  if (!presenceBuilt()) return Promise.resolve();
  configLoad ??= api.config().then((answer) => {
    if (answer.ok) usePublicPresence.setState({ config: answer.data.config });
    else configLoad = null;
  });
  return configLoad;
}

/** Whether public participation can be offered now. */
export const usePresenceAvailable = () => usePublicPresence((s) => presenceBuilt() && Boolean(s.config?.enabled));

let watchers = 0;
/** Screens that show live presence hold the connection open while they are mounted. */
function useLiveConnection(enabled: boolean) {
  useEffect(() => {
    if (!enabled || !presenceBuilt()) return;
    void loadPresenceConfig();
    watchers++;
    realtime.setWanted(true);
    return () => {
      watchers--;
      if (watchers === 0) realtime.setWanted(false);
    };
  }, [enabled]);
}

/** The public picture: counter state, regional beacons and how fresh they are. */
export function usePresenceView(options: { live?: boolean } = {}) {
  useLiveConnection(options.live !== false);
  const now = useNow(15_000).getTime();
  const { snapshot: current, receivedAt, cached, connection, config, filter, mode } = usePublicPresence();
  const skew = useParticipationStore((s) => s.skew);
  const maxAge = config?.maxSnapshotAgeMs ?? 10 * 60_000;
  const snapshot = current ?? cached?.snapshot ?? null;
  const fresh = snapshot ? freshness(snapshot, now, skew, maxAge) : null;
  const built = presenceBuilt();
  const counter = counterState({ connection: built ? connection : 'unavailable', snapshot: fresh === 'stale' ? null : snapshot, freshness: fresh });
  const beacons = useMemo(() => (built && mode !== 'prayer' ? beaconsFrom(snapshot, filter, fresh) : []), [built, mode, snapshot, filter, fresh]);
  return { snapshot: fresh === 'stale' ? null : snapshot, freshness: fresh, connection, counter, beacons, filter, mode, receivedAt, config };
}

export const setPresenceFilter = (filter: PresenceFilter) => usePublicPresence.setState({ filter });
export const setGlobeMode = (mode: GlobeMode) => usePublicPresence.setState({ mode });

export const useParticipation = () => useParticipationStore();

// ------------------------------------------------------------------ actions

/** The person's chosen visibility for the next session, from their privacy settings. */
export type Visibility = 'private' | ParticipationMode;

export function defaultVisibility(): Visibility {
  const p = useWave.getState().privacy;
  if (!p.anonymousParticipation) return 'private';
  return p.shareRegion && participationRegion() ? 'region' : 'global';
}

/** The coarse region to share: chosen by hand, or the prayer place's country. Never coordinates. */
export function participationRegion(): PresenceRegion | null {
  const chosen = useWave.getState().privacy.region ?? regionOf(useStore.getState().place?.country);
  return chosen && (REGION_BUCKETS as readonly string[]).includes(chosen) ? (chosen as PresenceRegion) : null;
}

/** Joins public participation for the local session just started. Private sessions never call this. */
export async function joinPublicly(input: { wave: PresenceWaveId; minutes: number | null; localSessionId: string; visibility: Exclude<Visibility, 'private'> }) {
  if (!presenceBuilt()) return;
  await loadPresenceConfig();
  if (!usePublicPresence.getState().config?.enabled) return;
  const region = input.visibility === 'region' ? participationRegion() : null;
  return participation.join({
    wave: input.wave,
    mode: region ? 'region' : 'global',
    region,
    durationMinutes: input.minutes,
    localSessionId: input.localSessionId,
  });
}

export const endPublicly = () => participation.end();

/** Deletes this install's anonymous identity everywhere. Its public session ends with it. */
export async function forgetParticipation() {
  await participation.end();
  const answer = await identity.forget();
  participation.reset();
  return answer;
}

// ------------------------------------------------------------------ lifecycle

/** Started once with Wave's lifecycle. Returns its own stop. */
export function watchPresence(): () => void {
  if (!presenceBuilt()) return () => undefined;
  const ready = () => {
    void participation.restore().then(() => {
      // The local session may have ended while the app was closed.
      checkLocal();
    });
  };

  /** Public participation never outlives the local session it belongs to. */
  const checkLocal = () => {
    const p = useParticipationStore.getState();
    if (!p.localSessionId || !(p.state === 'joining' || p.state === 'active-foreground' || p.state === 'active-screen-free' || p.state === 'reconnecting')) return;
    const local = useWave.getState().session;
    if (!local || local.id !== p.localSessionId || local.endedAt !== null) void participation.end();
  };

  const stopLocal = useWave.subscribe((s, before) => {
    if (s.session !== before.session) checkLocal();
    // Turning participation or region sharing off takes effect now, not at the next session.
    const p = useParticipationStore.getState();
    const counted = p.state === 'active-foreground' || p.state === 'active-screen-free' || p.state === 'reconnecting' || p.state === 'joining';
    if (counted && s.privacy !== before.privacy) {
      if (!s.privacy.anonymousParticipation || (p.session?.mode === 'region' && !s.privacy.shareRegion)) void participation.end();
    }
  });

  const app = AppState.addEventListener('change', (state) => {
    const active = state === 'active';
    realtime.setActive(active);
    void participation.setPhase(active ? 'foreground' : 'screen-free');
    if (active) void participation.reconcile();
  });

  let network: { remove(): void } | null = null;
  void import('expo-network')
    .then((n) => {
      network = n.addNetworkStateListener((state) => {
        const online = state.isConnected !== false && state.isInternetReachable !== false;
        realtime.setOnline(online);
        if (online) void participation.reconcile();
      });
    })
    .catch(() => undefined);

  if (useParticipationStore.persist.hasHydrated() && useWave.persist.hasHydrated()) ready();
  const stopHydration = useParticipationStore.persist.onFinishHydration(() => {
    if (useWave.persist.hasHydrated()) ready();
  });
  const stopWaveHydration = useWave.persist.onFinishHydration(() => {
    if (useParticipationStore.persist.hasHydrated()) ready();
  });
  return () => {
    stopLocal();
    app.remove();
    network?.remove();
    stopHydration();
    stopWaveHydration();
    participation.stop();
    realtime.stop();
  };
}
