/** An open session: the wave, the time, and very little else. */
import { spacing } from '@noor/design-system';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSleepBrightness } from '../../src/immersive/device';
import { useT } from '../../src/store';
import { useOpenContent } from '../../src/wave/actions';
import { waveById } from '../../src/wave/catalog';
import { waveEnabled } from '../../src/wave/flags';
import { useClock, useFill, useSessionView, useWaveDirection } from '../../src/wave/hooks';
import { waveScreen } from '../../src/wave/screen';
import { isRunning, type SessionView } from '../../src/wave/session';
import { useWave } from '../../src/wave/store';
import { IDENTITY, sky, wave } from '../../src/wave/tokens';
import type { WaveDefinition, WaveSession } from '../../src/wave/types';
import { Confirm, Empty, Row, W, WaveButton, WaveIconButton, WavePage } from '../../src/wave/ui';
import { mayBeCounted, useParticipationStore as useParticipation } from '../../src/wave/presence';
import { ParticipationLine, PresenceCounter } from '../../src/wave/presence/components';

const leave = () => (router.canGoBack() ? router.back() : router.replace('/wave'));

function Session() {
  const t = useT();
  const { session, view } = useSessionView();
  const w = session ? waveById(session.waveId) : undefined;
  if (!session || !view || !w)
    return (
      <WavePage title={t('waveSession')}>
        <Empty title={t('waveNone')} body={t('waveNoneBody')}>
          <WaveButton kind="secondary" label={t('waveSeeWaves')} onPress={() => router.replace('/wave/waves')} />
        </Empty>
      </WavePage>
    );
  return isRunning(view.status) ? <Running view={view} wave={w} session={session} /> : <Complete session={session} view={view} wave={w} />;
}

const TICKS = 60;

/** The chosen time as sixty small marks. Read as one value, never as many. */
function Dial({ progress, accent, size, children }: { progress: number | null; accent: string; size: number; children: React.ReactNode }) {
  const lit = progress === null ? TICKS : Math.ceil((1 - progress) * TICKS);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={StyleSheet.absoluteFill} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {Array.from({ length: TICKS }, (_, i) => (
          <View key={i} style={[StyleSheet.absoluteFill, { alignItems: 'center', transform: [{ rotate: `${i * 6}deg` }] }]}>
            <View style={{ width: 2, height: i % 15 === 0 ? 14 : 8, borderRadius: 1, backgroundColor: i < lit ? accent : wave.borderStrong, opacity: progress === null ? 0.4 : 1 }} />
          </View>
        ))}
      </View>
      {children}
    </View>
  );
}

function Running({ view, wave: w, session }: { view: SessionView; wave: WaveDefinition; session: WaveSession }) {
  const t = useT();
  const participation = useParticipation();
  const counted = participation.localSessionId === session.id && mayBeCounted(participation.state) && participation.state !== 'ending';
  const insets = useSafeAreaInsets();
  const { rtl } = useWaveDirection();
  const clockText = useClock();
  const open = useOpenContent();
  const [ending, setEnding] = useState(false);
  const [dark, setDark] = useState(false);
  useSleepBrightness(dark);
  const { accent } = IDENTITY[w.identity];
  const paused = view.status === 'paused';
  const time = clockText(view.remainingMs ?? view.elapsedMs);
  const label = t(view.remainingMs === null ? 'waveSessionElapsed' : 'waveSessionRemaining');
  const { pause, resume, end } = useWave.getState();

  if (dark)
    return (
      <Pressable onPress={() => setDark(false)} accessibilityRole="button" accessibilityLabel={`${t(w.name)}. ${t('waveScreenFreeHint')}`} style={styles.dark}>
        <StatusBar hidden />
        <W as="support" center color="#59626F">
          {t('waveScreenFreeHint')}
        </W>
      </Pressable>
    );

  return (
    <View style={{ flex: 1, backgroundColor: wave.space, backgroundImage: sky(w.identity) }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 6, paddingBottom: insets.bottom + spacing.md, paddingHorizontal: spacing.md }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <WaveIconButton icon={rtl ? 'arrow-forward' : 'arrow-back'} label={t('back')} onPress={leave} />
          <Row gap={6}>
            <W as="meta" color={wave.ivory}>
              {t(counted ? 'presenceCounted' : 'waveSessionPrivate')}
            </W>
          </Row>
        </Row>
        <View style={styles.middle}>
          <W as="cinematic" center accessibilityRole="header">
            {t(w.name)}
          </W>
          <Dial progress={view.progress} accent={accent} size={264}>
            <View accessible accessibilityRole="timer" accessibilityLabel={`${time} ${label}${paused ? `. ${t('waveSessionPaused')}` : ''}`} style={{ alignItems: 'center' }}>
              <W as="counter" center>
                {time}
              </W>
              <W as="support" center color={wave.ivory}>
                {paused ? t('waveSessionPaused') : label}
              </W>
            </View>
          </Dial>
          <ParticipationLine localSessionId={session.id} />
          {counted ? <PresenceCounter compact /> : null}
        </View>
        <View style={[styles.actions, { gap: spacing.sm }]}>
          {w.content.kind === 'none' ? null : <WaveButton label={t(w.contentLabel)} onPress={() => open(w)} />}
          <WaveButton kind={w.content.kind === 'none' ? 'primary' : 'secondary'} icon="moon-outline" label={t('waveEnterScreenFree')} onPress={() => setDark(true)} />
          <Row style={{ justifyContent: 'center', flexWrap: 'wrap' }} gap={4}>
            {w.pausable ? <WaveButton kind="quiet" label={t(paused ? 'waveResume' : 'wavePause')} onPress={() => (paused ? resume() : pause())} /> : null}
            {waveEnabled('duaRipples') ? <WaveButton kind="quiet" label={t('waveMakeDua')} onPress={() => router.push('/wave/duas')} /> : null}
            <WaveButton kind="quiet" label={t('waveEnd')} onPress={() => setEnding(true)} />
          </Row>
        </View>
      </ScrollView>
      <Confirm
        visible={ending}
        title={t('waveEndTitle')}
        body={t('waveEndBody')}
        confirm={t('waveEnd')}
        cancel={t('waveKeep')}
        onClose={() => setEnding(false)}
        onConfirm={() => {
          setEnding(false);
          end();
        }}
      />
    </View>
  );
}

function Complete({ session, view, wave: w }: { session: WaveSession; view: SessionView; wave: WaveDefinition }) {
  const t = useT();
  const say = useFill();
  const clockText = useClock();
  const insets = useSafeAreaInsets();
  const saved = useWave((s) => s.history.some((r) => r.id === session.id));
  // Confirmed by the server for this session at some point. Joining alone never counts as "was counted".
  const wasCounted = useParticipation((p) => p.session !== null && (p.localSessionId === session.id || (p.localSessionId === null && p.session.startedAt - p.skew >= session.startedAt - 60_000)) && p.state !== 'failed');
  // Cleared as the page goes away, whichever way it is left, so it never flashes an empty page first.
  useEffect(
    () => () => {
      const last = useWave.getState().session;
      if (last?.id === session.id && last.endedAt !== null) useWave.getState().clearSession();
    },
    [session.id],
  );
  const reason = session.endedBy === 'time' ? 'waveDoneTime' : session.endedBy === 'expiry' ? 'waveDoneExpired' : 'waveDoneEnded';
  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: wave.space, backgroundImage: sky(w.identity) }}
      contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.md, paddingHorizontal: spacing.lg }}
    >
      <View style={[styles.middle, { alignItems: 'stretch', gap: spacing.sm }]}>
        <W as="meta" color={IDENTITY[w.identity].accent}>
          {t(w.name)}
        </W>
        <W as="cinematic" accessibilityRole="header">
          {t('waveDone')}
        </W>
        <W>{`${t(reason)} ${say('waveDoneOpen', { time: clockText(view.elapsedMs) })}`}</W>
        <W as="support" color={wave.ivory}>
          {t('waveDoneNote')}
        </W>
        {saved ? (
          <W as="support" color={wave.ivory}>
            {t('waveDoneSaved')}
          </W>
        ) : null}
        {wasCounted ? (
          <W as="support" color={wave.ivory}>
            {t('presenceDoneCounted')}
          </W>
        ) : null}
      </View>
      <View style={[styles.actions, { gap: spacing.sm }]}>
        <WaveButton label={t('waveDoneClose')} onPress={leave} />
        {waveEnabled('journey') ? (
          <WaveButton
            kind="secondary"
            label={t('waveDoneReflect')}
            onPress={() => router.replace({ pathname: '/wave/journey/journal', params: { kind: 'reflection', write: '1' } })}
          />
        ) : null}
      </View>
    </ScrollView>
  );
}

export default waveScreen(Session);

const styles = StyleSheet.create({
  dark: { flex: 1, backgroundColor: '#000000', alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 80, paddingHorizontal: 32 },
  middle: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.xl, paddingVertical: spacing.lg, width: '100%', maxWidth: 520, alignSelf: 'center' },
  actions: { width: '100%', maxWidth: 420, alignSelf: 'center' },
});
