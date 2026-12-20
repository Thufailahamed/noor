import React, { useMemo } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  CalendarDays,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Dumbbell,
  History,
  Moon,
  Settings2,
  Sparkles,
  Sunrise,
  Sunset,
  Trophy,
  type LucideIcon,
} from 'lucide-react-native';
import {
  PRAYER_SAMPLE_DISCLAIMER,
  RELIGIOUS_DATES_DISCLAIMER,
  WORKOUT_BY_ID,
  formatHijriDate,
  formatMinutes,
  formatTimeLabel,
} from '@sunnahfit/shared';
import { getRamadanOverview, getSampleRamadanPreferences } from '@sunnahfit/islamic';
import { ThemeProvider, useTheme } from '@/theme';
import { useAppStore } from '@/stores/useAppStore';
import { useDashboard, todayISO } from '@/hooks/queries';
import { useNow } from '@/hooks/useNow';
import { useToast } from '@/providers/ToastProvider';
import { useHaptics } from '@/hooks/useHaptics';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppText } from '@/components/ui/AppText';
import { AppButton, IconButton } from '@/components/ui/AppButton';
import { AppCard, SectionHeader } from '@/components/ui/AppCard';
import { Badge, StatusPill } from '@/components/ui/Badge';
import { AppIcon } from '@/components/ui/AppIcon';
import { BrandWordmark } from '@/components/brand/BrandMark';
import { PressableScale } from '@/components/ui/PressableScale';
import { WorkoutPhoto } from '@/components/ui/Photo';
import { PrayerTimeCard } from '@/components/cards/PrayerTimeCard';
import { NutritionBreakdown } from '@/components/charts/MacroProgressBar';
import { LoadingSpinner } from '@/components/feedback';
import { RamadanHero, RamadanMealCard, RamadanHydrationCard } from '@/components/ramadan';

const HUB_LINKS: Array<{ label: string; href: string; icon: LucideIcon }> = [
  { label: 'Meal planner', href: '/ramadan/meal-planner', icon: ChefHat },
  { label: 'Suhoor', href: '/ramadan/suhoor', icon: Sunrise },
  { label: 'Iftar', href: '/ramadan/iftar', icon: Sunset },
  { label: 'Workouts', href: '/ramadan/workouts', icon: Dumbbell },
  { label: 'Fasting calendar', href: '/ramadan/calendar', icon: CalendarDays },
  { label: 'Fasting history', href: '/ramadan/history', icon: History },
  { label: 'Preferences', href: '/ramadan/preferences', icon: Settings2 },
  { label: 'Progress', href: '/ramadan/progress', icon: Trophy },
  { label: 'Eid summary', href: '/ramadan/eid', icon: Sparkles },
  { label: 'Fasting hub', href: '/fasting', icon: Moon },
];

function RamadanHubContent() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors, spacing, radii } = useTheme();
  const toast = useToast();
  const haptics = useHaptics();
  const today = todayISO();
  const nowMs = useNow(30_000);
  const { data: dashboard } = useDashboard(today);
  const profile = useAppStore((state) => state.profile);
  const preferences = useAppStore((state) => state.preferences);
  const setRamadanMode = useAppStore((state) => state.setRamadanMode);

  const overview = useMemo(() => {
    if (!dashboard) return null;
    if (dashboard.ramadanOverview) return dashboard.ramadanOverview;
    return getRamadanOverview({
      now: new Date(nowMs),
      preferences: getSampleRamadanPreferences(today, profile.timezone),
      hijriOffsetDays: profile.hijriOffsetDays,
      hydrationMl: dashboard.hydrationMl,
      hydrationTargetMl: dashboard.hydrationTargetMl,
      challengeCompleted: 4,
      challengeTotal: 6,
    });
  }, [dashboard, nowMs, profile.hijriOffsetDays, profile.timezone, today]);

  if (!dashboard || !overview) {
    return (
      <AppScreen background={colors.background}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <IconButton icon={ChevronLeft} accessibilityLabel="Go back" variant="surface" onPress={() => router.back()} />
          <AppText variant="section" weight="bold" color={colors.onFeature}>
            Ramadan
          </AppText>
        </View>
        <LoadingSpinner label="Preparing your Ramadan hub…" />
      </AppScreen>
    );
  }

  const hijri = formatHijriDate(new Date(), profile.hijriOffsetDays);
  const ramadanWorkout = WORKOUT_BY_ID['workout_ramadan_mobility'];
  const enabled = preferences.ramadanModeEnabled;
  const lime = colors.accent;
  const gold = colors.gold;

  const toggleMode = () => {
    const next = !enabled;
    setRamadanMode(next);
    haptics.success();
    toast.showToast(next ? 'Ramadan mode enabled' : 'Ramadan mode disabled', { variant: 'success' });
  };

  return (
    <AppScreen
      padded={false}
      edges={[]}
      background={colors.background}
      contentContainerStyle={{ paddingBottom: 32 }}
    >
      <View style={{ paddingHorizontal: 12, paddingTop: insets.top + 8 }}>
        <RamadanHero
          dayNumber={overview.dayNumber}
          totalDays={overview.totalDays}
          suhoorEndTime={overview.preferences.suhoorEndTime}
          iftarTime={overview.preferences.iftarTime}
          greeting={profile.displayName.trim().split(/\s+/)[0] || profile.displayName}
          header={
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <PressableScale
                onPress={() => {
                  haptics.light();
                  router.back();
                }}
                accessibilityRole="button"
                accessibilityLabel="Go back"
                pressedScale={0.92}
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  backgroundColor: 'rgba(255,255,255,0.08)',
                  borderWidth: 1,
                  borderColor: 'rgba(255,255,255,0.14)',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <AppIcon icon={ChevronLeft} size={20} color="#F5F8F6" />
              </PressableScale>
              <BrandWordmark size={25} tone="light" />
              <View style={{ flex: 1 }} />
              <View
                style={{
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 999,
                  backgroundColor: 'rgba(221,181,105,0.16)',
                  borderWidth: 1,
                  borderColor: 'rgba(221,181,105,0.35)',
                }}
              >
                <AppText variant="caption" weight="semibold" color={gold} style={{ fontSize: 11 }}>
                  Sample dates
                </AppText>
              </View>
            </View>
          }
        />
      </View>

      <View style={{ paddingHorizontal: 16, paddingTop: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 12 }}>
          <View style={{ flex: 1 }}>
            <AppText variant="cardTitle" weight="bold" color={colors.onFeature} style={{ fontSize: 16 }}>
              {hijri} · sample Hijri date
            </AppText>
            <AppText variant="caption" color={colors.onFeatureMuted}>
              {enabled
                ? 'Ramadan theme and Suhoor/Iftar structure are active on Home and Nutrition.'
                : 'Ramadan mode is off. Enable it to adapt Home and Nutrition with this theme.'}
            </AppText>
          </View>
          {enabled ? <StatusPill label="Ramadan mode on" tone="premium" dot /> : <Badge label="Sample overview" tone="premium" />}
        </View>

        <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
          <AppButton
            label="Log Suhoor"
            icon={Sunrise}
            variant="secondary"
            onPress={() => router.push('/ramadan/suhoor')}
            style={{ flex: 1 }}
          />
          <AppButton
            label="Log Iftar"
            icon={Sunset}
            onPress={() => router.push('/ramadan/iftar')}
            style={{ flex: 1 }}
          />
        </View>

        <RamadanMealCard
          title="Suhoor"
          description="Balanced energy to sustain your fast"
          foodId="food_oats_dates"
          onPress={() => router.push('/ramadan/suhoor')}
        />
        <RamadanMealCard
          title="Iftar"
          description="Replenish, recover and refuel"
          foodId="food_chicken_biryani"
          onPress={() => router.push('/ramadan/iftar')}
          style={{ marginTop: 10 }}
        />

        <RamadanHydrationCard
          date={today}
          currentMl={dashboard.hydrationMl}
          targetMl={dashboard.hydrationTargetMl}
          style={{ marginTop: 12 }}
        />

        {ramadanWorkout ? (
          <PressableScale
            onPress={() => router.push(`/fitness/workout/${ramadanWorkout.id}` as never)}
            accessibilityRole="button"
            accessibilityLabel={`Suggested workout: ${ramadanWorkout.title}, ${ramadanWorkout.estimatedMinutes} minutes. View details.`}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing[3],
              backgroundColor: colors.surface,
              borderColor: colors.border,
              borderWidth: 1,
              borderRadius: radii.card,
              padding: 12,
              marginTop: 12,
            }}
          >
            <WorkoutPhoto workout={ramadanWorkout} width={80} height={70} radius={15} />
            <View style={{ flex: 1 }}>
              <AppText variant="caption" weight="medium" color={colors.onFeatureMuted}>
                Suggested workout · gentle movement
              </AppText>
              <AppText variant="cardTitle" weight="bold" color={colors.onFeature} numberOfLines={1} style={{ fontSize: 16 }}>
                {ramadanWorkout.title}
              </AppText>
              <AppText variant="caption" color={colors.onFeatureMuted}>
                {ramadanWorkout.estimatedMinutes} min · {ramadanWorkout.exercises.length} low-impact exercises
              </AppText>
            </View>
            <View style={{ flexDirection: 'row', gap: 6 }}>
              <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(208,250,115,0.14)', borderWidth: 1, borderColor: 'rgba(208,250,115,0.4)', alignItems: 'center', justifyContent: 'center' }}>
                <AppIcon icon={ChevronRight} size={17} color={lime} />
              </View>
            </View>
          </PressableScale>
        ) : null}

        <SectionHeader
          title="Your Ramadan space"
          subtitle="Everything for the month in one calm place"
          tone="inverse"
          style={{ marginTop: 24, marginBottom: 10 }}
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {HUB_LINKS.map((link) => (
            <PressableScale
              key={link.href}
              onPress={() => router.push(link.href as never)}
              accessibilityRole="button"
              accessibilityLabel={link.label}
              style={{
                width: '47.8%',
                flexGrow: 1,
                minHeight: 70,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                padding: 10,
                borderRadius: radii.card,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
              }}
            >
              <View style={{ width: 34, height: 34, borderRadius: 12, backgroundColor: 'rgba(221,181,105,0.13)', alignItems: 'center', justifyContent: 'center' }}>
                <AppIcon icon={link.icon} size={17} color={gold} />
              </View>
              <AppText variant="label" weight="semibold" color={colors.onFeature} style={{ flex: 1, fontSize: 13 }} numberOfLines={2}>
                {link.label}
              </AppText>
            </PressableScale>
          ))}
        </View>

        <SectionHeader
          title="Daily nutrition"
          subtitle="From your local diary today"
          tone="inverse"
          style={{ marginTop: 24, marginBottom: 10 }}
        />
        <AppCard variant="ramadan" padding={spacing[4]} style={{ marginBottom: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: spacing[3] }}>
            <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
              <AppText variant="section" weight="bold" color={colors.onFeature} tabular style={{ fontSize: 23 }}>
                {dashboard.nutrition.calories}
              </AppText>
              <AppText variant="supporting" color={colors.onFeatureMuted}>
                / {dashboard.targets.dailyCalorieTarget} kcal
              </AppText>
            </View>
            <Badge label="Demo target" tone="premium" />
          </View>
          <NutritionBreakdown totals={dashboard.nutrition} targets={dashboard.targets} />
          <AppButton
            label="Open nutrition"
            variant="secondary"
            size="sm"
            onPress={() => router.push('/nutrition')}
            style={{ marginTop: spacing[4] }}
          />
        </AppCard>

        {dashboard.prayerSchedule ? (
          <>
            <SectionHeader
              title="Prayer schedule"
              subtitle="Sample times for demonstration"
              tone="inverse"
              style={{ marginTop: 12, marginBottom: 10 }}
            />
            <View style={{ marginBottom: 12 }}>
              <PrayerTimeCard schedule={dashboard.prayerSchedule} />
            </View>
          </>
        ) : null}

        <SectionHeader
          title="Ramadan challenge"
          subtitle="Gentle daily goals — no points for worship"
          tone="inverse"
          style={{ marginTop: 12, marginBottom: 10 }}
        />
        <PressableScale
          onPress={() => router.push('/challenges')}
          accessibilityRole="button"
          accessibilityLabel={`Ramadan challenge, ${overview.challengeCompleted} of ${overview.challengeTotal} gentle daily goals`}
          style={{
            backgroundColor: colors.surface,
            borderColor: colors.border,
            borderWidth: 1,
            borderRadius: radii.card,
            padding: spacing[4],
            marginBottom: 12,
            gap: 10,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 38, height: 38, borderRadius: 13, backgroundColor: 'rgba(221,181,105,0.14)', alignItems: 'center', justifyContent: 'center' }}>
              <AppIcon icon={Trophy} size={19} color={gold} />
            </View>
            <View style={{ flex: 1 }}>
              <AppText variant="cardTitle" weight="bold" color={colors.onFeature} style={{ fontSize: 16 }}>
                Gentle daily goals
              </AppText>
              <AppText variant="caption" color={colors.onFeatureMuted}>
                Movement, hydration, Suhoor and meal logging
              </AppText>
            </View>
            <AppText variant="dataLabel" weight="bold" color={lime} tabular>
              {overview.challengeCompleted} / {overview.challengeTotal}
            </AppText>
          </View>
          <View style={{ height: 6, borderRadius: 999, backgroundColor: 'rgba(208,250,115,0.14)', overflow: 'hidden' }}>
            <View
              style={{
                width: `${Math.min(100, (overview.challengeCompleted / Math.max(1, overview.challengeTotal)) * 100)}%`,
                height: '100%',
                borderRadius: 999,
                backgroundColor: lime,
              }}
            />
          </View>
        </PressableScale>

        <AppCard variant="ramadan" padding={spacing[4]} style={{ marginBottom: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ width: 38, height: 38, borderRadius: 13, backgroundColor: 'rgba(208,250,115,0.12)', alignItems: 'center', justifyContent: 'center' }}>
              <AppIcon icon={Moon} size={18} color={lime} />
            </View>
            <View style={{ flex: 1 }}>
              <AppText variant="cardTitle" weight="bold" color={colors.onFeature} style={{ fontSize: 16 }}>
                Ramadan mode
              </AppText>
              <AppText variant="caption" color={colors.onFeatureMuted}>
                {enabled ? 'On · Home and Nutrition use the Ramadan experience.' : 'Off · Enable to adapt Home and Nutrition.'}
              </AppText>
            </View>
          </View>
          <AppButton
            label={enabled ? 'Disable Ramadan mode' : 'Enable Ramadan mode'}
            variant={enabled ? 'outline' : 'primary'}
            icon={Moon}
            onPress={toggleMode}
            style={{ marginTop: spacing[3] }}
          />
        </AppCard>

        <AppCard variant="ramadan" padding={spacing[4]} style={{ marginBottom: 20 }}>
          <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
            <AppIcon icon={ClipboardList} size={16} color={gold} style={{ marginTop: 1 }} />
            <AppText variant="caption" color={colors.onFeatureMuted} style={{ flex: 1, fontSize: 11.5, lineHeight: 17 }}>
              {RELIGIOUS_DATES_DISCLAIMER} {PRAYER_SAMPLE_DISCLAIMER} Remaining time in this overview is{' '}
              {formatMinutes(overview.remainingMinutes)}. Rest days are never penalised, and your choices remain private.
            </AppText>
          </View>
        </AppCard>
      </View>
    </AppScreen>
  );
}

/** Dedicated Ramadan hub always uses the deep-emerald Ramadan appearance. */
export default function RamadanOverviewScreen() {
  return (
    <ThemeProvider forceScheme="ramadan">
      <RamadanHubContent />
    </ThemeProvider>
  );
}
