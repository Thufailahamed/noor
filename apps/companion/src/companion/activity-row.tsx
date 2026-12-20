import Ionicons from '@expo/vector-icons/Ionicons';
import { router, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { radius, spacing } from '../design';
import type { Activity, LinkKey } from '../daily/journey';
import { HABIT_LIBRARY } from '../habits/library';
import type { Habit } from '../habits/engine';
import type { StringKey } from '../i18n';
import { useFormatTime, prayerLabel } from '../life';
import { openReader } from '../reader';
import { useQuran } from '../quran';
import { useDirection } from '../kit';
import { useStore, useT } from '../store';
import { T, usePalette } from '../ui';
import { useCompanion } from './store';

const LINKS: Record<LinkKey, { label: StringKey; href?: Href }> = {
  morningAdhkar: { label: 'cMorningAdhkar', href: '/life/adhkar/morning' },
  readQuran: { label: 'cReadQuran' },
  reviewHifz: { label: 'cReviewHifz', href: '/learn' },
  kahf: { label: 'cKahf', href: '/surah/18' },
  learnDua: { label: 'cLearnDua', href: '/life/adhkar' },
  eveningAdhkar: { label: 'cEveningAdhkar', href: '/life/adhkar/evening' },
  reflect: { label: 'cReflect', href: '/journey/reflections' },
  sleepAdhkar: { label: 'cSleepAdhkar', href: '/life/adhkar/sleep' },
};

/** A habit from the library is shown in the reader's language; a written one as written. */
export function useHabitTitle() {
  const language = useStore((s) => s.language);
  return (habit: Habit) => HABIT_LIBRARY.find((h) => h.id === habit.libraryId)?.[language] ?? habit.title;
}

export function ActivityRow({ activity, day }: { activity: Activity; day: string }) {
  const t = useT();
  const p = usePalette();
  const { row, align } = useDirection();
  const time = useFormatTime();
  const habitTitle = useHabitTitle();
  const quran = useQuran();
  const position = useStore((s) => s.position);
  const { logHabit, logSalah, toggleTick } = useCompanion();

  let title: string;
  let detail: string | undefined;
  let open: (() => void) | undefined;
  let check: (() => void) | undefined;

  if (activity.type === 'prayer') {
    title = t(prayerLabel(activity.prayer, day));
    detail = activity.at ? time(activity.at) : undefined;
    open = () => router.push('/life/prayer');
    check = () => logSalah(day, activity.prayer, activity.done ? null : 'done');
  } else if (activity.type === 'habit') {
    const { habit, count } = activity;
    title = habitTitle(habit);
    detail = habit.target > 1 ? `${count} / ${habit.target}` : undefined;
    open = () => router.push({ pathname: '/habits/[id]', params: { id: habit.id } });
    check = () => logHabit(habit.id, day, activity.done ? 0 : count + 1);
  } else {
    const link = LINKS[activity.key];
    title = t(link.label);
    open = link.href
      ? () => router.push(link.href!)
      : () => openReader(position ?? { surah: 1, ayah: 1 }, quran.data?.pages);
    // Reading is counted by the reader itself, so it has no manual tick.
    if (activity.key !== 'readQuran') check = () => toggleTick(day, activity.key);
  }

  return (
    <View style={[styles.row, { flexDirection: row, backgroundColor: p.surface, borderColor: p.border }]}>
      <Pressable
        onPress={check}
        disabled={!check}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: activity.done }}
        accessibilityLabel={`${title}, ${t('cMarkDone')}`}
        hitSlop={10}
      >
        <Ionicons
          name={activity.done ? 'checkmark-circle' : 'ellipse-outline'}
          size={28}
          color={activity.done ? p.primary : p.textSecondary}
        />
      </Pressable>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${t('cOpen')}`}
        style={styles.text}
      >
        <T variant="label" style={{ textAlign: align }}>
          {title}
        </T>
        {detail ? (
          <T variant="caption" secondary style={{ textAlign: align }}>
            {detail}
          </T>
        ) : null}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    alignItems: 'center',
    gap: spacing.sm,
    padding: 12,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    minHeight: 56,
  },
  text: { flex: 1, gap: 2 },
});
