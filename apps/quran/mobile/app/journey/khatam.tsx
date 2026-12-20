import { withJourneyTheme, JourneyPage, JourneyCard } from '../../src/journey-ui';
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import { addDays } from '@noor/lifestyle';
import { EMPTY_MARKS, TOTAL_AYAHS, dayDiff, planSchedule, type KhatamPlan } from '@noor/quran-content';
import { randomUUID } from 'expo-crypto';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { fill } from '../../src/i18n-life';
import { formatDay, portionStart, rangeLabel, useActivePlan } from '../../src/journey';
import { Chips, Note, Pill, Stepper, useDirection } from '../../src/kit';
import { useToday } from '../../src/life';
import { ProgressRing, numeric } from '../../src/progress-ui';
import { useQuran } from '../../src/quran';
import { useStore, useT } from '../../src/store';
import {
  Button,
  Card,
  Eyebrow,
  Loading,
  Pattern,
  ProgressBar,
  T,
  TextError,
  heroBackground,
  usePalette,
} from '../../src/ui';

const PRESETS = [7, 10, 15, 20, 30, 40, 60, 90, 180, 365];

export default withJourneyTheme(Khatam);

function Khatam() {
  const t = useT();
  const quran = useQuran();
  const today = useToday();
  const { active, status, completed } = useActivePlan(today, quran.data?.pages);

  if (quran.isPending) return <Loading />;
  if (quran.isError) return <TextError onRetry={() => quran.refetch()} />;

  return (
    <JourneyPage illustration="journal" eyebrow={t('khatamSubtitle')} title={t('khatam')} fallback="/journey">
      {active && status ? (
        <PlanView plan={active} today={today} />
      ) : (
        <CreatePlan today={today} completed={completed} />
      )}
      {completed.length ? <History plans={completed} /> : null}
    </JourneyPage>
  );
}

function CreatePlan({ today, completed }: { today: string; completed: KhatamPlan[] }) {
  const t = useT();
  const p = usePalette();
  const { row, align } = useDirection();
  const language = useStore((s) => s.language);
  const startPlan = useStore((s) => s.startPlan);
  const [days, setDays] = useState(30);
  const [custom, setCustom] = useState(false);
  const [startOffset, setStartOffset] = useState(0);
  const startDay = addDays(today, startOffset);
  const endDay = addDays(startDay, days - 1);
  const latest = [...completed].sort((a, b) => (b.completedDay ?? '').localeCompare(a.completedDay ?? ''))[0];
  const justFinished = latest?.completedDay && dayDiff(latest.completedDay, today) <= 7;

  const start = () => {
    startPlan({
      id: randomUUID(),
      kind: 'khatam',
      startDay,
      endDay,
      marks: EMPTY_MARKS,
      createdAt: Date.now(),
    });
  };

  return (
    <>
      {justFinished ? (
        <View style={[styles.hero, { backgroundImage: heroBackground(p), alignItems: 'center' }]}>
          <Pattern />
          <Ionicons name="sparkles" size={30} color={p.accentSoft} />
          <T variant="headline" color={p.onHero} style={{ textAlign: 'center' }}>
            {t('khatamCongrats')}
          </T>
          <T color={p.onHeroSecondary} style={{ textAlign: 'center' }}>
            {t('khatamCongratsBody')}
          </T>
        </View>
      ) : (
        <Card style={{ flexDirection: row, alignItems: 'center', gap: 14 }}>
          <Ionicons name="book-outline" color={p.primary} size={30} />
          <T style={{ flex: 1, textAlign: align }}>{t('khatamNone')}</T>
        </Card>
      )}
      <JourneyCard title={t('khatamFinishIn')}>
        <Chips
          options={[
            ...PRESETS.map((n) => ({
              key: String(n),
              label: `${n} ${t('daysUnit')}`,
            })),
            { key: 'custom', label: t('khatamCustom') },
          ]}
          value={custom ? 'custom' : String(days)}
          onChange={(key) => {
            if (key === 'custom') setCustom(true);
            else {
              setCustom(false);
              setDays(Number(key));
            }
          }}
        />
        {custom ? (
          <Stepper
            label={t('khatamFinishIn')}
            value={days}
            min={1}
            max={730}
            step={days < 30 ? 1 : 5}
            onChange={setDays}
            format={(n) => `${n} ${t('daysUnit')}`}
          />
        ) : null}
      </JourneyCard>
      <JourneyCard title={t('khatamStarts')}>
        <Chips
          options={[
            { key: 0, label: t('today') },
            { key: 1, label: t('tomorrow') },
          ]}
          value={startOffset}
          onChange={setStartOffset}
        />
        <View style={{ gap: 4 }}>
          <T variant="label" style={{ textAlign: align }}>
            {formatDay(startDay, language)} →{' '}
            {formatDay(endDay, language, {
              weekday: 'short',
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}
          </T>
          <T variant="caption" secondary style={{ textAlign: align }}>
            {fill(t('khatamPace'), {
              pages: Math.round((604 / days) * 10) / 10,
              ayahs: Math.ceil(TOTAL_AYAHS / days),
            })}
          </T>
        </View>
      </JourneyCard>
      <Button tone="gold" icon="checkmark" label={t('khatamStart')} onPress={start} />
      <Note>{t('khatamCountsNote')}</Note>
    </>
  );
}

function PlanView({ plan, today }: { plan: KhatamPlan; today: string }) {
  const t = useT();
  const p = usePalette();
  const { row, align } = useDirection();
  const quran = useQuran();
  const surahs = quran.data?.surahs;
  const language = useStore((s) => s.language);
  const removePlan = useStore((s) => s.removePlan);
  const extendPlan = useStore((s) => s.extendPlan);
  const { status } = useActivePlan(today, quran.data?.pages);
  const [showAll, setShowAll] = useState(false);
  const schedule = useMemo(() => planSchedule(plan, quran.data?.pages ?? []), [plan, quran.data?.pages]);
  const fmt = (n: number) => n.toLocaleString(language === 'ar' ? 'ar-EG' : 'en');
  if (!status) return null;

  const open = (ref: { surah: number; ayah: number }) => router.push(`/surah/${ref.surah}?ayah=${ref.ayah}`);
  const stateKey = {
    ahead: 'stateAhead',
    'on-track': 'stateOnTrack',
    behind: 'stateBehind',
    complete: 'stateComplete',
    overdue: 'stateOverdue',
  } as const;
  const stateText =
    status.state === 'upcoming'
      ? fill(t('stateUpcoming'), { date: formatDay(plan.startDay, language) })
      : t(stateKey[status.state]);
  const todayIndex = Math.max(0, Math.min(schedule.length - 1, status.dayNumber - 1));
  const visible = showAll ? schedule : schedule.slice(Math.max(0, todayIndex - 2), todayIndex + 8);

  const confirmDelete = () =>
    Alert.alert(t('khatamDelete'), t('khatamDeleteBody'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('remove'),
        style: 'destructive',
        onPress: () => removePlan(plan.id),
      },
    ]);

  return (
    <>
      <View style={[styles.hero, { backgroundImage: heroBackground(p) }]}>
        <Pattern />
        <View style={{ flexDirection: row, alignItems: 'center', gap: spacing.lg }}>
          <ProgressRing
            progress={status.percent / 100}
            size={112}
            stroke={9}
            trackColor="rgba(249, 244, 236, 0.12)"
            fillColor={p.accentSoft}
          >
            <T color={p.onHero} style={[numeric.base, { fontSize: 22, lineHeight: 26 }]}>
              {Math.floor(status.percent)}%
            </T>
          </ProgressRing>
          <View style={{ flex: 1, gap: 6 }}>
            <Eyebrow color={p.accentSoft}>{plan.kind === 'ramadan' ? t('ramadanYourPlan') : t('khatam')}</Eyebrow>
            <T variant="title" color={p.onHero} style={{ textAlign: align }}>
              {stateText}
            </T>
            {status.dayNumber >= 1 && status.dayNumber <= status.totalDays ? (
              <Pill
                tone="hero"
                icon="calendar-outline"
                label={fill(t('khatamDayOf'), {
                  n: fmt(status.dayNumber),
                  total: fmt(status.totalDays),
                })}
              />
            ) : null}
            <T variant="caption" color={p.onHeroSecondary} style={{ textAlign: align }}>
              {fill(t('khatamReadOf'), {
                read: fmt(status.read),
                total: fmt(TOTAL_AYAHS),
              })}
            </T>
          </View>
        </View>
      </View>

      {status.today ? (
        <JourneyCard title={t('khatamTodayPortion')}>
          <View style={{ gap: 4 }}>
            {status.today.pages ? (
              <T variant="caption" color={p.accent} style={{ fontFamily: fonts.bold, textAlign: align }}>
                {fill(t('khatamPages'), {
                  from: status.today.pages[0],
                  to: status.today.pages[1],
                })}
              </T>
            ) : null}
            <T variant="title" style={{ textAlign: align }}>
              {rangeLabel(status.today.fromIndex, status.today.toIndex, surahs)}
            </T>
            <T variant="caption" secondary style={{ textAlign: align }}>
              {fill(t('khatamReadOf'), {
                read: fmt(status.today.read),
                total: fmt(status.today.ayahs),
              })}
            </T>
          </View>
          <ProgressBar value={status.today.read / status.today.ayahs} height={8} />
          <Button
            tone="gold"
            icon="book"
            label={status.today.done ? t('khatamContinue') : t('khatamReadToday')}
            onPress={() =>
              open(
                status.today!.done
                  ? portionStart(plan.marks, 0, TOTAL_AYAHS)
                  : portionStart(plan.marks, status.today!.fromIndex, status.today!.toIndex),
              )
            }
          />
        </JourneyCard>
      ) : status.state !== 'complete' ? (
        <Button
          tone="gold"
          icon="book"
          label={t('khatamContinue')}
          onPress={() => open(portionStart(plan.marks, 0, TOTAL_AYAHS))}
        />
      ) : null}

      {status.state === 'behind' || status.state === 'overdue' ? (
        <Card style={{ gap: spacing.sm }}>
          {status.state === 'behind' ? (
            <T style={{ textAlign: align }}>{fill(t('khatamNeeded'), { n: fmt(status.neededPerDay) })}</T>
          ) : null}
          {status.projectedEnd ? (
            <T variant="caption" secondary style={{ textAlign: align }}>
              {fill(t('khatamProjected'), {
                date: formatDay(status.projectedEnd, language, {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                }),
              })}
            </T>
          ) : null}
          <Button label={t('khatamExtend')} icon="add" onPress={() => extendPlan(plan.id, 7)} />
        </Card>
      ) : null}

      <JourneyCard
        title={t('khatamSchedule')}
        action={showAll ? undefined : t('seeAll')}
        onAction={() => setShowAll(true)}
      >
        {visible.map((portion) => {
          const isToday = portion.date === today;
          const past = portion.date < today;
          return (
            <Pressable
              key={portion.dayNumber}
              onPress={() => open(portionStart(plan.marks, portion.fromIndex, portion.toIndex))}
              accessibilityRole="button"
              accessibilityLabel={`${fill(t('khatamDayOf'), { n: portion.dayNumber, total: schedule.length })}, ${rangeLabel(portion.fromIndex, portion.toIndex, surahs)}`}
              style={({ pressed }) => [
                styles.day,
                {
                  flexDirection: row,
                  borderColor: isToday ? p.accent : p.border,
                  backgroundColor: isToday ? p.surfaceMuted : 'transparent',
                },
                pressed && { opacity: 0.7 },
              ]}
            >
              <View style={[styles.dayBadge, { backgroundColor: portion.done ? p.accentSoft : p.surfaceMuted }]}>
                {portion.done ? (
                  <Ionicons name="checkmark" size={16} color="#1A1307" />
                ) : (
                  <T variant="caption" style={{ fontFamily: fonts.bold }}>
                    {portion.dayNumber}
                  </T>
                )}
              </View>
              <View style={{ flex: 1 }}>
                <T variant="label" numberOfLines={1} style={{ textAlign: align }}>
                  {rangeLabel(portion.fromIndex, portion.toIndex, surahs)}
                </T>
                <T variant="caption" secondary style={{ textAlign: align }}>
                  {formatDay(portion.date, language)}
                  {portion.pages
                    ? ` · ${fill(t('khatamPages'), { from: portion.pages[0], to: portion.pages[1] })}`
                    : ''}
                  {!portion.done && portion.read > 0
                    ? ` · ${Math.floor((portion.read / portion.ayahs) * 100)}%`
                    : ''}
                </T>
              </View>
              {past && !portion.done ? <Ionicons name="alert-circle-outline" size={18} color={p.accent} /> : null}
            </Pressable>
          );
        })}
      </JourneyCard>

      <Note>{t('khatamCountsNote')}</Note>
      <Button quiet label={t('khatamDelete')} onPress={confirmDelete} />
    </>
  );
}

function History({ plans }: { plans: KhatamPlan[] }) {
  const t = useT();
  const p = usePalette();
  const { row, align } = useDirection();
  const language = useStore((s) => s.language);
  const sorted = [...plans].sort((a, b) => (b.completedDay ?? '').localeCompare(a.completedDay ?? ''));
  return (
    <JourneyCard title={t('khatamHistory')}>
      {sorted.map((plan, i) => (
        <View key={plan.id} style={{ flexDirection: row, alignItems: 'center', gap: spacing.md }}>
          <View style={[styles.dayBadge, { backgroundColor: p.accentSoft }]}>
            <T variant="caption" color="#1A1307" style={{ fontFamily: fonts.bold }}>
              {sorted.length - i}
            </T>
          </View>
          <View style={{ flex: 1 }}>
            <T variant="label" style={{ textAlign: align }}>
              {plan.kind === 'ramadan' ? `${t('ramadanProgramme')} ${plan.hijriYear ?? ''}` : t('khatam')}
            </T>
            <T variant="caption" secondary style={{ textAlign: align }}>
              {fill(t('khatamCompletedOn'), {
                date: formatDay(plan.completedDay!, language, {
                  day: 'numeric',
                  month: 'long',
                  year: 'numeric',
                }),
              })}{' '}
              · {dayDiff(plan.startDay, plan.completedDay!) + 1} {t('daysUnit')}
            </T>
          </View>
        </View>
      ))}
    </JourneyCard>
  );
}

const styles = StyleSheet.create({
  hero: {
    borderRadius: radius.xl,
    padding: spacing.lg,
    overflow: 'hidden',
    gap: spacing.sm,
    boxShadow: '0px 18px 40px rgba(10, 49, 39, 0.32)',
  },
  day: {
    alignItems: 'center',
    gap: spacing.md,
    padding: 10,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  dayBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
