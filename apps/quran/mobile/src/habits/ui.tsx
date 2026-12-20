/** Shared, premium-styled habit tiles and rows. */
import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { Icon3D } from '../icon-3d';
import { useDirection } from '../kit';
import { ProgressRing } from '../progress-ui';
import { useStore, useT } from '../store';
import { ProgressBar, T, usePalette, type IconName } from '../ui';
import { countOn, habitStreak, isDone, type Habit } from './engine';
import { CATEGORIES, habitLabel, type HabitCategory } from './library';

export const CATEGORY_ICONS: Record<HabitCategory, IconName> = {
  salah: 'moon',
  quran: 'book',
  dhikr: 'ellipse',
  duas: 'hand-left',
  sunnah: 'star',
  fasting: 'restaurant',
  charity: 'gift',
  kindness: 'heart',
  family: 'people',
  hygiene: 'water',
  gratitude: 'sunny',
  learning: 'school',
  morning: 'partly-sunny',
  evening: 'cloudy-night',
  sleep: 'bed',
  community: 'business',
};

export function CategoryIcon({ category, size = 46, hero = false }: { category: HabitCategory; size?: number; hero?: boolean }) {
  const p = usePalette();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: Math.min(radius.md, size * 0.34),
        alignItems: 'center',
        justifyContent: 'center',
        backgroundColor: hero ? 'rgba(249, 244, 236, 0.10)' : p.surfaceMuted,
        borderWidth: StyleSheet.hairlineWidth,
        borderColor: hero ? 'rgba(229, 208, 172, 0.28)' : p.border,
      }}
    >
      <Icon3D icon={CATEGORY_ICONS[category]} size={size * 0.64} color={hero ? p.accentSoft : p.accent} />
    </View>
  );
}

export function categoryName(category: HabitCategory, language: 'en' | 'ar'): string {
  return CATEGORIES.find((c) => c.id === category)?.[language] ?? category;
}

export function streakPill(p: ReturnType<typeof usePalette>, streak: number) {
  return (
    <View style={[styles.streakPill, { backgroundColor: `${p.accent}20`, borderColor: `${p.accent}44` }]}>
      <Ionicons name="flame" size={12} color={p.accent} />
      <T variant="caption" color={p.accent} style={{ fontFamily: fonts.extrabold, fontSize: 12 }}>
        {streak}
      </T>
    </View>
  );
}

/** The tactile checkbox row used on the Habits hub and Journeys. */
export function HabitCheckRow({
  habit,
  day,
  flat = false,
  showChevron = true,
}: {
  habit: Habit;
  day: string;
  flat?: boolean;
  showChevron?: boolean;
}) {
  const t = useT();
  const p = usePalette();
  const { row, align, rtl } = useDirection();
  const language = useStore((s) => s.language);
  const log = useStore((s) => s.habitLog);
  const logHabit = useStore((s) => s.logHabit);
  const count = countOn(log, habit.id, day);
  const done = isDone(habit, log, day);
  const title = habitLabel(habit, language);
  const tint = `${p.primary}2E`;

  return (
    <View
      style={[
        styles.checkRow,
        {
          flexDirection: row,
          backgroundColor: done && !flat ? p.surfaceElevated : flat ? p.surfaceMuted : p.surface,
          borderColor: done ? tint : p.border,
        },
        !flat && { boxShadow: `0px 8px 22px ${p.shadow}` },
      ]}
    >
      <Pressable
        onPress={() => logHabit(habit.id, day, done ? 0 : count + 1)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: done }}
        accessibilityLabel={`${title}, ${done ? t('done') : t('habitsAdd')}`}
        hitSlop={8}
        style={({ pressed }) => [
          styles.check,
          {
            backgroundColor: done ? p.primary : p.surfaceMuted,
            borderColor: done ? p.primary : p.border,
          },
          pressed && { transform: [{ scale: 0.9 }], opacity: 0.86 },
        ]}
      >
        {done ? (
          <Ionicons name="checkmark" size={22} color={p.onPrimary} />
        ) : (
          <View style={[styles.emptyDot, { borderColor: p.textSecondary }]} />
        )}
      </Pressable>
      <Pressable
        onPress={() => router.push({ pathname: '/habits/[id]', params: { id: habit.id } })}
        accessibilityRole="button"
        accessibilityLabel={title}
        style={{ flex: 1, gap: 4 }}
      >
        <T variant="label" style={{ textAlign: align, fontFamily: fonts.bold, fontSize: 15.5 }}>
          {title}
        </T>
        {habit.target > 1 ? (
          <View style={{ gap: 5 }}>
            <ProgressBar value={Math.min(1, count / habit.target)} height={5} />
            <View style={{ flexDirection: row, alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm }}>
              <T variant="caption" secondary style={{ fontSize: 12 }}>
                {categoryName(habit.category, language)}
              </T>
              <T variant="caption" secondary style={{ fontSize: 12, fontFamily: fonts.bold }}>
                {count} / {habit.target}
              </T>
            </View>
          </View>
        ) : (
          <T variant="caption" secondary style={{ textAlign: align, fontSize: 12 }}>
            {categoryName(habit.category, language)}
          </T>
        )}
      </Pressable>
      {showChevron ? (
        <Ionicons name={rtl ? 'chevron-back' : 'chevron-forward'} size={16} color={p.textSecondary} style={{ opacity: 0.65 }} />
      ) : null}
    </View>
  );
}

/** A manage row for the reader's own habits: category art, schedule line, streak and chevron. */
export function HabitManageRow({ habit, day }: { habit: Habit; day: string }) {
  const t = useT();
  const p = usePalette();
  const { row, align, rtl } = useDirection();
  const language = useStore((s) => s.language);
  const log = useStore((s) => s.habitLog);
  const paused = habit.pauses.some((item) => !item.to);
  const streak = habitStreak(habit, log, day).current;
  const schedule = habit.archived
    ? t('habitsArchived')
    : paused
      ? t('habitsPaused')
      : habit.schedule.kind === 'daily'
        ? t('habitsEveryDay')
        : habit.schedule.kind === 'monthly'
          ? t('habitsMonthly')
          : t('habitsChosenDays');
  const detail = `${categoryName(habit.category, language)} · ${schedule}`;

  return (
    <Pressable
      onPress={() => router.push({ pathname: '/habits/[id]', params: { id: habit.id } })}
      accessibilityRole="button"
      accessibilityLabel={`${habitLabel(habit, language)}, ${detail}`}
      style={({ pressed }) => [
        styles.manageRow,
        {
          flexDirection: row,
          backgroundColor: p.surface,
          borderColor: p.border,
          boxShadow: `0px 8px 22px ${p.shadow}`,
          opacity: habit.archived ? 0.62 : 1,
        },
        pressed && { opacity: 0.85, transform: [{ scale: 0.99 }] },
      ]}
    >
      <CategoryIcon category={habit.category} size={44} />
      <View style={{ flex: 1, gap: 2 }}>
        <T variant="label" style={{ textAlign: align, fontSize: 15 }}>
          {habitLabel(habit, language)}
        </T>
        <T variant="caption" secondary numberOfLines={1} style={{ textAlign: align, fontSize: 12 }}>
          {detail}
        </T>
      </View>
      {!habit.archived && !paused && streak > 0 ? streakPill(p, streak) : null}
      <Ionicons name={rtl ? 'chevron-back' : 'chevron-forward'} size={18} color={p.textSecondary} />
    </Pressable>
  );
}

/** A compact today's-habits summary card for the Journey tab. */
export function HabitsHeroRing({ progress, label, size = 108 }: { progress: number; label: string; size?: number }) {
  const p = usePalette();
  const pct = Math.round(Math.max(0, Math.min(1, progress)) * 100);
  return (
    <ProgressRing progress={progress} size={size} stroke={9} trackColor="rgba(249, 244, 236, 0.14)" fillColor={p.accentSoft}>
      <T color={p.onHero} style={{ fontFamily: fonts.extrabold, fontSize: size * 0.23, fontVariant: ['tabular-nums'], letterSpacing: -0.5 }}>
        {pct}%
      </T>
      <T variant="caption" color={p.onHeroSecondary} style={{ fontSize: 10.5 }}>
        {label}
      </T>
    </ProgressRing>
  );
}

const styles = StyleSheet.create({
  checkRow: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.lg,
  },
  check: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 1.5,
  },
  manageRow: {
    alignItems: 'center',
    gap: spacing.sm,
    padding: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.lg,
  },
  streakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
