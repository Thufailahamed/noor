/**
 * Sample answers for laying out screens. Development only.
 *
 * Reached solely through a `__DEV__` branch in services/index.ts that also needs EXPO_PUBLIC_WAVE_FIXTURES=1, so
 * production bundles do not contain this file (the marker below is searched for by `scripts/check-wave-bundle.mjs`).
 * While it is in use every Wave screen shows a "Sample data" banner.
 */
import type { RemoteServices } from '../services/contracts';
import { DEFAULT_CIRCLE } from '../store';
import type { LanternCircle, PresenceSnapshot, WaveId } from '../types';

export const FIXTURE_MARKER = 'NOOR_WAVE_DEVELOPMENT_FIXTURES';

const reply = async <T>(data: T) => {
  await new Promise((resolve) => setTimeout(resolve, 500));
  return { ok: true as const, data };
};

const snapshot = (waveId: WaveId | null): PresenceSnapshot => ({
  waveId,
  approximateTotal: 1200,
  regions: [
    { region: 'south-asia', approximate: 400 },
    { region: 'middle-east', approximate: 300 },
    { region: 'southeast-asia', approximate: 300 },
    { region: 'west-africa', approximate: 200 },
  ],
  asOf: Date.now(),
});

const circle: LanternCircle = {
  id: 'sample-circle',
  name: 'Sample family',
  type: 'family-fajr',
  intention: 'To greet Fajr together.',
  createdAt: Date.now(),
  status: 'live',
  role: 'member',
  members: [
    { id: 'a', name: 'Sample A', lantern: 'together', isMe: false, role: 'owner' },
    { id: 'me', name: 'Sample me', lantern: 'available', isMe: true, role: 'member' },
    { id: 'b', name: 'Sample B', lantern: 'private', isMe: false, role: 'member' },
    { id: 'c', name: 'Sample C', lantern: 'offline', isMe: false, role: 'member' },
  ],
  preferences: DEFAULT_CIRCLE,
};

export const FIXTURES: RemoteServices = {
  presence: {
    join: () => reply({ token: FIXTURE_MARKER, heartbeatMs: 30_000 }),
    heartbeat: () => reply(null),
    leave: () => reply(null),
  },
  snapshots: { snapshot: (id) => reply(snapshot(id)) },
  regions: { regions: (id) => reply(snapshot(id).regions) },
  duas: {
    send: () => reply({ sentAt: Date.now() }),
    incoming: () => reply([{ id: 'sample-dua', template: 'peace', from: 'southeast-asia', receivedAt: Date.now(), acknowledged: false }]),
    ameen: () => reply(null),
  },
  circles: {
    list: () => reply([circle]),
    publish: () => reply(circle),
    setPreferences: () => reply(null),
    removeMember: () => reply(null),
    leave: () => reply(null),
  },
  invitations: {
    create: (circleId) => reply({ id: 'sample-invite', circleId, code: 'SAMPLE00', expiresAt: Date.now() + 86_400_000 }),
    accept: () => reply(circle),
  },
};
