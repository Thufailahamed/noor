import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { RELIGIOUS_DATES_DISCLAIMER, formatMinutes } from '@sunnahfit/shared';
import { summarizeFastingLogs } from '@sunnahfit/islamic';
import { useTheme } from '@/theme';
import { useAppStore } from '@/stores/useAppStore';
import { useDashboard, useFastingLogs, todayISO } from '@/hooks/queries';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard, SectionHeader } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { GoalProgressCard } from '@/components/charts/GoalProgressCard';
import { NutritionBreakdown } from '@/components/charts/MacroProgressBar';
import { PremiumGate } from '@/components/feedback/PremiumGate';
import { LineChart } from '@/components/charts/LineChart';
import { getRecentDates, formatDateShort } from '@sunnahfit/shared';
import { useHydrationInRange } from '@/hooks/queries';

export default function RamadanProgressScreen() {
  const router = useRouter();
  const { colors, spacing } = useTheme();
  const today = todayISO();
  const profile = useAppStore((state) => state.profile);
  const { data: dashboard } = useDashboard(today);
  const { data: logs } = useFastingLogs();
  const start = getRecentDates(today, 7)[0]!;
  const { data: hydration } = useHydrationInRange(start, today);
  const summary = summarizeFastingLogs(logs ?? []);
  const overview = dashboard?.ramadanOverview;

  const hydrationSeries = getRecentDates(today, 7).map((date) => ({
    label: formatDateShort(date),
    value: (hydration ?? []).filter((log) => log.localDate === date).reduce((sum, log) => sum + log.amountMl, 0),
  }));

  return (
    <AppScreen>
      <AppHeader back title="Ramadan progress" subtitle="Private, gentle reflection on your month" />
      <AppCard variant="ramadan" padding={spacing[5]} style={{ marginBottom: spacing[4] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing[2] }}>
          <AppText variant="cardTitle" color="#F7F4EA">
            Day {overview?.dayNumber ?? 12} of {overview?.totalDays ?? 30}
          </AppText>
          <Badge label="Sample overview" tone="premium" />
        </View>
        <AppText variant="supporting" color="#B9CEC4">
          {summary.fasted} fasted check-ins · {summary.restDays} rest days · {summary.excused} excused · {summary.planned} planned. Rest days carry no penalty.
        </AppText>
        <AppText variant="caption" color="#9AB2A7" style={{ marginTop: spacing[3] }}>
          {RELIGIOUS_DATES_DISCLAIMER}
        </AppText>
      </AppCard>

      <View style={{ gap: spacing[3], marginBottom: spacing[4] }}>
        <GoalProgressCard
          title="Ramadan challenge"
          subtitle="Gentle movement, hydration and meal-logging goals"
          current={overview?.challengeCompleted ?? 4}
          target={overview?.challengeTotal ?? 6}
          unit="goals"
          color={colors.gold}
          icon={undefined}
        />
        <GoalProgressCard
          title="Today’s hydration"
          subtitle="Aim to spread fluids between iftar and suhoor"
          current={dashboard?.hydrationMl ?? 0}
          target={dashboard?.hydrationTargetMl ?? 2500}
          unit="ml"
          color="#42B8F5"
        />
      </View>

      <SectionHeader title="Evening hydration trend" subtitle="Last 7 days · local diary" style={{ marginBottom: spacing[3] }} />
      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <LineChart data={hydrationSeries} height={170} color="#42B8F5" formatValue={(value) => `${Math.round(value)} ml`} />
      </AppCard>

      <SectionHeader title="Today’s nutrition" style={{ marginBottom: spacing[3] }} />
      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        {dashboard ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, marginBottom: spacing[3] }}>
              <AppText variant="section">{dashboard.nutrition.calories}</AppText>
              <AppText variant="supporting" tone="secondary">
                / {dashboard.targets.dailyCalorieTarget} kcal · demo target
              </AppText>
            </View>
            <NutritionBreakdown totals={dashboard.nutrition} targets={dashboard.targets} />
            <AppText variant="caption" tone="muted" style={{ marginTop: spacing[3] }}>
              {formatMinutes(overview?.remainingMinutes ?? 0)} until the next sample Suhoor/Iftar event.
            </AppText>
          </>
        ) : (
          <AppText variant="supporting" tone="secondary">
            No nutrition data yet today.
          </AppText>
        )}
      </AppCard>

      <PremiumGate title="Detailed Ramadan insights" description="Long-range Ramadan trends and personalised recommendations are part of the Premium preview.">
        <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
          <AppText variant="cardTitle">Advanced Ramadan insights</AppText>
          <AppText variant="supporting" tone="secondary" style={{ marginTop: 4 }}>
            Later updates will compare hydration, sleep timing, Suhoor consistency and gentle movement across the month. This screen shows local demonstration summaries only.
          </AppText>
        </AppCard>
      </PremiumGate>

      <View style={{ gap: spacing[2], marginBottom: spacing[6] }}>
        <AppButton label="View Eid summary" variant="secondary" onPress={() => router.push('/ramadan/eid')} />
        <AppButton label="Fasting history" variant="ghost" onPress={() => router.push('/ramadan/history')} />
      </View>
    </AppScreen>
  );
}
