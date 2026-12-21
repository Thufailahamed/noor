/**
 * Development-only presence diagnostics. Loaded only from the dev inspector, which itself is required only when
 * __DEV__ is true, so none of this reaches a production bundle.
 *
 * Shows the device's own participation state (session id shortened), the connection, the snapshot's version and age,
 * transport statistics, and lets a developer inject faults and preview sample pictures. Samples are drawn on the
 * globe through the inspector only; they never enter the presence store, the cache, or any count.
 */
import { Pressable, Text, View } from 'react-native';
import { PRESENCE_PROTOCOL, REGION_BUCKETS, REGION_CENTROIDS, type PresenceSnapshot } from '@noor/validation';
import { beaconsFrom, realtime, useParticipation, usePresenceView, usePublicPresence } from '../presence';
import type { Inspection } from './inspector';

const redact = (id: string | null | undefined) => (id ? `${id.slice(0, 7)}…` : '—');
const age = (at: number | null) => (at ? `${Math.round((Date.now() - at) / 1000)} s` : '—');

/** Sample pictures for layout work: a sparse world, a dense one, and one where most regions are below threshold. */
function sample(kind: 'sparse' | 'dense' | 'suppressed'): PresenceSnapshot {
  const regions = REGION_BUCKETS.filter((_, i) => (kind === 'dense' ? true : kind === 'sparse' ? i % 5 === 0 : i < 2)).map((region, i) => {
    const participants = kind === 'dense' ? 2000 * (i + 1) : 30 + i * 10;
    return {
      region,
      centroid: [...REGION_CENTROIDS[region]] as [number, number],
      resolution: 'region' as const,
      participants,
      categories: [{ category: (['quran', 'salah', 'fajr', 'adhkar'] as const)[i % 4]!, participants: Math.round(participants * 0.6) }],
      intensity: Math.min(1, Math.log10(participants) / 6),
    };
  });
  return {
    protocol: PRESENCE_PROTOCOL,
    version: 0,
    asOf: Date.now(),
    status: 'ok',
    global: { anyone: true, participants: null, sessions: null, foreground: null, screenFree: null },
    waves: [],
    regions,
  };
}

export function PresenceDiagnostics({ apply }: { apply: (v?: Inspection) => void }) {
  const me = useParticipation();
  const view = usePresenceView();
  const stats = usePublicPresence((s) => s.stats);
  const button = (text: string, action: () => void) => (
    <Pressable key={text} onPress={action} style={{ padding: 9, backgroundColor: '#152338', borderRadius: 8 }}>
      <Text style={{ color: 'white' }}>{text}</Text>
    </Pressable>
  );
  const lines = [
    `participation ${me.state} · session ${redact(me.session?.id)} · phase ${me.session?.phase ?? '—'} · v${me.session?.version ?? '—'}`,
    `expires in ${me.session ? Math.round((me.session.expiresAt - Date.now() - me.skew) / 1000) + ' s' : '—'} · skew ${Math.round(me.skew / 1000)} s · end pending ${me.endPending ? 'yes' : 'no'}`,
    `heartbeats ${me.heartbeats} · missed ${me.missedHeartbeats} · last ${age(me.lastHeartbeatAt)} ago · failure ${me.failure ?? '—'}`,
    `connection ${view.connection} via ${stats.transport} · snapshot v${view.snapshot?.version ?? '—'} ${view.freshness ?? ''} · received ${age(view.receivedAt)} ago`,
    `connects ${stats.connects} · reconnects ${stats.reconnects} · attempts ${stats.attempts} · gaps ${stats.gaps} · dropped ${stats.dropped}`,
    `in ${stats.messagesIn} msgs / ${(stats.bytesIn / 1024).toFixed(1)} KB · out ${(stats.bytesOut / 1024).toFixed(1)} KB · latency ${stats.lastSnapshotLatencyMs ?? '—'} ms`,
    `counter ${view.counter.kind} · status ${view.snapshot?.status ?? '—'} · regions shown ${view.snapshot?.regions.length ?? 0}`,
  ];
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ color: '#6EE7B7' }}>Presence diagnostics (development build only)</Text>
      {lines.map((l) => (
        <Text key={l.slice(0, 12)} style={{ color: 'white', fontSize: 11 }}>
          {l}
        </Text>
      ))}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
        {button('Drop next message', () => realtime.inject({ dropNext: 1 }))}
        {button('Duplicate next', () => realtime.inject({ duplicateNext: 1 }))}
        {button('Reorder next', () => realtime.inject({ reorderNext: true }))}
        {button('Delay 3 s', () => realtime.inject({ delayMs: 3000 }))}
        {button('No delay', () => realtime.inject({ delayMs: 0 }))}
        {button('Drop socket', () => realtime.interrupt())}
        {button('Ask for snapshot', () => realtime.sync())}
        {(['sparse', 'dense', 'suppressed'] as const).map((kind) =>
          button(`Sample ${kind}`, () => apply({ data: { expiresAt: Date.now() + 120_000, beacons: beaconsFrom(sample(kind), 'all', 'live') } })),
        )}
      </View>
    </View>
  );
}
