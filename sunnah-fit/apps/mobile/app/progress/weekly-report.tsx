import React, { useMemo } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { formatDateShort, formatMinutes, formatNumber, formatVolume, type WeeklyDaySummary } from '@sunnahfit/shared';
import { computeDailyNutrition } from '@sunnahfit/nutrition';
import { useTheme } from '@/theme';
import { useDashboard, useHydration, useMeals, useWorkoutSessions, todayISO } from '@/hooks/queries';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard, SectionHeader } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { WeeklyBarChart } from '@/components/charts/WeeklyBarChart';
import { LineChart } from '@/components/charts/LineChart';

export default function WeeklyReportScreen() {
  const router = useRouter();
  const { colors, spacing } = useTheme();
  const today = todayISO();
  const { data: dashboard } = useDashboard(today);
  const { data: meals } = useMeals(today);
  const { data: hydration } = useHydration(today);
  const { data: sessions } = useWorkoutSessions();

  const weekly = dashboard?.weekly ?? [];
  const totals = useMemo(() => {
    const tracked = weekly.filter((day) => day.hasData);
    const avgCalories = tracked.length ? Math.round(tracked.reduce((sum, day) => sum + day.calories, 0) / tracked.length) : 0;
    const avgProtein = tracked.length ? Math.round(tracked.reduce((sum, day) => sum + day.proteinG, 0) / tracked.length) : 0;
    const avgHydration = Math.round(weekly.reduce((sum, day) => sum + day.hydrationMl, 0) / Math.max(1, weekly.length));
    const activeDays = weekly.filter((day) => day.completed).length;
    const activeMinutes = weekly.reduce((sum, day) => sum + day.workoutMinutes, 0);
    const workouts = (sessions ?? []).filter(
      (session) => session.status === 'completed' && weekly.some((day) => day.date === session.localDate),
    );
    return { tracked, avgCalories, avgProtein, avgHydration, activeDays, activeMinutes, workouts };
  }, [sessions, weekly]);

  const todayTotals = dashboard ? computeDailyNutrition(meals ?? [], dashboard.targets).consumed : null;

  return (
    <AppScreen>
      <AppHeader back title="Weekly report" subtitle="Your last seven days · local demonstration data" right={<Badge label="Demo" tone="demo" />} />
      <AppCard variant="feature" padding={spacing[5]} style={{ marginBottom: spacing[4] }}>
        <AppText variant="cardTitle">Week at a glance</AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2], marginTop: spacing[3] }}>
          {[
            { label: 'Active days', value: `${totals.activeDays} / 7` },
            { label: 'Avg calories', value: `${totals.avgCalories} kcal` },
            { label: 'Avg protein', value: `${totals.avgProtein} g` },
            { label: 'Avg hydration', value: formatVolume(totals.avgHydration, 'metric') },
          ].map((item) => (
            <View key={item.label} style={{ width: '47.8%', flexGrow: 1, padding: spacing[3], borderRadius: 14, backgroundColor: colors.surfaceSecondary }}>
              <AppText variant="cardTitle" weight="bold">
                {item.value}
              </AppText>
              <AppText variant="caption" tone="secondary">
                {item.label}
              </AppText>
            </View>
          ))}
        </View>
      </AppCard>

      <SectionHeader title="Calories vs demo target" style={{ marginBottom: spacing[3] }} />
      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <WeeklyBarChart
          data={weekly.map((day) => ({
            label: day.dayLabel.slice(0, 1),
            value: day.calories,
            target: day.calorieTarget,
            highlighted: day.isToday,
          }))}
          height={130}
          color={colors.primary}
          unit="kcal"
        />
        <AppText variant="caption" tone="muted" style={{ marginTop: spacing[3] }}>
          Bars show logged calories; the faint line marks the demonstration target of {dashboard?.targets.dailyCalorieTarget ?? 2200} kcal. Days with no meals are not judged.
        </AppText>
      </AppCard>

      <SectionHeader title="Hydration" style={{ marginBottom: spacing[3] }} />
      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <WeeklyBarChart
          data={weekly.map((day) => ({
            label: day.dayLabel.slice(0, 1),
            value: day.hydrationMl,
            target: dashboard?.hydrationTargetMl ?? 2500,
            highlighted: day.isToday,
          }))}
          height={110}
          color="#42B8F5"
          unit="ml"
        />
      </AppCard>

      <SectionHeader title="Movement" style={{ marginBottom: spacing[3] }} />
      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <AppText variant="cardTitle" style={{ fontSize: 16 }}>
          {totals.workouts.length} completed workout{totals.workouts.length === 1 ? '' : 's'}
        </AppText>
        <AppText variant="supporting" tone="secondary" style={{ marginTop: 4 }}>
          {formatMinutes(totals.activeMinutes)} of logged activity minutes this week.
        </AppText>
        {totals.workouts.length > 0 ? (
          <View style={{ marginTop: spacing[3], gap: 8 }}>
            {totals.workouts.map((session) => (
              <View key={session.id} style={{ flexDirection: 'row', justifyContent: 'space-between', gap: spacing[2] }}>
                <AppText variant="supporting" weight="medium" numberOfLines={1} style={{ flex: 1 }}>
                  {session.workoutTitle}
                </AppText>
                <AppText variant="caption" tone="secondary">
                  {formatDateShort(session.localDate)} · {formatMinutes(Math.round(session.durationSeconds / 60))}
                </AppText>
              </View>
            ))}
          </View>
        ) : null}
      </AppCard>

      <SectionHeader title="Today so far" style={{ marginBottom: spacing[3] }} />
      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[5] }}>
        <AppText variant="supporting" tone="secondary">
          {todayTotals
            ? `${todayTotals.calories} kcal logged today · ${formatNumber(hydration?.reduce((sum, log) => sum + log.amountMl, 0) ?? 0)} ml water.`
            : 'No meals logged today yet.'}
        </AppText>
      </AppCard>

      <AppButton label="Log weight" variant="secondary" onPress={() => router.push('/progress/weight')} style={{ marginBottom: spacing[2] }} />
      <AppButton label="Back to progress" variant="ghost" onPress={() => router.replace('/progress')} style={{ marginBottom: spacing[6] }} />
    </AppScreen>
  );
}
