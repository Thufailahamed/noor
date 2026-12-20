import React, { useMemo } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { addDays, formatDateShort, formatWeightValue } from '@sunnahfit/shared';
import { computeDailyNutrition, nutritionConsistencyPercent } from '@sunnahfit/nutrition';
import { useTheme } from '@/theme';
import { useAppStore } from '@/stores/useAppStore';
import { useDashboard, useMealsInRange, useWeights, todayISO } from '@/hooks/queries';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { LineChart } from '@/components/charts/LineChart';
import { PremiumGate } from '@/components/feedback/PremiumGate';

export default function MonthlyReportScreen() {
  const router = useRouter();
  const { spacing, colors } = useTheme();
  const today = todayISO();
  const start = addDays(today, -29);
  const units = useAppStore((state) => state.preferences.units);
  const { data: dashboard } = useDashboard(today);
  const { data: weights } = useWeights();
  const { data: meals } = useMealsInRange(start, today);

  const summary = useMemo(() => {
    const goals = dashboard?.targets;
    const monthWeights = (weights ?? []).filter((log) => log.localDate >= start);
    const weightSeries = monthWeights.map((log) => ({
      label: formatDateShort(log.localDate),
      value: units === 'imperial' ? Math.round((log.weightKg / 0.45359237) * 10) / 10 : Math.round(log.weightKg * 10) / 10,
    }));
    const change = monthWeights.length > 1 ? Math.round((monthWeights[monthWeights.length - 1]!.weightKg - monthWeights[0]!.weightKg) * 10) / 10 : 0;
    const days = Array.from({ length: 30 }, (_, index) => addDays(start, index));
    const daily = days.map((date) => {
      const dayMeals = (meals ?? []).filter((meal) => meal.localDate === date);
      const totals = goals ? computeDailyNutrition(dayMeals, goals).consumed : { calories: 0, proteinG: 0, carbsG: 0, fatG: 0 };
      return { date, hasData: dayMeals.length > 0, calories: totals.calories, proteinG: totals.proteinG };
    });
    const tracked = daily.filter((day) => day.hasData);
    return {
      weightSeries,
      change,
      trackedCount: tracked.length,
      avgCalories: tracked.length ? Math.round(tracked.reduce((sum, day) => sum + day.calories, 0) / tracked.length) : 0,
      avgProtein: tracked.length ? Math.round(tracked.reduce((sum, day) => sum + day.proteinG, 0) / tracked.length) : 0,
      consistency: goals ? nutritionConsistencyPercent(daily, goals.dailyCalorieTarget) : 0,
    };
  }, [dashboard?.targets, meals, start, units, weights]);

  return (
    <AppScreen>
      <AppHeader back title="Monthly report" subtitle="Last 30 days · Premium preview" />
      <PremiumGate title="Monthly report preview" description="Long-range monthly insights are part of the Premium preview. No purchase is required.">
        <View style={{ gap: spacing[4], marginBottom: spacing[5] }}>
          <AppCard variant="feature" padding={spacing[5]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing[3] }}>
              <AppText variant="cardTitle">30-day weight trend</AppText>
              <Badge label="Demo data" tone="demo" />
            </View>
            <LineChart
              data={summary.weightSeries}
              height={190}
              color="#10B981"
              formatValue={(value) => `${value} ${units === 'imperial' ? 'lb' : 'kg'}`}
            />
            <View style={{ flexDirection: 'row', gap: spacing[2], marginTop: spacing[3] }}>
              {[
                { label: '30-day change', value: `${summary.change > 0 ? '+' : ''}${formatWeightValue(Math.abs(summary.change), units)} ${units === 'imperial' ? 'lb' : 'kg'}` },
                { label: 'Days logged', value: `${summary.trackedCount} / 30` },
                { label: 'Avg calories', value: `${summary.avgCalories}` },
                { label: 'Consistency', value: `${summary.consistency}%` },
              ].map((item) => (
                <View key={item.label} style={{ flex: 1, padding: spacing[2], borderRadius: 12, backgroundColor: colors.surfaceSecondary }}>
                  <AppText variant="dataLabel" weight="bold" color={colors.textPrimary} tabular>
                    {item.value}
                  </AppText>
                  <AppText variant="caption" tone="secondary">
                    {item.label}
                  </AppText>
                </View>
              ))}
            </View>
          </AppCard>
          <AppCard variant="default" padding={spacing[4]}>
            <AppText variant="cardTitle" style={{ fontSize: 16 }}>
              What's next
            </AppText>
            <AppText variant="supporting" tone="secondary" style={{ marginTop: spacing[2] }}>
              Month-over-month comparisons, strength and measurement trends, nutrition quality insights, exportable reports and personalised coaching summaries. All insights are demonstration estimates, never medical advice.
            </AppText>
          </AppCard>
        </View>
      </PremiumGate>
      <AppButton label="Back to progress" variant="secondary" onPress={() => router.replace('/progress')} style={{ marginBottom: spacing[6] }} />
    </AppScreen>
  );
}
