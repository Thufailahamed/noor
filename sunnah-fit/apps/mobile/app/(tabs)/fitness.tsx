import React, { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Award,
  BarChart3,
  Bookmark,
  ChevronRight,
  Clock,
  Dumbbell,
  History,
  Layers,
  ListPlus,
  Moon,
  Play,
  SlidersHorizontal,
  Sparkles,
  Timer,
  Wrench,
  type LucideIcon,
} from 'lucide-react-native';
import {
  EQUIPMENT_OPTIONS,
  MUSCLE_GROUPS,
  WORKOUT_BY_ID,
  WORKOUT_CATALOG,
  WORKOUT_PROGRAM_CATALOG,
  addDays,
  formatDuration,
  type Equipment,
  type FitnessExperience,
} from '@sunnahfit/shared';
import { filterWorkouts, getElapsedWorkoutSeconds, type WorkoutFilters } from '@sunnahfit/fitness';
import { useTheme } from '@/theme';
import { useAppStore } from '@/stores/useAppStore';
import { useWorkoutStore } from '@/stores/useWorkoutStore';
import { useTranslation } from '@/hooks/useTranslation';
import { useDashboard, useWorkoutSessions, todayISO } from '@/hooks/queries';
import { useNow } from '@/hooks/useNow';
import { useHaptics } from '@/hooks/useHaptics';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard, SectionHeader } from '@/components/ui/AppCard';
import { Chip } from '@/components/ui/Badge';
import { PressableScale } from '@/components/ui/PressableScale';
import { AppIcon } from '@/components/ui/AppIcon';
import { PhotoHero, WorkoutPhoto } from '@/components/ui/Photo';
import { BrandHeader } from '@/components/navigation/BrandHeader';
import { WorkoutCard } from '@/components/cards/WorkoutCard';
import { workoutCategoryLabel } from '@/components/cards/WorkoutHeroCard';
import { BottomSheet } from '@/components/feedback/BottomSheet';
import { ErrorState, OfflineBanner, SkeletonLoader } from '@/components/feedback';

const QUICK_LINKS: Array<{ label: string; href: string; icon: LucideIcon }> = [
  { label: 'Programs', href: '/fitness/programs', icon: Layers },
  { label: 'Exercises', href: '/fitness/exercises', icon: Dumbbell },
  { label: 'Muscle groups', href: '/fitness/muscle-groups', icon: Wrench },
  { label: 'History', href: '/fitness/history', icon: History },
  { label: 'Saved', href: '/fitness/saved', icon: Bookmark },
  { label: 'Builder', href: '/fitness/builder', icon: ListPlus },
  { label: 'Records', href: '/fitness/records', icon: Award },
];

type CategoryFilter = 'all' | 'strength' | 'cardio' | 'mobility' | 'home' | 'gym' | 'ramadan';

const CATEGORY_FILTERS: Array<{ value: CategoryFilter; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'strength', label: 'Strength' },
  { value: 'cardio', label: 'Cardio' },
  { value: 'mobility', label: 'Mobility' },
  { value: 'home', label: 'Home' },
  { value: 'gym', label: 'Gym' },
  { value: 'ramadan', label: 'Ramadan' },
];

export default function FitnessScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, spacing, radii } = useTheme();
  const { t } = useTranslation();
  const haptics = useHaptics();
  const today = todayISO();
  const goals = useAppStore((state) => state.goals);
  const ramadanMode = useAppStore((state) => state.preferences.ramadanModeEnabled);
  const { data: sessions, isLoading, isError, refetch, isRefetching } = useWorkoutSessions();
  const { data: dashboard } = useDashboard(today);
  const activeSession = useWorkoutStore((state) => state.session);
  const startedAtMs = useWorkoutStore((state) => state.startedAtMs);
  const pausedAtMs = useWorkoutStore((state) => state.pausedAtMs);
  const totalPausedMs = useWorkoutStore((state) => state.totalPausedMs);
  const now = useNow(30_000);

  const [category, setCategory] = useState<CategoryFilter>('all');
  const [duration, setDuration] = useState<NonNullable<WorkoutFilters['duration']>>('all');
  const [level, setLevel] = useState<'all' | FitnessExperience>('all');
  const [location, setLocation] = useState<'all' | 'home' | 'gym' | 'outdoors'>('all');
  const [equipment, setEquipment] = useState<'all' | Equipment>('all');
  const [filtersOpen, setFiltersOpen] = useState(false);

  const weekStart = addDays(today, -6);
  const completedThisWeek = useMemo(
    () =>
      (sessions ?? []).filter(
        (session) => session.status === 'completed' && session.localDate >= weekStart && session.localDate <= today,
      ),
    [sessions, today, weekStart],
  );
  const lastCompleted = useMemo(
    () => (sessions ?? []).find((session) => session.status === 'completed'),
    [sessions],
  );
  const recommended = (
    ramadanMode
      ? WORKOUT_BY_ID['workout_ramadan_mobility'] ?? WORKOUT_CATALOG[0]
      : WORKOUT_BY_ID['workout_full_body_foundation'] ?? WORKOUT_CATALOG[0]
  )!;

  const filtered = useMemo(() => {
    const base = filterWorkouts(WORKOUT_CATALOG, { duration, level, location, equipment });
    if (category === 'all') return base;
    return base.filter((workout) => {
      const tags = workout.tags ?? [];
      if (category === 'strength') return tags.includes('strength') || tags.includes('full_body') || tags.includes('upper_body') || tags.includes('lower_body') || ['strength', 'upper', 'lower'].includes(workout.coverKey);
      if (category === 'cardio') return tags.includes('cardio') || tags.includes('express') || workout.coverKey === 'express';
      if (category === 'mobility') return tags.includes('mobility') || tags.includes('low_impact') || workout.coverKey === 'mobility';
      if (category === 'home') return workout.location === 'home';
      if (category === 'gym') return workout.location === 'gym';
      if (category === 'ramadan') return workout.isRamadan;
      return true;
    });
  }, [category, duration, equipment, level, location]);

  const quickWorkouts = useMemo(
    () => WORKOUT_CATALOG.filter((workout) => workout.estimatedMinutes <= 20 || workout.tags.includes('express')).slice(0, 5),
    [],
  );
  const equipmentFree = useMemo(
    () => WORKOUT_CATALOG.filter((workout) => workout.equipment.includes('none')).slice(0, 5),
    [],
  );

  const activeFilterCount = [duration !== 'all', level !== 'all', location !== 'all', equipment !== 'all'].filter(Boolean).length;
  const resetFilters = () => {
    setCategory('all');
    setDuration('all');
    setLevel('all');
    setLocation('all');
    setEquipment('all');
  };

  if (isError && !sessions) {
    return (
      <AppScreen withTabBar>
        <ErrorState onRetry={() => void refetch()} />
      </AppScreen>
    );
  }

  const lime = colors.accent;
  const darkOnLime = colors.onAccent;
  const heroTitle = recommended.title;

  return (
    <AppScreen
      withTabBar
      padded={false}
      edges={[]}
      background={colors.background}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor={colors.primary} />}
    >
      <PhotoHero
        photoKey="fitnessHero"
        height={378}
        radius={0}
        contentPosition="center"
        overlayColors={['rgba(3, 15, 11, 0.72)', 'rgba(3, 15, 11, 0.18)', 'rgba(3, 15, 11, 0.95)']}
        overlayLocations={[0, 0.42, 1]}
        accessibilityLabel="Athletic man training with a dumbbell in a dark gym"
      >
        <View style={{ flex: 1, paddingTop: insets.top + 8, paddingHorizontal: 20, paddingBottom: 38 }}>
          <BrandHeader
            tone="light"
            unread={dashboard?.unreadNotifications ?? 0}
            style={{ marginBottom: 0 }}
          />
          <View style={{ flex: 1 }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
            <AppText variant="caption" weight="semibold" color={lime} style={{ letterSpacing: 0.3 }}>
              {workoutCategoryLabel(recommended)}
            </AppText>
            <View style={{ width: 3, height: 3, borderRadius: 2, backgroundColor: 'rgba(245,248,246,0.55)' }} />
            <AppText variant="caption" weight="medium" color="rgba(245,248,246,0.82)">
              {completedThisWeek.length} of {goals.weeklyWorkoutTarget} this week
            </AppText>
          </View>
          <AppText
            variant="displayCompact"
            weight="extrabold"
            color="#F5F8F6"
            numberOfLines={2}
            style={{ fontSize: 36, lineHeight: 40, letterSpacing: -1.1 }}
          >
            {heroTitle}
          </AppText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 8, marginBottom: 14, flexWrap: 'wrap' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <AppIcon icon={Clock} size={15} color="rgba(245,248,246,0.9)" />
              <AppText variant="supporting" weight="medium" color="#F5F8F6">
                {recommended.estimatedMinutes} min
              </AppText>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <AppIcon icon={BarChart3} size={15} color="rgba(245,248,246,0.9)" />
              <AppText variant="supporting" weight="medium" color="#F5F8F6" style={{ textTransform: 'capitalize' }}>
                {recommended.level}
              </AppText>
            </View>
            {dashboard?.streakDays ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(208,250,115,0.16)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 }}>
                <AppIcon icon={Sparkles} size={12} color={lime} />
                <AppText variant="caption" weight="semibold" color={lime} style={{ fontSize: 11 }}>
                  {dashboard.streakDays}-day streak
                </AppText>
              </View>
            ) : null}
          </View>
          <PressableScale
            onPress={() => {
              haptics.medium();
              router.push(`/fitness/active/${recommended.id}` as never);
            }}
            accessibilityRole="button"
            accessibilityLabel={`Start workout: ${recommended.title}`}
            pressedScale={0.96}
            style={{
              alignSelf: 'flex-start',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              height: 50,
              paddingHorizontal: 22,
              borderRadius: 16,
              backgroundColor: lime,
            }}
          >
            <AppIcon icon={Play} size={18} color={darkOnLime} strokeWidth={2.4} />
            <AppText variant="bodyLarge" weight="bold" color={darkOnLime} style={{ fontSize: 16 }}>
              Start workout
            </AppText>
          </PressableScale>
        </View>
      </PhotoHero>

      <View
        style={{
          marginTop: -24,
          backgroundColor: colors.background,
          borderTopLeftRadius: 28,
          borderTopRightRadius: 28,
          paddingTop: 20,
          paddingHorizontal: 20,
          paddingBottom: 8,
        }}
      >
        <OfflineBanner />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingRight: 8 }}
          style={{ marginBottom: 16 }}
        >
          {CATEGORY_FILTERS.map((item) => (
            <Chip
              key={item.value}
              label={item.label}
              selected={category === item.value}
              onPress={() => {
                haptics.light();
                setCategory(item.value);
              }}
            />
          ))}
          <PressableScale
            onPress={() => {
              haptics.light();
              setFiltersOpen(true);
            }}
            accessibilityRole="button"
            accessibilityLabel={`Open workout filters${activeFilterCount ? `, ${activeFilterCount} active` : ''}`}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              minHeight: 40,
              paddingHorizontal: 12,
              borderRadius: radii.pill,
              backgroundColor: activeFilterCount ? colors.primarySoft : colors.surfaceSecondary,
            }}
          >
            <AppIcon icon={SlidersHorizontal} size={14} color={activeFilterCount ? colors.primaryDark : colors.textSecondary} />
            <AppText variant="label" weight="semibold" tone={activeFilterCount ? 'primary' : 'secondary'} style={{ fontSize: 13 }}>
              Filters{activeFilterCount ? ` (${activeFilterCount})` : ''}
            </AppText>
          </PressableScale>
        </ScrollView>

        {activeSession && activeSession.workoutId ? (
          <AppCard variant="default" padding={12} style={{ marginBottom: 16 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <WorkoutPhoto
                workout={WORKOUT_BY_ID[activeSession.workoutId] ?? recommended}
                width={64}
                height={64}
                radius={14}
              />
              <View style={{ flex: 1, minWidth: 0 }}>
                <AppText variant="caption" weight="semibold" color={colors.primary}>
                  Continue training
                </AppText>
                <AppText variant="cardTitle" weight="bold" numberOfLines={1} style={{ fontSize: 16 }}>
                  {activeSession.workoutTitle}
                </AppText>
                <AppText variant="caption" tone="secondary" tabular>
                  {formatDuration(getElapsedWorkoutSeconds(startedAtMs ?? now, now, pausedAtMs, totalPausedMs))} elapsed · saved locally
                </AppText>
              </View>
              <AppButton
                label="Resume"
                icon={Play}
                size="sm"
                fullWidth={false}
                onPress={() => router.push(`/fitness/active/${activeSession.workoutId}` as never)}
              />
            </View>
          </AppCard>
        ) : lastCompleted && lastCompleted.workoutId ? (
          <AppCard variant="default" padding={12} style={{ marginBottom: 16 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <WorkoutPhoto
                workout={WORKOUT_BY_ID[lastCompleted.workoutId] ?? recommended}
                width={64}
                height={64}
                radius={14}
              />
              <View style={{ flex: 1, minWidth: 0 }}>
                <AppText variant="caption" weight="semibold" tone="secondary">
                  Continue training
                </AppText>
                <AppText variant="cardTitle" weight="bold" numberOfLines={2} style={{ fontSize: 16, lineHeight: 21 }}>
                  {lastCompleted.workoutTitle}
                </AppText>
                <AppText variant="caption" tone="secondary" numberOfLines={1}>
                  Last completed session
                </AppText>
              </View>
              <AppButton
                label="Repeat"
                icon={Timer}
                size="sm"
                variant="secondary"
                fullWidth={false}
                onPress={() => router.push(`/fitness/active/${lastCompleted.workoutId}` as never)}
              />
            </View>
          </AppCard>
        ) : null}

        <SectionHeader
          title={category === 'all' && activeFilterCount === 0 ? 'Recommended for you' : `${filtered.length} workout${filtered.length === 1 ? '' : 's'}`}
          subtitle={
            category === 'all' && activeFilterCount === 0
              ? `Matched to your ${ramadanMode ? 'Ramadan' : 'home'} setup and level`
              : `Filtered by ${CATEGORY_FILTERS.find((item) => item.value === category)?.label ?? 'All'}${activeFilterCount ? ' + advanced filters' : ''}`
          }
          actionLabel={category !== 'all' || activeFilterCount > 0 ? 'Reset' : undefined}
          onAction={category !== 'all' || activeFilterCount > 0 ? resetFilters : undefined}
          style={{ marginBottom: spacing[3] }}
        />

        {isLoading && !sessions ? (
          <View style={{ gap: 12, marginBottom: 24 }}>
            {[0, 1, 2].map((index) => (
              <SkeletonLoader key={index} height={104} radius={20} />
            ))}
          </View>
        ) : filtered.length === 0 ? (
          <AppCard variant="default" padding={spacing[5]} style={{ marginBottom: 24, alignItems: 'center', gap: spacing[3] }}>
            <View style={{ width: 52, height: 52, borderRadius: 18, backgroundColor: colors.surfaceSecondary, alignItems: 'center', justifyContent: 'center' }}>
              <AppIcon icon={Sparkles} size={24} color={colors.primary} />
            </View>
            <AppText variant="cardTitle" weight="bold">
              No workouts match these filters
            </AppText>
            <AppText variant="supporting" tone="secondary" align="center">
              Clear a filter or choose another combination.
            </AppText>
            <AppButton label="Clear filters" variant="secondary" size="sm" fullWidth={false} onPress={resetFilters} />
          </AppCard>
        ) : (
          <View style={{ gap: 10, marginBottom: 24 }}>
            {filtered.map((workout) => (
              <WorkoutCard
                key={workout.id}
                workout={workout}
                onPress={() => router.push(`/fitness/workout/${workout.id}` as never)}
              />
            ))}
          </View>
        )}

        <SectionHeader
          title={t('fitness.programs')}
          subtitle="Structured plans to keep you consistent"
          actionLabel={t('common.seeAll')}
          onAction={() => router.push('/fitness/programs')}
          style={{ marginBottom: spacing[3] }}
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 12, paddingRight: 12 }}
          style={{ marginHorizontal: -20, paddingLeft: 20, marginBottom: 24 }}
        >
          {WORKOUT_PROGRAM_CATALOG.map((program) => {
            const firstWorkout = WORKOUT_BY_ID[program.workoutIds[0] ?? ''];
            if (!firstWorkout) return null;
            return (
              <WorkoutCard
                key={program.id}
                workout={{
                  ...firstWorkout,
                  id: program.workoutIds[0]!,
                  title: program.title,
                  coverKey: program.coverKey,
                  isRamadan: program.isRamadan,
                  level: program.level,
                  location: program.location,
                }}
                variant="compact"
                onPress={() => router.push(`/fitness/program/${program.id}` as never)}
              />
            );
          })}
        </ScrollView>

        <SectionHeader
          title="Quick workouts"
          subtitle="Short sessions for busy days"
          style={{ marginBottom: spacing[3] }}
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 12, paddingRight: 12 }}
          style={{ marginHorizontal: -20, paddingLeft: 20, marginBottom: 24 }}
        >
          {quickWorkouts.map((workout) => (
            <WorkoutCard
              key={workout.id}
              workout={workout}
              variant="compact"
              onPress={() => router.push(`/fitness/workout/${workout.id}` as never)}
            />
          ))}
        </ScrollView>

        <SectionHeader
          title="Equipment-free"
          subtitle="Bodyweight sessions anywhere"
          style={{ marginBottom: spacing[3] }}
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 12, paddingRight: 12 }}
          style={{ marginHorizontal: -20, paddingLeft: 20, marginBottom: 24 }}
        >
          {equipmentFree.map((workout) => (
            <WorkoutCard
              key={workout.id}
              workout={workout}
              variant="compact"
              onPress={() => router.push(`/fitness/workout/${workout.id}` as never)}
            />
          ))}
        </ScrollView>

        <PressableScale
          onPress={() => router.push('/ramadan/workouts')}
          accessibilityRole="button"
          accessibilityLabel="Ramadan training. Gentle movement for fasting days. View Ramadan workouts."
          style={{ borderRadius: radii.feature, overflow: 'hidden', marginBottom: 24, height: 126 }}
        >
          <WorkoutPhoto photoKey="workoutMobility" width="100%" height={126} radius={radii.feature} />
          <View style={{ ...StyleSheet.absoluteFill, backgroundColor: 'rgba(4, 20, 15, 0.58)', padding: 16, justifyContent: 'space-between' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <AppIcon icon={Moon} size={14} color={lime} />
              <AppText variant="caption" weight="semibold" color={lime}>
                Ramadan training
              </AppText>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 12 }}>
              <View style={{ flex: 1 }}>
                <AppText variant="cardTitle" weight="bold" color="#F5F8F6" style={{ fontSize: 18, lineHeight: 23 }}>
                  Gentle movement for fasting days
                </AppText>
                <AppText variant="caption" color="rgba(245,248,246,0.82)">
                  Low-impact mobility · no guilt, rest days respected
                </AppText>
              </View>
              <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: lime, alignItems: 'center', justifyContent: 'center' }}>
                <AppIcon icon={ChevronRight} size={19} color={darkOnLime} strokeWidth={2.4} />
              </View>
            </View>
          </View>
        </PressableScale>

        <SectionHeader title="Explore" subtitle="Tools for your training" style={{ marginBottom: spacing[3] }} />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingRight: 8 }}
          style={{ marginBottom: 20 }}
        >
          {QUICK_LINKS.map((link) => (
            <PressableScale
              key={link.label}
              onPress={() => router.push(link.href as never)}
              accessibilityRole="button"
              accessibilityLabel={link.label}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
                minHeight: 42,
                paddingHorizontal: 12,
                borderRadius: radii.pill,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
              }}
            >
              <AppIcon icon={link.icon} size={15} color={colors.primary} />
              <AppText variant="label" weight="semibold">
                {link.label}
              </AppText>
            </PressableScale>
          ))}
        </ScrollView>

        <SectionHeader title="Browse by muscle group" style={{ marginBottom: spacing[3] }} />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={{ gap: 8, paddingRight: 8 }}
          style={{ marginHorizontal: -20, paddingLeft: 20, marginBottom: 24 }}
        >
          {MUSCLE_GROUPS.slice(0, 8).map((group) => (
            <PressableScale
              key={group.id}
              onPress={() => router.push(`/fitness/exercises?muscleGroup=${group.slug}` as never)}
              accessibilityRole="button"
              accessibilityLabel={`${group.name} exercises`}
              style={{
                minWidth: 108,
                minHeight: 62,
                paddingHorizontal: 12,
                paddingVertical: 10,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
                justifyContent: 'space-between',
                gap: 8,
              }}
            >
              <AppIcon icon={Dumbbell} size={16} color={colors.primary} />
              <AppText variant="label" weight="semibold" numberOfLines={1} style={{ fontSize: 12.5 }}>
                {group.name}
              </AppText>
            </PressableScale>
          ))}
        </ScrollView>

        <AppText variant="caption" tone="muted" align="center" style={{ marginBottom: 8 }}>
          Demonstration programs and estimated values. Exercise media is original placeholder art.
        </AppText>
      </View>

      <BottomSheet
        visible={filtersOpen}
        onClose={() => setFiltersOpen(false)}
        title="Workout filters"
        subtitle="Refine duration, level, location and equipment"
        footer={
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <AppButton label="Reset" variant="outline" onPress={resetFilters} style={{ flex: 1 }} />
            <AppButton label={`Show ${filtered.length} workout${filtered.length === 1 ? '' : 's'}`} onPress={() => setFiltersOpen(false)} style={{ flex: 1.5 }} />
          </View>
        }
      >
        <View style={{ gap: 18, paddingBottom: 12 }}>
          <View style={{ gap: 8 }}>
            <AppText variant="dataLabel" tone="secondary">
              Duration
            </AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 8 }}>
              {[
                { value: 'all', label: 'Any length' },
                { value: 'under20', label: '< 20 min' },
                { value: '20to30', label: '20–30 min' },
                { value: 'over30', label: '30+ min' },
              ].map((option) => (
                <Chip
                  key={option.value}
                  label={option.label}
                  selected={duration === option.value}
                  onPress={() => setDuration(option.value as NonNullable<WorkoutFilters['duration']>)}
                />
              ))}
            </ScrollView>
          </View>
          <View style={{ gap: 8 }}>
            <AppText variant="dataLabel" tone="secondary">
              Level
            </AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 8 }}>
              {[
                { value: 'all', label: 'All levels' },
                { value: 'beginner', label: 'Beginner' },
                { value: 'intermediate', label: 'Intermediate' },
                { value: 'advanced', label: 'Advanced' },
              ].map((option) => (
                <Chip
                  key={option.value}
                  label={option.label}
                  selected={level === option.value}
                  onPress={() => setLevel(option.value as 'all' | FitnessExperience)}
                />
              ))}
            </ScrollView>
          </View>
          <View style={{ gap: 8 }}>
            <AppText variant="dataLabel" tone="secondary">
              Location
            </AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 8 }}>
              {[
                { value: 'all', label: 'Anywhere' },
                { value: 'home', label: 'Home' },
                { value: 'gym', label: 'Gym' },
                { value: 'outdoors', label: 'Outdoors' },
              ].map((option) => (
                <Chip
                  key={option.value}
                  label={option.label}
                  selected={location === option.value}
                  onPress={() => setLocation(option.value as 'all' | 'home' | 'gym' | 'outdoors')}
                />
              ))}
            </ScrollView>
          </View>
          <View style={{ gap: 8 }}>
            <AppText variant="dataLabel" tone="secondary">
              Equipment
            </AppText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 8 }}>
              <Chip label="All equipment" selected={equipment === 'all'} onPress={() => setEquipment('all')} />
              {EQUIPMENT_OPTIONS.slice(0, 6).map((option) => (
                <Chip
                  key={option.value}
                  label={option.label}
                  selected={equipment === option.value}
                  onPress={() => setEquipment(option.value)}
                />
              ))}
            </ScrollView>
          </View>
        </View>
      </BottomSheet>
    </AppScreen>
  );
}
