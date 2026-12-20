import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '../src/design';
import { SALAH, type PrayerName } from '@noor/lifestyle';
import { QURAN_FONT, computeStreakAndGoal, containing, pageOf } from '@noor/quran-content';
import { router, useFocusEffect, type Href } from 'expo-router';
import { Fragment, useCallback, useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { StringKey } from '../src/i18n';
import { MILESTONE_TEXT, fill } from '../src/i18n-life';
import { portionStart, rangeLabel, useActivePlan } from '../src/journey';
import { FeatureGrid } from '../src/kit';
import { hijriLabel, placeDay, prayerLabel, useFormatTime, useHijri, useHijriToday, useNow, usePrayerDay, usePrayerWindow } from '../src/life';
import { countdownText } from '../src/life-ui';
import { useQuran } from '../src/quran';
import { openReader, shareAyah } from '../src/reader';
import { useStore, useT, type Ref } from '../src/store';
import { useTranslation } from '../src/translations';
import {
  Button,
  Card,
  Eyebrow,
  IconButton,
  Mosque,
  Ornament,
  Pattern,
  ProgressBar,
  SectionTitle,
  StarBadge,
  T,
  TAB_BAR_SPACE,
  goldBackground,
  heroBackground,
  softShadow,
  usePalette,
  type IconName,
} from '../src/ui';
import { AdSlot } from '../src/ads/components';
import { usePremium } from '../src/billing';
import { maybeAutoPrompt } from '../src/premium-prompt';
import { PremiumCard } from '../src/premium-sheet';

// The things people reach for most; the rest are in the tab bar and in "Everything in NOOR" below.
const QUICK: { label: StringKey; icon: IconName; href: Href }[] = [
  { label: 'surahs', icon: 'book', href: '/quran' },
  { label: 'juz', icon: 'layers', href: '/quran?mode=juz' },
  { label: 'qibla', icon: 'compass', href: '/life/qibla' },
  { label: 'adhkarShort', icon: 'hand-left', href: '/life/adhkar' },
];

type Entry = { label: StringKey; icon: IconName; href: Href };

/** Every screen in the app, grouped the way the tabs are. */
function exploreGroups(position: Ref): { title: StringKey; items: Entry[] }[] {
  return [
    {
      title: 'groupRead',
      items: [
        { label: 'surahs', icon: 'book-outline', href: '/quran' },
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
        { label: 'journey', icon: 'trail-sign-outline', href: '/journey' },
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
        { label: 'qibla', icon: 'compass-outline', href: '/life/qibla' },
        { label: 'adhkar', icon: 'hand-left-outline', href: '/life/adhkar' },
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
          label: 'studyTafsir',
          icon: 'book-outline',
          href: {
            pathname: '/tafsir',
            params: { surah: position.surah, ayah: position.ayah },
          },
        },
        {
          label: 'resources',
          icon: 'library-outline',
          href: '/life/resources',
        },
      ],
    },
    {
      title: 'groupAccount',
      items: [
        { label: 'account', icon: 'person-circle-outline', href: '/account' },
        { label: 'settings', icon: 'settings-outline', href: '/settings' },
        {
          label: 'reminders',
          icon: 'notifications-outline',
          href: '/journey/reminders',
        },
      ],
    },
  ];
}

export default function Explore() {
  const t = useT();
  const p = usePalette();
  const insets = useSafeAreaInsets();
  const { position, bookmarks, language, dailyTarget, dailyActivity, streaksEnabled } = useStore();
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
  const streak = useMemo(() => computeStreakAndGoal(dailyActivity, dailyTarget, day).currentStreak, [dailyActivity, dailyTarget, day]);
  const { active, status } = useActivePlan(day, quran.data?.pages);
  const portion = status?.today && !status.today.done ? status.today : null;
  const fresh = Object.entries(milestonesAt).find(([, at]) => at === day)?.[0];

  // A short verse chosen by the date, so everyone sees the same one each day.
  const verse = useMemo(() => {
    const verses = quran.data?.verses;
    if (!verses) return null;
    const short: Ref[] = [];
    verses.forEach((ayahs, s) => ayahs.forEach((text, a) => text.length < 150 && short.push({ surah: s + 1, ayah: a + 1 })));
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
  const share = current ? Math.round((position!.ayah / current.ayahCount) * 100) : 0;
  const meaning = verse && translation.verses ? translation.verses[verse.ref.surah - 1]![verse.ref.ayah - 1]!.text : undefined;

  return (
    <View style={{ flex: 1, backgroundColor: p.background }}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{
          paddingTop: insets.top + spacing.sm,
          paddingHorizontal: spacing.md,
          paddingBottom: TAB_BAR_SPACE,
          gap: spacing.md,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.topRow}>
          <View style={styles.headerLeft}>
            <IconButton icon="chevron-back" label={t('back')} onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))} />
            <Pressable
              onPress={() => router.push('/account')}
              accessibilityRole="button"
              accessibilityLabel={t('account')}
              hitSlop={8}
              style={({ pressed }) => [styles.avatarBtn, pressed && styles.headerPressed]}
            >
              <View
                style={[
                  styles.avatarRing,
                  {
                    backgroundColor: p.accent,
                    backgroundImage: premium ? goldBackground : `linear-gradient(140deg, ${p.accentSoft} 0%, ${p.accent} 55%, ${p.heroTo} 100%)`,
                  },
                ]}
              >
                <View style={[styles.avatarInner, { backgroundColor: p.heroTo, backgroundImage: heroBackground(p), borderColor: p.background }]}>
                  {initial ? (
                    <T color={p.accentSoft} style={styles.avatarInitial}>{initial}</T>
                  ) : (
                    <Ionicons name="person" size={20} color={p.accentSoft} />
                  )}
                </View>
              </View>
              {premium ? (
                <View style={[styles.avatarBadge, { backgroundImage: goldBackground, borderColor: p.background }]}>
                  <Ionicons name="diamond" size={8} color="#1A1307" />
                </View>
              ) : null}
            </Pressable>
            <View style={styles.headerText}>
              <View style={styles.headerDateRow}>
                <Ionicons name="moon" size={11} color={p.accent} />
                <T variant="eyebrow" color={p.accent} numberOfLines={1} style={styles.headerDate}>
                  {hijriLabel(convert, hijriToday, language)}
                </T>
              </View>
              <T variant="headline" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.75} style={styles.greeting}>
                {t('greeting')}
              </T>
            </View>
          </View>
          <View style={[styles.headerDock, { backgroundColor: p.surface, borderColor: p.border, boxShadow: softShadow(p) }]}>
            {streaksEnabled ? (
              <Pressable
                onPress={() => router.push('/progress')}
                accessibilityRole="button"
                accessibilityLabel={`${t('progressCurrentStreak')}: ${streak}`}
                hitSlop={4}
                style={({ pressed }) => [
                  styles.streakPill,
                  { backgroundColor: streak > 0 ? `${p.accent}22` : p.surfaceMuted },
                  pressed && styles.headerPressed,
                ]}
              >
                <Ionicons name="flame" size={15} color={streak > 0 ? '#E8963A' : p.textSecondary} />
                <T style={[styles.streakCount, { color: p.text }]}>{streak}</T>
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => router.push('/journey/reminders')}
              accessibilityRole="button"
              accessibilityLabel={t('reminders')}
              hitSlop={4}
              style={({ pressed }) => [styles.headerIconBtn, pressed && { backgroundColor: p.surfaceMuted }]}
            >
              <Ionicons name="notifications-outline" size={19} color={p.text} />
            </Pressable>
            <Pressable
              onPress={() => router.push('/settings')}
              accessibilityRole="button"
              accessibilityLabel={t('settings')}
              hitSlop={4}
              style={({ pressed }) => [styles.headerIconBtn, pressed && { backgroundColor: p.surfaceMuted }]}
            >
              <Ionicons name="settings-outline" size={19} color={p.text} />
            </Pressable>
          </View>
        </View>

        {/* Continue reading */}
        <Pressable
          onPress={() => (position ? open(position) : router.push('/surah/1'))}
          accessibilityRole="button"
          accessibilityLabel={t('continueReading')}
          style={({ pressed }) => [
            styles.hero,
            {
              backgroundImage: heroBackground(p),
              boxShadow: '0px 18px 40px rgba(10, 49, 39, 0.35)',
            },
            pressed && { transform: [{ scale: 0.99 }] },
          ]}
        >
          <Pattern />
          <Mosque color="rgba(229, 208, 172, 0.12)" scale={0.95} style={styles.heroMosque} />
          <View style={styles.heroTop}>
            <View style={styles.heroTag}>
              <Ionicons name="book-outline" size={13} color={p.accentSoft} />
              <T variant="eyebrow" color={p.accentSoft} style={{ textTransform: 'uppercase' }}>
                {position ? t('lastRead') : t('beginReading')}
              </T>
            </View>
            <T style={[styles.heroArabic, { color: p.accentSoft }]} numberOfLines={1}>
              {current?.nameArabic ?? 'الفاتحة'}
            </T>
          </View>

          <View style={{ marginTop: spacing.md }}>
            <T variant="display" color={p.onHero} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
              {current?.nameSimple ?? 'Al-Fatihah'}
            </T>
            <T variant="caption" color={p.onHeroSecondary}>
              {current
                ? `${current.nameTranslated} · ${t('ayah')} ${position!.ayah} ${t('of')} ${current.ayahCount}`
                : t('beginReadingBody')}
            </T>
          </View>

          {where ? (
            <View style={styles.heroChips}>
              <View style={styles.heroChip}>
                <Ionicons name="document-text-outline" size={12} color={p.accentSoft} />
                <T variant="caption" color={p.onHero} style={styles.chipText}>
                  {t('page')} {where.page}
                </T>
              </View>
              <View style={styles.heroChip}>
                <Ionicons name="layers-outline" size={12} color={p.accentSoft} />
                <T variant="caption" color={p.onHero} style={styles.chipText}>
                  {t('juz')} {where.juz}
                </T>
              </View>
              <View style={styles.heroChip}>
                <Ionicons name="flag-outline" size={12} color={p.accentSoft} />
                <T variant="caption" color={p.onHero} style={styles.chipText}>
                  {dailyTarget} {t('ayahsPerDay')}
                </T>
              </View>
            </View>
          ) : null}

          <View style={{ gap: spacing.md, marginTop: spacing.lg }}>
            {current ? (
              <View style={{ gap: 6 }}>
                <ProgressBar value={position!.ayah / current.ayahCount} track="rgba(249, 244, 236, 0.14)" />
                <T variant="caption" color={p.onHeroSecondary} style={{ fontVariant: ['tabular-nums'] }}>
                  {fill(t('surahRead'), { n: share })}
                </T>
              </View>
            ) : null}
            <Button
              tone="gold"
              icon="arrow-forward"
              label={t('continue')}
              onPress={() => (position ? open(position) : router.push('/surah/1'))}
            />
          </View>
        </Pressable>

        {/* Prayer and the day's khatam portion: around the Quran, not in front of it. */}
        <PrayerCard />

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
            <StarBadge size={42} />
            <View style={{ flex: 1 }}>
              <T variant="eyebrow" color={p.accent} style={{ textTransform: 'uppercase' }}>
                {t('milestoneReached')}
              </T>
              <T variant="title">{MILESTONE_TEXT[fresh][language][0]}</T>
            </View>
            <Ionicons name="sparkles" size={18} color={p.accent} />
          </Pressable>
        ) : null}

        {/* Quick access */}
        <View style={styles.quickRow}>
          {QUICK.map((q, i) => (
            <Pressable
              key={q.label}
              onPress={() => router.navigate(q.href)}
              accessibilityRole="button"
              accessibilityLabel={t(q.label)}
              style={({ pressed }) => [
                styles.quick,
                {
                  backgroundColor: p.surface,
                  borderColor: p.border,
                  boxShadow: softShadow(p),
                },
                pressed && { transform: [{ scale: 0.97 }] },
              ]}
            >
              <View
                style={[
                  styles.quickIcon,
                  {
                    backgroundColor: i % 2 === 0 ? `${p.primary}14` : `${p.accent}1F`,
                  },
                ]}
              >
                <Ionicons name={q.icon} size={22} color={i % 2 === 0 ? p.primary : p.accent} />
              </View>
              <T variant="caption" numberOfLines={1} style={{ fontFamily: fonts.semibold }}>
                {t(q.label)}
              </T>
            </Pressable>
          ))}
        </View>

        {/* Verse of the day */}
        {verse && surahs ? (
          <Pressable
            onPress={() => open(verse.ref)}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.verseOuter,
              {
                borderColor: `${p.accent}88`,
                backgroundColor: p.surface,
                boxShadow: softShadow(p),
              },
              pressed && { opacity: 0.92 },
            ]}
          >
            <View style={[styles.verseInner, { borderColor: `${p.accent}40` }]}>
              <View style={styles.verseHead}>
                <Eyebrow>{t('verseOfDay')}</Eyebrow>
                <IconButton
                  icon="share-outline"
                  label={t('share')}
                  onPress={() =>
                    void shareAyah({
                      surah: verse.ref.surah,
                      ayah: verse.ref.ayah,
                      surahName: surahs[verse.ref.surah - 1]!.nameSimple,
                      arabic: verse.text,
                      meaning,
                    })
                  }
                />
              </View>
              <Ornament />
              <T
                style={{
                  fontFamily: QURAN_FONT.family,
                  writingDirection: 'rtl',
                  textAlign: 'center',
                  fontSize: 27,
                  lineHeight: 60,
                  color: p.text,
                }}
              >
                {verse.text}
              </T>
              {meaning && translation.entry ? (
                <T
                  secondary
                  style={{
                    textAlign: 'center',
                    writingDirection: translation.entry.direction,
                    fontStyle: 'italic',
                  }}
                >
                  {meaning}
                </T>
              ) : null}
              <View style={[styles.refChip, { backgroundColor: `${p.accent}18` }]}>
                <T variant="caption" color={p.accent} style={{ fontFamily: fonts.bold }}>
                  {surahs[verse.ref.surah - 1]!.nameSimple} · {verse.ref.surah}:{verse.ref.ayah}
                </T>
              </View>
            </View>
          </Pressable>
        ) : null}

        {/* Mid page, after the verse card and its actions, never inside it. */}
        <AdSlot />

        {/* Bookmarks shelf */}
        <SectionTitle title={t('bookmarks')} action={bookmarks.length ? t('seeAll') : undefined} onAction={() => router.push('/library')} />
        {bookmarks.length === 0 ? (
          <Card style={styles.empty}>
            <View style={[styles.cardIcon, { backgroundColor: `${p.accent}1F` }]}>
              <Ionicons name="bookmark-outline" size={20} color={p.accent} />
            </View>
            <T secondary style={{ flex: 1 }}>
              {t('noBookmarks')}
            </T>
          </Card>
        ) : (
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
        )}

        <PremiumCard />

        {/* Every feature, so nothing has to be discovered by accident. */}
        <SectionTitle title={t('explore')} />
        <T variant="caption" secondary style={{ marginTop: -spacing.sm }}>
          {t('exploreBody')}
        </T>
        {exploreGroups(position ?? { surah: 1, ayah: 1 }).map((group, index) => (
          <Fragment key={group.title}>
            {/* Second card: deep in the feature list, well clear of the first card and of the banner below. */}
            {index === 2 ? <AdSlot unit="nativeHomeLower" /> : null}
            <View style={{ gap: spacing.sm }}>
              <Eyebrow>{t(group.title)}</Eyebrow>
              <FeatureGrid
                items={group.items.map((item) => ({
                  key: item.label,
                  icon: item.icon,
                  label: t(item.label),
                  onPress: () => router.push(item.href),
                }))}
              />
            </View>
          </Fragment>
        ))}
      </ScrollView>
      {/* Keeps scrolled content from running under the clock. */}
      <View
        pointerEvents="none"
        style={[
          styles.statusFade,
          {
            height: insets.top + 12,
            backgroundImage: `linear-gradient(to bottom, ${p.background} 0%, ${p.background} 70%, ${p.background}00 100%)`,
          },
        ]}
      />
    </View>
  );
}

const PRAYER_ICON: Record<PrayerName, IconName> = {
  fajr: 'partly-sunny-outline',
  sunrise: 'sunny-outline',
  dhuhr: 'sunny-outline',
  asr: 'cloudy-outline',
  maghrib: 'cloudy-night-outline',
  isha: 'moon-outline',
};

/** The next prayer with a live countdown and the day's five prayers; ticks on its own so the home screen does not re-render each second. */
function PrayerCard() {
  const t = useT();
  const p = usePalette();
  const now = useNow(1000);
  const window = usePrayerWindow(now);
  const formatTime = useFormatTime();
  const place = useStore((s) => s.place);
  // After Isha the row shows tomorrow, so the highlighted prayer is always on it.
  const showDay = window?.next.day ?? placeDay(place, now);
  const times = usePrayerDay(showDay);
  const today = placeDay(place, now);

  if (!window || !times) {
    return (
      <Card onPress={() => router.push('/life/prayer')} style={styles.portion}>
        <View style={[styles.cardIcon, { backgroundColor: `${p.primary}14` }]}>
          <Ionicons name="location-outline" size={20} color={p.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <T variant="label">{t('prayerTimes')}</T>
          <T variant="caption" secondary>
            {t('setPrayerPlace')}
          </T>
        </View>
        <Ionicons name="chevron-forward" size={18} color={p.textSecondary} />
      </Card>
    );
  }

  return (
    <Card
      onPress={() => router.push('/life')}
      accessibilityLabel={`${t('nextPrayer')}: ${t(prayerLabel(window.next.name, window.next.day))} ${formatTime(window.next.time)}`}
      style={{ gap: spacing.md, padding: spacing.md }}
    >
      <View style={styles.prayerHead}>
        <View style={[styles.cardIcon, { backgroundColor: `${p.primary}14` }]}>
          <Ionicons name={PRAYER_ICON[window.next.name]} size={20} color={p.primary} />
        </View>
        <View style={{ flex: 1 }}>
          <T variant="caption" secondary>
            {t('nextPrayer')}
          </T>
          <T variant="title" numberOfLines={1}>
            {t(prayerLabel(window.next.name, window.next.day))} · {formatTime(window.next.time)}
          </T>
        </View>
        <View style={[styles.countdown, { backgroundColor: `${p.accent}1F` }]}>
          <T variant="caption" color={p.accent} style={{ fontFamily: fonts.bold, fontVariant: ['tabular-nums'] }}>
            {fill(t('prayerIn'), {
              time: countdownText(now, window.next.time),
            })}
          </T>
        </View>
      </View>

      <View style={[styles.prayerRow, { backgroundColor: p.surfaceMuted }]}>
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
                color={next ? p.onPrimary : p.textSecondary}
                style={{ fontSize: 11, opacity: past && !next ? 0.55 : 1 }}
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
                  opacity: past && !next ? 0.55 : 1,
                }}
              >
                {formatTime(times[name])}
              </T>
            </View>
          );
        })}
      </View>
      {showDay !== today ? (
        <T variant="caption" secondary style={{ textAlign: 'center', marginTop: -6 }}>
          {t('tomorrowsPrayers')}
        </T>
      ) : null}
    </Card>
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
  headerPressed: { opacity: 0.85, transform: [{ scale: 0.96 }] },
  avatarBtn: { width: 50, height: 50 },
  avatarRing: {
    flex: 1,
    borderRadius: 25,
    padding: 2,
    boxShadow: '0px 8px 20px rgba(10, 49, 39, 0.28)',
  },
  avatarInner: {
    flex: 1,
    borderRadius: 23,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarInitial: { fontFamily: fonts.displayBold, fontSize: 20, lineHeight: 24 },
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
  headerText: { flex: 1, minWidth: 0, gap: 2 },
  headerDateRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  headerDate: { fontSize: 10.5, lineHeight: 14, letterSpacing: 1.2, textTransform: 'uppercase', flexShrink: 1 },
  greeting: { fontSize: 21, lineHeight: 27 },
  headerDock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    padding: 4,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  streakPill: {
    height: 36,
    paddingHorizontal: 11,
    borderRadius: radius.pill,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginEnd: 2,
  },
  streakCount: {
    fontFamily: fonts.extrabold,
    fontSize: 14,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },
  headerIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hero: {
    borderRadius: radius.xl,
    padding: spacing.lg,
    overflow: 'hidden',
  },
  heroMosque: { position: 'absolute', right: -24, bottom: 0 },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  heroTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(249, 244, 236, 0.10)',
    borderWidth: 1,
    borderColor: 'rgba(229, 208, 172, 0.22)',
  },
  heroArabic: {
    fontFamily: QURAN_FONT.family,
    fontSize: 30,
    lineHeight: 52,
    flexShrink: 1,
  },
  heroChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: spacing.md,
  },
  heroChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(249, 244, 236, 0.09)',
  },
  chipText: { fontFamily: fonts.semibold, fontSize: 12 },
  cardIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  prayerHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  countdown: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  prayerRow: { flexDirection: 'row', borderRadius: 18, padding: 4, gap: 2 },
  prayerCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: 14,
    gap: 1,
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
    borderRadius: radius.xl,
    borderWidth: 1,
  },
  quickRow: { flexDirection: 'row', gap: spacing.sm },
  quick: {
    flex: 1,
    alignItems: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 22,
    borderWidth: 1,
  },
  quickIcon: {
    width: 46,
    height: 46,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  verseOuter: { borderWidth: 1.5, borderRadius: radius.xl, padding: 5 },
  verseInner: {
    borderWidth: 1,
    borderRadius: radius.xl - 5,
    padding: spacing.md,
    paddingTop: spacing.sm,
    gap: spacing.sm,
    alignItems: 'stretch',
  },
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
  empty: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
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
