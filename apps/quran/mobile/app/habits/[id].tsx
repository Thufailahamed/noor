import { withJourneyTheme, JourneyPage, JourneyCard } from '../../src/journey-ui';
import Ionicons from '@expo/vector-icons/Ionicons';
import { addDays } from '@noor/lifestyle';
import { fonts, radius, spacing } from '@noor/design-system';
import { router, useLocalSearchParams } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import { consistency, habitStreak, isDone, isDue, type Schedule } from '../../src/habits/engine';
import { CATEGORIES, habitLabel } from '../../src/habits/library';
import { CategoryIcon, HabitsHeroRing } from '../../src/habits/ui';
import type { StringKey } from '../../src/i18n';
import { fill } from '../../src/i18n-life';
import { Chips, Note, Pill, Stepper, TimeStepper, Toggle, useDirection } from '../../src/kit';
import { useToday } from '../../src/life';
import { askPermission } from '../../src/reminders';
import { useStore, useT } from '../../src/store';
import { Button, Mosque, Pattern, T, goldBackground, heroBackground, usePalette } from '../../src/ui';

const DAY_NAMES = {
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  ar: ['أحد', 'إثن', 'ثلا', 'أرب', 'خمي', 'جمع', 'سبت'],
} as const;

const DARK_INK = '#1A1307';

export default withJourneyTheme(HabitScreen);

function HabitScreen() {
  const t = useT();
  const p = usePalette();
  const { row, align } = useDirection();
  const language = useStore((s) => s.language);
  const habits = useStore((s) => s.habits);
  const habitLog = useStore((s) => s.habitLog);
  const editHabit = useStore((s) => s.editHabit);
  const toggleHabitPause = useStore((s) => s.toggleHabitPause);
  const deleteHabit = useStore((s) => s.deleteHabit);
  const { id } = useLocalSearchParams<{ id: string }>();
  const today = useToday();
  const [range, setRange] = useState<7 | 30>(7);
  const habit = habits.find((h) => h.id === id);

  if (!habit)
    return (
      <JourneyPage illustration="calendar" title={t('habits')} fallback="/habits">
        {null}
      </JourneyPage>
    );

  const paused = habit.pauses.some((x) => !x.to);
  const kinds: [Schedule['kind'], StringKey][] = [
    ['daily', 'habitsEveryDay'],
    ['weekdays', 'habitsChosenDays'],
    ['monthly', 'habitsMonthly'],
  ];
  const setKind = (kind: Schedule['kind']) =>
    editHabit(habit.id, {
      schedule: kind === 'daily' ? { kind } : kind === 'weekdays' ? { kind, days: [5] } : { kind, date: 1 },
    });
  const toggleDay = (days: number[], d: number) => {
    const next = days.includes(d) ? days.filter((x) => x !== d) : [...days, d];
    if (next.length) editHabit(habit.id, { schedule: { kind: 'weekdays', days: next } });
  };
  const stats = consistency([habit], habitLog, today, range);
  const streak = habitStreak(habit, habitLog, today);
  const category = CATEGORIES.find((c) => c.id === habit.category);
  const daysLabel = (n: number) => `${n} ${n === 1 ? t('habitsDay') : t('habitsDays')}`;
  const scheduleText = habit.archived
    ? t('habitsArchived')
    : paused
      ? t('habitsPaused')
      : habit.schedule.kind === 'daily'
        ? t('habitsEveryDay')
        : habit.schedule.kind === 'monthly'
          ? t('habitsMonthly')
          : t('habitsChosenDays');

  return (
    <JourneyPage
      illustration="calendar"
      eyebrow={category?.[language]}
      title={habitLabel(habit, language)}
      fallback="/habits"
    >
      {/* Progress hero */}
      <View style={[styles.hero, { backgroundColor: p.heroFrom, backgroundImage: heroBackground(p) }]}>
        <Pattern color="rgba(229, 208, 172, 0.07)" rows={7} />
        <Mosque
          color="rgba(229, 208, 172, 0.07)"
          scale={0.75}
          style={{ position: 'absolute', bottom: -16, right: -28 }}
        />
        <View style={styles.heroTop}>
          <View style={{ flexDirection: row, alignItems: 'center', gap: 10, flex: 1 }}>
            <CategoryIcon category={habit.category} size={46} hero />
            <View style={{ flex: 1 }}>
              <T variant="eyebrow" color={p.accentSoft} style={{ textTransform: 'uppercase' }}>
                {category?.[language]}
              </T>
              <T variant="caption" color={p.onHeroSecondary} numberOfLines={1}>
                {scheduleText}
              </T>
            </View>
          </View>
          {habit.archived || paused ? (
            <Pill
              tone="hero"
              icon={habit.archived ? 'archive-outline' : 'pause-circle-outline'}
              label={habit.archived ? t('habitsArchived') : t('habitsPaused')}
            />
          ) : streak.current > 0 ? (
            <Pill tone="hero" icon="flame" label={daysLabel(streak.current)} />
          ) : null}
        </View>
        <View style={styles.heroMain}>
          <View style={{ flex: 1, gap: 3 }}>
            <T variant="eyebrow" color={p.onHeroSecondary}>
              {t('habitsStreak')}
            </T>
            <View style={styles.heroCountRow}>
              <T color={p.onHero} style={styles.heroCount}>
                {streak.current}
              </T>
              <T variant="label" color={p.accentSoft}>
                {streak.current === 1 ? t('habitsDay') : t('habitsDays')}
              </T>
            </View>
            <T variant="caption" color={p.onHeroSecondary}>
              {`${t('habitsBest')}: ${daysLabel(streak.best)}`}
            </T>
          </View>
          <HabitsHeroRing
            progress={stats.due ? stats.done / stats.due : 0}
            label={range === 7 ? t('habitsWeek') : t('habitsMonth')}
            size={108}
          />
        </View>
      </View>

      {/* Schedule */}
      <JourneyCard title={t('habitsRepeat')}>
        <Chips
          options={kinds.map(([key, label]) => ({ key, label: t(label) }))}
          value={habit.schedule.kind}
          onChange={setKind}
        />
        {habit.schedule.kind === 'weekdays' ? (
          <View style={{ flexDirection: row, justifyContent: 'space-between', gap: 4 }}>
            {DAY_NAMES[language].map((name, d) => {
              const days = habit.schedule.kind === 'weekdays' ? habit.schedule.days : [];
              const selected = days.includes(d);
              return (
                <Pressable
                  key={name}
                  onPress={() => toggleDay(days, d)}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={name}
                  style={({ pressed }) => [
                    styles.dayCell,
                    selected
                      ? { backgroundImage: goldBackground, backgroundColor: '#C69C58', borderColor: 'transparent' }
                      : { backgroundColor: p.surfaceMuted, borderColor: p.border },
                    pressed && { opacity: 0.85, transform: [{ scale: 0.94 }] },
                  ]}
                >
                  <T
                    variant="caption"
                    color={selected ? DARK_INK : p.textSecondary}
                    style={{ fontFamily: fonts.bold, fontSize: 11.5 }}
                  >
                    {name}
                  </T>
                </Pressable>
              );
            })}
          </View>
        ) : null}
        {habit.schedule.kind === 'monthly' ? (
          <NumberRow label={t('habitsDayOfMonth')}>
            <Stepper
              label={t('habitsDayOfMonth')}
              value={habit.schedule.kind === 'monthly' ? habit.schedule.date : 1}
              min={1}
              max={28}
              onChange={(date) => editHabit(habit.id, { schedule: { kind: 'monthly', date } })}
            />
          </NumberRow>
        ) : null}
        <NumberRow label={t('habitsTarget')}>
          <Stepper
            label={t('habitsTarget')}
            value={habit.target}
            min={1}
            max={100}
            onChange={(target) => editHabit(habit.id, { target })}
          />
        </NumberRow>
      </JourneyCard>

      {/* Reminder */}
      <JourneyCard title={t('habitsReminder')}>
        <Toggle
          label={t('habitsReminder')}
          body={t('habitNotifTitle')}
          value={habit.reminder !== null}
          onChange={(on) => {
            editHabit(habit.id, { reminder: on ? '09:00' : null });
            if (on) void askPermission();
          }}
        />
        {habit.reminder ? (
          <View style={[styles.timeWell, { backgroundColor: p.surfaceMuted, borderColor: p.border }]}>
            <Ionicons name="alarm-outline" size={20} color={p.accent} />
            <TimeStepper
              label={t('habitsReminder')}
              value={habit.reminder}
              onChange={(reminder) => editHabit(habit.id, { reminder })}
            />
          </View>
        ) : null}
      </JourneyCard>

      {/* Consistency */}
      <JourneyCard title={t('habitsConsistency')}>
        <Chips
          options={[
            { key: 7, label: t('habitsWeek') },
            { key: 30, label: t('habitsMonth') },
          ]}
          value={range}
          onChange={setRange}
        />
        <View style={[styles.consistencyRow, { flexDirection: row }]}>
          <View style={{ flex: 1, gap: 2 }}>
            <T variant="caption" secondary>
              {range === 7 ? t('habitsWeek') : t('habitsMonth')}
            </T>
            <T variant="title">{fill(t('habitsDueProgress'), { done: stats.done, due: stats.due })}</T>
          </View>
          <View style={{ flex: 1, gap: 2, alignItems: align === 'right' ? 'flex-end' : 'flex-start' }}>
            <T variant="caption" secondary>
              {t('habitsBest')}
            </T>
            <T variant="title">{daysLabel(streak.best)}</T>
          </View>
        </View>
      </JourneyCard>

      {/* History */}
      <JourneyCard title={t('habitsHistory')}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {Array.from({ length: 30 }, (_, i) => addDays(today, i - 29)).map((day) => {
            const done = isDone(habit, habitLog, day);
            const due = isDue(habit, day);
            const current = day === today;
            return (
              <View
                key={day}
                accessibilityLabel={`${day}${done ? ', ✓' : ''}`}
                style={[
                  styles.historyCell,
                  {
                    backgroundColor: done ? p.primary : due ? p.surfaceMuted : 'transparent',
                    borderColor: current ? p.accent : done ? p.primary : p.border,
                    borderWidth: current ? 1.5 : StyleSheet.hairlineWidth,
                  },
                ]}
              >
                <T
                  variant="caption"
                  color={done ? p.onPrimary : p.textSecondary}
                  style={{ fontFamily: fonts.bold, fontSize: 11 }}
                >
                  {Number(day.slice(8))}
                </T>
              </View>
            );
          })}
        </View>
        <View style={{ flexDirection: row, alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' }}>
          <LegendDot color={p.primary} label={t('done')} />
          <LegendDot color={p.surfaceMuted} border={p.border} label={t('habitsDueDay')} />
          <LegendDot color="transparent" border={p.accent} label={t('journeyToday')} />
        </View>
      </JourneyCard>

      <Note icon="lock-closed-outline">{t('habitsPrivateNote')}</Note>

      <View style={{ gap: spacing.xs }}>
        <Button
          tone={paused ? 'gold' : 'primary'}
          icon={paused ? 'play' : 'pause'}
          label={t(paused ? 'habitsResume' : 'habitsPause')}
          onPress={() => toggleHabitPause(habit.id)}
        />
        <Button
          quiet
          label={t(habit.archived ? 'habitsRestore' : 'habitsArchive')}
          onPress={() => editHabit(habit.id, { archived: !habit.archived })}
        />
        <Button
          quiet
          label={t('habitsDelete')}
          onPress={() =>
            Alert.alert(t('habitsDelete'), t('habitsDeleteBody'), [
              { text: t('habitsCancel'), style: 'cancel' },
              {
                text: t('habitsDelete'),
                style: 'destructive',
                onPress: () => {
                  deleteHabit(habit.id);
                  router.back();
                },
              },
            ])
          }
        />
      </View>
    </JourneyPage>
  );
}

function NumberRow({ label, children }: { label: string; children: ReactNode }) {
  const p = usePalette();
  const { row, align } = useDirection();
  return (
    <View
      style={[styles.numberRow, { flexDirection: row, backgroundColor: p.surfaceMuted, borderColor: p.border }]}
    >
      <T variant="label" style={{ flex: 1, textAlign: align }}>
        {label}
      </T>
      {children}
    </View>
  );
}

function LegendDot({ color, border, label }: { color: string; border?: string; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
      <View
        style={{
          width: 10,
          height: 10,
          borderRadius: 3,
          backgroundColor: color,
          borderWidth: border ? 1 : 0,
          borderColor: border,
        }}
      />
      <T variant="caption" secondary style={{ fontSize: 11 }}>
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
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  heroMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.md,
  },
  heroCountRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
  },
  heroCount: {
    fontFamily: fonts.displayBold,
    fontSize: 42,
    lineHeight: 46,
    letterSpacing: -1,
    fontVariant: ['tabular-nums'],
  },
  dayCell: {
    flex: 1,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  numberRow: {
    alignItems: 'center',
    gap: spacing.sm,
    padding: 12,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  timeWell: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: 12,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  consistencyRow: {
    gap: spacing.md,
    alignItems: 'center',
  },
  historyCell: {
    width: 30,
    height: 30,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
