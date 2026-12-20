import React, { useMemo } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Award,
  Check,
  Droplets,
  Dumbbell,
  Flame,
  Moon,
  Sparkles,
  Trophy,
  Utensils,
} from 'lucide-react-native';
import {
  formatDateMedium,
  formatMinutes,
  type Achievement,
  type UserAchievement,
} from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import {
  useAchievements,
  useChallengeProgress,
  useDashboard,
  useMarkChallengeComplete,
  useWorkoutSessions,
  todayISO,
} from '@/hooks/queries';
import { useToast } from '@/providers/ToastProvider';
import { useHaptics } from '@/hooks/useHaptics';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard, SectionHeader } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { AppIcon } from '@/components/ui/AppIcon';
import { StreakCard } from '@/components/cards/StreakCard';
import { AchievementCard } from '@/components/cards/AchievementCard';
import { MacroProgressBar } from '@/components/charts/MacroProgressBar';
import { LoadingSpinner } from '@/components/feedback';

const DAILY_MISSIONS = [
  { id: 'daily_move', title: 'Mindful movement', description: 'Take a 10-minute walk or do a gentle stretch.', icon: Dumbbell, color: '#007A50' },
  { id: 'daily_hydrate', title: 'Hydration check-in', description: 'Log water with your meals today.', icon: Droplets, color: '#42B8F5' },
  { id: 'daily_mindful_meal', title: 'Log one balanced meal', description: 'Notice protein, colour and how you feel — no perfection needed.', icon: Utensils, color: '#FF914D' },
];

const CHALLENGE_GROUPS = [
  {
    title: 'Weekly challenges',
    subtitle: 'Reset every week · no public rankings',
    items: [
      { id: 'weekly_workouts', title: 'Move gently 4 days', target: 4, color: '#007A50' },
      { id: 'weekly_logging', title: 'Log meals on 5 days', target: 5, color: '#FF914D' },
      { id: 'weekly_hydration', title: 'Hydrate on 5 days', target: 5, color: '#42B8F5' },
    ],
  },
  {
    title: 'Monthly challenges',
    subtitle: 'Build a steady rhythm over the month',
    items: [
      { id: 'monthly_consistency', title: '20 days of logging', target: 20, color: '#AE8BF5' },
      { id: 'monthly_strength', title: '8 strength sessions', target: 8, color: '#007A50' },
    ],
  },
  {
    title: 'Ramadan challenges',
    subtitle: 'Gentle goals only — no points for worship',
    items: [
      { id: 'ramadan_gentle_movement', title: '7 gentle movement sessions', target: 7, color: '#DDB569' },
      { id: 'ramadan_hydration', title: '7 hydrated evenings', target: 7, color: '#42B8F5' },
      { id: 'ramadan_suhoor', title: '6 nourishing Suhoors', target: 6, color: '#007A50' },
    ],
  },
];

export default function ChallengesScreen() {
  const router = useRouter();
  const { colors, spacing } = useTheme();
  const toast = useToast();
  const haptics = useHaptics();
  const today = todayISO();
  const { data: progress } = useChallengeProgress();
  const { data: dashboard } = useDashboard(today);
  const { data: achievements, isLoading } = useAchievements();
  const { data: sessions } = useWorkoutSessions();
  const markComplete = useMarkChallengeComplete();

  const recentSessions = useMemo(() => (sessions ?? []).filter((session) => session.status === 'completed').slice(0, 4), [sessions]);
  const badgePreview = (achievements ?? []).slice(0, 4);

  const completeMission = (id: string, title: string) => {
    markComplete.mutate(id, {
      onSuccess: () => {
        haptics.success();
        toast.showToast(`${title} complete — nicely done`, { variant: 'success' });
      },
      onError: () => toast.showToast('Could not update this mission. Please try again.', { variant: 'error' }),
    });
  };

  return (
    <AppScreen>
      <AppHeader back title="Challenges" subtitle="Healthy habits, gently encouraged." right={<Badge label="Local demo" tone="demo" />} />

      <AppCard variant="inset" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing[3] }}>
          <AppIcon icon={Sparkles} size={18} color={colors.primaryDark} />
          <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
            No points are awarded for religious worship, and there are no public rankings. We never encourage extreme dieting or excessive exercise. Rest is part of progress.
          </AppText>
        </View>
      </AppCard>

      <View style={{ marginBottom: spacing[5] }}>
        <StreakCard
          days={dashboard?.streakDays ?? 0}
          subtitle="A personal streak for movement and logging. Missing a day is simply information, not failure."
        />
      </View>

      <SectionHeader title="Daily missions" subtitle="Small, doable actions for today" style={{ marginBottom: spacing[3] }} />
      <View style={{ gap: spacing[3], marginBottom: spacing[5] }}>
        {DAILY_MISSIONS.map((mission) => {
          const count = progress?.[mission.id] ?? 0;
          const done = count > 0;
          return (
            <AppCard key={mission.id} variant="default" padding={spacing[4]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
                <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: colors.surfaceSecondary, alignItems: 'center', justifyContent: 'center' }}>
                  <AppIcon icon={mission.icon} size={20} color={mission.color} />
                </View>
                <View style={{ flex: 1 }}>
                  <AppText variant="body" weight="semibold">
                    {mission.title}
                  </AppText>
                  <AppText variant="caption" tone="secondary">
                    {mission.description}
                  </AppText>
                </View>
                {done ? <Badge label="Completed" tone="success" icon={Check} /> : null}
              </View>
              {!done ? (
                <AppButton
                  label="Mark gentle goal complete"
                  size="sm"
                  variant="secondary"
                  loading={markComplete.isPending && markComplete.variables === mission.id}
                  onPress={() => completeMission(mission.id, mission.title)}
                  style={{ marginTop: spacing[3] }}
                />
              ) : null}
            </AppCard>
          );
        })}
      </View>

      {CHALLENGE_GROUPS.map((group) => (
        <View key={group.title} style={{ marginBottom: spacing[5] }}>
          <SectionHeader title={group.title} subtitle={group.subtitle} style={{ marginBottom: spacing[3] }} />
          <AppCard variant="default" padding={spacing[4]} style={{ gap: spacing[4] }}>
            {group.items.map((item) => {
              const current = Math.min(item.target, progress?.[item.id] ?? 0);
              return (
                <View key={item.id}>
                  <MacroProgressBar label={item.title} value={current} target={item.target} unit="days" color={item.color} />
                </View>
              );
            })}
          </AppCard>
        </View>
      ))}

      <SectionHeader
        title="Achievement badges"
        actionLabel="View all"
        onAction={() => router.push('/progress/achievements')}
        style={{ marginBottom: spacing[3] }}
      />
      {isLoading ? (
        <LoadingSpinner label="Loading badges…" />
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[3], marginBottom: spacing[5] }}>
          {badgePreview.map((item: { achievement: Achievement; progress: UserAchievement }) => (
            <AchievementCard key={item.achievement.id} achievement={item.achievement} progress={item.progress} />
          ))}
        </View>
      )}

      <SectionHeader title="Activity history" subtitle="Recent completed sessions" style={{ marginBottom: spacing[3] }} />
      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[5] }}>
        {recentSessions.length === 0 ? (
          <AppText variant="supporting" tone="secondary">
            No completed workouts yet. Your activity history will appear here.
          </AppText>
        ) : (
          recentSessions.map((session, index) => (
            <View
              key={session.id}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing[3],
                paddingVertical: 10,
                borderTopWidth: index === 0 ? 0 : 1,
                borderTopColor: colors.border,
              }}
            >
              <View style={{ width: 34, height: 34, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                <AppIcon icon={Dumbbell} size={16} color={colors.primaryDark} />
              </View>
              <View style={{ flex: 1 }}>
                <AppText variant="supporting" weight="semibold" numberOfLines={1}>
                  {session.workoutTitle}
                </AppText>
                <AppText variant="caption" tone="secondary">
                  {formatDateMedium(session.localDate)} · {formatMinutes(Math.round(session.durationSeconds / 60))}
                </AppText>
              </View>
              <Badge label="Completed" tone="success" />
            </View>
          ))
        )}
      </AppCard>

      <View style={{ flexDirection: 'row', gap: spacing[2], marginBottom: spacing[6] }}>
        <AppButton label="Ramadan hub" icon={Moon} variant="secondary" onPress={() => router.push('/ramadan')} style={{ flex: 1 }} />
        <AppButton label="Fitness" icon={Dumbbell} variant="secondary" onPress={() => router.push('/fitness')} style={{ flex: 1 }} />
      </View>
    </AppScreen>
  );
}
