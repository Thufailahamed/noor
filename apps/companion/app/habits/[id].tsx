import { addDays } from '@noor/lifestyle';
import { localDay } from '@noor/quran-content';
import { router, useLocalSearchParams } from 'expo-router';
import { Alert, View } from 'react-native';
import { useHabitTitle } from '../../src/companion/activity-row';
import { useCompanion } from '../../src/companion/store';
import { isDone, isDue, type Schedule } from '../../src/habits/engine';
import type { StringKey } from '../../src/i18n';
import { Chips, SectionCard, Stepper, SubScreen, TimeStepper, Toggle } from '../../src/kit';
import { askPermission } from '../../src/reminders';
import { useT } from '../../src/store';
import { Button, T, usePalette } from '../../src/ui';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function HabitScreen() {
  const t = useT();
  const p = usePalette();
  const title = useHabitTitle();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { habits, habitLog, editHabit, togglePause, deleteHabit } = useCompanion();
  const habit = habits.find((h) => h.id === id);
  if (!habit) return <SubScreen title={t('cManageHabits')} fallback="/habits">{null}</SubScreen>;

  const paused = habit.pauses.some((x) => !x.to);
  const today = localDay(new Date());
  const kinds: [Schedule['kind'], StringKey][] = [['daily', 'cEveryDay'], ['weekdays', 'cChosenDays'], ['monthly', 'cMonthly']];
  const setKind = (kind: Schedule['kind']) =>
    editHabit(habit.id, { schedule: kind === 'daily' ? { kind } : kind === 'weekdays' ? { kind, days: [5] } : { kind, date: 1 } });
  const toggleDay = (days: number[], d: number) => {
    const next = days.includes(d) ? days.filter((x) => x !== d) : [...days, d];
    if (next.length) editHabit(habit.id, { schedule: { kind: 'weekdays', days: next } });
  };

  return (
    <SubScreen title={title(habit)} fallback="/habits">
      <SectionCard title={t('cRepeat')}>
        <Chips options={kinds.map(([key, label]) => ({ key, label: t(label) }))} value={habit.schedule.kind} onChange={setKind} />
        {habit.schedule.kind === 'weekdays'
          ? DAY_NAMES.map((name, d) => {
              const days = habit.schedule.kind === 'weekdays' ? habit.schedule.days : [];
              return <Toggle key={name} label={name} value={days.includes(d)} onChange={() => toggleDay(days, d)} />;
            })
          : null}
        {habit.schedule.kind === 'monthly' ? (
          <Stepper label={t('cDayOfMonth')} value={habit.schedule.date} min={1} max={28} onChange={(date) => editHabit(habit.id, { schedule: { kind: 'monthly', date } })} />
        ) : null}
        <Stepper label={t('cTarget')} value={habit.target} min={1} max={100} onChange={(target) => editHabit(habit.id, { target })} />
      </SectionCard>

      <SectionCard title={t('cReminder')}>
        <Toggle
          label={t('cReminder')}
          value={habit.reminder !== null}
          onChange={(on) => {
            editHabit(habit.id, { reminder: on ? '09:00' : null });
            if (on) void askPermission();
          }}
        />
        {habit.reminder ? <TimeStepper label={t('cReminder')} value={habit.reminder} onChange={(reminder) => editHabit(habit.id, { reminder })} /> : null}
      </SectionCard>

      <SectionCard title={t('cHistory')}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
          {Array.from({ length: 30 }, (_, i) => addDays(today, i - 29)).map((day) => {
            const done = isDone(habit, habitLog, day);
            return (
              <View
                key={day}
                accessibilityLabel={`${day}${done ? ', ✓' : ''}`}
                style={{ width: 24, height: 24, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: done ? p.primary : isDue(habit, day) ? p.surfaceMuted : 'transparent' }}
              >
                <T variant="caption" color={done ? p.onPrimary : p.textSecondary} style={{ fontSize: 10 }}>{Number(day.slice(8))}</T>
              </View>
            );
          })}
        </View>
      </SectionCard>

      <Button label={t(paused ? 'cResume' : 'cPause')} onPress={() => togglePause(habit.id)} />
      <Button quiet label={t(habit.archived ? 'cRestore' : 'cArchive')} onPress={() => editHabit(habit.id, { archived: !habit.archived })} />
      <Button
        quiet
        label={t('cDelete')}
        onPress={() =>
          Alert.alert(t('cDelete'), t('cDeleteBody'), [
            { text: t('cCancel'), style: 'cancel' },
            {
              text: t('cDelete'),
              style: 'destructive',
              onPress: () => {
                deleteHabit(habit.id);
                router.back();
              },
            },
          ])
        }
      />
    </SubScreen>
  );
}
