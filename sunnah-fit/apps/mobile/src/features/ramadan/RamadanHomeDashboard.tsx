import React, { useMemo } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { ChevronRight, Dumbbell, Trophy } from 'lucide-react-native';
import {
  RELIGIOUS_DATES_DISCLAIMER,
  WORKOUT_BY_ID,
  formatHijriDate,
} from '@sunnahfit/shared';
import { getRamadanOverview, getSampleRamadanPreferences } from '@sunnahfit/islamic';
import type { DashboardSummary, ISODate } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { useAppStore } from '@/stores/useAppStore';
import { useNow } from '@/hooks/useNow';
import { useHaptics } from '@/hooks/useHaptics';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { PressableScale } from '@/components/ui/PressableScale';
import { WorkoutPhoto } from '@/components/ui/Photo';
import { BrandHeader } from '@/components/navigation/BrandHeader';
import { RamadanHero, RamadanMealCard, RamadanHydrationCard } from '@/components/ramadan';

export interface RamadanHomeDashboardProps {
  dashboard: DashboardSummary;
  date: ISODate;
  unread: number;
}

/** Dedicated Ramadan home experience (reference image 1, left screen). */
export function RamadanHomeDashboard({ dashboard, date, unread }: RamadanHomeDashboardProps) {
  const router = useRouter();
  const { colors, spacing, radii } = useTheme();
  const haptics = useHaptics();
  const nowMs = useNow(30_000);
  const profile = useAppStore((state) => state.profile);
  const ramadanWorkout = WORKOUT_BY_ID['workout_ramadan_mobility'];

  const overview = useMemo(() => {
    if (dashboard.ramadanOverview) return dashboard.ramadanOverview;
    return getRamadanOverview({
      now: new Date(nowMs),
      preferences: getSampleRamadanPreferences(date, profile.timezone),
      hijriOffsetDays: profile.hijriOffsetDays,
      hydrationMl: dashboard.hydrationMl,
      hydrationTargetMl: dashboard.hydrationTargetMl,
      challengeCompleted: 4,
      challengeTotal: 6,
    });
  }, [dashboard, date, nowMs, profile.hijriOffsetDays, profile.timezone]);

  const hijri = formatHijriDate(new Date(`${date}T12:00:00`), profile.hijriOffsetDays);
  const lime = colors.accent;
  const greetingName = profile.displayName.trim().split(/\s+/)[0] || profile.displayName;

  return (
    <View>
      <View style={{ paddingHorizontal: 12 }}>
        <RamadanHero
          dayNumber={overview.dayNumber}
          totalDays={overview.totalDays}
          suhoorEndTime={overview.preferences.suhoorEndTime}
          iftarTime={overview.preferences.iftarTime}
          greeting={greetingName}
          header={<BrandHeader tone="light" unread={unread} style={{ marginBottom: 0 }} />}
        />
      </View>

      <View style={{ paddingHorizontal: 16, paddingTop: 10 }}>
        <PressableScale
          onPress={() => {
            haptics.light();
            router.push('/ramadan');
          }}
          accessibilityRole="button"
          accessibilityLabel="Open Ramadan hub"
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
            minHeight: 44,
            marginBottom: 6,
          }}
        >
          <View style={{ flex: 1, paddingRight: 8 }}>
            <AppText variant="dataLabel" weight="semibold" color={colors.onFeature}>
              Ramadan day {overview.dayNumber} of {overview.totalDays}
            </AppText>
            <AppText variant="caption" color={colors.onFeatureMuted} numberOfLines={1}>
              {hijri} · sample Hijri date
            </AppText>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
            <AppText variant="caption" weight="semibold" color={lime}>
              Open Ramadan hub
            </AppText>
            <AppIcon icon={ChevronRight} size={16} color={lime} />
          </View>
        </PressableScale>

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
          date={date}
          currentMl={dashboard.hydrationMl}
          targetMl={dashboard.hydrationTargetMl}
          style={{ marginTop: 12 }}
        />

        {ramadanWorkout ? (
          <PressableScale
            onPress={() => {
              haptics.light();
              router.push(`/fitness/workout/${ramadanWorkout.id}` as never);
            }}
            accessibilityRole="button"
            accessibilityLabel={`Evening workout: ${ramadanWorkout.title}, ${ramadanWorkout.estimatedMinutes} minutes. View details.`}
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
            <WorkoutPhoto workout={ramadanWorkout} width={78} height={68} radius={14} />
            <View style={{ flex: 1 }}>
              <AppText variant="caption" weight="medium" color={colors.onFeatureMuted}>
                Evening workout
              </AppText>
              <AppText variant="cardTitle" weight="bold" color={colors.onFeature} numberOfLines={1} style={{ fontSize: 16 }}>
                {ramadanWorkout.title}
              </AppText>
              <AppText variant="caption" color={colors.onFeatureMuted}>
                {ramadanWorkout.estimatedMinutes} min · low impact · gentle
              </AppText>
            </View>
            <View
              style={{
                width: 32,
                height: 32,
                borderRadius: 16,
                backgroundColor: 'rgba(208,250,115,0.14)',
                borderWidth: 1,
                borderColor: 'rgba(208,250,115,0.4)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AppIcon icon={Dumbbell} size={16} color={lime} />
            </View>
          </PressableScale>
        ) : null}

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
            marginTop: 12,
            gap: 10,
          }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View
              style={{
                width: 36,
                height: 36,
                borderRadius: 12,
                backgroundColor: 'rgba(221,181,105,0.14)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AppIcon icon={Trophy} size={18} color={colors.gold} />
            </View>
            <View style={{ flex: 1 }}>
              <AppText variant="cardTitle" weight="bold" color={colors.onFeature} style={{ fontSize: 16 }}>
                Gentle daily goals
              </AppText>
              <AppText variant="caption" color={colors.onFeatureMuted}>
                Movement, hydration, Suhoor and meal logging — no points for worship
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

        <AppText variant="caption" color={colors.onFeatureMuted} align="center" style={{ marginTop: 18, marginBottom: 8, fontSize: 11, lineHeight: 16 }}>
          {RELIGIOUS_DATES_DISCLAIMER} Rest days are never penalised. Sample times for demonstration.
        </AppText>
      </View>
    </View>
  );
}
