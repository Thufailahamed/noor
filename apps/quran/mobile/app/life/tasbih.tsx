import { JourneySky } from '../../src/journey-ui';
/* eslint-disable @typescript-eslint/no-require-imports */
import { Icon3D } from '../../src/icon-3d';
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts } from '@noor/design-system';
import { useAudioPlayer } from 'expo-audio';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Alert,
  Animated,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { GestureDetector, GestureHandlerRootView, usePanGesture } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';
import { fill } from '../../src/i18n-life';
import { useDirection } from '../../src/kit';
import { useT } from '../../src/store';
import { Bead, BeadStrand, beadMaterials, TasbihDial, tasbihColors as c } from '../../src/tasbih-art';
import { DhikrPicker, TasbihTargetEditor } from '../../src/tasbih-dialogs';
import { newTasbihSession, tasbihProgress, TASBIH_DHIKR, TASBIH_MATERIALS } from '../../src/tasbih';
import { useTasbihStore } from '../../src/tasbih-store';
import { T, type IconName } from '../../src/ui';

const TICK = require('../../assets/tasbih/tick.wav') as number;
const ROUND = require('../../assets/tasbih/round.wav') as number;

export default function Tasbih() {
  const t = useT();
  const completeMessage = t('tasbihRoundComplete');
  const { row, align, rtl } = useDirection();
  const { width, height, fontScale } = useWindowDimensions();
  const selected = useTasbihStore((s) => s.selected);
  const savedSession = useTasbihStore((s) => s.sessions[s.selected]);
  const material = useTasbihStore((s) => s.material);
  const sound = useTasbihStore((s) => s.sound);
  const [sheet, setSheet] = useState<'picker' | 'target' | null>(null);
  const motion = useRef(new Animated.Value(0)).current;
  const reduceMotion = useRef(false);
  const tick = useAudioPlayer(TICK);
  const chime = useAudioPlayer(ROUND);

  useEffect(() => {
    let mounted = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (mounted) reduceMotion.current = value;
    });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', (value) => {
      reduceMotion.current = value;
    });
    return () => {
      mounted = false;
      subscription.remove();
    };
  }, []);

  const move = useCallback(
    (direction: 1 | -1) => {
      const store = useTasbihStore.getState();
      const next = store.step(direction);
      if (!next) return;
      if (!reduceMotion.current) {
        motion.stopAnimation();
        motion.setValue(direction * 17);
        Animated.spring(motion, { toValue: 0, useNativeDriver: true, speed: 33, bounciness: 5 }).start();
      }
      const completed = direction === 1 && tasbihProgress(next).complete;
      if (store.sound && direction === 1) {
        const player = completed ? chime : tick;
        // Seek before playing so another quick tap retriggers the sound.
        void player
          .seekTo(0)
          .then(() => {
            if (useTasbihStore.getState().sound) player.play();
          })
          .catch(() => {});
      }
      if (completed) AccessibilityInfo.announceForAccessibility(completeMessage);
    },
    [motion, tick, chime, completeMessage],
  );

  const swipe = usePanGesture({
    runOnJS: true,
    activeOffsetX: -18,
    failOffsetY: [-16, 16],
    maxPointers: 1,
    onDeactivate: ({ translationX, translationY, canceled }) => {
      if (!canceled && translationX < -34 && -translationX > Math.abs(translationY)) move(-1);
    },
  });

  const { total, target } = savedSession ?? newTasbihSession(selected);
  const { round, count, complete } = tasbihProgress({ total, target });
  const roundLabel = fill(t('tasbihRound'), { n: round });
  const phrase = TASBIH_DHIKR.find((item) => item.id === selected);
  const contentWidth = Math.min(width, 520);
  const dialSize = Math.min(contentWidth - 36, height < 720 ? 204 : 242);
  const dialHeight = dialSize + Math.max(0, (fontScale - 1.25) * 100);

  const reset = () =>
    Alert.alert(t('tasbihReset'), t('tasbihResetBody'), [
      { text: t('hifzCancel'), style: 'cancel' },
      { text: t('tasbihReset'), style: 'destructive', onPress: () => useTasbihStore.getState().reset() },
    ]);

  return (
    <GestureHandlerRootView>
      <SafeAreaView style={styles.screen}>
        <StatusBar style="light" />
        <View pointerEvents="none" style={styles.glow} />
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 455 }}>
          <JourneySky />
          <View
            style={[
              StyleSheet.absoluteFill,
              { backgroundImage: 'linear-gradient(to bottom,#061F2422 0%,#061F2444 66%,#061F24 100%)' },
            ]}
          />
        </View>
        <View style={[styles.header, { flexDirection: row }]}>
          <Control
            icon={rtl ? 'arrow-forward' : 'arrow-back'}
            label={t('back')}
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/life'))}
          />
          {width >= 380 && <Icon3D icon="hand-left" size={33} color={c.gold} />}
          <T
            variant="headline"
            accessibilityRole="header"
            color={c.cream}
            style={[styles.title, { textAlign: align }]}
          >
            {t('tasbih')}
          </T>
          <Control icon="refresh-outline" label={t('tasbihReset')} disabled={total === 0} onPress={reset} />
          <Control
            icon={sound ? 'volume-medium-outline' : 'volume-mute-outline'}
            label={t(sound ? 'tasbihSoundOff' : 'tasbihSoundOn')}
            selected={sound}
            onPress={() => {
              useTasbihStore.getState().toggleSound();
              if (sound) {
                tick.pause();
                chime.pause();
              }
            }}
          />
        </View>

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          directionalLockEnabled
          bounces={false}
        >
          <GestureDetector gesture={swipe}>
            <View style={styles.stage}>
              <View style={[styles.dialArea, { height: dialHeight }]}>
                <TasbihDial size={dialSize} progress={count / target} />
                <Pressable
                  testID="tasbih-count"
                  accessibilityRole="button"
                  accessibilityLabel={t('tasbihTap')}
                  accessibilityValue={{
                    min: 0,
                    max: target,
                    now: count,
                    text: complete
                      ? `${roundLabel}, ${completeMessage}, ${count} / ${target}`
                      : `${roundLabel}, ${count} / ${target}`,
                  }}
                  accessibilityHint={t('tasbihSwipe')}
                  onPress={() => move(1)}
                  style={({ pressed }) => [styles.countButton, pressed && styles.countPressed]}
                >
                  <T variant="caption" color={complete ? c.gold : c.muted} style={styles.round}>
                    {roundLabel}
                  </T>
                  <T
                    color={c.cream}
                    maxFontSizeMultiplier={1.35}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    style={[
                      styles.count,
                      { fontSize: Math.round(dialSize * 0.4), lineHeight: Math.round(dialSize * 0.44) },
                    ]}
                  >
                    {String(count).padStart(2, '0')}
                  </T>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={fill(t('tasbihEditTarget'), { n: target })}
                  onPress={() => setSheet('target')}
                  style={({ pressed }) => [styles.goal, { flexDirection: row }, pressed && styles.pressed]}
                >
                  <T variant="caption" color={c.gold} style={styles.goalText}>
                    / {target}
                  </T>
                  <Ionicons name="pencil-outline" size={14} color={c.gold} />
                </Pressable>
              </View>

              <Pressable
                accessible={false}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                onPress={() => move(1)}
                style={styles.strandButton}
              >
                <BeadStrand material={material} width={contentWidth} motion={motion} />
                <View style={styles.tapLabel}>
                  <Ionicons
                    name={complete ? 'checkmark-circle-outline' : 'finger-print-outline'}
                    size={17}
                    color={c.gold}
                  />
                  <T
                    variant="label"
                    color={c.gold}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    style={{ minWidth: 124, textAlign: 'center', fontFamily: fonts.bold }}
                  >
                    {complete ? t('tasbihRoundComplete') : t('tasbihTap')}
                  </T>
                </View>
                <T variant="caption" color={c.muted} style={styles.swipeHint}>
                  {t('tasbihSwipe')}
                </T>
              </Pressable>
              <View style={[styles.sessionFooter, { flexDirection: row }]}>
                <T variant="caption" color={c.muted} style={styles.flex}>
                  {fill(t('tasbihTotal'), { n: total })}
                </T>
                <Control icon="remove" label={t('tasbihUndo')} disabled={total === 0} onPress={() => move(-1)} />
              </View>
            </View>
          </GestureDetector>

          <View style={styles.panel}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={[t('tasbihPicker'), phrase?.arabic ?? t('tasbihFree')].join(', ')}
              onPress={() => setSheet('picker')}
              style={({ pressed }) => [styles.dhikr, { flexDirection: row }, pressed && styles.pressed]}
            >
              <View style={styles.dhikrIcon}>
                <Ionicons name="leaf-outline" size={22} color={c.gold} />
              </View>
              <View style={styles.flex}>
                <T variant="caption" color="#635943" style={{ textAlign: align }}>
                  {t('tasbihPicker')}
                </T>
                <T variant="label" color="#103D35" style={[phrase && styles.phrase, { textAlign: align }]}>
                  {phrase?.arabic ?? t('tasbihFree')}
                </T>
                {phrase && !rtl ? (
                  <T variant="caption" color="#635943">
                    {phrase.transliteration}
                  </T>
                ) : null}
              </View>
              <Ionicons name="chevron-down" size={17} color="#936224" />
            </Pressable>
            <View style={styles.materialSection}>
              <View style={[styles.materialHeading, { flexDirection: row }]}>
                <T variant="label" color="#103D35" style={styles.flex}>
                  {t('tasbihBeads')}
                </T>
                <T variant="caption" color="#936224">
                  {t(beadMaterials[material].label)}
                </T>
              </View>
              <View style={[styles.materialRow, { flexDirection: row }]}>
                {TASBIH_MATERIALS.map((option) => (
                  <Pressable
                    key={option}
                    accessibilityRole="radio"
                    accessibilityLabel={t(beadMaterials[option].label)}
                    accessibilityState={{ checked: material === option }}
                    onPress={() => useTasbihStore.getState().setMaterial(option)}
                    style={({ pressed }) => [
                      styles.material,
                      material === option && styles.materialActive,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Bead material={option} size={31} />
                  </Pressable>
                ))}
              </View>
            </View>
          </View>
        </ScrollView>

        {sheet === 'picker' ? (
          <DhikrPicker
            selected={selected}
            onClose={() => setSheet(null)}
            onSelect={(id) => {
              useTasbihStore.getState().select(id);
              setSheet(null);
            }}
          />
        ) : null}
        {sheet === 'target' ? (
          <TasbihTargetEditor
            target={target}
            onClose={() => setSheet(null)}
            onSave={(value) => {
              useTasbihStore.getState().setTarget(value);
              setSheet(null);
            }}
          />
        ) : null}
      </SafeAreaView>
    </GestureHandlerRootView>
  );
}

function Control({
  icon,
  label,
  onPress,
  disabled,
  selected,
}: {
  icon: IconName;
  label: string;
  onPress: () => void;
  disabled?: boolean;
  selected?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled, selected }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.control,
        selected && styles.controlSelected,
        disabled && styles.disabled,
        pressed && styles.pressed,
      ]}
    >
      <Ionicons name={icon} size={21} color={selected ? c.gold : c.cream} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.background },
  glow: {
    ...StyleSheet.absoluteFill,
    backgroundImage: 'radial-gradient(ellipse at 50% 36%, #14413C 0%, #0A2D30 36%, #061F24 70%)',
  },
  header: {
    alignItems: 'center',
    gap: 9,
    width: '100%',
    maxWidth: 520,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingVertical: 8,
  },
  title: { flex: 1, marginHorizontal: 4, fontFamily: 'CormorantGaramond_700Bold', fontSize: 29, lineHeight: 34 },
  control: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#FFE2A84A',
    backgroundColor: c.panel,
    alignItems: 'center',
    justifyContent: 'center',
  },
  controlSelected: { borderColor: '#9E845B', backgroundColor: c.control },
  disabled: { opacity: 0.42 },
  pressed: { opacity: 0.72 },
  scroll: { flex: 1 },
  scrollContent: { flexGrow: 1, alignItems: 'center', paddingBottom: 6 },
  stage: {
    flexGrow: 1,
    justifyContent: 'center',
    width: '100%',
    maxWidth: 520,
    paddingTop: 12,
    paddingBottom: 16,
  },
  dialArea: { alignItems: 'center', justifyContent: 'center' },
  countButton: { ...StyleSheet.absoluteFill, justifyContent: 'center', alignItems: 'center', paddingBottom: 22 },
  countPressed: { opacity: 0.86 },
  round: {
    fontFamily: fonts.bold,
    letterSpacing: 2.2,
    textTransform: 'uppercase',
    textAlign: 'center',
    marginBottom: 5,
  },
  count: {
    fontFamily: fonts.semibold,
    fontVariant: ['tabular-nums'],
    letterSpacing: -5,
    textAlign: 'center',
    width: '80%',
  },
  goal: {
    position: 'absolute',
    bottom: 16,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: c.border,
    paddingHorizontal: 14,
    backgroundColor: c.panel,
  },
  goalText: { fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
  strandButton: { alignItems: 'center' },
  tapLabel: {
    backgroundColor: '#08272BE6',
    minWidth: 190,
    borderRadius: 22,
    marginVertical: 5,
    minHeight: 40,
    justifyContent: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 12,
  },
  swipeHint: { textAlign: 'center', paddingHorizontal: 14 },
  sessionFooter: { marginTop: 4, paddingHorizontal: 26, alignItems: 'center', gap: 12 },
  panel: {
    width: '100%',
    maxWidth: 520,
    borderTopWidth: 1,
    borderColor: '#D8B779',
    backgroundColor: '#FFF7E3',
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    padding: 18,
    gap: 16,
  },
  dhikr: {
    borderRadius: 19,
    backgroundColor: '#FFFCF3',
    borderWidth: 1,
    borderColor: '#E6DAC1',
    padding: 12,
    alignItems: 'center',
    gap: 12,
  },
  dhikrIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: c.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flex: { flex: 1 },
  phrase: { fontSize: 21, lineHeight: 32 },
  materialSection: { gap: 10 },
  materialHeading: { alignItems: 'center', gap: 8, paddingHorizontal: 2 },
  materialRow: { justifyContent: 'space-between', gap: 5 },
  material: {
    flex: 1,
    maxWidth: 76,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E6DAC1',
    backgroundColor: '#F3EAD3',
  },
  materialActive: { borderColor: '#C59B52', backgroundColor: '#0D4840' },
});
