import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import { StatusBar } from 'expo-status-bar';
import { SALAH } from '@noor/lifestyle';
import { QURAN_FONT, computeStreakAndGoal, containing, pageOf } from '@noor/quran-content';
import { router, useFocusEffect, type Href } from 'expo-router';
import { useState, useCallback, useMemo } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { StringKey } from '../../src/i18n';
import { MILESTONE_TEXT, fill } from '../../src/i18n-life';
import { portionStart, rangeLabel, useActivePlan } from '../../src/journey';
import { useDirection } from '../../src/kit';
import {
  hijriLabel,
  placeDay,
  prayerLabel,
  useFormatTime,
  useHijri,
  useHijriToday,
  useNow,
  usePrayerDay,
  usePrayerWindow,
} from '../../src/life';
import { countdownText } from '../../src/life-ui';
import { ivoryBackground, readingPalette } from '../../src/reading-theme';
import { useQuran } from '../../src/quran';
import { Sheet } from '../../src/reader-ui';
import { openReader, shareAyah, useReaderPalette } from '../../src/reader';
import { useRecitationEngine } from '../../src/recitation';
import { useStore, useT, type Ref } from '../../src/store';
import { useTranslation } from '../../src/translations';
import {
  Card,
  Eyebrow,
  PaletteContext,
  ProgressBar,
  SectionTitle,
  StarBadge,
  T,
  TAB_BAR_SPACE,
  goldBackground,
  softShadow,
  usePalette,
  type IconName,
} from '../../src/ui';
import { AdSlot } from '../../src/ads/components';
import { usePremium } from '../../src/billing';
import { maybeAutoPrompt } from '../../src/premium-prompt';
import { PremiumCard } from '../../src/premium-sheet';

/* eslint-disable @typescript-eslint/no-require-imports -- Metro bundles local artwork via static require. */
const art = {
  quran: require('../../assets/home/quran.png'),
  star: require('../../assets/quran/folio-star.png'),
  award: require('../../assets/icons3d/ribbon.png'),
  sky: require('../../assets/quran/twilight.webp'),
  bookmarks: require('../../assets/quran/bookmarks.png'),
  immersiveLabel: require('../../assets/quran/immersive.png'),
  qibla: require('../../assets/home/qibla.png'),
  duas: require('../../assets/home/duas.png'),
};
/* eslint-enable @typescript-eslint/no-require-imports */

const QUICK = [
  { label: 'bookmarks', href: '/library' },
  { label: 'immersiveLabel', href: '/immersive' },
  { label: 'qibla', href: '/life/qibla' },
  { label: 'duas', href: '/duas' },
] as const;

type Entry = { label: StringKey; icon: IconName; href: Href };

function exploreGroups(position: Ref): { title: StringKey; items: Entry[] }[] {
  return [
    {
      title: 'groupRead',
      items: [
        { label: 'surahs', icon: 'book-outline', href: '/quran?mode=surahs' },
        { label: 'juz', icon: 'layers-outline', href: '/quran?mode=juz' },
        { label: 'searchQuran', icon: 'search', href: '/search' },
        {
          label: 'translations',
          icon: 'language-outline',
          href: '/translations',
        },
        { label: 'reciters', icon: 'mic-outline', href: '/reciters' },
        {
          label: 'tafsir',
          icon: 'reader-outline',
          href: {
            pathname: '/tafsir',
            params: { surah: position.surah, ayah: position.ayah },
          },
        },
      ],
    },
    {
      title: 'groupJourney',
      items: [
        { label: 'habits', icon: 'sparkles', href: '/habits' },
        { label: 'khatam', icon: 'book-outline', href: '/journey/khatam' },
        {
          label: 'ramadanProgramme',
          icon: 'moon-outline',
          href: '/journey/ramadan',
        },
        {
          label: 'progressStats',
          icon: 'stats-chart-outline',
          href: '/progress',
        },
        {
          label: 'milestones',
          icon: 'ribbon-outline',
          href: '/journey/milestones',
        },
        {
          label: 'reflections',
          icon: 'create-outline',
          href: '/journey/reflections',
        },
      ],
    },
    {
      title: 'groupPrayer',
      items: [
        { label: 'prayerTimes', icon: 'time-outline', href: '/life/prayer' },
        { label: 'adhanShort', icon: 'volume-high-outline', href: '/life/alerts' },
        { label: 'calendar', icon: 'calendar-outline', href: '/life/calendar' },
        { label: 'timetable', icon: 'moon-outline', href: '/life/ramadan' },
        { label: 'fasting', icon: 'restaurant-outline', href: '/life/fasting' },
      ],
    },
    {
      title: 'groupLearn',
      items: [
        { label: 'hifz', icon: 'school-outline', href: '/learn' },
        { label: 'hifzAdd', icon: 'add-circle-outline', href: '/hifz/add' },
        {
          label: 'resources',
          icon: 'library-outline',
          href: '/life/resources',
        },
      ],
    },
  ];
}

export default function Home() {
  const { palette } = useReaderPalette('study');
  return (
    <PaletteContext.Provider value={palette}>
      <StatusBar style="light" />
      <HomeScreen />
    </PaletteContext.Provider>
  );
}

function HomeScreen() {
  const t = useT();
  const p = usePalette();
  const { row, rtl, align } = useDirection();
  const insets = useSafeAreaInsets();
  const {
    position,
    bookmarks,
    reflections,
    language,
    dailyTarget,
    dailyActivity,
    streaksEnabled,
    toggleBookmark,
  } = useStore();
  const [more, setMore] = useState(false);
  const [expanded, setExpanded] = useState<StringKey | null>('groupRead');
  const engine = useRecitationEngine();
  const account = useStore((s) => s.account);
  const premium = usePremium();
  const initial = account?.email.trim().charAt(0).toUpperCase() ?? '';
  // The soft Premium prompt waits until Home has settled, so it never lands on top of an app open ad.
  useFocusEffect(
    useCallback(() => {
      const timer = setTimeout(() => maybeAutoPrompt(), 2500);
      return () => clearTimeout(timer);
    }, []),
  );
  const quran = useQuran();
  const surahs = quran.data?.surahs;
  const translation = useTranslation();
  const open = (ref: Ref) => openReader(ref, quran.data?.pages);
  const now = useNow(30_000);
  const convert = useHijri();
  // The Hijri date turns over at Maghrib at the place.
  const hijriToday = useHijriToday(now);
  const milestonesAt = useStore((s) => s.milestonesAt);
  const day = placeDay(null, now);
  const streak = useMemo(
    () => computeStreakAndGoal(dailyActivity, dailyTarget, day).currentStreak,
    [dailyActivity, dailyTarget, day],
  );
  const { active, status } = useActivePlan(day, quran.data?.pages);
  const portion = status?.today && !status.today.done ? status.today : null;
  const fresh = Object.entries(milestonesAt).find(([, at]) => at === day)?.[0];

  // A short verse chosen by the date, so everyone sees the same one each day.
  const verse = useMemo(() => {
    const verses = quran.data?.verses;
    if (!verses) return null;
    const short: Ref[] = [];
    verses.forEach((ayahs, s) =>
      ayahs.forEach((text, a) => text.length < 150 && short.push({ surah: s + 1, ayah: a + 1 })),
    );
    const day = Math.floor(Date.now() / 86_400_000);
    const ref = short[(day * 7919) % short.length]!;
    return { ref, text: verses[ref.surah - 1]![ref.ayah - 1]! };
  }, [quran.data]);

  const current = position && surahs ? surahs[position.surah - 1] : undefined;
  const where =
    position && quran.data
      ? {
          page: pageOf(quran.data.pages, position.surah, position.ayah),
          juz: containing(quran.data.juzs, position.surah, position.ayah),
        }
      : null;
  const percentRead = current ? Math.round((position!.ayah / current.ayahCount) * 100) : 0;
  const meaning =
    verse && translation.verses ? translation.verses[verse.ref.surah - 1]![verse.ref.ayah - 1]!.text : undefined;

  return (
    <View style={{ flex: 1, backgroundColor: p.background }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          width: '100%',
          maxWidth: 620,
          alignSelf: 'center',

          paddingHorizontal: spacing.md,
          paddingBottom: TAB_BAR_SPACE,
          gap: spacing.md,
        }}
        showsVerticalScrollIndicator={false}
      >
        <View
          style={{
            backgroundColor: readingPalette.background,
            marginHorizontal: -spacing.md,
            paddingTop: insets.top + spacing.sm,
            paddingHorizontal: spacing.md,
          }}
        >
          <PaletteContext.Provider value={readingPalette}>
            {/* Header: avatar and the Hijri date on the left, round chips on the right. */}
            <View style={[styles.topRow, { flexDirection: row }]}>
              <View style={[styles.headerLeft, { flexDirection: row }]}>
                <Pressable
                  onPress={() => router.push('/account')}
                  accessibilityRole="button"
                  accessibilityLabel={t('account')}
                  hitSlop={8}
                  style={({ pressed }) => [styles.avatarBtn, pressed && styles.headerPressed]}
                >
                  <View style={[styles.avatar, premium && { backgroundImage: goldBackground }]}>
                    {initial ? (
                      <T color={premium ? '#1A1307' : '#FFE1A4'} style={styles.avatarInitial}>
                        {initial}
                      </T>
                    ) : (
                      <Ionicons name="person-outline" size={20} color={premium ? '#1A1307' : '#FFE1A4'} />
                    )}
                  </View>
                  {premium ? (
                    <View
                      style={[
                        styles.avatarBadge,
                        { backgroundImage: goldBackground, borderColor: readingPalette.background },
                      ]}
                    >
                      <Ionicons name="diamond" size={8} color="#1A1307" />
                    </View>
                  ) : null}
                </Pressable>
                <View style={{ flex: 1 }}>
                  <T variant="title" numberOfLines={1} adjustsFontSizeToFit style={{ textAlign: align }}>
                    {t('greeting')}
                  </T>
                  <T
                    variant="caption"
                    secondary
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    style={{ textAlign: align, lineHeight: 22 }}
                  >
                    {hijriLabel(convert, hijriToday, language)}
                  </T>
                </View>
              </View>
              <View style={styles.headerActions}>
                {streaksEnabled ? (
                  <Pressable
                    onPress={() => router.push('/progress')}
                    accessibilityRole="button"
                    accessibilityLabel={`${t('progressCurrentStreak')}: ${streak}`}
                    hitSlop={4}
                    style={({ pressed }) => [
                      styles.streakPill,
                      { backgroundColor: '#FFFFFF14', borderColor: '#FFE1A433' },
                      pressed && styles.headerPressed,
                    ]}
                  >
                    <Ionicons name="flame" size={20} color={'#FFE1A4'} />
                    <T style={[styles.streakCount, { color: '#FFF8E8' }]}>{streak}</T>
                  </Pressable>
                ) : null}
                <Pressable
                  onPress={() => router.push('/journey/reminders')}
                  accessibilityRole="button"
                  accessibilityLabel={t('reminders')}
                  hitSlop={4}
                  style={({ pressed }) => [
                    styles.headerIconBtn,
                    { backgroundColor: '#FFFFFF14', borderColor: '#FFE1A433' },
                    pressed && styles.headerPressed,
                  ]}
                >
                  <Ionicons name="notifications-outline" size={20} color={'#FFF8E8'} />
                </Pressable>
                <Pressable
                  onPress={() => router.push('/settings')}
                  accessibilityRole="button"
                  accessibilityLabel={t('settings')}
                  hitSlop={4}
                  style={({ pressed }) => [
                    styles.headerIconBtn,
                    { backgroundColor: '#FFFFFF14', borderColor: '#FFE1A433' },
                    pressed && styles.headerPressed,
                  ]}
                >
                  <Ionicons name="settings-outline" size={20} color={'#FFF8E8'} />
                </Pressable>
              </View>
            </View>
          </PaletteContext.Provider>
          <PrayerCard />
        </View>

        {/* Quick access */}
        <View style={[styles.quickRow, { flexDirection: row }]}>
          {QUICK.map((q) => (
            <Pressable
              key={q.label}
              onPress={() => router.navigate(q.href)}
              accessibilityRole="button"
              accessibilityLabel={t(q.label)}
              style={({ pressed }) => [styles.quick, pressed && styles.headerPressed]}
            >
              <Image source={art[q.label]} style={styles.quickIcon} accessible={false} />
              <T
                variant="caption"
                numberOfLines={1}
                adjustsFontSizeToFit
                style={{ fontFamily: fonts.bold, fontSize: 12 }}
              >
                {t(q.label)}
              </T>
            </Pressable>
          ))}

          <Pressable
            accessibilityRole="button"
            onPress={() => setMore(true)}
            style={({ pressed }) => [styles.quick, pressed && styles.headerPressed]}
          >
            <View style={{ height: 42, justifyContent: 'center' }}>
              <View
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 12,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: p.surfaceMuted,
                }}
              >
                <Ionicons name="grid" size={21} color={p.primary} />
              </View>
            </View>
            <T
              variant="caption"
              adjustsFontSizeToFit
              numberOfLines={1}
              style={{ fontFamily: fonts.bold, fontSize: 12 }}
            >
              {t('profileMore')}
            </T>
          </Pressable>
        </View>
        {/* Continue reading */}
        <Pressable
          onPress={() => (position ? open(position) : router.push('/surah/1'))}
          accessibilityRole="button"
          accessibilityLabel={position ? t('continueReading') : t('beginReading')}
          accessibilityValue={{
            text: current ? `${current.nameSimple}, ${t('ayah')} ${position!.ayah}` : 'Al-Fatihah',
          }}
          style={({ pressed }) => [styles.hero, pressed && { transform: [{ scale: 0.99 }] }]}
        >
          <View pointerEvents="none" style={[styles.medallion, rtl ? { left: 2 } : { right: 2 }]}>
            {Array.from({ length: 6 }, (_, i) => (
              <View key={i} style={[styles.filigree, { transform: [{ rotate: `${i * 15}deg` }] }]} />
            ))}
          </View>
          <Image
            source={art.quran}
            resizeMode="contain"
            accessible={false}
            style={[styles.cover, rtl ? { left: 2 } : { right: 2 }]}
          />
          <View style={{ alignItems: rtl ? 'flex-end' : 'flex-start', gap: 4 }}>
            <View style={[styles.heroTag, { flexDirection: row }]}>
              <Ionicons name="bookmark" size={15} color="#84602F" />
              <Eyebrow color="#775024">{position ? t('lastRead') : t('beginReading')}</Eyebrow>
            </View>
            <T
              variant="display"
              numberOfLines={1}
              adjustsFontSizeToFit
              style={[
                styles.heroTitle,
                { textAlign: align },
                rtl && { fontFamily: fonts.bold, letterSpacing: 0, lineHeight: 52 },
              ]}
            >
              {rtl ? (current?.nameArabic ?? 'الفاتحة') : (current?.nameSimple ?? 'Al-Fatihah')}
            </T>
            <T variant="caption" color="#425C52" style={{ maxWidth: '59%', textAlign: align }}>
              {where && position
                ? `${t('ayah')} ${position.ayah} · ${t('page')} ${where.page} · ${t('juz')} ${where.juz}`
                : t('beginReadingBody')}
            </T>
            <View style={[styles.readButton, { backgroundColor: '#09493F', flexDirection: row }]}>
              <T variant="label" color="#FFFAE9">
                {position ? t('continue') : t('start')}
              </T>
              <Ionicons name={rtl ? 'arrow-back' : 'arrow-forward'} size={18} color="#FFFAE9" />
            </View>
          </View>
          {current ? (
            <View style={{ gap: 7 }}>
              <View style={{ flexDirection: row, justifyContent: 'space-between' }}>
                <T variant="caption" color="#425C52">
                  {fill(t('surahRead'), { n: percentRead })}
                </T>
                <T variant="caption" color="#425C52">
                  {dailyTarget} {t('ayahsPerDay')}
                </T>
              </View>
              <ProgressBar
                height={4}
                value={position!.ayah / current.ayahCount}
                fill="#187164"
                track="#113B3024"
              />
            </View>
          ) : null}
        </Pressable>

        {portion && active ? (
          <Card
            onPress={() => open(portionStart(active.marks, portion.fromIndex, portion.toIndex))}
            accessibilityLabel={t('khatamTodayPortion')}
            style={styles.portion}
          >
            <View style={[styles.cardIcon, { backgroundColor: `${p.accent}1F` }]}>
              <Ionicons name="ribbon-outline" size={20} color={p.accent} />
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <T variant="caption" color={p.accent} style={{ fontFamily: fonts.bold }}>
                {t('khatamTodayPortion')}
              </T>
              <T variant="label" numberOfLines={1}>
                {rangeLabel(portion.fromIndex, portion.toIndex, surahs)}
              </T>
              <ProgressBar value={portion.read / portion.ayahs} />
              <T variant="caption" secondary style={{ fontVariant: ['tabular-nums'] }}>
                {fill(t('portionProgress'), {
                  read: portion.read,
                  total: portion.ayahs,
                })}
              </T>
            </View>
            <Ionicons name="chevron-forward" size={18} color={p.textSecondary} />
          </Card>
        ) : null}

        {fresh && MILESTONE_TEXT[fresh] ? (
          <Pressable
            onPress={() => router.push('/journey/milestones')}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.milestone,
              {
                borderColor: `${p.accent}55`,
                backgroundImage: `linear-gradient(120deg, ${p.accent}2E 0%, ${p.accent}0A 100%)`,
              },
              pressed && { opacity: 0.85 },
            ]}
          >
            <Image source={art.award} style={{ width: 46, height: 46 }} accessible={false} />
            <View style={{ flex: 1 }}>
              <T variant="eyebrow" color={p.accent} style={{ textTransform: 'uppercase' }}>
                {t('milestoneReached')}
              </T>
              <T variant="title">{MILESTONE_TEXT[fresh][language][0]}</T>
            </View>
            <Ionicons name="sparkles" size={18} color={p.accent} />
          </Pressable>
        ) : null}

        {/* Verse of the day */}
        {verse && surahs
          ? (() => {
              const surah = surahs[verse.ref.surah - 1]!;
              const surahName = rtl ? surah.nameArabic : surah.nameSimple;
              const isBookmarked = bookmarks.some((b) => b.surah === verse.ref.surah && b.ayah === verse.ref.ayah);
              const existingReflection = reflections.find(
                (r) => r.surah === verse.ref.surah && r.ayah === verse.ref.ayah,
              );
              const isTarget = engine.target === verse.ref.surah && engine.ayah === verse.ref.ayah;
              const isPlaying = isTarget && engine.playing;
              const isLoadingAudio = engine.target === verse.ref.surah && engine.loading;
              const audioFailed = engine.target === verse.ref.surah && engine.failure;

              const onListen = () => {
                if (isPlaying) {
                  engine.stop();
                  return;
                }
                void engine.play(verse.ref.surah, verse.ref.ayah, false, {
                  from: verse.ref.ayah,
                  to: verse.ref.ayah,
                  times: 1,
                });
              };

              const onReflect = () => {
                if (existingReflection) {
                  router.push({ pathname: '/journey/reflection', params: { id: existingReflection.id } });
                } else {
                  router.push({
                    pathname: '/journey/reflection',
                    params: { surah: verse.ref.surah, ayah: verse.ref.ayah },
                  });
                }
              };

              const onShare = () =>
                void shareAyah({
                  surah: verse.ref.surah,
                  ayah: verse.ref.ayah,
                  surahName,
                  arabic: verse.text,
                  meaning,
                });

              return (
                <View
                  style={[
                    styles.verseOuter,
                    {
                      borderColor: p.border,
                      backgroundColor: p.surface,
                      boxShadow: softShadow(p),
                    },
                  ]}
                >
                  <View style={styles.verseInner}>
                    <View style={[styles.verseHead, { flexDirection: row, flexWrap: 'wrap', gap: spacing.sm }]}>
                      <Eyebrow>{t('verseOfDay')}</Eyebrow>
                      <Pressable
                        onPress={() => open(verse.ref)}
                        accessibilityRole="button"
                        accessibilityLabel={`${surahName} ${verse.ref.surah}:${verse.ref.ayah}`}
                        style={({ pressed }) => [
                          styles.refChip,
                          { backgroundColor: `${p.accent}18` },
                          pressed && { opacity: 0.75 },
                        ]}
                      >
                        <T variant="caption" color={p.accent} style={{ fontFamily: fonts.bold }}>
                          {surahName} · {verse.ref.surah}:{verse.ref.ayah}
                        </T>
                      </Pressable>
                    </View>

                    <Pressable
                      onPress={() => open(verse.ref)}
                      accessibilityRole="button"
                      style={({ pressed }) => [{ gap: spacing.sm }, pressed && { opacity: 0.85 }]}
                    >
                      <T
                        style={{
                          fontFamily: QURAN_FONT.family,
                          writingDirection: 'rtl',
                          textAlign: 'center',
                          fontSize: 30,
                          lineHeight: 68,
                          color: p.text,
                        }}
                      >
                        {verse.text}
                      </T>
                      <View
                        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}
                      >
                        <View style={styles.rule} />
                        <Image source={art.star} style={{ width: 20, height: 20 }} accessible={false} />
                        <View style={styles.rule} />
                      </View>
                      {meaning && translation.entry ? (
                        <T
                          secondary
                          style={{
                            textAlign: 'center',
                            writingDirection: translation.entry.direction,
                            lineHeight: 25,
                          }}
                        >
                          {meaning}
                        </T>
                      ) : null}
                    </Pressable>

                    <View style={[styles.verseActions, { borderTopColor: `${p.accent}28`, flexDirection: row }]}>
                      <Pressable
                        onPress={onListen}
                        accessibilityRole="button"
                        accessibilityLabel={isPlaying ? t('verseStop') : t('listen')}
                        style={({ pressed }) => [
                          styles.verseActionBtn,
                          isPlaying && { backgroundColor: `${p.primary}18` },
                          pressed && { opacity: 0.72, transform: [{ scale: 0.97 }] },
                        ]}
                      >
                        {isLoadingAudio ? (
                          <ActivityIndicator size="small" color={p.primary} />
                        ) : (
                          <Ionicons
                            name={isPlaying ? 'stop-circle' : 'volume-high-outline'}
                            size={20}
                            color={isPlaying ? p.primary : p.textSecondary}
                          />
                        )}
                        <T
                          variant="caption"
                          color={isPlaying ? p.primary : p.textSecondary}
                          style={{ fontFamily: fonts.semibold }}
                          numberOfLines={1}
                        >
                          {isPlaying ? t('verseStop') : t('listen')}
                        </T>
                      </Pressable>

                      <Pressable
                        onPress={onReflect}
                        accessibilityRole="button"
                        accessibilityLabel={existingReflection ? t('verseReflected') : t('verseReflect')}
                        style={({ pressed }) => [
                          styles.verseActionBtn,
                          existingReflection && { backgroundColor: `${p.accent}1A` },
                          pressed && { opacity: 0.72, transform: [{ scale: 0.97 }] },
                        ]}
                      >
                        <Ionicons
                          name={existingReflection ? 'create' : 'create-outline'}
                          size={20}
                          color={existingReflection ? p.accent : p.textSecondary}
                        />
                        <T
                          variant="caption"
                          color={existingReflection ? p.accent : p.textSecondary}
                          style={{ fontFamily: fonts.semibold }}
                          numberOfLines={1}
                        >
                          {existingReflection ? t('verseReflected') : t('verseReflect')}
                        </T>
                      </Pressable>

                      <Pressable
                        onPress={() => toggleBookmark(verse.ref)}
                        accessibilityRole="button"
                        accessibilityLabel={isBookmarked ? t('verseBookmarked') : t('verseBookmark')}
                        accessibilityState={{ selected: isBookmarked }}
                        style={({ pressed }) => [
                          styles.verseActionBtn,
                          isBookmarked && { backgroundColor: `${p.accent}1A` },
                          pressed && { opacity: 0.72, transform: [{ scale: 0.97 }] },
                        ]}
                      >
                        <Ionicons
                          name={isBookmarked ? 'bookmark' : 'bookmark-outline'}
                          size={20}
                          color={isBookmarked ? p.accent : p.textSecondary}
                        />
                        <T
                          variant="caption"
                          color={isBookmarked ? p.accent : p.textSecondary}
                          style={{ fontFamily: fonts.semibold }}
                          numberOfLines={1}
                        >
                          {isBookmarked ? t('verseBookmarked') : t('verseBookmark')}
                        </T>
                      </Pressable>

                      <Pressable
                        onPress={onShare}
                        accessibilityRole="button"
                        accessibilityLabel={t('share')}
                        style={({ pressed }) => [
                          styles.verseActionBtn,
                          pressed && { opacity: 0.72, transform: [{ scale: 0.97 }] },
                        ]}
                      >
                        <Ionicons name="share-social-outline" size={20} color={p.textSecondary} />
                        <T
                          variant="caption"
                          color={p.textSecondary}
                          style={{ fontFamily: fonts.semibold }}
                          numberOfLines={1}
                        >
                          {t('share')}
                        </T>
                      </Pressable>
                    </View>

                    {audioFailed ? (
                      <T variant="caption" color={p.accent} style={{ textAlign: 'center' }}>
                        {audioFailed === 'not_configured' ? t('audioNotConfigured') : t('audioFailed')}
                      </T>
                    ) : null}
                  </View>
                </View>
              );
            })()
          : null}

        {/* Mid page, after the verse card and its actions, never inside it. */}
        <AdSlot />

        {/* Bookmarks shelf */}
        {bookmarks.length > 0 && (
          <>
            <SectionTitle title={t('bookmarks')} action={t('seeAll')} onAction={() => router.push('/library')} />
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{
                gap: spacing.sm,
                paddingHorizontal: spacing.md,
                paddingVertical: 14,
              }}
              style={{
                marginHorizontal: -spacing.md,
                marginVertical: -14,
                overflow: 'visible',
              }}
            >
              {bookmarks.slice(0, 10).map((b) => {
                const s = surahs?.[b.surah - 1];
                return (
                  <Pressable
                    key={`${b.surah}:${b.ayah}`}
                    onPress={() => open(b)}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.shelfCard,
                      {
                        backgroundColor: p.surface,
                        borderColor: p.border,
                        boxShadow: softShadow(p),
                      },
                      pressed && { opacity: 0.85 },
                    ]}
                  >
                    <View style={styles.shelfTop}>
                      <StarBadge label={b.surah} />
                      <Ionicons name="bookmark" size={16} color={p.accent} />
                    </View>
                    {s ? (
                      <T
                        style={{
                          fontFamily: QURAN_FONT.family,
                          fontSize: 22,
                          lineHeight: 44,
                          color: p.accent,
                          textAlign: 'right',
                        }}
                        numberOfLines={1}
                      >
                        {s.nameArabic}
                      </T>
                    ) : null}
                    <T variant="label" numberOfLines={1}>
                      {s?.nameSimple ?? `${t('surah')} ${b.surah}`}
                    </T>
                    <T variant="caption" secondary numberOfLines={1}>
                      {t('ayah')} {b.ayah}
                      {s ? ` · ${s.nameTranslated}` : ''}
                    </T>
                  </Pressable>
                );
              })}
            </ScrollView>
          </>
        )}
        <PremiumCard />
      </ScrollView>
      <Sheet visible={more} onClose={() => setMore(false)} title={t('explore')}>
        {exploreGroups(position ?? { surah: 1, ayah: 1 }).map((group) => {
          const active = group.title === expanded;
          return (
            <View
              key={group.title}
              style={{
                borderRadius: 18,
                borderWidth: 1,
                borderColor: p.border,
                backgroundColor: p.surface,
                overflow: 'hidden',
              }}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ expanded: active }}
                onPress={() => setExpanded(active ? null : group.title)}
                style={({ pressed }) => [
                  styles.group,
                  { flexDirection: row, backgroundColor: active ? p.primary : p.surface },
                  pressed && { opacity: 0.8 },
                ]}
              >
                <T variant="label" color={active ? p.onPrimary : p.text} style={{ flex: 1, textAlign: align }}>
                  {t(group.title)}
                </T>
                <Ionicons
                  name={active ? 'chevron-up' : 'chevron-down'}
                  size={18}
                  color={active ? p.onPrimary : p.textSecondary}
                />
              </Pressable>
              {active &&
                group.items.map((item) => (
                  <Pressable
                    key={item.label}
                    accessibilityRole="button"
                    onPress={() => {
                      setMore(false);
                      router.navigate(item.href);
                    }}
                    style={({ pressed }) => [
                      styles.group,
                      { flexDirection: row, backgroundColor: pressed ? p.surfaceMuted : p.surface },
                    ]}
                  >
                    <Ionicons name={item.icon} size={20} color={p.accent} />
                    <T style={{ flex: 1, textAlign: align }}>{t(item.label)}</T>
                    <Ionicons name={rtl ? 'chevron-back' : 'chevron-forward'} size={16} color={p.textSecondary} />
                  </Pressable>
                ))}
            </View>
          );
        })}
      </Sheet>
      {/* Keeps scrolled content from running under the clock. */}
      <View
        pointerEvents="none"
        style={[
          styles.statusFade,
          {
            height: insets.top + 12,
            backgroundImage: `linear-gradient(to bottom, ${readingPalette.background} 0%, ${readingPalette.background} 70%, ${readingPalette.background}00 100%)`,
          },
        ]}
      />
    </View>
  );
}

/** The next prayer with a live countdown and the day's five prayers; ticks on its own so the home screen does not re-render each second. */
function PrayerCard() {
  const t = useT();
  const p = usePalette();
  const { row, rtl } = useDirection();
  const now = useNow(1000);
  const window = usePrayerWindow(now);
  const formatTime = useFormatTime();
  const place = useStore((s) => s.place);
  // After Isha the row shows tomorrow, so the highlighted prayer is always on it.
  const showDay = window?.next.day ?? placeDay(place, now);
  const times = usePrayerDay(showDay);
  const today = placeDay(place, now);

  const ready = !!window && !!times;
  const name = ready ? t(prayerLabel(window.next.name, window.next.day)) : t('prayerTimes');
  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => router.push(ready ? '/life' : '/life/prayer')}
      style={({ pressed }) => [
        { marginHorizontal: -spacing.md, alignItems: 'center' },
        pressed && { opacity: 0.88 },
      ]}
    >
      {ready && (
        <View
          style={{ position: 'absolute', bottom: 0, height: 40, width: '100%', backgroundColor: p.background }}
        />
      )}
      <View style={[StyleSheet.absoluteFill, { bottom: ready ? 40 : 0 }]}>
        <Image
          source={art.sky}
          resizeMode="stretch"
          style={{ height: '100%', width: '100%' }}
          accessible={false}
        />
      </View>
      <View style={{ alignItems: 'center', paddingTop: 22, paddingBottom: ready ? 66 : 86, width: '100%' }}>
        <View style={{ flexDirection: row, alignItems: 'center', gap: 10 }}>
          <View style={styles.rule} />
          <Eyebrow color="#FFDB98">{ready ? t('nextPrayer') : t('today')}</Eyebrow>
          <View style={styles.rule} />
        </View>
        <T
          numberOfLines={1}
          adjustsFontSizeToFit
          color="#FFFAEB"
          style={{
            fontFamily: rtl ? fonts.bold : 'CormorantGaramond_700Bold',
            fontSize: 44,
            lineHeight: 58,
            maxWidth: '51%',
          }}
        >
          {ready ? name + ' · ' + formatTime(window.next.time) : name}
        </T>
        <View style={[styles.countdown, { flexDirection: row }]}>
          <Ionicons name={ready ? 'time-outline' : 'location-outline'} size={16} color="#FFDF9E" />
          <T
            variant="caption"
            color="#FFF7E3"
            style={{ flexShrink: 1, textAlign: 'center', fontFamily: fonts.bold, fontVariant: ['tabular-nums'] }}
          >
            {ready ? fill(t('prayerIn'), { time: countdownText(now, window.next.time) }) : t('setPrayerPlace')}
          </T>
        </View>
      </View>
      {ready && (
        <View style={{ width: '100%', paddingHorizontal: spacing.md }}>
          <View
            style={{
              backgroundColor: p.surface,
              borderColor: p.border,
              borderRadius: 22,
              borderWidth: 1,
              padding: 9,
              gap: 6,
              boxShadow: softShadow(p),
            }}
          >
            <View style={[styles.prayerRow, { flexDirection: row }]}>
              {SALAH.map((name) => {
                const next = window.next.name === name && window.next.day === showDay;
                const past = times[name].getTime() < now.getTime();
                return (
                  <View
                    key={name}
                    style={[
                      styles.prayerCell,
                      next && {
                        backgroundColor: p.primary,
                        boxShadow: softShadow(p),
                      },
                    ]}
                  >
                    <T
                      variant="caption"
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      color={next ? p.onPrimary : p.textSecondary}
                      style={{ fontSize: 12, opacity: past && !next ? 0.8 : 1 }}
                    >
                      {t(prayerLabel(name, showDay))}
                    </T>
                    <T
                      variant="caption"
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      color={next ? p.onPrimary : p.text}
                      style={{
                        fontFamily: fonts.bold,
                        fontVariant: ['tabular-nums'],
                        opacity: past && !next ? 0.8 : 1,
                      }}
                    >
                      {formatTime(times[name])}
                    </T>
                  </View>
                );
              })}
            </View>
            {showDay !== today ? (
              <T variant="caption" secondary style={{ textAlign: 'center', marginBottom: 1 }}>
                {t('tomorrowsPrayers')}
              </T>
            ) : null}
          </View>
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingTop: spacing.xs,
  },
  headerLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  headerPressed: { opacity: 0.8, transform: [{ scale: 0.96 }] },
  avatarBtn: { width: 46, height: 46 },
  avatar: {
    flex: 1,
    borderRadius: 23,
    backgroundColor: '#203D3C',
    borderWidth: 1,
    borderColor: '#786E51',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: { fontFamily: fonts.displayBold, fontSize: 19, lineHeight: 23 },
  avatarBadge: {
    position: 'absolute',
    end: -2,
    bottom: -2,
    width: 19,
    height: 19,
    borderRadius: 10,
    borderWidth: 2,
    backgroundColor: '#C69C58',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  streakPill: {
    height: 40,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  streakCount: { fontFamily: fonts.bold, fontVariant: ['tabular-nums'] },
  headerIconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hero: {
    borderRadius: 24,
    borderWidth: 1,
    borderColor: '#E9D2A2',
    padding: 16,
    overflow: 'hidden',
    backgroundColor: '#F6EBCD',
    backgroundImage: ivoryBackground,
    gap: 12,
  },
  medallion: {
    position: 'absolute',
    top: 5,
    width: '46%',
    height: 142,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filigree: {
    position: 'absolute',
    width: '89%',
    maxWidth: 160,
    aspectRatio: 1,
    borderRadius: 5,
    borderWidth: 1,
    borderColor: 'rgba(153, 102, 33, 0.17)',
  },
  cover: {
    position: 'absolute',
    width: '46%',
    height: 142,
    top: 5,
    shadowColor: '#3B230D',
    shadowOffset: { width: 2, height: 10 },
    shadowOpacity: 0.38,
    shadowRadius: 7,
  },
  heroTag: { alignItems: 'center', gap: 8, marginBottom: 4 },
  heroTitle: {
    maxWidth: '58%',
    color: '#143A32',
    fontFamily: 'CormorantGaramond_700Bold',
    fontSize: 36,
    lineHeight: 40,
    letterSpacing: -1,
  },
  readButton: {
    alignItems: 'center',
    paddingHorizontal: 20,
    minHeight: 40,
    gap: 12,
    borderRadius: radius.pill,
    marginTop: 6,
  },
  cardIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rule: { height: 1, width: 32, backgroundColor: '#D7B26D' },
  group: { paddingHorizontal: 16, minHeight: 50, gap: 12, alignItems: 'center' },
  countdown: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: radius.pill,
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#05282CDB',
    maxWidth: '78%',
  },
  prayerRow: { gap: 4 },
  prayerCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 6,
    borderRadius: 14,
    gap: 2,
  },
  portion: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: spacing.md,
  },
  milestone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
  },
  quickRow: { marginHorizontal: -6 },
  quick: { flex: 1, alignItems: 'center', gap: 4 },
  quickIcon: { width: '100%', maxWidth: 50, height: 42, resizeMode: 'contain' },
  verseOuter: { borderWidth: 1, borderRadius: radius.lg },
  verseInner: { padding: spacing.md, gap: 12 },
  verseHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  refChip: {
    alignSelf: 'center',
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
  verseActions: {
    borderTopWidth: 1,
    paddingTop: 12,
    gap: 4,
  },
  verseActionBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: radius.md,
  },
  shelfCard: {
    width: 176,
    padding: 14,
    borderRadius: 20,
    borderWidth: 1,
    gap: 2,
  },
  statusFade: { position: 'absolute', top: 0, left: 0, right: 0 },
  shelfTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
});
