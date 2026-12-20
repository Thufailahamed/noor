import React, { useEffect, useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Bell,
  ChevronRight,
  Droplets,
  Dumbbell,
  Flame,
  Plus,
  ScanLine,
  SlidersHorizontal,
  type LucideIcon,
} from 'lucide-react-native';
import {
  CUISINE_CATALOG,
  FOOD_CATALOG,
  GOAL_OPTIONS,
  MEAL_SUGGESTIONS,
  MEAL_TYPE_META,
  formatDateLong,
  formatHijriDate,
  formatVolume,
  roundTo,
  type MealType,
} from '@sunnahfit/shared';
import {
  filterFoodsByPreferences,
  getDashboardConfiguration,
} from '@sunnahfit/personalization';
import { useTheme } from '@/theme';
import { useAppStore } from '@/stores/useAppStore';
import { useTranslation } from '@/hooks/useTranslation';
import { useAchievements, useDashboard, todayISO, useAddHydration } from '@/hooks/queries';
import { usePersonalizationContext } from '@/hooks/usePersonalization';
import { useHaptics } from '@/hooks/useHaptics';
import { useToast } from '@/providers/ToastProvider';
import { trackEvent } from '@/services/analytics';
import { flushAccountSyncQueue } from '@/services/syncService';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppAvatar } from '@/components/ui/AppAvatar';
import { AppText } from '@/components/ui/AppText';
import { AppButton, IconButton } from '@/components/ui/AppButton';
import { AppCard, SectionHeader } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { PressableScale } from '@/components/ui/PressableScale';
import { AppIcon } from '@/components/ui/AppIcon';
import { FoodPhoto } from '@/components/ui/Photo';
import { DateStrip } from '@/components/cards/DateStrip';
import { PrayerTimeCard } from '@/components/cards/PrayerTimeCard';
import { AICoachCard } from '@/components/cards/AICoachCard';
import { DailySummaryCard } from '@/components/cards/DailySummaryCard';
import { NutritionHeroCard } from '@/components/cards/NutritionHeroCard';
import { HydrationRow } from '@/components/cards/HydrationRow';
import { WorkoutHeroCard } from '@/components/cards/WorkoutHeroCard';
import { AchievementBadgeArt } from '@/components/illustrations/Illustrations';
import { WeeklyBarChart } from '@/components/charts/WeeklyBarChart';
import { OfflineBanner, SkeletonLoader, ErrorState } from '@/components/feedback';
import { RamadanHomeDashboard } from '@/features/ramadan/RamadanHomeDashboard';

function nextMealType(): MealType {
  const hour = new Date().getHours();
  if (hour < 11) return 'breakfast';
  if (hour < 15) return 'lunch';
  if (hour < 20) return 'dinner';
  return 'snack';
}

function QuickAction({
  tint,
  icon,
  label,
  onPress,
  loading,
  testID,
}: {
  tint: string;
  icon: LucideIcon;
  label: string;
  onPress: () => void;
  loading?: boolean;
  testID?: string;
}) {
  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      disabled={loading}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ flex: 1, alignItems: 'center', gap: 7, minHeight: 66, justifyContent: 'center', opacity: loading ? 0.6 : 1 }}
    >
      <View style={[styles.actionIcon, { backgroundColor: tint + '19' }]}>
        <AppIcon icon={icon} size={23} color={tint} strokeWidth={2} />
      </View>
      <AppText variant="caption" weight="semibold" align="center" numberOfLines={2} style={{ fontSize: 11.5, lineHeight: 15 }}>
        {label}
      </AppText>
    </PressableScale>
  );
}

export default function HomeScreen() {
  const router = useRouter();
  const { colors, spacing, radii, nutrition } = useTheme();
  const { t, localeTag } = useTranslation();
  const haptics = useHaptics();
  const toast = useToast();
  const addHydration = useAddHydration();
  const today = todayISO();
  const [selectedDate, setSelectedDate] = useState(today);
  const profile = useAppStore((state) => state.profile);
  const auth = useAppStore((state) => state.auth);
  const preferences = useAppStore((state) => state.preferences);
  const onboarding = useAppStore((state) => state.onboarding);
  const units = preferences.units;
  const personalization = usePersonalizationContext();
  const dashboardConfig = useMemo(() => getDashboardConfiguration(personalization), [personalization]);
  const personalizedFoods = useMemo(
    () => filterFoodsByPreferences(FOOD_CATALOG, personalization),
    [personalization],
  );
  const { data: dashboard, isLoading, isError, refetch, isRefetching } = useDashboard(selectedDate);
  const { data: achievements } = useAchievements();

  useEffect(() => {
    trackEvent('dashboard_first_view', { surface: 'home' });
    if (auth.mode === 'account' && !auth.isDemo && !auth.isGuest) {
      void flushAccountSyncQueue().catch(() => undefined);
    }
  }, [auth.isDemo, auth.isGuest, auth.mode]);

  const greetingName = useMemo(() => {
    if (dashboardConfig.greetingName && dashboardConfig.greetingName !== 'friend') {
      return dashboardConfig.greetingName;
    }
    const preferred = profile.preferredName ?? profile.displayName;
    return preferred && preferred !== 'Friend' ? preferred.split(' ')[0]! : 'friend';
  }, [dashboardConfig.greetingName, profile.displayName, profile.preferredName]);
  const hijriDate = useMemo(() => {
    if (!preferences.hijriDateEnabled) return '';
    return formatHijriDate(new Date(`${selectedDate}T12:00:00`), profile.hijriOffsetDays, localeTag);
  }, [localeTag, preferences.hijriDateEnabled, profile.hijriOffsetDays, selectedDate]);

  const mealSuggestion = useMemo(() => {
    const topFood = personalizedFoods[0];
    if (!topFood) return MEAL_SUGGESTIONS[0]!;
    const estimatedCalories = Math.round((topFood.per100g.calories * topFood.servingGrams) / 100);
    return {
      title: topFood.name,
      foodIds: [topFood.id],
      estimatedCalories,
    };
  }, [personalizedFoods]);

  const completionByDate = useMemo(() => {
    const map: Record<string, boolean> = {};
    dashboard?.weekly.forEach((day) => {
      map[day.date] = day.completed;
    });
    return map;
  }, [dashboard?.weekly]);

  if (isLoading && !dashboard) {
    return (
      <AppScreen withTabBar>
        <View style={{ gap: spacing[4], paddingTop: spacing[2] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <SkeletonLoader width={132} height={28} radius={8} />
            <SkeletonLoader width={36} height={36} radius={18} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <SkeletonLoader width={52} height={52} radius={26} />
            <View style={{ flex: 1, gap: 6 }}>
              <SkeletonLoader width="45%" height={14} />
              <SkeletonLoader width="65%" height={24} />
            </View>
            <SkeletonLoader width={74} height={44} radius={14} />
          </View>
          <SkeletonLoader height={80} radius={16} />
          <SkeletonLoader height={196} radius={24} />
          <SkeletonLoader height={72} radius={20} />
          <SkeletonLoader height={72} radius={20} />
          <SkeletonLoader height={178} radius={24} />
        </View>
      </AppScreen>
    );
  }

  if (isError || !dashboard) {
    return (
      <AppScreen withTabBar>
        <ErrorState onRetry={() => void refetch()} />
      </AppScreen>
    );
  }

  const targets = dashboard.targets;
  const weeklyCompleted = dashboard.weekly.filter((day) => day.completed).length;
  const consistency = Math.round((weeklyCompleted / 7) * 100);
  const prayerVisible = dashboardConfig.visibleSections.prayer && Boolean(dashboard.prayerSchedule);
  const mealForQuickLog = nextMealType();
  const streakDays = dashboard.streakDays ?? 0;
  const avoidAutomatedTargets =
    personalization.profile.constraints.avoidAutomatedTargets ||
    personalization.profile.dietaryRestrictions.avoidAutomatedTargets ||
    personalization.profile.constraints.hasProfessionalGuidance;
  const showTargets = !dashboardConfig.isMinor && !avoidAutomatedTargets;
  const topCuisine = personalization.profile.cuisine.selected[0];
  const goalLabel = GOAL_OPTIONS.find((option) => option.value === personalization.profile.fitnessGoal.primary)?.label;
  const planChips = [
    goalLabel,
    `${dashboardConfig.workoutAvailability.workoutsPerWeek}×/week`,
    topCuisine,
    dashboardConfig.ramadanEnabled ? 'Ramadan mode' : null,
    prayerVisible ? 'Prayer-aware' : null,
    personalization.profile.notification.enabled ? 'Reminders on' : null,
  ].filter((value): value is string => Boolean(value));
  const hasAnyData =
    dashboard.meals.length > 0 ||
    dashboard.hydrationMl > 0 ||
    Boolean(dashboard.activity) ||
    dashboard.workoutCompleted;

  // Dedicated Ramadan dashboard (reference image 1, left screen).
  if (dashboardConfig.ramadanEnabled && dashboard.ramadanOverview) {
    return (
      <AppScreen
        withTabBar
        padded={false}
        background={colors.background}
        refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor={colors.accent} />}
      >
        <OfflineBanner style={{ marginHorizontal: 16 }} />
        <RamadanHomeDashboard dashboard={dashboard} date={selectedDate} unread={dashboard.unreadNotifications} />
      </AppScreen>
    );
  }

  const quickActions = (
    <View style={{ flexDirection: 'row', gap: 4, marginVertical: 2 }}>
      <QuickAction
        tint={colors.primary}
        icon={ScanLine}
        label={t('dashboard.quickScan')}
        onPress={() => {
          haptics.light();
          router.push('/scanner');
        }}
      />
      <QuickAction
        tint={nutrition.carbohydrates}
        icon={Plus}
        label={t('dashboard.quickLog')}
        onPress={() => {
          haptics.light();
          router.push(`/nutrition/food-search?mealType=${mealForQuickLog}&date=${selectedDate}` as never);
        }}
      />
      <QuickAction
        tint={nutrition.water}
        icon={Droplets}
        label={t('dashboard.quickWater')}
        loading={addHydration.isPending}
        onPress={() => {
          haptics.light();
          addHydration.mutate(
            { amountMl: 250, localDate: selectedDate },
            {
              onSuccess: () => {
                haptics.success();
                toast.showToast('+250 ml water logged', { variant: 'success' });
              },
              onError: (error) =>
                toast.showToast(error instanceof Error ? error.message : 'Could not log water.', { variant: 'error' }),
            },
          );
        }}
      />
      <QuickAction
        tint={nutrition.fat}
        icon={Dumbbell}
        label={t('dashboard.quickWorkout')}
        onPress={() => {
          haptics.light();
          if (dashboard.todayWorkout) router.push(`/fitness/workout/${dashboard.todayWorkout.id}` as never);
          else router.push('/fitness');
        }}
      />
    </View>
  );

  const nutritionCard = showTargets ? (
    <NutritionHeroCard
      consumed={dashboard.nutrition.calories}
      target={targets.dailyCalorieTarget}
      remaining={dashboard.remainingCalories}
      proteinG={dashboard.nutrition.proteinG}
      proteinTargetG={targets.proteinTargetG}
      carbsG={dashboard.nutrition.carbsG}
      carbTargetG={targets.carbTargetG}
      fatG={dashboard.nutrition.fatG}
      fatTargetG={targets.fatTargetG}
      title="Nutrition"
      subtitle={dashboardConfig.showDemoTargets ? 'Demo targets' : 'Your targets'}
      onPress={() => router.push('/nutrition')}
    />
  ) : (
    <AppCard variant="default" padding={spacing[4]} onPress={() => router.push('/nutrition')}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <AppText variant="cardTitle" weight="bold">
          Nutrition
        </AppText>
        <AppText variant="caption" tone="secondary">
          General tracking
        </AppText>
      </View>
      <AppText variant="section" weight="extrabold" tabular style={{ marginTop: spacing[2] }}>
        {dashboard.nutrition.calories} kcal logged
      </AppText>
      <AppText variant="supporting" tone="secondary" style={{ marginTop: 4 }}>
        {dashboardConfig.isMinor
          ? 'General food logging only — no restrictive calorie or weight-loss targets for under-18s.'
          : 'Automated nutrition targets are hidden based on your preferences. Keep tracking what is useful for you.'}
      </AppText>
      <View style={{ flexDirection: 'row', gap: spacing[4], marginTop: spacing[3] }}>
        <AppText variant="caption" tone="secondary">Protein {dashboard.nutrition.proteinG} g</AppText>
        <AppText variant="caption" tone="secondary">Carbs {dashboard.nutrition.carbsG} g</AppText>
        <AppText variant="caption" tone="secondary">Fat {dashboard.nutrition.fatG} g</AppText>
      </View>
    </AppCard>
  );

  const prayerCard = prayerVisible && dashboard.prayerSchedule ? (
    <PrayerTimeCard schedule={dashboard.prayerSchedule} visible={prayerVisible} />
  ) : null;

  const workoutCard = dashboard.todayWorkout ? (
    <WorkoutHeroCard
      workout={dashboard.todayWorkout}
      label="Today's workout"
      completed={dashboard.workoutCompleted}
      onPress={() => router.push(`/fitness/workout/${dashboard.todayWorkout!.id}` as never)}
      onStart={() => router.push(`/fitness/active/${dashboard.todayWorkout!.id}` as never)}
    />
  ) : (
    <AppCard variant="default" padding={spacing[5]}>
      <AppText variant="cardTitle">{t('dashboard.noWorkout')}</AppText>
      <AppText variant="supporting" tone="secondary" style={{ marginTop: 4 }}>
        {t('dashboard.restDay')}
      </AppText>
      <AppButton label="Browse workouts" variant="secondary" size="sm" onPress={() => router.push('/fitness')} style={{ marginTop: spacing[4] }} />
    </AppCard>
  );

  const hydrationCard = <HydrationRow date={selectedDate} currentMl={dashboard.hydrationMl} targetMl={dashboard.hydrationTargetMl} />;

  const coachCard = (
    <AICoachCard
      personalityId="maryam"
      previewText={
        showTargets
          ? `You have ${dashboard.remainingCalories} kcal left today and ${formatVolume(Math.max(0, dashboard.hydrationTargetMl - dashboard.hydrationMl), units)} of water to go. Want a Suhoor idea or a 20-minute home session?`
          : 'Want a balanced halal meal idea or a short, gentle session that fits your day? Explore the coach preview.'
      }
      onPress={() => router.push('/coach')}
    />
  );

  const activityCard = (
    <DailySummaryCard
      activity={dashboard.activity}
      sleep={dashboard.sleep}
      weightKg={dashboardConfig.visibleSections.weightFocus ? dashboard.weightKg : undefined}
      units={units}
    />
  );

  const weeklyCard = (
    <AppCard variant="default" padding={spacing[4]}>
      <SectionHeader title="Weekly activity" actionLabel={t('dashboard.viewProgress')} onAction={() => router.push('/progress')} style={{ marginBottom: spacing[3] }} />
      <WeeklyBarChart
        data={dashboard.weekly.map((day) => ({
          label: day.dayLabel.slice(0, 1),
          value: day.workoutMinutes,
          target: 30,
          highlighted: day.isToday,
        }))}
        height={104}
        unit="min"
        accessibilityLabel={`Weekly activity minutes: ${dashboard.weekly.map((day) => `${day.dayLabel} ${day.workoutMinutes}`).join(', ')}`}
      />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing[3] }}>
        <View>
          <AppText variant="dataLabel" weight="semibold">
            {weeklyCompleted} of 7 days active
          </AppText>
          <AppText variant="caption" tone="secondary">
            Weekly consistency {consistency}%
          </AppText>
        </View>
        <View style={{ flexDirection: 'row', gap: 5 }}>
          {dashboard.weekly.map((day) => (
            <View
              key={day.date}
              style={{
                width: 8,
                height: 8,
                borderRadius: 4,
                backgroundColor: day.completed ? colors.primary : colors.surfaceSecondary,
              }}
            />
          ))}
        </View>
      </View>
    </AppCard>
  );

  const cardRenderers: Record<string, React.ReactNode> = {
    nutrition: nutritionCard,
    quickActions,
    prayer: prayerCard,
    workout: workoutCard,
    hydration: hydrationCard,
    coach: coachCard,
    activity: activityCard,
    weekly: weeklyCard,
  };

  const unlockedAchievement = (achievements ?? [])
    .filter((item) => item.progress.unlockedAt)
    .sort((a, b) => (b.progress.unlockedAt ?? '').localeCompare(a.progress.unlockedAt ?? ''))[0];
  const fallbackAchievement = achievements?.[0];
  const featuredAchievement = unlockedAchievement ?? fallbackAchievement;

  return (
    <AppScreen
      withTabBar
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor={colors.primary} />}
    >
      <OfflineBanner />
      <View style={styles.header}>
        <PressableScale onPress={() => router.push('/profile')} accessibilityLabel="Open profile">
          <AppAvatar name={profile.displayName} size={48} color={profile.avatarColor} />
        </PressableScale>
        <View style={{ flex: 1, marginLeft: 12 }} accessible accessibilityLabel={`Assalamu Alaikum, ${greetingName}`}>
          <AppText variant="caption" weight="medium" tone="secondary">Salaam,</AppText>
          <AppText variant="title" weight="extrabold" numberOfLines={1} adjustsFontSizeToFit style={styles.name}>
            {greetingName}
          </AppText>
        </View>
        <View accessible accessibilityLabel={`${streakDays} day streak`} style={[styles.streak, { backgroundColor: colors.warning + '16' }]}>
          <AppIcon icon={Flame} size={17} color={colors.warning} />
          <AppText variant="dataLabel" weight="bold">{streakDays}d</AppText>
        </View>
        <IconButton icon={SlidersHorizontal} accessibilityLabel="Customize dashboard" variant="ghost"
          onPress={() => router.push('/dashboard/customize')} />
        <IconButton icon={Bell} iconSize={22} variant="ghost" badge={dashboard.unreadNotifications}
          accessibilityLabel={dashboard.unreadNotifications ? `Notifications, ${dashboard.unreadNotifications} unread` : 'Notifications'}
          onPress={() => { haptics.light(); router.push('/notifications'); }} />
      </View>

      <DateStrip
        heading={formatDateLong(selectedDate, localeTag)}
        subheading={hijriDate ? `${hijriDate} · sample Hijri date` : undefined}
        selectedDate={selectedDate}
        onSelectDate={setSelectedDate}
        weekStartsOn={preferences.weekStartsOn}
        completionByDate={completionByDate}
        style={{ marginBottom: spacing[3] }}
      />

      {planChips.length > 0 ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: spacing[4] }}>
          {planChips.map((label) => (
            <Badge key={label} label={label} tone="primary" />
          ))}
        </View>
      ) : null}

      {auth.mode === 'guest' ? (
        <AppCard variant="inset" padding={spacing[3]} style={{ marginBottom: spacing[4], flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
          <View style={{ flex: 1 }}>
            <AppText variant="label" weight="semibold">
              Exploring as a guest
            </AppText>
            <AppText variant="caption" tone="secondary">
              Your logs stay on this device. Create an account to transfer and keep them.
            </AppText>
          </View>
          <AppButton label="Save progress" size="sm" variant="secondary" onPress={() => router.push('/(auth)/sign-up')} />
        </AppCard>
      ) : null}

      {!hasAnyData ? (
        <AppCard variant="inset" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
          <AppText variant="cardTitle" weight="bold" style={{ fontSize: 16 }}>
            Your first day starts here
          </AppText>
          <AppText variant="supporting" tone="secondary" style={{ marginTop: 4 }}>
            No fake history or demo records are shown for your account. Log one meal, add a glass of water or begin a short session — your dashboard fills from your own records.
          </AppText>
          <View style={{ flexDirection: 'row', gap: spacing[2], marginTop: spacing[3] }}>
            <AppButton
              label="Log a meal"
              size="sm"
              variant="secondary"
              onPress={() => router.push(`/nutrition/food-search?mealType=${mealForQuickLog}&date=${selectedDate}` as never)}
              style={{ flex: 1 }}
            />
            <AppButton
              label="Add water"
              size="sm"
              variant="secondary"
              onPress={() =>
                addHydration.mutate(
                  { amountMl: 250, localDate: selectedDate },
                  { onSuccess: () => haptics.success() },
                )
              }
              loading={addHydration.isPending}
              style={{ flex: 1 }}
            />
          </View>
          {dashboardConfig.guidanceNotes[0] ? (
            <AppText variant="caption" tone="muted" style={{ marginTop: spacing[3] }}>
              {dashboardConfig.guidanceNotes[0]}
            </AppText>
          ) : null}
        </AppCard>
      ) : null}

      <View style={{ gap: spacing[4] }}>
        {preferences.dashboardLayout
          .filter((card) => card.visible)
          .filter((card) => card.id !== 'prayer' || dashboardConfig.visibleSections.prayer)
          .map((card) => (
            <View key={card.id}>{cardRenderers[card.id] ?? null}</View>
          ))}
      </View>

      <View style={{ marginTop: spacing[6] }}>
        <SectionHeader title="More for today" style={{ marginBottom: spacing[3] }} />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 12, paddingRight: 8 }}
          style={{ marginHorizontal: -spacing[5], paddingLeft: spacing[5] }}
        >
          <PressableScale
            onPress={() => router.push(`/nutrition/food-search?mealType=${mealForQuickLog}&date=${selectedDate}` as never)}
            accessibilityRole="button"
            accessibilityLabel={`Upcoming meal idea: ${mealSuggestion.title}`}
            style={{
              width: 238,
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth: 1,
              borderRadius: radii.card,
              padding: 12,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
            }}
          >
            <FoodPhoto foodId={mealSuggestion.foodIds[0]} size={56} radius={14} />
            <View style={{ flex: 1 }}>
              <AppText variant="caption" tone="secondary" weight="medium">
                Upcoming · {MEAL_TYPE_META[mealForQuickLog].label}
              </AppText>
              <AppText variant="cardTitle" weight="bold" numberOfLines={2} style={{ fontSize: 15, lineHeight: 20, marginTop: 1 }}>
                {mealSuggestion.title}
              </AppText>
              <AppText variant="caption" tone="muted">
                Sample idea · ~{mealSuggestion.estimatedCalories} kcal · matched to your preferences
              </AppText>
            </View>
            <AppIcon icon={ChevronRight} size={17} color={colors.textMuted} />
          </PressableScale>

          {featuredAchievement ? (
            <PressableScale
              onPress={() => router.push('/progress/achievements')}
              accessibilityRole="button"
              accessibilityLabel={`Recent achievement: ${featuredAchievement.achievement.title}`}
              style={{
                width: 238,
                backgroundColor: colors.surface,
                borderColor: colors.border,
                borderWidth: 1,
                borderRadius: radii.card,
                padding: 12,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
              }}
            >
              <AchievementBadgeArt
                icon={Flame}
                unlocked={Boolean(unlockedAchievement)}
                size={52}
                color={colors.primary}
              />
              <View style={{ flex: 1 }}>
                <AppText variant="caption" tone="secondary" weight="medium">
                  Recent achievement
                </AppText>
                <AppText variant="cardTitle" weight="bold" numberOfLines={2} style={{ fontSize: 15, lineHeight: 20, marginTop: 1 }}>
                  {featuredAchievement.achievement.title}
                </AppText>
                <AppText variant="caption" tone="muted" numberOfLines={1}>
                  {unlockedAchievement ? 'Unlocked locally' : `${featuredAchievement.progress.progress} / ${featuredAchievement.progress.target} progress`}
                </AppText>
              </View>
              <AppIcon icon={ChevronRight} size={17} color={colors.textMuted} />
            </PressableScale>
          ) : null}
        </ScrollView>
      </View>

      <View style={{ marginTop: spacing[5], marginBottom: spacing[4] }}>
        <AppText variant="caption" tone="muted" align="center">
          {dashboardConfig.showDemoTargets
            ? 'Sunnah Fit · Demonstration targets and sample food estimates · Not medical advice.'
            : 'Sunnah Fit · Personalized from your preferences · Not medical advice.'}
        </AppText>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', marginTop: 6, marginBottom: 20, marginRight: -8 },
  name: { fontSize: 25, lineHeight: 31, letterSpacing: -0.9 },
  streak: { flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 20, paddingVertical: 7, paddingHorizontal: 10, marginRight: 6 },
  actionIcon: { width: 52, height: 52, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
});
