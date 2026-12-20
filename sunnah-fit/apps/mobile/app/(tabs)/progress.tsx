import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Activity,
  Award,
  BedDouble,
  Camera,
  ChevronRight,
  Droplets,
  Dumbbell,
  FileBarChart,
  Flame,
  Footprints,
  Ruler,
  Scale,
  Sparkles,
  TrendingDown,
  TrendingUp,
  Trophy,
  type LucideIcon,
} from 'lucide-react-native';
import {
  addDays,
  formatDateShort,
  formatMinutes,
  formatNumber,
  formatVolume,
  formatWeight,
  formatWeightValue,
  getRecentDates,
  roundTo,
  type ISODate,
} from '@sunnahfit/shared';
import {
  calculateWeightStats,
  computeDailyNutrition,
  nutritionConsistencyPercent,
} from '@sunnahfit/nutrition';
import { useTheme } from '@/theme';
import { useTranslation } from '@/hooks/useTranslation';
import { useAppStore } from '@/stores/useAppStore';
import {
  useActivityLogs,
  useDashboard,
  useHydrationInRange,
  useMealsInRange,
  usePersonalRecords,
  useSleepLogs,
  useWeights,
  useWorkoutSessions,
  todayISO,
} from '@/hooks/queries';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard, SectionHeader } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { AppIcon } from '@/components/ui/AppIcon';
import { BrandHeader } from '@/components/navigation/BrandHeader';
import { LineChart } from '@/components/charts/LineChart';
import { WorkoutWeekBars } from '@/components/charts/WorkoutWeekBars';
import { SegmentedControl } from '@/components/forms/SelectionControls';
import { PremiumGate } from '@/components/feedback/PremiumGate';
import { OfflineBanner } from '@/components/feedback';

type Period = '7d' | '30d' | '90d' | '1y' | 'all';

const PERIOD_DAYS: Record<Period, number | null> = { '7d': 7, '30d': 30, '90d': 90, '1y': 365, all: null };
const PERIOD_LABELS: Record<Period, string> = { '7d': '7D', '30d': '30D', '90d': '90D', '1y': '1Y', all: 'All' };

function periodStart(period: Period, today: ISODate, earliest?: ISODate): ISODate {
  const days = PERIOD_DAYS[period];
  if (!days) return earliest && earliest < today ? earliest : addDays(today, -29);
  return addDays(today, -(days - 1));
}

function kgToDisplay(kg: number, units: 'metric' | 'imperial'): number {
  return units === 'imperial' ? roundTo(kg / 0.45359237, 1) : roundTo(kg, 1);
}

function MetricTile({
  title,
  value,
  unit,
  subtitle,
  color,
  icon: Icon,
  progress,
  onPress,
}: {
  title: string;
  value: string;
  unit?: string;
  subtitle: string;
  color: string;
  icon: LucideIcon;
  progress?: number;
  onPress?: () => void;
}) {
  const { colors, spacing } = useTheme();
  const clamped = progress != null ? Math.min(1, Math.max(0, progress)) : null;
  return (
    <AppCard
      variant="default"
      padding={12}
      onPress={onPress}
      accessibilityLabel={`${title}: ${value}${unit ? ` ${unit}` : ''}. ${subtitle}`}
      style={{ width: '47.8%', flexGrow: 1, minHeight: 116 }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
        <View style={{ width: 28, height: 28, borderRadius: 10, backgroundColor: colors.surfaceSecondary, alignItems: 'center', justifyContent: 'center' }}>
          <AppIcon icon={Icon} size={15} color={color} />
        </View>
        <AppText variant="caption" weight="medium" tone="secondary" numberOfLines={1} style={{ flex: 1 }}>
          {title}
        </AppText>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4, marginTop: spacing[2], flexWrap: 'wrap' }}>
        <AppText variant="cardTitle" weight="extrabold" tabular style={{ fontSize: 19, lineHeight: 24 }}>
          {value}
        </AppText>
        {unit ? (
          <AppText variant="caption" tone="secondary" style={{ fontSize: 11.5 }}>
            {unit}
          </AppText>
        ) : null}
      </View>
      <AppText variant="caption" tone="muted" numberOfLines={2} style={{ fontSize: 11, lineHeight: 15, marginTop: 2 }}>
        {subtitle}
      </AppText>
      {clamped != null ? (
        <View style={{ height: 5, borderRadius: 999, backgroundColor: colors.surfaceSecondary, overflow: 'hidden', marginTop: 8 }}>
          <View style={{ width: `${clamped * 100}%`, height: '100%', borderRadius: 999, backgroundColor: color }} />
        </View>
      ) : null}
    </AppCard>
  );
}

export default function ProgressScreen() {
  const router = useRouter();
  const { colors, spacing, nutrition, isDark } = useTheme();
  const { t, localeTag } = useTranslation();
  const today = todayISO();
  const units = useAppStore((state) => state.preferences.units);
  const goals = useAppStore((state) => state.goals);
  const [period, setPeriod] = useState<Period>('7d');

  const { data: dashboard } = useDashboard(today);
  const { data: allWeights } = useWeights();
  const { data: sessions } = useWorkoutSessions();
  const { data: records } = usePersonalRecords();
  const { data: activityLogs } = useActivityLogs();
  const { data: sleepLogs } = useSleepLogs();

  const earliestDate = useMemo(() => {
    const dates = [
      ...(allWeights ?? []).map((log) => log.localDate),
      ...(sessions ?? []).map((session) => session.localDate),
    ].sort();
    return dates[0];
  }, [allWeights, sessions]);

  const start = periodStart(period, today, earliestDate);
  const daysCount = useMemo(() => {
    const diff = Math.round((new Date(`${today}T00:00:00`).getTime() - new Date(`${start}T00:00:00`).getTime()) / 86_400_000) + 1;
    return Math.min(730, Math.max(1, diff));
  }, [start, today]);

  const { data: meals } = useMealsInRange(start, today);
  const { data: hydration } = useHydrationInRange(start, today);

  const weights = useMemo(() => (allWeights ?? []).filter((log) => log.localDate >= start && log.localDate <= today), [allWeights, start, today]);
  const weightStats = useMemo(() => calculateWeightStats(weights, goals.targetWeightKg), [goals.targetWeightKg, weights]);
  const weightChart = useMemo(
    () => weights.map((log) => ({ label: formatDateShort(log.localDate, localeTag), value: kgToDisplay(log.weightKg, units) })),
    [localeTag, units, weights],
  );

  const nutritionHistory = useMemo(() => {
    const dates = getRecentDates(today, daysCount);
    const daily = dates.map((date) => {
      const dayMeals = (meals ?? []).filter((meal) => meal.localDate === date);
      const totals = computeDailyNutrition(dayMeals, goals).consumed;
      return { date, hasData: dayMeals.length > 0, calories: totals.calories, proteinG: totals.proteinG };
    });
    const tracked = daily.filter((day) => day.hasData);
    const consistency = nutritionConsistencyPercent(daily, goals.dailyCalorieTarget);
    const calorieSeries = tracked.map((day) => ({ label: formatDateShort(day.date, localeTag), value: day.calories }));
    const proteinSeries = tracked.map((day) => ({ label: formatDateShort(day.date, localeTag), value: day.proteinG }));
    const averageCalories = tracked.length ? Math.round(tracked.reduce((sum, day) => sum + day.calories, 0) / tracked.length) : 0;
    const averageProtein = tracked.length ? Math.round(tracked.reduce((sum, day) => sum + day.proteinG, 0) / tracked.length) : 0;
    return { trackedCount: tracked.length, consistency, calorieSeries, proteinSeries, averageCalories, averageProtein };
  }, [daysCount, goals, localeTag, meals, today]);

  const workoutsInPeriod = useMemo(
    () => (sessions ?? []).filter((session) => session.status === 'completed' && session.localDate >= start && session.localDate <= today),
    [sessions, start, today],
  );
  const weekStart = addDays(today, -6);
  const completedThisWeek = useMemo(
    () =>
      (sessions ?? []).filter(
        (session) => session.status === 'completed' && session.localDate >= weekStart && session.localDate <= today,
      ),
    [sessions, today, weekStart],
  );

  const hydrationAverage = useMemo(() => {
    const total = (hydration ?? []).reduce((sum, log) => sum + log.amountMl, 0);
    return Math.round(total / Math.max(1, daysCount));
  }, [daysCount, hydration]);

  const activityInPeriod = useMemo(
    () => (activityLogs ?? []).filter((log) => log.localDate >= start && log.localDate <= today),
    [activityLogs, start, today],
  );
  const averageSteps = activityInPeriod.length
    ? Math.round(activityInPeriod.reduce((sum, log) => sum + log.steps, 0) / activityInPeriod.length)
    : 0;

  const sleepInPeriod = useMemo(
    () => (sleepLogs ?? []).filter((log) => log.localDate >= start && log.localDate <= today),
    [sleepLogs, start, today],
  );
  const averageSleep = sleepInPeriod.length
    ? Math.round(sleepInPeriod.reduce((sum, log) => sum + log.durationMinutes, 0) / sleepInPeriod.length)
    : 0;

  const trainingVolume = workoutsInPeriod.reduce((sum, session) => sum + (session.totalVolumeKg ?? 0), 0);
  const topRecord = (records ?? [])
    .filter((record) => record.recordType === 'max_weight')
    .sort((a, b) => b.value - a.value)[0];
  const weightTrend = weightStats?.changeKg ?? 0;
  const unitLabel = units === 'imperial' ? 'lb' : 'kg';
  const changeDisplayValue = roundTo(units === 'imperial' ? weightTrend / 0.45359237 : weightTrend, 1);
  const goalDirection: 'down' | 'up' | 'neutral' =
    goals.objective === 'lose_fat' ? 'down' : goals.objective === 'build_muscle' ? 'up' : 'neutral';
  const trendPositive =
    (goalDirection === 'down' && weightTrend < 0) || (goalDirection === 'up' && weightTrend > 0);
  const trendBadgeBg = trendPositive ? colors.accent : colors.surfaceSecondary;
  const trendBadgeFg = trendPositive ? colors.onAccent : colors.textSecondary;
  const TrendIcon = weightTrend < 0 ? TrendingDown : TrendingUp;
  const weeklyBars = (dashboard?.weekly ?? []).map((day) => ({
    label: day.dayLabel.slice(0, 3),
    value: day.workoutMinutes,
    completed: day.completed,
    isToday: day.isToday,
  }));
  const hydrationTarget = dashboard?.hydrationTargetMl ?? goals.waterTargetMl;
  const proteinTarget = goals.proteinTargetG || 150;

  const recentRecords = [
    {
      key: 'weight',
      icon: Scale,
      label: 'Weight',
      caption: weightStats ? `${weightStats.entries} entries in ${PERIOD_LABELS[period]}` : 'No entries yet',
      value: weightStats ? `${formatWeight(weightStats.currentKg, units, localeTag)}` : '—',
      badge: weightStats
        ? `${weightTrend > 0 ? '+' : ''}${changeDisplayValue} ${unitLabel}`
        : 'Log',
      positive: trendPositive,
      onPress: () => router.push('/progress/weight'),
    },
    {
      key: 'workouts',
      icon: Dumbbell,
      label: 'Workouts',
      caption: `${completedThisWeek.length} this week · goal ${goals.weeklyWorkoutTarget}`,
      value: `${workoutsInPeriod.length} session${workoutsInPeriod.length === 1 ? '' : 's'}`,
      badge: workoutsInPeriod.length > 0 ? `+${workoutsInPeriod.length}` : 'Start',
      positive: completedThisWeek.length >= goals.weeklyWorkoutTarget,
      onPress: () => router.push('/fitness/history'),
    },
    {
      key: 'hydration',
      icon: Droplets,
      label: 'Hydration',
      caption: `Target ${formatVolume(hydrationTarget, units)} per day`,
      value: `${formatVolume(hydrationAverage, units)}/day`,
      badge: `${Math.round((hydrationAverage / Math.max(1, hydrationTarget)) * 100)}%`,
      positive: hydrationAverage >= hydrationTarget * 0.8,
      onPress: () => router.push('/nutrition'),
    },
    {
      key: 'strength',
      icon: topRecord ? Trophy : Footprints,
      label: topRecord ? 'Strength record' : 'Daily steps',
      caption: topRecord ? topRecord.exerciseName : `${activityInPeriod.length} tracked days`,
      value: topRecord ? `${topRecord.value} kg` : formatNumber(averageSteps),
      badge: topRecord ? 'PR' : 'avg',
      positive: Boolean(topRecord) || averageSteps >= 8000,
      onPress: () => router.push(topRecord ? '/fitness/records' : '/progress/weekly-report'),
    },
  ];

  return (
    <AppScreen withTabBar>
      <OfflineBanner />
      <BrandHeader unread={dashboard?.unreadNotifications ?? 0} />

      <AppText variant="screenTitle" weight="extrabold" style={{ fontSize: 32, lineHeight: 38, letterSpacing: -1.1, marginBottom: spacing[3] }}>
        Progress
      </AppText>

      <View style={{ marginBottom: spacing[3] }}>
        <SegmentedControl
          label="Time period"
          size="sm"
          value={period}
          onChange={setPeriod}
          options={[
            { value: '7d', label: '7D' },
            { value: '30d', label: '30D' },
            { value: '90d', label: '90D' },
            { value: '1y', label: '1Y' },
            { value: 'all', label: 'All' },
          ]}
        />
        <AppText variant="caption" tone="muted" style={{ marginTop: 8, fontSize: 11.5 }}>
          {start} to {today} · demonstration trends, not a medical assessment.
        </AppText>
      </View>

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        {weightStats ? (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: 10, marginBottom: spacing[2] }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <AppText variant="dataLabel" weight="semibold" tone="secondary">
                  Weight
                </AppText>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 5, marginTop: 1 }}>
                  <AppText variant="display" weight="extrabold" tabular style={{ fontSize: 38, lineHeight: 44, letterSpacing: -1.4 }}>
                    {formatWeightValue(weightStats.currentKg, units, localeTag)}
                  </AppText>
                  <AppText variant="supporting" weight="medium" tone="secondary">
                    {unitLabel}
                  </AppText>
                </View>
              </View>
              <View
                accessible
                accessibilityLabel={`Weight change ${changeDisplayValue} ${unitLabel} over ${PERIOD_LABELS[period]}`}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  backgroundColor: trendBadgeBg,
                  paddingHorizontal: 10,
                  paddingVertical: 6,
                  borderRadius: 999,
                  marginTop: 4,
                }}
              >
                <AppIcon icon={TrendIcon} size={14} color={trendBadgeFg} strokeWidth={2.3} />
                <AppText variant="caption" weight="bold" color={trendBadgeFg} tabular style={{ fontSize: 11.5 }}>
                  {changeDisplayValue > 0 ? '+' : ''}
                  {changeDisplayValue} {unitLabel} ({PERIOD_LABELS[period]})
                </AppText>
              </View>
            </View>

            <LineChart
              data={weightChart}
              height={190}
              color={colors.primary}
              showYAxis
              tickCount={5}
              formatAxis={(value) => value.toFixed(1)}
              formatValue={(value) => `${roundTo(value, 1)} ${unitLabel}`}
              emptyLabel="Log weight on at least one day to see your trend."
              accessibilityLabel={`Weight trend from ${formatWeight(weightStats.startKg, units, localeTag)} to ${formatWeight(weightStats.currentKg, units, localeTag)}`}
            />

            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                marginTop: spacing[3],
                paddingTop: spacing[3],
                borderTopWidth: 1,
                borderTopColor: colors.border,
              }}
            >
              <View>
                <AppText variant="caption" tone="muted">
                  Start
                </AppText>
                <AppText variant="dataLabel" weight="semibold" tabular>
                  {formatWeight(weightStats.startKg, units, localeTag)}
                </AppText>
              </View>
              <View style={{ alignItems: 'center' }}>
                <AppText variant="caption" tone="muted">
                  To goal
                </AppText>
                <AppText variant="dataLabel" weight="semibold" tabular>
                  {weightStats.toGoalKg != null ? formatWeight(Math.abs(weightStats.toGoalKg), units, localeTag) : '—'}
                </AppText>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <AppText variant="caption" tone="muted">
                  Entries
                </AppText>
                <AppText variant="dataLabel" weight="semibold" tabular>
                  {weightStats.entries}
                </AppText>
              </View>
            </View>
          </>
        ) : (
          <View style={{ alignItems: 'center', gap: spacing[2], paddingVertical: spacing[4] }}>
            <View style={{ width: 52, height: 52, borderRadius: 18, backgroundColor: colors.surfaceSecondary, alignItems: 'center', justifyContent: 'center' }}>
              <AppIcon icon={Scale} size={24} color={colors.primary} />
            </View>
            <AppText variant="cardTitle" weight="bold">
              No weight data yet
            </AppText>
            <AppText variant="supporting" tone="secondary" align="center">
              Log your first weight to see trends across the selected period.
            </AppText>
            <AppButton label={t('progress.logWeight')} size="sm" fullWidth={false} onPress={() => router.push('/progress/weight')} style={{ marginTop: spacing[2] }} />
          </View>
        )}
      </AppCard>

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: spacing[3] }}>
          <View style={{ flex: 1 }}>
            <AppText variant="cardTitle" weight="bold">
              Workouts this week
            </AppText>
            <AppText variant="caption" tone="secondary" style={{ marginTop: 1 }}>
              Activity minutes · goal {goals.weeklyWorkoutTarget} sessions
            </AppText>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 3 }}>
            <AppText variant="section" weight="extrabold" color={colors.primary} tabular style={{ fontSize: 20 }}>
              {completedThisWeek.length}
            </AppText>
            <AppText variant="dataLabel" weight="semibold" tone="secondary" tabular>
              / {goals.weeklyWorkoutTarget}
            </AppText>
          </View>
        </View>
        <WorkoutWeekBars data={weeklyBars} plotHeight={112} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: spacing[3] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: isDark ? colors.primary : colors.deepEmerald }} />
            <AppText variant="caption" tone="secondary" style={{ fontSize: 11 }}>
              Active / completed
            </AppText>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: isDark ? colors.surfaceSecondary : '#DCEFE5' }} />
            <AppText variant="caption" tone="secondary" style={{ fontSize: 11 }}>
              Rest / no activity
            </AppText>
          </View>
        </View>
      </AppCard>

      <SectionHeader title="Recent records" style={{ marginBottom: spacing[3] }} />
      <AppCard variant="default" padding={0} style={{ marginBottom: spacing[4], overflow: 'hidden' }}>
        {recentRecords.map((record, index) => {
          const Icon = record.icon;
          return (
            <AppCard
              key={record.key}
              variant="default"
              padding={0}
              onPress={record.onPress}
              accessibilityLabel={`${record.label}: ${record.value}. ${record.caption}`}
              style={{ borderWidth: 0, borderRadius: 0, backgroundColor: 'transparent' }}
            >
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 11,
                  paddingHorizontal: spacing[4],
                  paddingVertical: 12,
                  borderTopWidth: index === 0 ? 0 : 1,
                  borderTopColor: colors.border,
                }}
              >
                <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: colors.surfaceSecondary, alignItems: 'center', justifyContent: 'center' }}>
                  <AppIcon icon={Icon} size={18} color={colors.primary} />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <AppText variant="dataLabel" weight="semibold">
                    {record.label}
                  </AppText>
                  <AppText variant="caption" tone="secondary" numberOfLines={1} style={{ fontSize: 11.5 }}>
                    {record.caption}
                  </AppText>
                </View>
                <View style={{ alignItems: 'flex-end', gap: 3 }}>
                  <AppText variant="dataLabel" weight="bold" tabular numberOfLines={1}>
                    {record.value}
                  </AppText>
                  <View
                    style={{
                      backgroundColor: record.positive ? colors.accent : colors.surfaceSecondary,
                      paddingHorizontal: 7,
                      paddingVertical: 2,
                      borderRadius: 999,
                    }}
                  >
                    <AppText
                      variant="caption"
                      weight="semibold"
                      color={record.positive ? colors.onAccent : colors.textSecondary}
                      tabular
                      style={{ fontSize: 10.5, lineHeight: 14 }}
                    >
                      {record.badge}
                    </AppText>
                  </View>
                </View>
                <AppIcon icon={ChevronRight} size={16} color={colors.textMuted} />
              </View>
            </AppCard>
          );
        })}
      </AppCard>

      <SectionHeader title="More analytics" subtitle={`Averages across ${PERIOD_LABELS[period]}`} style={{ marginBottom: spacing[3] }} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: spacing[4] }}>
        <MetricTile
          title="Calories"
          value={formatNumber(nutritionHistory.averageCalories, localeTag)}
          unit="kcal/day"
          subtitle={`${nutritionHistory.trackedCount} tracked days · target ${formatNumber(goals.dailyCalorieTarget, localeTag)}`}
          color={nutrition.calories}
          icon={Flame}
          progress={goals.dailyCalorieTarget > 0 ? nutritionHistory.averageCalories / goals.dailyCalorieTarget : 0}
        />
        <MetricTile
          title="Protein"
          value={`${nutritionHistory.averageProtein}`}
          unit="g/day"
          subtitle={`${nutritionHistory.consistency}% steady nutrition days`}
          color={nutrition.protein}
          icon={Sparkles}
          progress={proteinTarget > 0 ? nutritionHistory.averageProtein / proteinTarget : 0}
        />
        <MetricTile
          title="Hydration"
          value={formatVolume(hydrationAverage, units).replace(/\s/g, '')}
          unit="/day"
          subtitle={`Target ${formatVolume(hydrationTarget, units)} · ${Math.round((hydrationAverage / Math.max(1, hydrationTarget)) * 100)}%`}
          color={nutrition.water}
          icon={Droplets}
          progress={hydrationAverage / Math.max(1, hydrationTarget)}
        />
        <MetricTile
          title="Steps"
          value={formatNumber(averageSteps)}
          unit="/day"
          subtitle={activityInPeriod.length > 0 ? `${activityInPeriod.length} tracked days · demo goal 8,000` : 'No activity data yet'}
          color={colors.primary}
          icon={Footprints}
          progress={averageSteps / 8000}
        />
        <MetricTile
          title="Sleep"
          value={averageSleep > 0 ? `${Math.floor(averageSleep / 60)}h ${averageSleep % 60}m` : '—'}
          subtitle={sleepInPeriod.length > 0 ? `${sleepInPeriod.length} nights · demo goal 8h` : 'No sleep data yet'}
          color={nutrition.fat}
          icon={BedDouble}
          progress={averageSleep / 480}
        />
        <MetricTile
          title="Training volume"
          value={trainingVolume > 0 ? `${Math.round(trainingVolume).toLocaleString('en-US')}` : '0'}
          unit="kg"
          subtitle={`${workoutsInPeriod.length} sessions in ${PERIOD_LABELS[period]}`}
          color={colors.primary}
          icon={Dumbbell}
          progress={workoutsInPeriod.length > 0 ? 0.75 : 0}
        />
      </View>

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <SectionHeader title="Calorie history" subtitle="Daily intake in kcal" style={{ marginBottom: spacing[1] }} />
        <LineChart
          data={nutritionHistory.calorieSeries}
          height={164}
          color={nutrition.calories}
          formatValue={(value) => `${Math.round(value)} kcal`}
          emptyLabel="Log meals to build your calorie history."
        />
      </AppCard>

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <SectionHeader title="Protein history" subtitle="Daily protein in grams" style={{ marginBottom: spacing[1] }} />
        <LineChart
          data={nutritionHistory.proteinSeries}
          height={164}
          color={nutrition.protein}
          formatValue={(value) => `${Math.round(value)} g`}
          emptyLabel="Log meals to build your protein history."
        />
      </AppCard>

      <SectionHeader title="Reports & records" style={{ marginBottom: spacing[3] }} />
      <View style={{ gap: 10, marginBottom: spacing[4] }}>
        <AppCard variant="default" padding={12} onPress={() => router.push('/progress/weekly-report')}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 38, height: 38, borderRadius: 13, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
              <AppIcon icon={FileBarChart} size={19} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <AppText variant="cardTitle" weight="bold" style={{ fontSize: 15 }}>
                {t('progress.weeklyReport')}
              </AppText>
              <AppText variant="caption" tone="secondary" numberOfLines={1}>
                Weekly summary of nutrition, movement and hydration
              </AppText>
            </View>
            <AppIcon icon={ChevronRight} size={17} color={colors.textMuted} />
          </View>
        </AppCard>
        <PremiumGate compact title="Monthly report" description="Long-range monthly insights are part of the Premium preview.">
          <AppCard variant="default" padding={12} onPress={() => router.push('/progress/monthly-report')}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: 38, height: 38, borderRadius: 13, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                <AppIcon icon={Activity} size={19} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <AppText variant="cardTitle" weight="bold" style={{ fontSize: 15 }}>
                  {t('progress.monthlyReport')}
                </AppText>
                <AppText variant="caption" tone="secondary" numberOfLines={1}>
                  Monthly trends and summary
                </AppText>
              </View>
              <Badge label="Preview" tone="demo" />
              <AppIcon icon={ChevronRight} size={17} color={colors.textMuted} />
            </View>
          </AppCard>
        </PremiumGate>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: spacing[4] }}>
        {[
          { label: t('progress.measurements'), href: '/progress/measurements', icon: Ruler },
          { label: t('progress.photos'), href: '/progress/photos', icon: Camera },
          { label: t('progress.compare'), href: '/progress/compare', icon: Activity },
          { label: t('progress.achievements'), href: '/progress/achievements', icon: Award },
        ].map((tool) => (
          <AppCard key={tool.label} variant="default" padding={12} onPress={() => router.push(tool.href as never)} style={{ width: '47.8%', flexGrow: 1, minHeight: 64 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <AppIcon icon={tool.icon} size={17} color={colors.primary} />
              <AppText variant="label" weight="semibold" style={{ flex: 1, fontSize: 12.5 }} numberOfLines={2}>
                {tool.label}
              </AppText>
            </View>
          </AppCard>
        ))}
      </View>

      <AppCard variant="inset" padding={spacing[4]} style={{ marginBottom: spacing[5] }}>
        <AppText variant="caption" tone="secondary" style={{ fontSize: 11.5, lineHeight: 17 }}>
          {t('progress.demoTrendNote')} Progress photographs are private by default and are never uploaded.
        </AppText>
      </AppCard>
    </AppScreen>
  );
}
