/**
 * NOOR Wave inside the Quran readers. It follows the reader's own palette, never covers a verse, and never reports
 * what is being read. With Wave off it renders nothing.
 */
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts } from '@noor/design-system';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { placeDay, useNow } from '../life';
import { useStore, useT } from '../store';
import { T, usePalette } from '../ui';
import { waveById } from './catalog';
import { waveEnabled } from './flags';
import { useClock, useFill, useScheduler, useSessionView, useWaveDirection, useWaveHydrated } from './hooks';
import { isRunning } from './session';
import { useWave } from './store';
import { defaultVisibility, joinPublicly, useParticipationStore, usePresenceAvailable } from './presence';

const KAHF = 18;
const enabled = waveEnabled('quranIntegration');

/** Whether the Friday invitation belongs here: Surah Al-Kahf, on Friday, not yet dismissed, no session open. */
export function useKahfInvitation(surah: number) {
  const now = useNow(60_000);
  const scheduler = useScheduler();
  const ready = useWaveHydrated();
  const place = useStore((s) => s.place);
  const running = useWave((s) => s.session !== null && s.session.endedAt === null);
  const dismissed = useWave((s) => s.dismissed['friday-kahf']);
  if (!enabled || !ready || surah !== KAHF || running) return null;
  const wave = waveById('friday-kahf')!;
  const open = scheduler.availability(wave, now);
  // One dismissal holds for the whole Friday, which begins on Thursday evening.
  if (open.state !== 'open') return null;
  const friday = placeDay(place, open.end);
  return dismissed === friday ? null : { friday };
}

const join = () => useWave.getState().start('friday-kahf', null);

/** The invitation at the head of Surah Al-Kahf. Joining changes nothing about the reader or its place. */
export function KahfInvitation({ surah }: { surah: number }) {
  const t = useT();
  const p = usePalette();
  const { row, align } = useWaveDirection();
  const invitation = useKahfInvitation(surah);
  if (!invitation) return null;
  return (
    <View style={[styles.invite, { borderColor: p.border }]}>
      <View style={{ flexDirection: row, alignItems: 'flex-start', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <T variant="label" style={{ textAlign: align }}>
            {t('waveInviteKahfTitle')}
          </T>
          <T variant="caption" secondary style={{ textAlign: align }}>
            {t('waveInviteKahfBody')}
          </T>
        </View>
        <Pressable onPress={() => useWave.getState().dismiss('friday-kahf', invitation.friday)} accessibilityRole="button" accessibilityLabel={t('waveInviteLater')} hitSlop={10} style={styles.close}>
          <Ionicons name="close" size={18} color={p.textSecondary} />
        </Pressable>
      </View>
      <View style={{ flexDirection: row, flexWrap: 'wrap', alignItems: 'center', gap: 4 }}>
        <Pressable onPress={join} accessibilityRole="button" style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}>
          <T variant="label" color={p.accent}>
            {t('waveInviteJoin')}
          </T>
        </Pressable>
        <Pressable
          onPress={() => router.push({ pathname: '/wave/waves/[id]', params: { id: 'friday-kahf' } })}
          accessibilityRole="button"
          style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}
        >
          <T variant="caption" secondary style={{ fontFamily: fonts.semibold }}>
            {t('waveInviteInfo')}
          </T>
        </Pressable>
      </View>
    </View>
  );
}

/**
 * A quiet offer at the head of a surah to join the Global Quran Wave while reading, shown only when shared presence
 * is open, no session is running, and it was not dismissed today. Joining keeps the page, the bookmarks and any
 * recitation exactly as they are; it starts a session and the anonymous count, nothing else. What is read is never
 * sent. Reading without joining needs nothing at all.
 */
export function QuranWaveInvitation({ surah }: { surah: number }) {
  const t = useT();
  const p = usePalette();
  const { row, align } = useWaveDirection();
  const now = useNow(60_000);
  const place = useStore((s) => s.place);
  const ready = useWaveHydrated();
  const open = usePresenceAvailable();
  const running = useWave((s) => s.session !== null && s.session.endedAt === null);
  const today = placeDay(place, now);
  const dismissed = useWave((s) => s.dismissed['global-quran'] === today);
  const kahf = useKahfInvitation(surah);
  if (!enabled || !ready || !open || running || dismissed || kahf) return null;
  const join = () => {
    const w = waveById('global-quran')!;
    const session = useWave.getState().start(w.id, w.defaultDuration);
    const visibility = defaultVisibility();
    void joinPublicly({ wave: w.id, minutes: w.defaultDuration, localSessionId: session.id, visibility: visibility === 'private' ? 'global' : visibility });
  };
  return (
    <View style={[styles.invite, { borderColor: p.border }]}>
      <View style={{ flexDirection: row, alignItems: 'flex-start', gap: 8 }}>
        <View style={{ flex: 1 }}>
          <T variant="label" style={{ textAlign: align }}>
            {t('presenceReaderTitle')}
          </T>
          <T variant="caption" secondary style={{ textAlign: align }}>
            {t('presenceReaderBody')}
          </T>
        </View>
        <Pressable onPress={() => useWave.getState().dismiss('global-quran', today)} accessibilityRole="button" accessibilityLabel={t('waveInviteLater')} hitSlop={10} style={styles.close}>
          <Ionicons name="close" size={18} color={p.textSecondary} />
        </Pressable>
      </View>
      <View style={{ flexDirection: row, flexWrap: 'wrap', alignItems: 'center', gap: 4 }}>
        <Pressable onPress={join} accessibilityRole="button" accessibilityLabel={`${t('presenceReaderTitle')}. ${t('presenceReaderJoin')}`} style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}>
          <T variant="label" color={p.accent}>
            {t('presenceReaderJoin')}
          </T>
        </Pressable>
        <Pressable onPress={() => router.push({ pathname: '/wave/waves/[id]', params: { id: 'global-quran' } })} accessibilityRole="button" style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]}>
          <T variant="caption" secondary style={{ fontFamily: fonts.semibold }}>
            {t('presenceReaderOpen')}
          </T>
        </Pressable>
      </View>
    </View>
  );
}

/** Whether the readers show the status line, so a page can make room for it. */
export const useReaderWave = () => useWave((s) => enabled && s.session !== null && s.session.endedAt === null);

/** One thin line while a session is open: its name and time, a way back to it, and a way out that keeps the page. */
export function ReaderWaveStatus() {
  return useReaderWave() ? <Status /> : null;
}

function Status() {
  const t = useT();
  const say = useFill();
  const p = usePalette();
  const clockText = useClock();
  const { row } = useWaveDirection();
  const { session, view } = useSessionView();
  const wave = session ? waveById(session.waveId) : undefined;
  const counted = useParticipationStore((x) => session !== null && x.localSessionId === session.id && (x.state === 'active-foreground' || x.state === 'active-screen-free' || x.state === 'reconnecting'));
  // A finished session clears itself when reading: the page must not be interrupted by a completion screen.
  useEffect(() => {
    if (session && session.endedAt !== null) useWave.getState().clearSession();
  }, [session]);
  if (!session || !view || !wave || !isRunning(view.status)) return null;
  const time = view.status === 'paused' ? t('waveSessionPaused') : clockText(view.remainingMs ?? view.elapsedMs);
  const leave = () => {
    useWave.getState().end();
    useWave.getState().clearSession();
  };
  return (
    <View style={[styles.status, { flexDirection: row }]}>
      <Pressable
        onPress={() => router.push('/wave/session')}
        accessibilityRole="button"
        accessibilityLabel={`${t('waveReturn')}. ${say('waveReaderStatus', { name: t(wave.name), time })}${counted ? `. ${t('presenceCounted')}` : ''}`}
        style={[styles.statusMain, { flexDirection: row }]}
      >
        {counted ? <Ionicons name="globe-outline" size={13} color={p.accent} /> : <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: p.accent }} />}
        <T variant="caption" maxFontSizeMultiplier={LINE_SCALE} numberOfLines={1} style={{ flexShrink: 1 }}>
          {t(wave.name)}
        </T>
        <T variant="caption" maxFontSizeMultiplier={LINE_SCALE} secondary style={{ fontVariant: ['tabular-nums'] }}>
          {time}
        </T>
      </Pressable>
      <Pressable onPress={leave} accessibilityRole="button" hitSlop={6} style={styles.leave}>
        <T variant="caption" maxFontSizeMultiplier={LINE_SCALE} color={p.accent} style={{ fontFamily: fonts.bold }}>
          {t('waveReaderLeave')}
        </T>
      </Pressable>
    </View>
  );
}

/** Height of the line, which the fixed mushaf page makes room for. */
export const STATUS_HEIGHT = 36;
/** The line has a fixed height, so its words stop growing before they would be cut. Its spoken label says the same. */
const LINE_SCALE = 1.4;

/** The same line in the mushaf: the open session, or on Friday the invitation when Al-Kahf is on the page. */
export function useMushafWave(surahs: readonly number[]): 'status' | 'invitation' | null {
  const running = useReaderWave();
  const invitation = useKahfInvitation(surahs.includes(KAHF) ? KAHF : 0);
  return running ? 'status' : invitation ? 'invitation' : null;
}

export function MushafWaveLine({ show }: { show: 'status' | 'invitation' }) {
  const t = useT();
  const p = usePalette();
  const { row, align } = useWaveDirection();
  const invitation = useKahfInvitation(KAHF);
  if (show === 'status') return <ReaderWaveStatus />;
  if (!invitation) return null;
  return (
    <View style={[styles.status, { flexDirection: row }]}>
      <Pressable onPress={join} accessibilityRole="button" accessibilityLabel={`${t('waveInviteKahfTitle')}. ${t('waveInviteJoin')}`} hitSlop={4} style={[styles.statusMain, { flexDirection: row }]}>
        <T variant="caption" maxFontSizeMultiplier={LINE_SCALE} numberOfLines={1} style={{ flexShrink: 1, textAlign: align }}>
          {t('waveInviteKahfTitle')}
        </T>
        <T variant="caption" maxFontSizeMultiplier={LINE_SCALE} color={p.accent} numberOfLines={1} style={{ fontFamily: fonts.bold }}>
          {t('waveJoin')}
        </T>
      </Pressable>
      <Pressable onPress={() => useWave.getState().dismiss('friday-kahf', invitation.friday)} accessibilityRole="button" accessibilityLabel={t('waveInviteLater')} hitSlop={8} style={styles.leave}>
        <Ionicons name="close" size={17} color={p.textSecondary} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  invite: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 10, gap: 2 },
  close: { width: 32, height: 32, alignItems: 'center', justifyContent: 'center' },
  action: { minHeight: 44, justifyContent: 'center', paddingRight: 16 },
  status: { height: STATUS_HEIGHT, alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingHorizontal: 14 },
  statusMain: { flex: 1, height: STATUS_HEIGHT, alignItems: 'center', gap: 8 },
  leave: { height: STATUS_HEIGHT, justifyContent: 'center' },
});
