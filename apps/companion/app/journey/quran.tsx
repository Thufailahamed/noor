import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '../../src/design';
import { anyPrayerAlert, ramadanPhase } from '@noor/lifestyle';
import { computeStreakAndGoal } from '@noor/quran-content';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { fill } from '../../src/i18n-life';
import { formatDay, portionStart, rangeLabel, useActivePlan, useMilestones, useWeek } from '../../src/journey';
import { Chips, FeatureGrid, LinkRow, Note, Pill, SectionCard, Stepper, SubScreen, Toggle, WeekBars, useDirection } from '../../src/kit';
import { useRamadan, useToday } from '../../src/life';
import { MILESTONE_TEXT } from '../../src/i18n-life';
import { ProgressRing, numeric } from '../../src/progress-ui';
import { useQuran } from '../../src/quran';
import { useStore, useT } from '../../src/store';
import { AdSlot } from '../../src/ads/components';
import { Button, Card, Eyebrow, Mosque, Pattern, ProgressBar, T, heroBackground, usePalette } from '../../src/ui';

export default function Journey() {
  const t = useT();
  const p = usePalette();
  const { row, align } = useDirection();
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
  const update = useStore((s) => s.update);
  const [editGoals, setEditGoals] = useState(false);

  const todayActivity = activity[today];
  const ayahs = todayActivity?.ayahsRead ?? 0;
  const minutes = Math.floor((todayActivity?.audioSeconds ?? 0) / 60);
  const streak = useMemo(() => computeStreakAndGoal(activity, dailyTarget, today).currentStreak, [activity, dailyTarget, today]);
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

  return (
    <SubScreen eyebrow={t('journeySubtitle')} title={t('cQuranJourney')} fallback="/journey">
      {/* Today */}
      <View style={[styles.hero, { backgroundImage: heroBackground(p) }]}>
        <Pattern />
        <Mosque color="rgba(229, 208, 172, 0.08)" scale={0.8} style={{ position: 'absolute', bottom: 0, right: -20 }} />
        <View
          style={{
            flexDirection: row,
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Eyebrow color={p.accentSoft}>{t('journeyToday')}</Eyebrow>
          {streaksEnabled && streak > 0 ? <Pill tone="hero" icon="flame" label={fill(t('journeyStreak'), { n: fmt(streak) })} /> : null}
        </View>
        <View
          style={{
            flexDirection: row,
            justifyContent: 'space-around',
            marginTop: spacing.md,
          }}
        >
          <GoalRing
            label={t('journeyReading')}
            value={ayahs}
            target={dailyTarget}
            unit={t('ayahs')}
            off={t('off')}
            met={t('journeyGoalMet')}
            left={(n) => fill(t('journeyGoalLeft'), { n: fmt(n) })}
            fmt={fmt}
          />
          <GoalRing
            label={t('journeyListening')}
            value={minutes}
            target={listeningTarget}
            unit={t('minutesUnit')}
            off={t('off')}
            met={t('journeyGoalMet')}
            left={(n) => fill(t('journeyGoalLeft'), { n: fmt(n) })}
            fmt={fmt}
          />
        </View>
        <View
          style={{
            flexDirection: row,
            gap: spacing.sm,
            marginTop: spacing.md,
            flexWrap: 'wrap',
          }}
        >
          <View style={{ flex: 1, minWidth: 140 }}>
            <Button tone="gold" icon="book" label={t('journeyRead')} onPress={() => open(continueAt)} />
          </View>
          <View style={{ flex: 1, minWidth: 140 }}>
            <Pressable
              onPress={() => open(continueAt)}
              accessibilityRole="button"
              style={({ pressed }) => [styles.heroButton, { flexDirection: row }, pressed && { opacity: 0.8 }]}
            >
              <Ionicons name="headset" size={17} color={p.onHero} />
              <T variant="label" color={p.onHero}>
                {t('journeyListen')}
              </T>
            </Pressable>
          </View>
        </View>
        <Pressable
          onPress={() => setEditGoals((v) => !v)}
          accessibilityRole="button"
          accessibilityState={{ expanded: editGoals }}
          style={{ alignSelf: 'center', marginTop: spacing.md }}
          hitSlop={8}
        >
          <T variant="caption" color={p.accentSoft} style={{ fontFamily: fonts.bold }}>
            {editGoals ? t('done') : t('journeyGoals')}
          </T>
        </Pressable>
      </View>

      <FeatureGrid
        items={[
          { key: 'khatam', icon: 'book-outline', label: t('khatam'), onPress: () => router.push('/journey/khatam') },
          { key: 'ramadan', icon: 'moon-outline', label: t('ramadanProgramme'), onPress: () => router.push('/journey/ramadan') },
          { key: 'circles', icon: 'people-outline', label: t('circles'), onPress: () => router.push('/circles') },
          { key: 'progress', icon: 'stats-chart-outline', label: t('progressStats'), onPress: () => router.push('/progress') },
          {
            key: 'milestones',
            icon: 'ribbon-outline',
            label: t('milestones'),
            badge: achieved ? String(achieved) : undefined,
            onPress: () => router.push('/journey/milestones'),
          },
          {
            key: 'reflections',
            icon: 'create-outline',
            label: t('reflections'),
            badge: reflections.length ? String(reflections.length) : undefined,
            onPress: () => router.push('/journey/reflections'),
          },
          { key: 'reminders', icon: 'notifications-outline', label: t('reminders'), onPress: () => router.push('/journey/reminders') },
        ]}
      />

      {editGoals ? (
        <SectionCard title={t('journeyGoals')}>
          <View style={{ gap: spacing.sm }}>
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
                label: String(n),
              }))}
              value={dailyTarget}
              onChange={(n) => update({ dailyTarget: n })}
            />
          </View>
          <View style={{ gap: spacing.sm }}>
            <T variant="label" style={{ textAlign: align }}>
              {t('journeyListeningTarget')}
            </T>
            <Stepper
              label={t('journeyListeningTarget')}
              value={listeningTarget}
              min={0}
              max={180}
              step={5}
              format={(n) => (n === 0 ? t('off') : `${n} ${t('minutesUnit')}`)}
              onChange={(n) => update({ listeningTarget: n })}
            />
          </View>
        </SectionCard>
      ) : null}

      {/* Khatam */}
      {active && status ? (
        <SectionCard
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
                {status.today.pages ? ` · ${fill(t('khatamPages'), { from: status.today.pages[0], to: status.today.pages[1] })}` : ''}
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
        </SectionCard>
      ) : (
        <SectionCard title={t('khatam')}>
          <T secondary style={{ textAlign: align }}>
            {t('khatamNone')}
          </T>
          <Button tone="gold" icon="calendar" label={t('khatamCreate')} onPress={() => router.push('/journey/khatam')} />
        </SectionCard>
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

      {/* This week */}
      <SectionCard title={t('weekly')}>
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
      </SectionCard>

      {/* Milestones */}
      <SectionCard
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
      </SectionCard>

      {/* Reflections */}
      <SectionCard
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
      </SectionCard>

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
    </SubScreen>
  );
}

function GoalRing({
  label,
  value,
  target,
  unit,
  off,
  met,
  left,
  fmt,
}: {
  label: string;
  value: number;
  target: number;
  unit: string;
  off: string;
  met: string;
  left: (n: number) => string;
  fmt: (n: number) => string;
}) {
  const p = usePalette();
  const done = target > 0 && value >= target;
  return (
    <View style={{ alignItems: 'center', gap: 8 }} accessible accessibilityLabel={`${label}: ${value} / ${target} ${unit}`}>
      <ProgressRing
        progress={target > 0 ? value / target : 0}
        size={112}
        stroke={9}
        trackColor="rgba(249, 244, 236, 0.12)"
        fillColor={p.accentSoft}
      >
        <T color={p.onHero} style={[numeric.base, { fontSize: 24, lineHeight: 28 }]}>
          {fmt(value)}
        </T>
        <T variant="caption" color={p.onHeroSecondary} style={{ fontSize: 11, lineHeight: 14 }}>
          {target > 0 ? `/ ${fmt(target)} ${unit}` : off}
        </T>
      </ProgressRing>
      <T variant="label" color={p.onHero}>
        {label}
      </T>
      {target > 0 ? (
        <T variant="caption" color={done ? p.accentSoft : p.onHeroSecondary} style={{ fontSize: 12 }}>
          {done ? met : left(target - value)}
        </T>
      ) : null}
    </View>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return (
    <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <T style={[numeric.base, { fontSize: 20, lineHeight: 26 }]}>{value}</T>
      <T variant="caption" secondary numberOfLines={2} style={{ textAlign: 'center', fontSize: 11.5, lineHeight: 15 }}>
        {label}
      </T>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: {
    borderRadius: radius.xl,
    padding: spacing.lg,
    overflow: 'hidden',
    boxShadow: '0px 18px 40px rgba(10, 49, 39, 0.32)',
  },
  heroButton: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderRadius: radius.pill,
    paddingVertical: 16,
    borderWidth: 1,
    borderColor: 'rgba(229, 208, 172, 0.3)',
    backgroundColor: 'rgba(249, 244, 236, 0.08)',
  },
  portion: { borderRadius: radius.md, padding: 12, gap: 6 },
  stats: {
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
