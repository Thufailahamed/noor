import React, { useMemo } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { formatDateShort, getRecentDates, addDays, type ISODate } from '@sunnahfit/shared';
import { computeDailyNutrition, nutritionConsistencyPercent } from '@sunnahfit/nutrition';
import { useTheme } from '@/theme';
import { useDashboard, useHydrationInRange, useMealsInRange, todayISO } from '@/hooks/queries';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppCard, SectionHeader } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { LineChart } from '@/components/charts/LineChart';
import { GoalProgressCard } from '@/components/charts/GoalProgressCard';
import { LoadingSpinner } from '@/components/feedback';

export default function NutritionReportScreen() {
  const router = useRouter();
  const { spacing } = useTheme();
  const today = todayISO();
  const start = addDays(today, -6);
  const { data: dashboard } = useDashboard(today);
  const { data: meals, isLoading } = useMealsInRange(start, today);
  const { data: hydration } = useHydrationInRange(start, today);
  const dates = useMemo(() => getRecentDates(today, 7), [today]);

  const report = useMemo(() => {
    const goals = dashboard?.targets;
    if (!goals) return null;
    const days = dates.map((date) => {
      const dayMeals = (meals ?? []).filter((meal) => meal.localDate === date);
      const consumed = computeDailyNutrition(dayMeals, goals).consumed;
      const water = (hydration ?? []).filter((log) => log.localDate === date).reduce((sum, log) => sum + log.amountMl, 0);
      return { date, hasData: dayMeals.length > 0, consumed, water };
    });
    const tracked = days.filter((day) => day.hasData);
    const averageCalories = tracked.length ? Math.round(tracked.reduce((sum, day) => sum + day.consumed.calories, 0) / tracked.length) : 0;
    const averageProtein = tracked.length ? Math.round(tracked.reduce((sum, day) => sum + day.consumed.proteinG, 0) / tracked.length) : 0;
    const averageWater = Math.round(days.reduce((sum, day) => sum + day.water, 0) / 7);
    const consistency = nutritionConsistencyPercent(days.map((day) => ({ calories: day.consumed.calories, hasData: day.hasData })), goals.dailyCalorieTarget);
    return { days, trackedCount: tracked.length, averageCalories, averageProtein, averageWater, consistency };
  }, [dashboard?.targets, dates, hydration, meals]);

  return (
    <AppScreen>
      <AppHeader back title="Nutrition report" subtitle="Last 7 days · Demonstration data" />
      {isLoading || !report || !dashboard ? (
        <LoadingSpinner label="Building your report…" />
      ) : (
        <View style={{ gap: spacing[4] }}>
          <AppCard variant="feature" padding={spacing[5]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing[2] }}>
              <AppText variant="cardTitle">Weekly snapshot</AppText>
              <Badge label="Demo targets" tone="demo" />
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[2], marginTop: spacing[2] }}>
              {[
                { label: 'Days logged', value: `${report.trackedCount} / 7` },
                { label: 'Avg calories', value: `${report.averageCalories} kcal` },
                { label: 'Avg protein', value: `${report.averageProtein} g` },
                { label: 'Avg water', value: `${(report.averageWater / 1000).toFixed(2)} L` },
              ].map((item) => (
                <View
                  key={item.label}
                  style={{
                    width: '47.8%',
                    flexGrow: 1,
                    padding: spacing[3],
                    borderRadius: 14,
                    backgroundColor: dashboard && spacing ? '#0A1D18' : undefined,
                  }}
                >
                  <AppText variant="cardTitle" weight="bold" color="#F5F8F6">
                    {item.value}
                  </AppText>
                  <AppText variant="caption" color="#9AB2A7">
                    {item.label}
                  </AppText>
                </View>
              ))}
            </View>
            <AppText variant="caption" color="#9AB2A7" style={{ marginTop: spacing[3] }}>
              Consistency {report.consistency}% — days within a steady 80–115% band of the demonstration target. Not a medical assessment.
            </AppText>
          </AppCard>

          <AppCard variant="default" padding={spacing[4]}>
            <SectionHeader title="Calorie history" subtitle="Consumed kcal per day" style={{ marginBottom: spacing[2] }} />
            <LineChart
              data={report.days.filter((day) => day.hasData).map((day) => ({ label: formatDateShort(day.date), value: day.consumed.calories }))}
              height={190}
              color="#10B981"
              unit="kcal"
              formatValue={(value) => `${Math.round(value)} kcal`}
              emptyLabel="Log meals on a few days to see your calorie trend."
            />
          </AppCard>

          <GoalProgressCard
            title="Nutrition consistency"
            subtitle="Days within a steady band of your demo target"
            current={report.consistency}
            target={100}
            unit="%"
            icon={undefined}
            color="#10B981"
          />
          <GoalProgressCard
            title="Hydration average"
            subtitle="Daily water across the last 7 days"
            current={report.averageWater}
            target={dashboard.hydrationTargetMl}
            unit="ml"
            color="#42B8F5"
          />

          <AppCard variant="default" padding={spacing[4]}>
            <SectionHeader title="Daily breakdown" style={{ marginBottom: spacing[2] }} />
            {report.days.map((day) => (
              <View
                key={day.date}
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  paddingVertical: 10,
                  borderBottomWidth: 1,
                  borderBottomColor: '#E4E9E5',
                }}
              >
                <AppText variant="supporting" tone="secondary">
                  {formatDateShort(day.date)}
                </AppText>
                <AppText variant="supporting" weight="semibold">
                  {day.hasData ? `${day.consumed.calories} kcal · P ${day.consumed.proteinG} g` : 'No meals logged'}
                </AppText>
              </View>
            ))}
          </AppCard>
        </View>
      )}
    </AppScreen>
  );
}
