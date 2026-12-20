import { JourneySky, JourneyStatusFade, JourneyCard, withJourneyTheme } from '../../src/journey-ui';
import { Sheet } from '../../src/reader-ui';
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import { anyPrayerAlert, ramadanPhase } from '@noor/lifestyle';
import { computeStreakAndGoal } from '@noor/quran-content';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { readingPalette } from '../../src/reading-theme';
import { dayCompletion, isDue } from '../../src/habits/engine';
import { HabitCheckRow } from '../../src/habits/ui';
import { fill } from '../../src/i18n-life';
import { formatDay, portionStart, rangeLabel, useActivePlan, useMilestones, useWeek } from '../../src/journey';
import { Chips, LinkRow, Note, Pill, Stepper, Toggle, WeekBars, useDirection } from '../../src/kit';
import { useRamadan, useToday } from '../../src/life';
import { MILESTONE_TEXT } from '../../src/i18n-life';
import { ProgressRing, numeric } from '../../src/progress-ui';
import { useQuran } from '../../src/quran';
import { useStore, useT } from '../../src/store';
import { AdSlot } from '../../src/ads/components';
import { Button, Card, Eyebrow, PaletteContext, ProgressBar, T, TAB_BAR_SPACE, usePalette } from '../../src/ui';

/* eslint-disable @typescript-eslint/no-require-imports -- Metro bundles local artwork via static require. */
const art = {
  sprout: require('../../assets/journey/sprout.png'),
  read: require('../../assets/home/surahs.png'),
  listen: require('../../assets/quran/immersive.png'),
  habits: require('../../assets/journey/habits.png'),
  khatam: require('../../assets/home/quran.png'),
  ramadan: require('../../assets/journey/ramadan.png'),
  circles: require('../../assets/journey/circles.png'),
  progress: require('../../assets/journey/progress.png'),
  milestones: require('../../assets/journey/milestones.png'),
  reflections: require('../../assets/quran/notes.png'),
  reminders: require('../../assets/journey/reminders.png'),
};
/* eslint-enable @typescript-eslint/no-require-imports */

export default withJourneyTheme(JourneyScreen);

function JourneyScreen() {
  const insets = useSafeAreaInsets();
  const t = useT();
  const p = usePalette();
  const { row, align, rtl } = useDirection();
  const today = useToday();
  const quran = useQuran();
  const surahs = quran.data?.surahs;
  const language = useStore((s) => s.language);
  const dailyTarget = useStore((s) => s.dailyTarget);
  const listeningTarget = useStore((s) => s.listeningTarget);
  const activity = useStore((s) => s.dailyActivity);
  const streaksEnabled = useStore((s) => s.streaksEnabled);
  const reflections = useStore((s) => s.reflections);
  const position = useStore((s) => s.position);
  const reminders = useStore((s) => s.reminders);
  const adhan = useStore((s) => s.adhan);
  const habits = useStore((s) => s.habits);
  const habitLog = useStore((s) => s.habitLog);
  const update = useStore((s) => s.update);
  const [editGoals, setEditGoals] = useState(false);

  const todayActivity = activity[today];
  const habitsDue = habits.filter((h) => isDue(h, today));
  const habitsDone = dayCompletion(habits, habitLog, today);
  const ayahs = todayActivity?.ayahsRead ?? 0;
  const minutes = Math.floor((todayActivity?.audioSeconds ?? 0) / 60);
  const streak = useMemo(
    () => computeStreakAndGoal(activity, dailyTarget, today).currentStreak,
    [activity, dailyTarget, today],
  );
  const { active, status } = useActivePlan(today, quran.data?.pages);
  const week = useWeek(today);
  const { list: milestones } = useMilestones(today);
  const ramadan = useRamadan(today);
  const phase = ramadanPhase(ramadan, today);
  const fmt = (n: number) => n.toLocaleString(language === 'ar' ? 'ar-EG' : 'en');

  const continueAt = position ?? { surah: 1, ayah: 1 };
  const open = (ref: { surah: number; ayah: number }) => router.push(`/surah/${ref.surah}?ayah=${ref.ayah}`);

  const achieved = milestones.filter((m) => m.achieved).length;
  const next = milestones
    .filter((m) => !m.achieved)
    .sort((a, b) => b.current / b.target - a.current / a.target)
    .slice(0, 3);

  const remindersOn =
    reminders.reading.enabled ||
    anyPrayerAlert(adhan) ||
    reminders.adhkar ||
    reminders.fasting ||
    reminders.suhoor ||
    reminders.iftar;
  const reminderDetail = reminders.reading.enabled
    ? `${t('remindersReading')} · ${reminders.reading.time}`
    : remindersOn
      ? t('on')
      : t('remindersSummaryOff');

  const weekdayLabels = week.days.map((d) => formatDay(d.day, language, { weekday: 'narrow' }));
  const stateText = status
    ? status.state === 'upcoming'
      ? fill(t('stateUpcoming'), {
          date: formatDay(active!.startDay, language),
        })
      : t(
          (
            {
              ahead: 'stateAhead',
              'on-track': 'stateOnTrack',
              behind: 'stateBehind',
              complete: 'stateComplete',
              overdue: 'stateOverdue',
            } as const
          )[status.state],
        )
    : '';

  const shortcuts = [
    {
      key: 'habits',
      label: t('habits'),
      badge: habitsDone.due ? `${fmt(habitsDone.done)}/${fmt(habitsDone.due)}` : '',
      href: '/habits',
    },
    { key: 'khatam', label: rtl ? 'الختمة' : 'Khatam', href: '/journey/khatam' },
    { key: 'ramadan', label: t('remindersRamadan'), href: '/journey/ramadan' },
    { key: 'circles', label: t('circles'), href: '/circles' },
    { key: 'progress', label: t('progressStats'), href: '/progress' },
    {
      key: 'milestones',
      label: t('milestones'),
      badge: achieved ? fmt(achieved) : '',
      href: '/journey/milestones',
    },
    {
      key: 'reflections',
      label: t('reflections'),
      badge: reflections.length ? fmt(reflections.length) : '',
      href: '/journey/reflections',
    },
    { key: 'reminders', label: t('reminders'), href: '/journey/reminders' },
  ] as const;

  return (
    <View style={{ flex: 1, backgroundColor: p.background }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        <PaletteContext.Provider value={readingPalette}>
          <View
            style={{
              marginHorizontal: -spacing.md,
              paddingTop: insets.top + 15,
              alignItems: 'center',
              paddingBottom: 85,
              backgroundColor: readingPalette.background,
            }}
          >
            <JourneySky />
            <View style={{ flexDirection: row, alignItems: 'center', gap: 10 }}>
              <View style={styles.line} />
              <Eyebrow>{formatDay(today, language, { weekday: 'long', month: 'long', day: 'numeric' })}</Eyebrow>
              <View style={styles.line} />
            </View>
            <T
              variant="display"
              color="#FFF8E6"
              style={[!rtl && styles.title, { marginVertical: 5, width: '100%', textAlign: 'center' }]}
            >
              {t('journey')}
            </T>
            {streaksEnabled && streak > 0 && (
              <Pressable
                onPress={() => router.push('/progress')}
                accessibilityRole="button"
                style={[styles.streak, { flexDirection: row }]}
              >
                <Ionicons name="flame" color="#FFD381" size={17} />
                <T variant="caption" color="#FFEBBF" style={{ fontFamily: fonts.bold }}>
                  {fill(t('journeyStreak'), { n: fmt(streak) })}
                </T>
              </Pressable>
            )}
          </View>
        </PaletteContext.Provider>
        <Card style={styles.hero}>
          <View style={[styles.header, { flexDirection: row }]}>
            <Eyebrow>{t('journeyToday')}</Eyebrow>
            <Pressable
              accessibilityRole="button"
              hitSlop={8}
              accessibilityState={{ expanded: editGoals }}
              onPress={() => setEditGoals(true)}
              style={[styles.edit, { flexDirection: row }]}
            >
              <Ionicons name="options-outline" size={16} color={p.primary} />
              <T variant="caption" color={p.primary} style={{ fontFamily: fonts.extrabold }}>
                {t('journeyGoals')}
              </T>
            </Pressable>
          </View>
          <View style={{ flexDirection: row, gap: 16 }}>
            <Goal action="read" value={ayahs} target={dailyTarget} fmt={fmt} onPress={() => open(continueAt)} />
            <View style={{ width: 1, backgroundColor: p.border, marginBottom: 52 }} />
            <Goal
              action="listen"
              value={minutes}
              target={listeningTarget}
              fmt={fmt}
              onPress={() =>
                router.push({
                  pathname: '/immersive/player',
                  params: { surah: continueAt.surah, ayah: continueAt.ayah },
                })
              }
            />
          </View>
        </Card>

        <Sheet visible={editGoals} onClose={() => setEditGoals(false)} title={t('journeyGoals')}>
          <Card style={{ gap: 12, padding: 16 }}>
            <T variant="label" style={{ textAlign: align }}>
              {t('journeyReadingTarget')}
            </T>
            <Stepper
              label={t('journeyReadingTarget')}
              value={dailyTarget}
              min={1}
              max={300}
              step={dailyTarget < 10 ? 1 : 5}
              onChange={(n) => update({ dailyTarget: n })}
            />
            <Chips
              options={[5, 10, 20, 50, 100].map((n) => ({
                key: n,
                label: fmt(n),
              }))}
              value={dailyTarget}
              onChange={(n) => update({ dailyTarget: n })}
            />
          </Card>
          <Card style={{ gap: 12, padding: 16 }}>
            <T variant="label" style={{ textAlign: align }}>
              {t('journeyListeningTarget')}
            </T>
            <Stepper
              label={t('journeyListeningTarget')}
              value={listeningTarget}
              min={0}
              max={180}
              step={5}
              format={(n) => (n === 0 ? t('off') : `${fmt(n)} ${t('minutesUnit')}`)}
              onChange={(n) => update({ listeningTarget: n })}
            />
            <Chips
              options={[0, 5, 10, 15, 30, 60].map((n) => ({ key: n, label: n ? fmt(n) : t('off') }))}
              value={listeningTarget}
              onChange={(n) => update({ listeningTarget: n })}
            />
          </Card>
          <Button label={t('done')} icon="checkmark" onPress={() => setEditGoals(false)} />
        </Sheet>

        <View style={[styles.grid, { flexDirection: row }]}>
          {shortcuts.map((item) => {
            const badge = 'badge' in item ? item.badge : '';
            return (
              <Pressable
                key={item.key}
                accessibilityRole="button"
                accessibilityLabel={item.label}
                accessibilityValue={badge ? { text: badge } : undefined}
                onPress={() => router.push(item.href)}
                style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
              >
                <View>
                  <Image source={art[item.key]} style={styles.icon} accessible={false} />
                  {badge ? (
                    <T variant="caption" color="#153E36" style={styles.count}>
                      {badge}
                    </T>
                  ) : null}
                </View>
                <T
                  variant="caption"
                  adjustsFontSizeToFit
                  numberOfLines={1}
                  style={{ fontFamily: fonts.bold, fontSize: 12.5, lineHeight: 17 }}
                >
                  {item.label}
                </T>
              </Pressable>
            );
          })}
        </View>

        {/* This week */}
        <JourneyCard title={t('weekly')} action={t('progressStats')} onAction={() => router.push('/progress')}>
          <WeekBars
            values={week.days.map((d) => d.ayahsRead)}
            goal={dailyTarget}
            labels={weekdayLabels}
            met={week.days.map((d) => d.readingGoalMet)}
          />
          <View style={[styles.stats, { flexDirection: row, borderColor: p.border }]}>
            <Stat value={fmt(week.current.ayahsRead)} label={t('weeklyAyahs')} />
            <Stat value={fmt(week.current.audioMinutes)} label={t('weeklyMinutes')} />
            <Stat value={`${week.current.activeDays}/7`} label={t('weeklyActive')} />
          </View>
          <T variant="caption" secondary style={{ textAlign: align }}>
            {week.ayahsChange === null
              ? t('weeklyNoCompare')
              : fill(t('weeklyChange'), {
                  n: week.ayahsChange > 0 ? `+${week.ayahsChange}` : week.ayahsChange,
                })}
          </T>
        </JourneyCard>

        {/* Today's habits */}
        {habits.length === 0 ? (
          <Card
            onPress={() => router.push('/habits')}
            accessibilityLabel={t('habitsMyHabits')}
            style={{ flexDirection: row, alignItems: 'center', gap: 12, padding: 16 }}
          >
            <Image source={art.sprout} style={styles.icon} accessible={false} />
            <View style={{ flex: 1, gap: 4 }}>
              <T variant="title" style={{ textAlign: align }}>
                {t('habitsMyHabits')}
              </T>
              <T variant="caption" secondary style={{ textAlign: align }}>
                {t('habitsNoHabits')}
              </T>
            </View>
            <Ionicons name="add-circle" size={30} color={p.accent} />
          </Card>
        ) : (
          <Card style={{ gap: spacing.md, padding: spacing.md + 2 }}>
            <View
              style={{
                flexDirection: row,
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: spacing.sm,
              }}
            >
              <View style={{ flexDirection: row, alignItems: 'center', gap: 10, flex: 1 }}>
                <View
                  style={[styles.habitBadge, { backgroundColor: `${p.accent}1F`, borderColor: `${p.accent}44` }]}
                >
                  <Ionicons name="sparkles" size={17} color={p.accent} />
                </View>
                <View style={{ flex: 1, gap: 1 }}>
                  <Eyebrow>{t('habitsToday')}</Eyebrow>
                  {habits.length > 0 && habitsDue.length > 0 ? (
                    <T variant="caption" secondary style={{ textAlign: align, fontSize: 12 }}>
                      {fill(t('habitsDueProgress'), { done: fmt(habitsDone.done), due: fmt(habitsDone.due) })}
                    </T>
                  ) : null}
                </View>
              </View>
              <Pressable
                onPress={() => router.push('/habits')}
                accessibilityRole="button"
                accessibilityLabel={t('habitsManage')}
                hitSlop={8}
                style={({ pressed }) => [
                  { flexDirection: row, alignItems: 'center', gap: 3 },
                  pressed && { opacity: 0.7 },
                ]}
              >
                <T variant="caption" color={p.accent} style={{ fontFamily: fonts.bold }}>
                  {t('habitsManage')}
                </T>
                <Ionicons
                  name={language === 'ar' ? 'chevron-back' : 'chevron-forward'}
                  size={14}
                  color={p.accent}
                />
              </Pressable>
            </View>
            {habitsDue.length === 0 ? (
              <T secondary style={{ textAlign: align }}>
                {t('habitsNoneDue')}
              </T>
            ) : (
              <>
                {habitsDone.done === habitsDone.due ? (
                  <View
                    style={[
                      styles.allDone,
                      { flexDirection: row, backgroundColor: `${p.accent}1A`, borderColor: `${p.accent}44` },
                    ]}
                  >
                    <Ionicons name="checkmark-circle" size={16} color={p.accent} />
                    <T variant="caption" color={p.accent} style={{ fontFamily: fonts.bold }}>
                      {t('habitsAllDone')}
                    </T>
                  </View>
                ) : (
                  <ProgressBar value={habitsDone.due ? habitsDone.done / habitsDone.due : 0} height={8} />
                )}
                <View style={{ gap: 8 }}>
                  {habitsDue.slice(0, 5).map((h) => (
                    <HabitCheckRow key={h.id} habit={h} day={today} flat showChevron={false} />
                  ))}
                </View>
                {habitsDue.length > 5 ? (
                  <Pressable onPress={() => router.push('/habits')} accessibilityRole="button" hitSlop={6}>
                    <T variant="caption" color={p.accent} style={{ textAlign: align, fontFamily: fonts.bold }}>
                      +{habitsDue.length - 5} · {t('habitsManage')}
                    </T>
                  </Pressable>
                ) : null}
              </>
            )}
          </Card>
        )}

        {/* Khatam */}
        {active && status ? (
          <JourneyCard
            title={active.kind === 'ramadan' ? t('ramadanYourPlan') : t('khatam')}
            action={t('journeyMore')}
            onAction={() => router.push('/journey/khatam')}
          >
            <View
              style={{
                flexDirection: row,
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: spacing.sm,
              }}
            >
              <T variant="title" style={{ flex: 1, textAlign: align }}>
                {stateText}
              </T>
              {status.dayNumber >= 1 && status.dayNumber <= status.totalDays ? (
                <Pill
                  label={fill(t('khatamDayOf'), {
                    n: fmt(status.dayNumber),
                    total: fmt(status.totalDays),
                  })}
                />
              ) : null}
            </View>
            <ProgressBar value={status.percent / 100} height={8} />
            <T variant="caption" secondary style={{ textAlign: align }}>
              {fill(t('khatamReadOf'), {
                read: fmt(status.read),
                total: fmt(6236),
              })}
            </T>
            {status.today ? (
              <View style={[styles.portion, { backgroundColor: p.surfaceMuted }]}>
                <T variant="caption" secondary style={{ textAlign: align, fontFamily: fonts.bold }}>
                  {t('khatamTodayPortion')}
                  {status.today.pages
                    ? ` · ${fill(t('khatamPages'), { from: status.today.pages[0], to: status.today.pages[1] })}`
                    : ''}
                </T>
                <T variant="label" style={{ textAlign: align }}>
                  {rangeLabel(status.today.fromIndex, status.today.toIndex, surahs)}
                </T>
                <ProgressBar value={status.today.read / status.today.ayahs} />
              </View>
            ) : null}
            {status.state !== 'complete' ? (
              <Button
                tone="gold"
                icon="arrow-forward"
                label={status.today && !status.today.done ? t('khatamReadToday') : t('khatamContinue')}
                onPress={() =>
                  open(
                    status.today && !status.today.done
                      ? portionStart(active.marks, status.today.fromIndex, status.today.toIndex)
                      : portionStart(active.marks, 0, 6236),
                  )
                }
              />
            ) : null}
          </JourneyCard>
        ) : (
          <JourneyCard title={t('khatam')}>
            <T secondary style={{ textAlign: align }}>
              {t('khatamNone')}
            </T>
            <Button
              tone="gold"
              icon="calendar"
              label={t('khatamCreate')}
              onPress={() => router.push('/journey/khatam')}
            />
          </JourneyCard>
        )}

        {/* Ramadan */}
        {phase.phase === 'during' || (phase.phase === 'before' && phase.inDays <= 60) ? (
          <LinkRow
            icon="moon"
            title={t('ramadanProgramme')}
            detail={
              phase.phase === 'during'
                ? fill(t('ramadanDay'), { n: fmt(phase.dayNumber) })
                : phase.inDays === 1
                  ? t('ramadanBeginsTomorrow')
                  : fill(t('ramadanBeginsIn'), {
                      year: ramadan.year,
                      n: fmt(phase.inDays),
                    })
            }
            onPress={() => router.push('/journey/ramadan')}
          />
        ) : null}

        {/* Mid page, between the goals and the weekly stats. */}
        <AdSlot />

        {/* Milestones */}
        <JourneyCard
          title={t('milestones')}
          action={fill(t('milestonesCount'), {
            n: achieved,
            total: milestones.length,
          })}
          onAction={() => router.push('/journey/milestones')}
        >
          {next.map((m) => (
            <View key={m.id} style={{ gap: 6 }}>
              <View
                style={{
                  flexDirection: row,
                  justifyContent: 'space-between',
                  gap: spacing.sm,
                }}
              >
                <T variant="label" style={{ flex: 1, textAlign: align }}>
                  {MILESTONE_TEXT[m.id]?.[language][0] ?? m.id}
                </T>
                <T variant="caption" secondary style={numeric.base}>
                  {fmt(m.current)} / {fmt(m.target)}
                </T>
              </View>
              <ProgressBar value={m.current / m.target} />
            </View>
          ))}
        </JourneyCard>

        {/* Reflections */}
        <JourneyCard
          title={t('reflections')}
          action={reflections.length ? t('seeAll') : undefined}
          onAction={() => router.push('/journey/reflections')}
        >
          {reflections.length === 0 ? (
            <T secondary style={{ textAlign: align }}>
              {t('reflectionsEmpty')}
            </T>
          ) : (
            reflections.slice(0, 2).map((r) => (
              <Card
                key={r.id}
                onPress={() =>
                  router.push({
                    pathname: '/journey/reflection',
                    params: { id: r.id },
                  })
                }
                style={{
                  backgroundColor: p.surfaceMuted,
                  borderColor: 'transparent',
                  boxShadow: 'none',
                }}
              >
                <T variant="caption" color={p.accent} style={{ fontFamily: fonts.bold, textAlign: align }}>
                  {surahs?.[r.surah - 1]?.nameSimple ?? r.surah} {r.surah}:{r.ayah}
                </T>
                <T numberOfLines={3} style={{ textAlign: align }}>
                  {r.text}
                </T>
              </Card>
            ))
          )}
          <Button
            label={t('reflectionWrite')}
            icon="create-outline"
            onPress={() =>
              router.push({
                pathname: '/journey/reflection',
                params: { surah: continueAt.surah, ayah: continueAt.ayah },
              })
            }
          />
        </JourneyCard>

        {/* Settings */}
        <LinkRow
          icon="notifications-outline"
          title={t('reminders')}
          detail={reminderDetail}
          onPress={() => router.push('/journey/reminders')}
        />
        <Card>
          <Toggle
            icon="flame-outline"
            label={t('streaksShow')}
            body={t('streaksBody')}
            value={streaksEnabled}
            onChange={(v) => update({ streaksEnabled: v })}
          />
        </Card>
        <Note icon="phone-portrait-outline">{t('hifzLocal')}</Note>
      </ScrollView>
      <JourneyStatusFade />
    </View>
  );
}

function Goal({
  action,
  value,
  target,
  fmt,
  onPress,
}: {
  action: 'read' | 'listen';
  value: number;
  target: number;
  fmt: (n: number) => string;
  onPress: () => void;
}) {
  const t = useT();
  const { row } = useDirection();
  const p = usePalette();
  const read = action === 'read';
  const label = t(read ? 'journeyRead' : 'journeyListen');
  const unit = t(read ? 'ayahs' : 'minutesUnit');
  const done = target > 0 && value >= target;
  const remaining = !target
    ? t('off')
    : done
      ? t('journeyGoalMet')
      : fill(t('journeyGoalLeft'), { n: fmt(target - value) });
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityValue={{ text: `${fmt(value)} ${unit}, ${remaining}` }}
      style={({ pressed }) => [styles.goal, pressed && styles.pressed]}
    >
      <ProgressRing
        progress={target ? value / target : 0}
        size={68}
        stroke={4}
        trackColor={p.surfaceMuted}
        fillColor={read ? p.primary : p.accent}
      >
        <Image source={art[action]} style={styles.icon} accessible={false} />
      </ProgressRing>
      <T variant="caption" secondary numberOfLines={1} adjustsFontSizeToFit style={{ lineHeight: 30 }}>
        <T color={p.primary} style={[numeric.base, { fontSize: 25, lineHeight: 30 }]}>
          {fmt(value)}
        </T>
        {target ? ` / ${fmt(target)}` : ''} {unit}
      </T>
      <T variant="caption" color={done ? p.primary : p.textSecondary}>
        {remaining}
      </T>
      <View style={[styles.heroButton, { flexDirection: row, backgroundColor: read ? p.primary : '#F1DCB1' }]}>
        <Ionicons
          name={read ? 'book-outline' : 'headset-outline'}
          size={17}
          color={read ? p.onPrimary : '#143D33'}
        />
        <T variant="label" color={read ? p.onPrimary : '#143D33'}>
          {label}
        </T>
      </View>
    </Pressable>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <T style={[numeric.base, { fontSize: 20, lineHeight: 26 }]}>{value}</T>
      <T
        variant="caption"
        secondary
        numberOfLines={2}
        style={{ textAlign: 'center', fontSize: 11.5, lineHeight: 15 }}
      >
        {label}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    width: '100%',
    maxWidth: 670,
    alignSelf: 'center',
    paddingHorizontal: spacing.md,

    paddingBottom: TAB_BAR_SPACE,
    gap: 16,
  },
  header: { alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontFamily: 'CormorantGaramond_700Bold', fontSize: 44, lineHeight: 49, letterSpacing: -1 },
  streak: {
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#062C30EE',
    borderWidth: 1,
    borderColor: '#E7CD923D',
    borderRadius: 22,
    paddingHorizontal: 14,
    minHeight: 33,
  },
  line: { height: 1, width: 26, backgroundColor: '#DEC28B99' },
  hero: {
    marginTop: -72,
    borderRadius: 24,
    padding: 16,
    paddingTop: 10,
    gap: 6,
    boxShadow: '0px 6px 18px rgba(60,42,18,0.10)',
  },
  edit: { alignItems: 'center', gap: 6, minHeight: 26 },
  goal: { flex: 1, alignItems: 'center', gap: 2 },
  heroButton: {
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 8,
    minHeight: 44,
    borderRadius: 24,
  },
  grid: { flexWrap: 'wrap', rowGap: 13, paddingVertical: 4 },
  tile: { width: '25%', alignItems: 'center', paddingHorizontal: 2, gap: 4 },
  icon: { width: 45, height: 45 },
  count: {
    position: 'absolute',
    right: -8,
    top: -4,
    fontFamily: fonts.extrabold,
    minWidth: 19,
    paddingHorizontal: 4,
    textAlign: 'center',
    backgroundColor: readingPalette.accent,
    borderRadius: 12,
    overflow: 'hidden',
  },
  pressed: { transform: [{ scale: 0.97 }], opacity: 0.8 },
  portion: { borderRadius: radius.md, padding: 12, gap: 6 },
  habitBadge: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  allDone: {
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  stats: {
    paddingVertical: 14,
    borderTopWidth: 1,
    borderBottomWidth: 1,
  },
});
