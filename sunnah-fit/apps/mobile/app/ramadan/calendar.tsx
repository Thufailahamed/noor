import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { RELIGIOUS_DATES_DISCLAIMER, formatDateLong } from '@sunnahfit/shared';
import { getSampleFastingCalendar, getSampleRamadanPreferences } from '@sunnahfit/islamic';
import { useTheme } from '@/theme';
import { useFastingLogs, todayISO } from '@/hooks/queries';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { RamadanDayCard } from '@/components/cards/RamadanDayCard';

export default function FastingCalendarScreen() {
  const router = useRouter();
  const { colors, spacing, radii } = useTheme();
  const today = todayISO();
  const { data: logs } = useFastingLogs();
  const preferences = useMemo(() => getSampleRamadanPreferences(today, 'UTC'), [today]);
  const baseCalendar = useMemo(() => getSampleFastingCalendar(today, preferences), [preferences, today]);
  const [selectedDay, setSelectedDay] = useState<number | null>(preferences.ramadanDay);

  const calendar = useMemo(() => {
    const byDate = new Map((logs ?? []).map((log) => [log.localDate, log.status]));
    return baseCalendar.map((day) => {
      const logged = byDate.get(day.date);
      if (logged === 'fasted') return { ...day, status: 'fasted' as const };
      if (logged === 'not_fasted' || logged === 'excused') return { ...day, status: 'rest' as const };
      return day;
    });
  }, [baseCalendar, logs]);

  const selected = calendar.find((day) => day.day === selectedDay) ?? null;

  return (
    <AppScreen>
      <AppHeader back title="Fasting calendar" subtitle="Sample 30-day view · no penalties for rest days" />
      <AppCard variant="ramadan" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing[2] }}>
          <AppText variant="cardTitle" color="#F7F4EA">
            Ramadan {preferences.year} · sample
          </AppText>
          <Badge label="Sample dates" tone="premium" />
        </View>
        <AppText variant="caption" color="#9AB2A7">
          Fasted, planned, upcoming and rest days are shown neutrally. {RELIGIOUS_DATES_DISCLAIMER}
        </AppText>
      </AppCard>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2], marginBottom: spacing[4] }}>
        {calendar.map((day) => (
          <RamadanDayCard
            key={day.day}
            day={day.day}
            date={day.date}
            status={day.status}
            isToday={day.isToday}
            onPress={() => setSelectedDay(day.day)}
          />
        ))}
      </View>

      {selected ? (
        <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing[2] }}>
            <AppText variant="cardTitle" style={{ fontSize: 16 }}>
              Day {selected.day} · {formatDateLong(selected.date)}
            </AppText>
            <Badge
              label={selected.status === 'fasted' ? 'Fasted' : selected.status === 'planned' ? 'Planned' : selected.status === 'rest' ? 'Rest day' : 'Upcoming'}
              tone={selected.status === 'fasted' ? 'success' : selected.status === 'planned' ? 'premium' : 'demo'}
            />
          </View>
          <AppText variant="supporting" tone="secondary">
            {selected.status === 'rest'
              ? 'Rest day — no penalty and no negative messaging. Your choices stay private.'
              : selected.status === 'upcoming'
                ? 'This day is still ahead. You can plan or skip it at any time.'
                : 'Sample status for demonstration. Log your own check-in from the fasting hub.'}
          </AppText>
        </AppCard>
      ) : null}

      <View style={{ gap: spacing[2], marginBottom: spacing[6] }}>
        <AppButton label="Open fasting hub" variant="secondary" onPress={() => router.push('/fasting')} />
        <AppButton label="Fasting preferences" variant="ghost" onPress={() => router.push('/ramadan/preferences')} />
      </View>
    </AppScreen>
  );
}
