/** Larger pieces made of several components and some Wave knowledge. */
import Ionicons from '@expo/vector-icons/Ionicons';
import { spacing } from '@noor/design-system';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useT } from '../store';
import { setWaveReminder } from './actions';
import { waveById } from './catalog';
import { useAvailabilityText, useClock, useFill, useNumber, useSessionView, useWaveDirection } from './hooks';
import { defaultVisibility, joinPublicly, usePresenceView, type Visibility } from './presence';
import { PresenceCounter } from './presence/components';
import { canJoin } from './schedule';
import { isRunning } from './session';
import { useWave } from './store';
import { IDENTITY, MIN_TOUCH, sky, wave } from './tokens';
import type { DurationOption, WaveAvailability, WaveDefinition, WaveId } from './types';
import { Confirm, IdentityMark, Row, W, WaveButton } from './ui';

/** Starts the local session and, only if the person chose it, joins the anonymous count for it. */
function start(target: WaveDefinition, minutes: DurationOption, visibility: Visibility) {
  const session = useWave.getState().start(target.id, minutes);
  if (visibility !== 'private') void joinPublicly({ wave: target.id, minutes, localSessionId: session.id, visibility });
  return session;
}

/** Begins a wave, asking first when another session is open. */
export function useBegin() {
  const t = useT();
  const say = useFill();
  const [waiting, setWaiting] = useState<{ wave: WaveDefinition; minutes: DurationOption; then?: () => void; visibility: Visibility } | null>(null);
  const session = useWave((s) => s.session);
  const begin = (target: WaveDefinition, minutes: DurationOption, then: () => void = () => router.push('/wave/session'), visibility: Visibility = defaultVisibility()) => {
    useWave.getState().settle();
    const current = useWave.getState().session;
    if (current && current.endedAt === null) setWaiting({ wave: target, minutes, then, visibility });
    else {
      start(target, minutes, visibility);
      then();
    }
  };
  const current = session ? waveById(session.waveId) : undefined;
  const dialog = (
    <Confirm
      visible={waiting !== null}
      title={t('waveReplaceTitle')}
      body={waiting && current ? say('waveReplaceBody', { next: t(waiting.wave.name), current: t(current.name) }) : ''}
      confirm={t('waveReplace')}
      onClose={() => setWaiting(null)}
      onConfirm={() => {
        if (!waiting) return;
        start(waiting.wave, waiting.minutes, waiting.visibility);
        setWaiting(null);
        waiting.then?.();
      }}
    />
  );
  return { begin, dialog };
}

export function useReminder(id: WaveId) {
  const on = useWave((s) => Boolean(s.notifications.waves[id]));
  const [blocked, setBlocked] = useState(false);
  const toggle = async () => setBlocked((await setWaveReminder(id, !on)) === 'denied');
  return { on, blocked, toggle: () => void toggle() };
}

/** One wave in a list. */
export function WaveRow({ wave: w, availability, now, last }: { wave: WaveDefinition; availability: WaveAvailability; now: Date; last?: boolean }) {
  const t = useT();
  const say = useFill();
  const number = useNumber();
  const { row, rtl } = useWaveDirection();
  const when = useAvailabilityText()(availability, now);
  const open = availability.state === 'open';
  const reminder = useWave((s) => Boolean(s.notifications.waves[w.id]));
  const length = w.defaultDuration === null ? null : say('waveMinutes', { count: number(w.defaultDuration) });
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/wave/waves/[id]', params: { id: w.id } })}
      accessibilityRole="button"
      accessibilityLabel={[t(w.name), t(w.summary), when, length, reminder ? t('waveReminderOn') : null].filter(Boolean).join('. ')}
      style={({ pressed }) => [{ flexDirection: row, alignItems: 'center', gap: 14, paddingVertical: 14 }, !last && styles.divided, pressed && { opacity: 0.6 }]}
    >
      <IdentityMark identity={w.identity} icon={w.icon} />
      <View style={{ flex: 1, gap: 1 }}>
        <W as="card">{t(w.name)}</W>
        <W as="support" color={wave.secondary}>
          {t(w.summary)}
        </W>
        <Row gap={6} style={{ marginTop: 2, flexWrap: 'wrap' }}>
          <W as="meta" color={open ? IDENTITY[w.identity].accent : wave.muted}>
            {when}
          </W>
          {length ? (
            <W as="meta" color={wave.muted}>
              {`· ${length}`}
            </W>
          ) : null}
          {reminder ? <Ionicons name="notifications" size={13} color={wave.gold} /> : null}
        </Row>
      </View>
      <Ionicons name={rtl ? 'chevron-back' : 'chevron-forward'} size={17} color={wave.muted} />
    </Pressable>
  );
}

/** The wave that leads a page, under its own sky. */
export function FeaturedWave({ wave: w, availability, now, onJoin }: { wave: WaveDefinition; availability: WaveAvailability; now: Date; onJoin: () => void }) {
  const t = useT();
  const when = useAvailabilityText()(availability, now, true);
  const reminder = useReminder(w.id);
  const { accent } = IDENTITY[w.identity];
  const join = canJoin(availability);
  return (
    <View style={[styles.featured, { backgroundImage: sky(w.identity) }]}>
      <Pressable
        onPress={() => router.push({ pathname: '/wave/waves/[id]', params: { id: w.id } })}
        accessibilityRole="button"
        accessibilityLabel={`${t(w.name)}. ${t(w.summary)}. ${when}`}
        style={({ pressed }) => [{ gap: 4, paddingTop: spacing.lg }, pressed && { opacity: 0.7 }]}
      >
        <W as="meta" color={accent}>
          {when}
        </W>
        <W as="title">{t(w.name)}</W>
        <W color={wave.ivory}>{t(w.summary)}</W>
      </Pressable>
      {join ? (
        <WaveButton label={t('waveJoin')} onPress={onJoin} style={{ marginTop: spacing.md }} />
      ) : w.remindBefore !== null ? (
        <WaveButton
          kind="secondary"
          icon={reminder.on ? 'notifications' : 'notifications-outline'}
          label={t(reminder.on ? 'waveReminderOn' : 'waveRemind')}
          onPress={reminder.toggle}
          style={{ marginTop: spacing.md }}
        />
      ) : null}
    </View>
  );
}

/**
 * The shared count: worldwide, or for one wave. Only rounded numbers the server published; a wave below its
 * threshold shows the worldwide line instead of a small number.
 */
export function Presence({ waveId }: { waveId: WaveId | null }) {
  const say = useFill();
  const number = useNumber();
  const { snapshot } = usePresenceView();
  const forWave = waveId ? snapshot?.waves.find((w) => w.wave === waveId) : undefined;
  return (
    <View style={{ gap: 8 }}>
      {forWave ? <W as="card">{say('presenceCount', { count: number(forWave.participants) })}</W> : null}
      <PresenceCounter compact={Boolean(forWave)} />
    </View>
  );
}

/** A line that leads back to the open session. Nothing is shown without one. */
export function SessionStrip({ onDark = true }: { onDark?: boolean }) {
  const t = useT();
  const clockText = useClock();
  const { row, rtl } = useWaveDirection();
  const { session, view } = useSessionView();
  const w = session ? waveById(session.waveId) : undefined;
  if (!session || !view || !w || !isRunning(view.status)) return null;
  const time = clockText(view.remainingMs ?? view.elapsedMs);
  const label = t(view.remainingMs === null ? 'waveSessionElapsed' : 'waveSessionRemaining');
  return (
    <Pressable
      onPress={() => router.push('/wave/session')}
      accessibilityRole="button"
      accessibilityLabel={`${t('waveReturn')}. ${t(w.name)}. ${view.status === 'paused' ? t('waveSessionPaused') : `${time} ${label}`}`}
      style={({ pressed }) => [styles.strip, { flexDirection: row }, onDark && { backgroundColor: wave.surface }, pressed && { opacity: 0.7 }]}
    >
      <View style={[styles.dot, { backgroundColor: IDENTITY[w.identity].accent }]} />
      <W as="support" numberOfLines={1} style={{ flex: 1 }}>
        {t(w.name)}
      </W>
      <W as="support" color={wave.ivory} style={{ fontVariant: ['tabular-nums'] }}>
        {view.status === 'paused' ? t('waveSessionPaused') : time}
      </W>
      <Ionicons name={rtl ? 'chevron-back' : 'chevron-forward'} size={16} color={wave.muted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  divided: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: wave.borderStrong },
  featured: { borderRadius: 18, overflow: 'hidden', paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
  strip: { minHeight: MIN_TOUCH, alignItems: 'center', gap: 10, paddingHorizontal: 14, borderRadius: 12 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
