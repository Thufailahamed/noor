import Ionicons from '@expo/vector-icons/Ionicons';
import { radius, spacing } from '@noor/design-system';
import { router, useSegments } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuran } from './quran';
import { useMiniPlayerState } from './recitation';
import { useStore, useT } from './store';
import { T, goldBackground, heroBackground, usePalette } from './ui';
import { useTabChrome } from './tab-chrome';

/** Keeps recitation in reach after the reader is closed: what is playing, play or pause, and close. */
export function MiniPlayer() {
  const t = useT();
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const segments = useSegments() as string[];
  const chrome = useTabChrome((s) => s.height);
  const quran = useQuran().data;
  const reciter = useStore((s) => s.reciter);
  const { visible, engine } = useMiniPlayerState();

  const first = segments[0];
  if (first === 'immersive') return null;
  if (first === 'life' && segments[1] === 'tasbih') return null;
  // A Wave session keeps its screen empty; its way back to the reader leads to the same controls.
  if (first === 'wave' && segments[1] === 'session') return null;
  if (!visible || engine.target === null || first === 'onboarding' || first === 'index') return null;

  // On the tabs, sit just above the docked tab bar and its banner.
  // The mushaf reader has page controls and Listen along its bottom edge (about 112 above the inset): sit above them.
  const bottom =
    first === '(tabs)'
      ? chrome + spacing.sm
      : insets.bottom + spacing.sm + (first === 'mushaf' ? 112 : 0);
  const surah = quran?.surahs[engine.target - 1];
  const name = surah?.nameSimple ?? `${engine.target}`;
  const progress = engine.ayah && surah?.ayahCount ? Math.min(engine.ayah / surah.ayahCount, 1) : 0;

  return (
    <View pointerEvents="box-none" style={[styles.wrap, { bottom }]}>
      <View style={[styles.card, { backgroundImage: heroBackground(p), borderColor: 'rgba(229, 208, 172, 0.22)' }]}>
        <Pressable
          onPress={() => router.push(`/surah/${engine.target}`)}
          accessibilityRole="button"
          accessibilityLabel={engine.ayah ? `${name} · ${engine.target}:${engine.ayah}` : name}
          style={styles.info}
        >
          <View style={styles.badge}>
            <T variant="label" color={p.accentSoft}>
              {engine.target}
            </T>
          </View>
          <View style={styles.text}>
            <View style={styles.titleRow}>
              <T variant="label" color="#FFFFFF" numberOfLines={1} style={styles.title}>
                {name}
              </T>
              {engine.ayah ? (
                <T variant="caption" color={p.accentSoft}>
                  {engine.target}:{engine.ayah}
                </T>
              ) : null}
              {engine.sleepTimer !== null ? (
                <Ionicons name="moon" size={12} color={p.accentSoft} />
              ) : null}
            </View>
            {reciter ? (
              <T variant="caption" color="rgba(255, 255, 255, 0.62)" numberOfLines={1}>
                {reciter.name}
              </T>
            ) : null}
          </View>
        </Pressable>
        <Pressable
          onPress={engine.toggle}
          disabled={engine.loading}
          accessibilityRole="button"
          accessibilityLabel={t(engine.playing ? 'pause' : 'play')}
          style={({ pressed }) => [styles.main, { backgroundImage: goldBackground, opacity: pressed ? 0.85 : 1 }]}
        >
          {engine.loading ? (
            <ActivityIndicator color="#1A1307" />
          ) : (
            <Ionicons name={engine.playing ? 'pause' : 'play'} size={22} color="#1A1307" style={engine.playing ? undefined : styles.playNudge} />
          )}
        </Pressable>
        <Pressable
          onPress={engine.stop}
          accessibilityRole="button"
          accessibilityLabel={t('closePlayer')}
          hitSlop={8}
          style={styles.close}
        >
          <Ionicons name="close" size={16} color="rgba(255, 255, 255, 0.8)" />
        </Pressable>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${progress * 100}%` }]} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 0, right: 0, paddingHorizontal: 14 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 10,
    paddingLeft: 10,
    paddingRight: 10,
    borderRadius: radius.pill,
    borderWidth: 1,
    overflow: 'hidden',
    boxShadow: '0px 14px 32px rgba(4, 20, 14, 0.42)',
  },
  info: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  badge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(229, 208, 172, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(229, 208, 172, 0.4)',
  },
  text: { flex: 1, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  title: { flexShrink: 1 },
  main: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    boxShadow: '0px 4px 14px rgba(198, 156, 88, 0.5)',
  },
  playNudge: { marginLeft: 2 },
  close: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  track: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, backgroundColor: 'rgba(255, 255, 255, 0.08)' },
  fill: { height: 3, backgroundColor: '#D9B878' },
});
