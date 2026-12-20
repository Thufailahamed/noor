import { withJourneyTheme, JourneyPage } from '../src/journey-ui';
import { Icon3D } from '../src/icon-3d';
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import { AYAH_COUNTS, JUZ_STARTS, SURAH_COUNT, computeProgressSummary, localDay } from '@noor/quran-content';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import {
  ActivityChart,
  FilterBar,
  GoalAdjuster,
  JuzBreakdownRow,
  JuzTile,
  MilestoneCard,
  PillSwitch,
  ProgressRing,
  SegmentedTabs,
  Stat,
  StatTile,
  SurahBreakdownRow,
  WeekStrip,
  formatDuration,
  formatPercent,
  numeric,
  type BreakdownFilter,
} from '../src/progress-ui';
import { useQuran } from '../src/quran';
import { useStore, useT } from '../src/store';
import {
  Button,
  Card,
  Eyebrow,
  Loading,
  Mosque,
  Pattern,
  ProgressBar,
  SectionTitle,
  T,
  TextError,
  goldBackground,
  heroBackground,
  usePalette,
} from '../src/ui';

type TabMode = 'overview' | 'surahs' | 'juz';
type ActivityWindow = '7d' | '14d';
type Place = { surah: number; ayah: number };

const DARK_INK = '#1A1307';

/** First ayah of the juz not read yet, walking from its start to the next juz's start. */
function firstUnreadInJuz(juz: number, read: Map<number, Set<number>>): Place | undefined {
  const start = JUZ_STARTS[juz - 1];
  if (!start) return undefined;
  const next = JUZ_STARTS[juz];
  let surah = start.surah;
  let ayah = start.ayah;
  while (surah <= SURAH_COUNT) {
    if (next && (surah > next.surah || (surah === next.surah && ayah >= next.ayah))) return undefined;
    if (!read.get(surah)?.has(ayah)) return { surah, ayah };
    ayah += 1;
    if (ayah > AYAH_COUNTS[surah - 1]!) {
      surah += 1;
      ayah = 1;
    }
  }
  return undefined;
}

function firstUnreadInSurah(surah: number, read: Map<number, Set<number>>): number {
  const set = read.get(surah);
  const total = AYAH_COUNTS[surah - 1] ?? 1;
  for (let ayah = 1; ayah <= total; ayah++) if (!set?.has(ayah)) return ayah;
  return 1;
}

const openAt = (place: Place) =>
  router.push(place.ayah > 1 ? `/surah/${place.surah}?ayah=${place.ayah}` : `/surah/${place.surah}`);

export default withJourneyTheme(Progress);

function Progress() {
  const t = useT();
  const p = usePalette();

  const quran = useQuran();

  const {
    language,
    dailyTarget,
    position,
    bookmarks,
    account,
    downloaded,
    reciter,
    tafsir,
    recitations,
    hifz,
    dailyActivity,
    readAyahs,
    totalTafsirViewed,
    totalAiExplained,
    totalAudioSeconds,
    update,
    streaksEnabled,
  } = useStore();

  const isRTL = language === 'ar';
  const rowDir = isRTL ? 'row-reverse' : 'row';
  const textAlign = isRTL ? 'right' : 'left';

  // "Today" must roll over at midnight, on return to the app, and on return to the tab.
  const [today, setToday] = useState(() => localDay(new Date()));
  const refreshToday = useCallback(() => setToday(localDay(new Date())), []);
  useFocusEffect(refreshToday);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => state === 'active' && refreshToday());
    return () => sub.remove();
  }, [refreshToday]);
  useEffect(() => {
    const now = new Date();
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 2);
    const timer = setTimeout(refreshToday, midnight.getTime() - now.getTime());
    return () => clearTimeout(timer);
  }, [today, refreshToday]);

  const [mode, setMode] = useState<TabMode>('overview');
  const [activityWindow, setActivityWindow] = useState<ActivityWindow>('7d');
  const [adjustGoalOpen, setAdjustGoalOpen] = useState(false);
  const [surahFilter, setSurahFilter] = useState<BreakdownFilter>('all');

  const summary = useMemo(
    () =>
      computeProgressSummary({
        readAyahs,
        hifz,
        dailyActivity,
        dailyTarget,
        today,
        bookmarksCount: bookmarks.length,
        downloadedTranslationsCount: Object.keys(downloaded).length,
        savedRecitationsCount: Object.keys(recitations).length,
        totalTafsirViewed,
        totalAiExplained,
        totalAudioSeconds,
      }),
    [
      readAyahs,
      hifz,
      dailyActivity,
      dailyTarget,
      today,
      bookmarks.length,
      downloaded,
      recitations,
      totalTafsirViewed,
      totalAiExplained,
      totalAudioSeconds,
    ],
  );

  const readSets = useMemo(() => {
    const map = new Map<number, Set<number>>();
    for (const [surah, ayahs] of Object.entries(readAyahs ?? {})) map.set(Number(surah), new Set(ayahs));
    return map;
  }, [readAyahs]);

  if (quran.isPending) return <Loading />;
  if (quran.isError) return <TextError onRetry={() => quran.refetch()} />;

  const surahs = quran.data.surahs;
  const { reading, streaks } = summary;
  const currentSurah = position ? surahs[position.surah - 1] : undefined;
  const isNewUser =
    reading.readAyahs === 0 &&
    summary.hifz.totalInPlan === 0 &&
    streaks.totalActiveDays === 0 &&
    summary.tafsir.totalViewed === 0 &&
    summary.aiStudy.totalExplained === 0 &&
    summary.recitation.totalAudioSeconds === 0;

  const dayUnit = (count: number) => (count === 1 ? t('progressDay') : t('progressDays'));
  const fmt = (n: number) => n.toLocaleString(isRTL ? 'ar' : 'en');

  // Activity window figures.
  const series = activityWindow === '7d' ? streaks.last7Days : streaks.last14Days;
  const activeInWindow = series.filter((d) => d.totalActions > 0).length;
  const ayahsInWindow = series.reduce((sum, d) => sum + d.ayahsRead, 0);
  const dailyAverage = Math.round(ayahsInWindow / series.length);

  const activeToday = (streaks.last7Days[streaks.last7Days.length - 1]?.totalActions ?? 0) > 0;
  const streakMessage =
    streaks.currentStreak === 0
      ? t('progressStreakStart')
      : activeToday
        ? t('progressStreakDone')
        : t('progressStreakKeep');

  // Nearest finish lines: the started surah and juz with the most already read.
  const closestSurah = reading.surahs
    .filter((s) => s.started && !s.completed)
    .sort((a, b) => b.percentage - a.percentage || a.totalAyahs - a.readAyahs - (b.totalAyahs - b.readAyahs))[0];
  const closestJuz = reading.juzs
    .filter((j) => j.started && !j.completed)
    .sort((a, b) => b.percentage - a.percentage)[0];

  const surahCounts: Record<BreakdownFilter, number> = {
    all: reading.totalSurahs,
    started: reading.surahsStarted - reading.surahsCompleted,
    completed: reading.surahsCompleted,
  };
  const hifzBySurah = new Map(summary.hifz.surahs.map((s) => [s.surah, s]));
  const filteredSurahs = reading.surahs.filter((s) =>
    surahFilter === 'started' ? s.started && !s.completed : surahFilter === 'completed' ? s.completed : true,
  );
  const juzInProgress = reading.juzs.filter((j) => j.started && !j.completed);

  const studyTotal = summary.tafsir.totalViewed;
  const continuePlace: Place = position ?? { surah: 1, ayah: 1 };

  return (
    <JourneyPage illustration="stats-chart" title={t('progress')} eyebrow={t('progressSubtitle')}>
      <View style={{ gap: spacing.md }}>
        <SegmentedTabs
          value={mode}
          onChange={setMode}
          isRTL={isRTL}
          items={[
            { key: 'overview', label: t('progressOverview') },
            { key: 'surahs', label: t('progressBySurah') },
            { key: 'juz', label: t('progressByJuz') },
          ]}
        />

        {mode === 'overview' ? (
          <>
            {/* Hero: khatm ring, totals and today's goal */}
            <View
              style={[
                styles.hero,
                {
                  backgroundImage: heroBackground(p),
                  boxShadow: '0px 8px 18px rgba(10, 49, 39, 0.15)',
                },
              ]}
            >
              <Pattern />
              <Mosque
                color="rgba(229, 208, 172, 0.09)"
                scale={0.9}
                style={[styles.heroMosque, isRTL ? { left: -24 } : { right: -24 }]}
              />

              <Eyebrow color={p.accentSoft}>
                {reading.khatmPercentage >= 100 ? t('progressKhatmComplete') : t('progressKhatm')}
              </Eyebrow>

              <View
                style={{
                  flexDirection: rowDir,
                  alignItems: 'center',
                  gap: spacing.lg,
                  marginTop: spacing.md,
                }}
              >
                <View style={styles.ringHalo}>
                  <ProgressRing
                    progress={reading.khatmPercentage / 100}
                    size={124}
                    stroke={10}
                    trackColor="rgba(249, 244, 236, 0.12)"
                    fillColor={p.accentSoft}
                  >
                    <T color={p.onHero} style={[numeric.base, { fontSize: 26, lineHeight: 30 }]}>
                      {formatPercent(reading.khatmPercentage)}
                    </T>
                    <T
                      variant="caption"
                      color={p.onHeroSecondary}
                      style={{
                        fontSize: 10.5,
                        lineHeight: 13,
                        letterSpacing: 0.4,
                      }}
                    >
                      {t('progressOfQuran')}
                    </T>
                  </ProgressRing>
                </View>

                <View style={{ flex: 1, gap: spacing.sm }}>
                  <View>
                    <T
                      color={p.onHero}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      style={[numeric.base, { fontSize: 36, lineHeight: 42, textAlign }]}
                    >
                      {fmt(reading.readAyahs)}
                    </T>
                    <T variant="caption" color={p.onHeroSecondary} style={{ textAlign }}>
                      {t('progressOf')} {fmt(reading.totalAyahs)} {t('ayahs')}
                    </T>
                  </View>
                  <View style={{ flexDirection: rowDir, gap: spacing.sm }}>
                    <HeroChip
                      value={`${reading.surahsCompleted}/${reading.totalSurahs}`}
                      label={t('progressSurahsShort')}
                    />
                    <HeroChip
                      value={`${reading.juzCompleted}/${reading.totalJuz}`}
                      label={t('progressJuzLabel')}
                    />
                  </View>
                </View>
              </View>

              <View style={styles.heroDivider} />

              {/* Today's goal */}
              <View style={{ gap: 10 }}>
                <View
                  style={{
                    flexDirection: rowDir,
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: spacing.sm,
                  }}
                >
                  <View
                    style={{
                      flexDirection: rowDir,
                      alignItems: 'center',
                      gap: 10,
                      flex: 1,
                    }}
                  >
                    <View
                      style={[
                        styles.goalIcon,
                        streaks.goalMetToday && {
                          backgroundImage: goldBackground,
                          borderColor: 'transparent',
                        },
                      ]}
                    >
                      <Ionicons
                        name={streaks.goalMetToday ? 'checkmark' : 'flag-outline'}
                        size={16}
                        color={streaks.goalMetToday ? DARK_INK : p.accentSoft}
                      />
                    </View>
                    <View style={{ flex: 1 }}>
                      <T variant="caption" color={p.onHeroSecondary} style={{ fontSize: 12, textAlign }}>
                        {t('progressTodayGoal')}
                      </T>
                      <T color={p.onHero} style={[numeric.base, { fontSize: 17, lineHeight: 22, textAlign }]}>
                        {fmt(streaks.todayProgress)}
                        <T color={p.onHeroSecondary} style={{ fontFamily: fonts.semibold, fontSize: 14 }}>
                          {' '}
                          / {fmt(streaks.dailyTarget)} {t('ayahs')}
                        </T>
                      </T>
                    </View>
                  </View>
                  <Pressable
                    onPress={() => setAdjustGoalOpen((v) => !v)}
                    accessibilityRole="button"
                    accessibilityState={{ expanded: adjustGoalOpen }}
                    hitSlop={6}
                    style={({ pressed }) => [
                      styles.goalBadge,
                      { flexDirection: rowDir },
                      pressed && { opacity: 0.8 },
                    ]}
                  >
                    <Ionicons name={adjustGoalOpen ? 'close' : 'options-outline'} size={13} color={p.accentSoft} />
                    <T variant="caption" color={p.accentSoft} style={{ fontFamily: fonts.bold, fontSize: 12 }}>
                      {t('progressAdjustGoal')}
                    </T>
                  </Pressable>
                </View>
                <ProgressBar value={streaks.todayPercentage / 100} track="rgba(249, 244, 236, 0.14)" height={8} />
                <T
                  variant="caption"
                  color={streaks.goalMetToday ? p.accentSoft : p.onHeroSecondary}
                  style={{ textAlign, fontSize: 12 }}
                >
                  {streaks.goalMetToday
                    ? t('progressGoalMet')
                    : `${fmt(streaks.remainingToday)} ${t('progressGoalRemaining')}`}
                </T>
                {adjustGoalOpen ? (
                  <GoalAdjuster
                    dailyTarget={dailyTarget}
                    onChange={(next) => update({ dailyTarget: next })}
                    isRTL={isRTL}
                  />
                ) : null}
              </View>
            </View>

            {/* Empty state for brand-new readers */}
            {isNewUser ? (
              <Card style={{ gap: spacing.sm, padding: spacing.lg }}>
                <View
                  style={{
                    flexDirection: rowDir,
                    alignItems: 'center',
                    gap: spacing.sm,
                  }}
                >
                  <View style={[styles.softIcon, { backgroundColor: p.surfaceMuted }]}>
                    <Ionicons name="sparkles-outline" size={18} color={p.accent} />
                  </View>
                  <T variant="title" style={{ flex: 1, textAlign }}>
                    {t('progressEmptyTitle')}
                  </T>
                </View>
                <T secondary style={{ textAlign }}>
                  {t('progressEmptyBody')}
                </T>
                <View style={{ marginTop: spacing.xs }}>
                  <Button
                    tone="gold"
                    label={t('progressStartReading')}
                    icon={isRTL ? 'arrow-back' : 'arrow-forward'}
                    onPress={() => router.push('/surah/1')}
                  />
                </View>
              </Card>
            ) : null}

            {/* Streak; a reader who turned streaks off sees only the week. */}
            <Card style={{ gap: spacing.md, padding: spacing.md + 2 }}>
              {streaksEnabled ? (
                <View
                  style={{
                    flexDirection: rowDir,
                    alignItems: 'center',
                    gap: 14,
                  }}
                >
                  <View
                    style={[
                      styles.flame,
                      streaks.currentStreak > 0
                        ? { backgroundImage: goldBackground }
                        : { backgroundColor: p.surfaceMuted },
                    ]}
                  >
                    <Ionicons
                      name="flame"
                      size={24}
                      color={streaks.currentStreak > 0 ? DARK_INK : p.textSecondary}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <T variant="caption" secondary style={{ fontSize: 12, textAlign }}>
                      {t('progressCurrentStreak')}
                    </T>
                    <T
                      style={[
                        numeric.base,
                        {
                          fontSize: 26,
                          lineHeight: 32,
                          color: p.text,
                          textAlign,
                        },
                      ]}
                    >
                      {fmt(streaks.currentStreak)}{' '}
                      <T
                        style={{
                          fontFamily: fonts.semibold,
                          fontSize: 15,
                          color: p.textSecondary,
                        }}
                      >
                        {dayUnit(streaks.currentStreak)}
                      </T>
                    </T>
                  </View>
                  <View
                    style={[
                      styles.bestPill,
                      {
                        backgroundColor: p.surfaceMuted,
                        flexDirection: rowDir,
                      },
                    ]}
                  >
                    <Ionicons name="trophy" size={14} color={p.accent} />
                    <View>
                      <T variant="caption" secondary style={{ fontSize: 10.5, lineHeight: 13 }}>
                        {t('progressBestStreak')}
                      </T>
                      <T style={[numeric.base, { fontSize: 14, lineHeight: 18, color: p.text }]}>
                        {fmt(streaks.longestStreak)} {dayUnit(streaks.longestStreak)}
                      </T>
                    </View>
                  </View>
                </View>
              ) : null}
              <WeekStrip series={streaks.last7Days} today={today} isRTL={isRTL} language={language} />
              {streaksEnabled ? (
                <View style={[styles.streakNote, { backgroundColor: p.surfaceMuted, flexDirection: rowDir }]}>
                  <Ionicons name={activeToday ? 'sunny-outline' : 'moon-outline'} size={14} color={p.accent} />
                  <T variant="caption" style={{ flex: 1, fontSize: 12, textAlign }}>
                    {streakMessage}
                  </T>
                </View>
              ) : null}
            </Card>

            {/* Next milestones */}
            {closestSurah || closestJuz ? (
              <>
                <SectionTitle title={t('progressMilestones')} />
                <View style={{ flexDirection: rowDir, gap: 12 }}>
                  {closestSurah ? (
                    <MilestoneCard
                      eyebrow={t('progressClosestSurah')}
                      title={surahs[closestSurah.surah - 1]?.nameSimple ?? `${t('surah')} ${closestSurah.surah}`}
                      subtitle={`${t('surah')} ${closestSurah.surah}`}
                      percentage={closestSurah.percentage}
                      remainingLabel={`${fmt(closestSurah.totalAyahs - closestSurah.readAyahs)} ${t('progressToGo')}`}
                      isRTL={isRTL}
                      onPress={() =>
                        openAt({
                          surah: closestSurah.surah,
                          ayah: firstUnreadInSurah(closestSurah.surah, readSets),
                        })
                      }
                    />
                  ) : null}
                  {closestJuz ? (
                    <MilestoneCard
                      eyebrow={t('progressClosestJuz')}
                      title={`${t('progressJuzLabel')} ${closestJuz.juz}`}
                      subtitle={surahs[JUZ_STARTS[closestJuz.juz - 1]!.surah - 1]?.nameSimple}
                      percentage={closestJuz.percentage}
                      remainingLabel={`${fmt(closestJuz.totalAyahs - closestJuz.readAyahs)} ${t('progressToGo')}`}
                      isRTL={isRTL}
                      onPress={() =>
                        openAt(firstUnreadInJuz(closestJuz.juz, readSets) ?? JUZ_STARTS[closestJuz.juz - 1]!)
                      }
                    />
                  ) : null}
                </View>
              </>
            ) : null}

            {/* Activity */}
            <SectionTitle title={t('progressActivity')} />
            <Card style={{ gap: spacing.md, padding: spacing.md + 2 }}>
              <View
                style={{
                  flexDirection: rowDir,
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <Eyebrow>{t(activityWindow === '7d' ? 'progressLast7Days' : 'progressLast14Days')}</Eyebrow>
                <PillSwitch
                  value={activityWindow}
                  onChange={setActivityWindow}
                  isRTL={isRTL}
                  items={[
                    { key: '7d', label: t('progressLast7Days') },
                    { key: '14d', label: t('progressLast14Days') },
                  ]}
                />
              </View>
              <View style={[styles.statsRow, { flexDirection: rowDir, borderColor: p.border }]}>
                <Stat value={fmt(ayahsInWindow)} label={t('progressAyahsRead')} align={textAlign} />
                <View style={[styles.vRule, { backgroundColor: p.border }]} />
                <Stat
                  value={`${activeInWindow}/${series.length}`}
                  label={t('progressActiveDays')}
                  align={textAlign}
                />
                <View style={[styles.vRule, { backgroundColor: p.border }]} />
                <Stat value={fmt(dailyAverage)} label={t('progressDailyAvg')} align={textAlign} />
              </View>
              <ActivityChart
                key={activityWindow}
                series={series}
                dailyTarget={streaks.dailyTarget}
                today={today}
                isRTL={isRTL}
                language={language}
              />
            </Card>

            {/* Across Noor */}
            <SectionTitle title={t('progressFeatures')} />
            <View style={[styles.grid, { flexDirection: rowDir }]}>
              <StatTile
                icon="book-outline"
                label={t('progressSurahsStarted')}
                value={`${reading.surahsStarted}`}
                sub={
                  currentSurah && position
                    ? `${t('progressPosition')}: ${currentSurah.nameSimple} ${position.surah}:${position.ayah}`
                    : t('progressNotStarted')
                }
                progress={reading.surahsStarted / reading.totalSurahs}
                isRTL={isRTL}
                onPress={() => openAt(continuePlace)}
              />
              <StatTile
                icon="school-outline"
                label={t('progressHifzCard')}
                value={summary.hifz.totalInPlan > 0 ? `${summary.hifz.mastered}/${summary.hifz.totalInPlan}` : '0'}
                sub={
                  summary.hifz.totalInPlan > 0
                    ? `${summary.hifz.mastered} ${t('progressMastered')} · ${summary.hifz.learning} ${t('progressLearning')}`
                    : t('progressNotStarted')
                }
                badge={summary.hifz.dueToday > 0 ? `${summary.hifz.dueToday} ${t('progressDueToday')}` : undefined}
                progress={summary.hifz.totalInPlan > 0 ? summary.hifz.masteryPercentage / 100 : undefined}
                isRTL={isRTL}
                onPress={() => router.navigate('/(tabs)/learn')}
              />
              <StatTile
                icon="sparkles-outline"
                label={t('progressTafsirAiCard')}
                value={fmt(studyTotal)}
                sub={`${summary.tafsir.totalViewed} ${t('progressTafsirShort')}${tafsir ? ` · ${tafsir.name}` : ''}`}
                isRTL={isRTL}
                onPress={() =>
                  router.push({
                    pathname: '/tafsir',
                    params: {
                      surah: position?.surah ?? 1,
                      ayah: position?.ayah ?? 1,
                    },
                  })
                }
              />
              <StatTile
                icon="headset-outline"
                label={t('progressListeningTime')}
                value={formatDuration(
                  summary.recitation.totalAudioSeconds,
                  t('progressMinutes'),
                  t('progressHours'),
                )}
                sub={`${summary.recitation.savedSurahs} ${t('progressSavedSurahs').toLowerCase()} · ${reciter ? reciter.name : t('progressNoReciter')}`}
                isRTL={isRTL}
                onPress={() => router.push('/reciters')}
              />
              <StatTile
                icon="bookmark-outline"
                label={t('bookmarks')}
                value={fmt(summary.bookmarks.count)}
                sub={t('progressBookmarksSub')}
                isRTL={isRTL}
                onPress={() => router.navigate('/(tabs)/home')}
              />
              <StatTile
                icon={account ? 'cloud-done-outline' : 'phone-portrait-outline'}
                label={t('progressDownloadedTranslations')}
                value={fmt(summary.translations.downloadedCount)}
                sub={account ? `${t('progressSyncSignedIn')} · ${account.email}` : t('progressSyncGuest')}
                isRTL={isRTL}
                onPress={() => router.push('/translations')}
              />
            </View>
          </>
        ) : null}

        {/* By surah */}
        {mode === 'surahs' ? (
          <>
            <BreakdownSummary
              isRTL={isRTL}
              value={reading.surahsCompleted}
              total={reading.totalSurahs}
              started={reading.surahsStarted}
              title={t('progressSurahsCompleted')}
              startedLabel={t('progressSurahsStarted')}
            />
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
              <FilterBar value={surahFilter} onChange={setSurahFilter} isRTL={isRTL} counts={surahCounts} />
            </ScrollView>
            {filteredSurahs.length === 0 ? (
              <EmptyCard icon="book-outline" text={t('progressNoSurahsStarted')} />
            ) : (
              <View style={{ gap: 10 }}>
                {filteredSurahs.map((s) => (
                  <SurahBreakdownRow
                    key={s.surah}
                    surah={surahs[s.surah - 1]!}
                    reading={s}
                    hifz={hifzBySurah.get(s.surah)}
                    isRTL={isRTL}
                    onPress={() =>
                      openAt({
                        surah: s.surah,
                        ayah: s.started && !s.completed ? firstUnreadInSurah(s.surah, readSets) : 1,
                      })
                    }
                  />
                ))}
              </View>
            )}
          </>
        ) : null}

        {/* By juz */}
        {mode === 'juz' ? (
          <>
            <BreakdownSummary
              isRTL={isRTL}
              value={reading.juzCompleted}
              total={reading.totalJuz}
              started={reading.juzStarted}
              title={t('progressJuzCompleted')}
              startedLabel={t('progressInProgress')}
              startedValue={juzInProgress.length}
            />
            <Card style={{ gap: spacing.md, padding: spacing.md }}>
              <View
                style={{
                  flexDirection: rowDir,
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <Eyebrow>{t('progressJuzMap')}</Eyebrow>
                <View style={{ flexDirection: rowDir, gap: 10 }}>
                  <Legend color={p.accent} label={t('progressInProgress')} soft />
                  <Legend color={p.accent} label={t('progressComplete')} />
                </View>
              </View>
              <View style={[styles.juzGrid, { flexDirection: rowDir }]}>
                {reading.juzs.map((j) => (
                  <JuzTile
                    key={j.juz}
                    juz={j}
                    onPress={() =>
                      openAt(
                        (j.completed ? undefined : firstUnreadInJuz(j.juz, readSets)) ?? JUZ_STARTS[j.juz - 1]!,
                      )
                    }
                  />
                ))}
              </View>
            </Card>

            {juzInProgress.length > 0 ? (
              <>
                <SectionTitle title={t('progressInProgress')} />
                <View style={{ gap: 10 }}>
                  {juzInProgress.map((j) => (
                    <JuzBreakdownRow
                      key={j.juz}
                      juz={j}
                      surahs={surahs}
                      isRTL={isRTL}
                      onPress={() => openAt(firstUnreadInJuz(j.juz, readSets) ?? JUZ_STARTS[j.juz - 1]!)}
                    />
                  ))}
                </View>
              </>
            ) : reading.juzStarted === 0 ? (
              <EmptyCard icon="layers-outline" text={t('progressNoSurahsStarted')} />
            ) : null}
          </>
        ) : null}
      </View>
    </JourneyPage>
  );
}

function HeroChip({ value, label }: { value: string; label: string }) {
  const p = usePalette();
  return (
    <View style={styles.heroChip}>
      <T color={p.onHero} style={[numeric.base, { fontSize: 14, lineHeight: 18 }]}>
        {value}
      </T>
      <T variant="caption" color={p.onHeroSecondary} numberOfLines={1} style={{ fontSize: 11, lineHeight: 14 }}>
        {label}
      </T>
    </View>
  );
}

function BreakdownSummary({
  isRTL,
  value,
  total,
  started,
  startedValue,
  title,
  startedLabel,
}: {
  isRTL: boolean;
  value: number;
  total: number;
  started: number;
  startedValue?: number;
  title: string;
  startedLabel: string;
}) {
  const p = usePalette();
  const rowDir = isRTL ? 'row-reverse' : 'row';
  const textAlign = isRTL ? 'right' : 'left';
  return (
    <View style={[styles.summary, { backgroundImage: heroBackground(p), flexDirection: rowDir }]}>
      <Pattern rows={3} />
      <ProgressRing
        progress={value / total}
        size={64}
        stroke={6}
        trackColor="rgba(249, 244, 236, 0.14)"
        fillColor={p.accentSoft}
      >
        <T color={p.onHero} style={[numeric.base, { fontSize: 13, lineHeight: 16 }]}>
          {formatPercent((value / total) * 100)}
        </T>
      </ProgressRing>
      <View style={{ flex: 1, gap: 2 }}>
        <T variant="caption" color={p.onHeroSecondary} style={{ textAlign, fontSize: 12 }}>
          {title}
        </T>
        <T color={p.onHero} style={[numeric.base, { fontSize: 24, lineHeight: 30, textAlign }]}>
          {value}
          <T color={p.onHeroSecondary} style={{ fontFamily: fonts.semibold, fontSize: 15 }}>
            {' '}
            / {total}
          </T>
        </T>
      </View>
      <View style={[styles.heroChip, { alignItems: 'center' }]}>
        <T color={p.accentSoft} style={[numeric.base, { fontSize: 16, lineHeight: 20 }]}>
          {startedValue ?? started}
        </T>
        <T
          variant="caption"
          color={p.onHeroSecondary}
          numberOfLines={1}
          style={{ fontSize: 10.5, lineHeight: 13 }}
        >
          {startedLabel}
        </T>
      </View>
    </View>
  );
}

function Legend({ color, label, soft }: { color: string; label: string; soft?: boolean }) {
  const p = usePalette();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <View
        style={[
          { width: 10, height: 10, borderRadius: 3 },
          soft
            ? {
                borderWidth: 1,
                borderColor: color,
                backgroundColor: p.surfaceMuted,
              }
            : { backgroundImage: goldBackground },
        ]}
      />
      <T variant="caption" secondary style={{ fontSize: 11, lineHeight: 14 }}>
        {label}
      </T>
    </View>
  );
}

function EmptyCard({ icon, text }: { icon: 'book-outline' | 'layers-outline'; text: string }) {
  const p = usePalette();
  return (
    <Card
      style={{
        alignItems: 'center',
        paddingVertical: spacing.xl,
        gap: spacing.sm,
      }}
    >
      <View style={[styles.softIcon, { backgroundColor: p.surfaceMuted }]}>
        <Icon3D icon={icon} size={42} color={p.accent} />
      </View>
      <T secondary style={{ textAlign: 'center', maxWidth: 260 }}>
        {text}
      </T>
    </Card>
  );
}

const styles = StyleSheet.create({
  hero: {
    borderRadius: radius.xl,
    padding: spacing.lg,
    overflow: 'hidden',
  },
  heroMosque: {
    position: 'absolute',
    bottom: 0,
  },
  ringHalo: {
    borderRadius: 999,
    padding: 6,
    backgroundColor: 'rgba(5, 25, 19, 0.22)',
    boxShadow: '0px 0px 32px rgba(229, 208, 172, 0.18)',
  },
  heroChip: {
    flex: 1,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 14,
    backgroundColor: 'rgba(249, 244, 236, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(229, 208, 172, 0.18)',
  },
  heroDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(229, 208, 172, 0.28)',
    marginVertical: spacing.md + 2,
  },
  goalIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(249, 244, 236, 0.10)',
    borderWidth: 1,
    borderColor: 'rgba(229, 208, 172, 0.22)',
  },
  goalBadge: {
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(249, 244, 236, 0.10)',
    borderWidth: 1,
    borderColor: 'rgba(229, 208, 172, 0.24)',
  },
  softIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  flame: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bestPill: {
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.md,
  },
  streakNote: {
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: radius.md,
  },
  statsRow: {
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  vRule: { width: StyleSheet.hairlineWidth, alignSelf: 'stretch' },
  grid: {
    flexWrap: 'wrap',
    gap: 12,
  },
  summary: {
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.lg,
    overflow: 'hidden',
    boxShadow: '0px 14px 30px rgba(10, 49, 39, 0.28)',
  },
  juzGrid: {
    flexWrap: 'wrap',
    gap: 8,
  },
});
