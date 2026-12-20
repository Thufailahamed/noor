import { withJourneyTheme, JourneySky } from '../../src/journey-ui';
/**
 * The adhan screen: shown when a prayer alert is tapped, or at prayer time while the app is open.
 * Plays the chosen sound when the prayer has just come in, and offers the supplication after the adhan.
 */
import { Icon3D } from '../../src/icon-3d';
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import { ADHKAR, PRAYER_NAMES, type PrayerName } from '@noor/lifestyle';
import { QURAN_FONT } from '@noor/quran-content';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { PRAYER_ARABIC, PRAYER_ICON, useAlertSound } from '../../src/adhan-ui';
import { placeDay, prayerLabel, useFormatTime, useNow, usePrayerDay } from '../../src/life';
import { usePlaceName } from '../../src/life-ui';
import { useStore, useT } from '../../src/store';
import { Ornament, T, heroBackground, usePalette } from '../../src/ui';

/** The sound plays by itself only this soon after the prayer's time. */
const FRESH_MS = 10 * 60_000;

export default withJourneyTheme(AdhanScreen);
function AdhanScreen() {
  const t = useT();
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ prayer?: string; day?: string; test?: string }>();
  const place = useStore((s) => s.place);
  const adhan = useStore((s) => s.adhan);
  const language = useStore((s) => s.language);
  const now = useNow(1000);
  const prayer: PrayerName = PRAYER_NAMES.includes(params.prayer as PrayerName)
    ? (params.prayer as PrayerName)
    : 'dhuhr';
  const day = params.day && /^\d{4}-\d{2}-\d{2}$/.test(params.day) ? params.day : placeDay(place, now);
  const times = usePrayerDay(day);
  const format = useFormatTime();
  const placeName = usePlaceName();
  const sound = useAlertSound();
  const started = useRef(false);

  const label = t(prayerLabel(prayer, day));
  const jumuah = label === t('jumuah');
  const time = times?.[prayer];
  const style = prayer === 'sunrise' ? adhan.prayers.fajr.style : adhan.prayers[prayer].style;
  const soundId = prayer === 'fajr' ? adhan.fajrSound : adhan.sound;
  const dua = ADHKAR.find((d) => d.id === 'after-adhan');

  // Play once, when the prayer has only just come in and the alert is set to the adhan.
  useEffect(() => {
    if (started.current || !time) return;
    started.current = true;
    const fresh = params.test === '1' || Math.abs(Date.now() - time.getTime()) < FRESH_MS;
    if (fresh && style === 'adhan') sound.play(soundId, true);
  }, [time, style, soundId, sound, params.test]);

  const close = () => {
    sound.stop();
    if (router.canGoBack()) router.back();
    else router.replace('/home');
  };
  const playing = sound.playing !== null;

  return (
    <View style={{ flex: 1, backgroundColor: p.background }}>
      <Stack.Screen options={{ statusBarStyle: 'light' }} />
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingBottom: insets.bottom + spacing.xl }}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.hero, { paddingTop: insets.top + spacing.md, backgroundImage: heroBackground(p) }]}>
          <JourneySky />
          <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: '#061F2466' }]} />

          <View style={styles.topRow}>
            <View style={[styles.tag, { borderColor: 'rgba(229, 208, 172, 0.3)' }]}>
              <Ionicons name={PRAYER_ICON[prayer]} size={13} color={p.accentSoft} />
              <T variant="eyebrow" color={p.accentSoft} style={{ textTransform: 'uppercase' }}>
                {t('adhanEyebrow')}
              </T>
            </View>
            <Pressable
              onPress={close}
              accessibilityRole="button"
              accessibilityLabel={t('adhanDismiss')}
              hitSlop={10}
              style={styles.closeBtn}
            >
              <Ionicons name="close" size={20} color={p.onHero} />
            </Pressable>
          </View>

          <View style={{ alignItems: 'center', marginTop: spacing.xl, gap: 2 }}>
            <Icon3D icon="business" size={92} color={p.accentSoft} />
            <T style={{ fontFamily: QURAN_FONT.family, fontSize: 56, lineHeight: 110, color: p.accentSoft }}>
              {PRAYER_ARABIC[jumuah ? 'jumuah' : prayer]}
            </T>
            <T
              variant="display"
              color={p.onHero}
              style={{ fontFamily: 'CormorantGaramond_700Bold', fontSize: 38, lineHeight: 42 }}
            >
              {label}
            </T>
            {time ? (
              <T variant="title" color={p.onHeroSecondary} style={{ fontVariant: ['tabular-nums'], marginTop: 4 }}>
                {format(time)}
              </T>
            ) : null}
            {placeName ? (
              <View style={styles.placeRow}>
                <Ionicons name="location-outline" size={13} color={p.onHeroSecondary} />
                <T variant="caption" color={p.onHeroSecondary}>
                  {placeName}
                </T>
              </View>
            ) : null}
          </View>

          {style !== 'silent' && soundId !== 'system' ? (
            <Pressable
              onPress={() => (playing ? sound.stop() : sound.play(soundId, true))}
              accessibilityRole="button"
              accessibilityLabel={playing ? t('soundStop') : t('soundPreview')}
              style={({ pressed }) => [
                styles.playBig,
                { backgroundColor: playing ? 'rgba(249, 244, 236, 0.14)' : p.accentSoft },
                pressed && { opacity: 0.85 },
              ]}
            >
              <Ionicons name={playing ? 'stop' : 'volume-high'} size={20} color={playing ? p.onHero : p.primary} />
              <T variant="label" color={playing ? p.onHero : p.primary}>
                {playing ? t('soundStop') : t('soundPreview')}
              </T>
            </Pressable>
          ) : (
            <View style={{ height: spacing.lg }} />
          )}
        </View>

        <View style={{ padding: spacing.md, gap: spacing.md }}>
          {dua ? (
            <View style={[styles.dua, { backgroundColor: p.surface, borderColor: `${p.accent}66` }]}>
              <T variant="eyebrow" color={p.accent} style={{ textTransform: 'uppercase', textAlign: 'center' }}>
                {t('adhanDuaTitle')}
              </T>
              <Ornament />
              <T
                style={{
                  fontFamily: QURAN_FONT.family,
                  fontSize: 22,
                  lineHeight: 48,
                  textAlign: 'center',
                  writingDirection: 'rtl',
                  color: p.text,
                }}
              >
                {dua.arabic}
              </T>
              {language === 'en' ? (
                <>
                  <T variant="caption" secondary style={{ textAlign: 'center', fontStyle: 'italic' }}>
                    {dua.transliteration}
                  </T>
                  <T style={{ textAlign: 'center' }}>{dua.meaning}</T>
                </>
              ) : null}
              {dua.virtue ? (
                <T variant="caption" color={p.accent} style={{ textAlign: 'center', fontFamily: fonts.semibold }}>
                  {dua.virtue[language]}
                </T>
              ) : null}
              <T variant="caption" secondary style={{ textAlign: 'center' }}>
                {dua.source}
              </T>
            </View>
          ) : null}

          <View style={{ flexDirection: 'row', gap: spacing.sm }}>
            <Pressable
              onPress={() => {
                sound.stop();
                router.replace('/life/prayer');
              }}
              accessibilityRole="button"
              style={[styles.action, { backgroundColor: p.surface, borderColor: p.border }]}
            >
              <Ionicons name="time-outline" size={18} color={p.primary} />
              <T variant="label">{t('adhanPrayerTimes')}</T>
            </Pressable>
            <Pressable
              onPress={() => {
                sound.stop();
                router.replace('/life/alerts');
              }}
              accessibilityRole="button"
              style={[styles.action, { backgroundColor: p.surface, borderColor: p.border }]}
            >
              <Ionicons name="options-outline" size={18} color={p.primary} />
              <T variant="label">{t('adhanSettingsLink')}</T>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.xl,
    borderBottomLeftRadius: radius.xl + 8,
    borderBottomRightRadius: radius.xl + 8,
    overflow: 'hidden',
  },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  tag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1,
    backgroundColor: 'rgba(249, 244, 236, 0.08)',
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(249, 244, 236, 0.12)',
  },
  placeRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6 },
  playBig: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    alignSelf: 'center',
    marginTop: spacing.lg,
    paddingHorizontal: 26,
    height: 50,
    borderRadius: radius.pill,
  },
  dua: { borderWidth: 1, borderRadius: radius.xl, padding: spacing.md, gap: spacing.sm },
  action: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
});
