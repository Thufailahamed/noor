import { Icon3D } from '../../src/icon-3d';
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts } from '@noor/design-system';
import { paper } from '../../src/reading-theme';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Image,
  type ImageSourcePropType,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReduceMotion } from '../../src/immersive/backdrop';
import { useImmersive } from '../../src/immersive/preferences';
import { builtInThemes } from '../../src/immersive/themes';
import { Control, cream, gold, jade, serif, sky, type Icon } from '../../src/immersive/ui';
import { useQuran } from '../../src/quran';
import { useRecitationEngine } from '../../src/recitation';
import { useT } from '../../src/store';

const art = (id: string): number => builtInThemes.find((theme) => theme.id === id)?.image ?? 0;
const scenery = {
  dunes: art('night-dunes'),
  alpine: art('alpine-mist'),
  ocean: art('ocean-light'),
  nebula: art('violet-nebula'),
  aurora: art('aurora'),
};
const ink = '#061F24';

export default function ImmersiveHome() {
  const safe = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [focused, setFocused] = useState(false);
  useFocusEffect(
    useCallback(() => {
      setFocused(true);
      return () => setFocused(false);
    }, []),
  );
  const t = useT();
  const last = useImmersive((state) => state.history[0]);
  const data = useQuran().data;
  const engine = useRecitationEngine();
  const current = engine.target ?? last?.surah;
  const resume = Boolean(current);
  const title = current ? data?.surahs[current - 1]?.nameSimple : null;
  const openPlayer = () =>
    router.push({
      pathname: '/immersive/player',
      params: engine.target ? {} : last ? { surah: last.surah, ayah: last.ayah, resume: '1' } : { surah: 1 },
    });
  const play = (mode: string, extra: Record<string, string | number> = {}) =>
    router.push({ pathname: '/immersive/player', params: { mode, ...extra } });

  // Slow cinematic drift on the scenery while the screen is visible; disabled for reduced motion.
  const reduced = useReduceMotion();
  const drift = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!focused || reduced) {
      drift.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(drift, { toValue: 1, duration: 24_000, useNativeDriver: true, isInteraction: false }),
        Animated.timing(drift, { toValue: 0, duration: 24_000, useNativeDriver: true, isInteraction: false }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [focused, reduced, drift]);
  const scroll = useRef(new Animated.Value(0)).current;
  const tile = (Math.min(width, 690) - 52) / 2;
  const verse = engine.target ? engine.ayah : last?.ayah;
  return (
    <View style={[styles.screen, { paddingTop: safe.top }]}>
      <Animated.ScrollView
        style={{ backgroundColor: paper.background }}
        contentContainerStyle={{ paddingBottom: safe.bottom + 36 }}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scroll } } }], { useNativeDriver: true })}
      >
        <View style={{ overflow: 'hidden', backgroundColor: ink, paddingBottom: 100 }}>
          <Animated.View
            pointerEvents="none"
            style={[
              StyleSheet.absoluteFill,
              {
                transform: [
                  {
                    translateY: scroll.interpolate({
                      inputRange: [0, 300],
                      outputRange: [0, 45],
                      extrapolate: 'clamp',
                    }),
                  },
                  { scale: drift.interpolate({ inputRange: [0, 1], outputRange: [1, 1.07] }) },
                ],
              },
            ]}
          >
            <Image source={sky} resizeMode="stretch" style={styles.fill} />
          </Animated.View>
          <View style={styles.header}>
            <Control
              icon="chevron-back"
              label={t('back')}
              onPress={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/quran'))}
            />
            <Text style={styles.eyebrow}>NOOR ✦ QURAN</Text>
            <Control
              icon="time-outline"
              label="Listening history"
              onPress={() => router.push('/immersive/history')}
            />
          </View>

          <View style={{ alignItems: 'center' }}>
            <Text accessibilityRole="header" style={styles.heading}>
              Immersive
            </Text>
            <Text style={styles.description}>Listen to the Quran, verse by verse</Text>
          </View>
        </View>
        <View style={styles.body}>
          <Pressable
            onPress={openPlayer}
            accessibilityRole="button"
            style={({ pressed }) => [styles.start, pressed && { transform: [{ scale: 0.98 }] }]}
          >
            <Icon3D icon="headset" size={68} color={jade} />
            <View style={{ flex: 1 }}>
              <Text style={styles.kicker}>{resume ? 'CONTINUE LISTENING' : 'BEGIN LISTENING'}</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit style={styles.startText}>
                {title ?? data?.surahs[0]?.nameSimple ?? 'Al-Faatiha'}
              </Text>
              <Text style={styles.rowDetail}>
                Surah {current ?? 1} · Ayah {verse ?? 1}
              </Text>
            </View>
            <View style={styles.startIcon}>
              <Ionicons name={engine.playing ? 'musical-notes' : 'play'} color={gold} size={22} />
            </View>
          </Pressable>
          <Heading label="Listening modes" />
          <SceneTile
            image={scenery.alpine}
            icon="book-outline"
            title="Full Surah"
            detail="Choose from 114 Surahs"
            focus={0.12}
            tall
            onPress={() => router.push('/immersive/surahs')}
          />
          <View style={styles.grid}>
            <SceneTile
              image={scenery.ocean}
              icon="compass-outline"
              title="Discover"
              detail="Ayah by ayah"
              focus={0}
              size={tile}
              onPress={() => play('discover', { surah: current ?? 1, ayah: engine.ayah ?? 1 })}
            />
            <SceneTile
              image={scenery.aurora}
              icon="leaf-outline"
              title="Reflect"
              detail="Tafsir & notes"
              focus={0.02}
              size={tile}
              onPress={() => play('reflection')}
            />
            <SceneTile
              image={scenery.nebula}
              icon="scan-outline"
              title="Focus"
              detail="Just the verse"
              focus={0.05}
              size={tile}
              onPress={() => play('focus')}
            />
            <SceneTile
              image={scenery.dunes}
              icon="moon-outline"
              title="Sleep"
              detail="Dimmed, with timer"
              focus={1}
              size={tile}
              onPress={() => play('sleep')}
            />
          </View>

          <Heading label="Explore" />
          <View style={styles.group}>
            <Row
              icon="images-outline"
              title="Visual themes"
              detail="Scenery for every mood"
              onPress={() => router.push('/immersive/themes')}
            />
            <Row
              icon="headset-outline"
              title="Listening presets"
              detail="Save your preferred appearance"
              onPress={() => router.push('/immersive/presets')}
            />
            <Row
              icon="trail-sign-outline"
              title="Listening journeys"
              detail="Build a passage playlist"
              onPress={() => router.push('/immersive/journeys')}
            />
            <Row
              icon="search-outline"
              title="Find passages"
              detail="Search by ayah, word or topic"
              onPress={() => router.push('/immersive/find')}
            />
            <Row
              icon="film-outline"
              title="NOOR Studio"
              detail="Create a recitation video"
              onPress={() => router.push('/immersive/studio')}
            />
            <Row
              icon="bookmark-outline"
              title={t('bookmarks')}
              onPress={() => router.push({ pathname: '/library', params: { tab: 'bookmarks' } })}
            />
            <Row
              icon="cloud-download-outline"
              title="Offline downloads"
              detail="Listen without a connection"
              last
              onPress={() => router.push('/immersive/downloads')}
            />
          </View>
        </View>
      </Animated.ScrollView>
    </View>
  );
}

function Heading({ label }: { label: string }) {
  return (
    <View style={styles.headingRow}>
      <Text style={styles.section}>{label}</Text>
      <View style={styles.sectionRule} />
    </View>
  );
}

function SceneTile({
  image,
  icon,
  title,
  detail,
  onPress,
  size,
  tall,
  focus = 0.5,
}: {
  image: ImageSourcePropType;
  icon: Icon;
  title: string;
  detail: string;
  onPress: () => void;
  size?: number;
  tall?: boolean;
  /** Vertical focal point of the 9:16 artwork, 0 = top, 1 = bottom. */
  focus?: number;
}) {
  const [box, setBox] = useState({ width: size ?? 0, height: tall ? 142 : (size ?? 0) * 0.89 });
  const artHeight = box.width / 0.5625;
  const offset = -Math.max(0, artHeight - box.height) * focus;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${detail}`}
      onPress={onPress}
      style={({ pressed }) => [
        styles.tile,
        tall ? styles.tall : { width: size, height: (size ?? 160) * 0.89 },
        pressed && { transform: [{ scale: 0.97 }] },
      ]}
    >
      <View style={StyleSheet.absoluteFill} onLayout={(event) => setBox(event.nativeEvent.layout)}>
        <Image
          source={image}
          resizeMode="cover"
          style={{
            position: 'absolute',
            left: 0,
            top: offset,
            width: box.width,
            height: Math.max(artHeight, box.height),
          }}
        />
      </View>
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundImage: 'linear-gradient(180deg, rgba(3,22,24,0.02) 14%, rgba(3,22,24,0.94))' },
        ]}
      />
      <View style={styles.tileIcon}>
        <Icon3D icon={icon} size={30} color={gold} />
      </View>
      <View style={styles.tileText}>
        <Text style={[styles.tileTitle, tall && { fontSize: 29 }]}>{title}</Text>
        <Text style={styles.tileDetail}>{detail}</Text>
      </View>
      {tall ? (
        <View style={styles.tileGo}>
          <Ionicons name="arrow-forward" size={18} color="#1d1812" />
        </View>
      ) : null}
    </Pressable>
  );
}

function Row({
  icon,
  title,
  detail,
  onPress,
  last,
}: {
  icon: Icon;
  title: string;
  detail?: string;
  onPress: () => void;
  last?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        !last && styles.rowDivider,
        pressed && { backgroundColor: 'rgba(160,120,40,0.10)' },
      ]}
    >
      <View style={styles.rowIcon}>
        <Icon3D icon={icon} size={36} color={jade} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{title}</Text>
        {detail ? <Text style={styles.rowDetail}>{detail}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={16} color={paper.accent} />
    </Pressable>
  );
}

const glass = paper.surface;
const hairline = paper.border;

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: ink },
  fill: { width: '100%', height: '100%' },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  eyebrow: { color: gold, fontFamily: fonts.extrabold, letterSpacing: 3.2, fontSize: 11 },
  heading: {
    color: cream,
    fontFamily: 'CormorantGaramond_700Bold',
    fontSize: 54,
    lineHeight: 58,
    letterSpacing: -0.5,
    marginTop: 6,
    textShadowColor: 'rgba(0,0,0,0.5)',
    textShadowRadius: 14,
  },
  description: {
    color: cream,
    fontFamily: fonts.displayItalic,
    fontSize: 20,
    lineHeight: 27,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: 8,
  },

  start: {
    marginTop: -55,
    backgroundColor: paper.surface,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: gold,
    padding: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    boxShadow: '0 6px 16px #59391620',
  },
  startIcon: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: jade,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kicker: { fontFamily: fonts.extrabold, fontSize: 10, letterSpacing: 1.5, color: paper.accent },
  startText: { fontFamily: serif, fontSize: 29, color: jade },
  body: { paddingHorizontal: 20, gap: 12, alignSelf: 'center', width: '100%', maxWidth: 690 },
  headingRow: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 14 },
  section: { color: jade, fontFamily: serif, fontSize: 28 },
  sectionRule: { flex: 1, height: 1, backgroundColor: '#DFC996' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: {
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: '#0E3035',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: hairline,
    justifyContent: 'flex-end',
  },
  tall: { height: 142, width: '100%' },
  tileIcon: {
    position: 'absolute',
    top: 12,
    left: 12,
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(8,12,18,0.55)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: hairline,
  },
  tileText: { padding: 14, gap: 1 },
  tileTitle: { color: cream, fontFamily: serif, fontSize: 25 },
  tileDetail: { color: cream, fontFamily: fonts.medium, fontSize: 13 },
  tileGo: {
    position: 'absolute',
    right: 14,
    bottom: 16,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: gold,
    alignItems: 'center',
    justifyContent: 'center',
  },
  group: {
    borderRadius: 22,
    overflow: 'hidden',
    backgroundColor: glass,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: hairline,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    minHeight: 64,
  },
  rowDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: paper.border },
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: paper.surfaceMuted,
  },
  rowTitle: { color: jade, fontFamily: fonts.bold, fontSize: 16 },
  rowDetail: { color: paper.textSecondary, fontFamily: fonts.regular, fontSize: 13, marginTop: 1 },
});
