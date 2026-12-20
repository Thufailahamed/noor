import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts } from '@noor/design-system';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PlayerBar } from './player-bar';
import { paper } from './reading-theme';
import { useMiniPlayerState } from './recitation';
import { useStore, useT } from './store';
import { T, usePalette, type IconName } from './ui';

type Props = React.ComponentProps<typeof PlayerBar> & { name: string; first: number; onChoose: () => void };

export function ReaderPlayer({ name, first, onChoose, ...props }: Props) {
  const { recitation: audio, surah, ayahCount } = props;
  const reciter = useStore((s) => s.reciter);
  const p = usePalette();
  const t = useT();
  const insets = useSafeAreaInsets();
  const [expanded, setExpanded] = useState(false);
  const { visible } = useMiniPlayerState();
  if (visible) return null;
  const current = audio.ayah ?? first;
  const play = (number: number) => reciter ? void audio.play(number) : onChoose();
  const control = (icon: IconName, label: string, press: () => void, disabled = false) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={press} disabled={disabled}
      style={[styles.control, disabled && { opacity: 0.3 }]}>
      <Ionicons name={icon} size={20} color={p.text} />
    </Pressable>
  );

  if (reciter && audio.active && (expanded || audio.failure)) {
    return (
      <View>
        {!audio.failure && (
          <Pressable onPress={() => setExpanded(false)} accessibilityRole="button" accessibilityLabel={t('back')} style={{ alignItems: 'center', padding: 6 }}>
            <Ionicons name="chevron-down" size={20} color={p.text} />
          </Pressable>
        )}
        <PlayerBar {...props} />
      </View>
    );
  }
  return (
    <View style={[styles.bar, { marginBottom: insets.bottom + 10, backgroundColor: p === paper ? '#FFE9B9' : p.surfaceMuted, borderColor: p.border }]}>
      <Pressable accessibilityRole="button" accessibilityLabel={t(audio.playing ? 'pause' : 'play')} disabled={audio.loading}
        onPress={() => audio.loaded ? audio.toggle() : play(current)}
        style={[styles.play, { backgroundColor: p.primary }]}>
        {audio.loading ? <ActivityIndicator color={p.onPrimary} /> :
          <Ionicons name={audio.playing ? 'pause' : 'play'} size={21} color={p.onPrimary} />}
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={t('reciters')} onPress={onChoose} style={{ flex: 1, gap: 1 }}>
        <T variant="label" numberOfLines={1}>{name}{audio.ayah ? ` · ${audio.ayah}` : ''}</T>
        <T variant="caption" secondary style={{ fontSize: 12, lineHeight: 16 }}>{reciter?.name ?? t('reciters')}{audio.active ? ' · Quran Foundation' : ''}</T>
      </Pressable>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {audio.active && <Pressable accessibilityRole="button" accessibilityLabel={`${t('speed')} ${audio.rate}×`} onPress={audio.cycleRate} style={styles.control}>
          <T variant="caption" style={{ fontFamily: fonts.extrabold }}>{audio.rate}×</T>
        </Pressable>}
        {control('play-skip-back', t('previousAyah'), () => play(current - 1), current <= 1 || audio.loading)}
        {control('play-skip-forward', t('nextAyah'), () => play(current + 1), current >= ayahCount || audio.loading)}
        {audio.active ? control('chevron-up', t('moreActions'), () => setExpanded(true)) :
          control('headset-outline', 'NOOR Immersive', () => router.push({ pathname: '/immersive/player', params: { surah, ayah: current } }))}
      </View>
      <View style={[styles.line, { backgroundColor: p.primary, width: `${(audio.ayah ?? 0) / ayahCount * 100}%` }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    marginHorizontal: 14, marginTop: 6, flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingVertical: 13, paddingLeft: 13, paddingRight: 5, borderRadius: 20, borderWidth: 1,
    overflow: 'hidden', boxShadow: '0px 4px 14px rgba(74, 52, 14, .13)',
  },
  play: { width: 44, height: 44, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  control: { width: 36, height: 42, alignItems: 'center', justifyContent: 'center' },
  line: { position: 'absolute', bottom: 0, left: 0, height: 3 },
});
