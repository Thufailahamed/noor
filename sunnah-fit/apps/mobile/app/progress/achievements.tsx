import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Award, Lock } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { useAchievements, useDashboard, todayISO } from '@/hooks/queries';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { StreakCard } from '@/components/cards/StreakCard';
import { AchievementCard } from '@/components/cards/AchievementCard';
import { LoadingSpinner } from '@/components/feedback';

export default function AchievementHistoryScreen() {
  const router = useRouter();
  const { spacing } = useTheme();
  const today = todayISO();
  const { data: achievements, isLoading } = useAchievements();
  const { data: dashboard } = useDashboard(today);
  const list = achievements ?? [];
  const unlocked = list.filter((item) => item.progress.unlockedAt);

  return (
    <AppScreen>
      <AppHeader back title="Achievement history" subtitle={`${unlocked.length} of ${list.length} badges unlocked`} />
      <View style={{ marginBottom: spacing[4] }}>
        <StreakCard
          days={dashboard?.streakDays ?? 0}
          subtitle="Gentle consistency — rest days never break your worth or your progress."
          onPress={() => router.push('/challenges')}
        />
      </View>
      {isLoading ? (
        <LoadingSpinner label="Loading achievements…" />
      ) : (
        <>
          {unlocked.length > 0 ? (
            <>
              <AppText variant="section" style={{ marginBottom: spacing[3] }}>
                Unlocked
              </AppText>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[3], marginBottom: spacing[5] }}>
                {unlocked.map((item) => (
                  <AchievementCard key={item.achievement.id} achievement={item.achievement} progress={item.progress} />
                ))}
              </View>
            </>
          ) : null}
          <AppText variant="section" style={{ marginBottom: spacing[3] }}>
            In progress
          </AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[3], marginBottom: spacing[5] }}>
            {list
              .filter((item) => !item.progress.unlockedAt)
              .map((item) => (
                <AchievementCard key={item.achievement.id} achievement={item.achievement} progress={item.progress} />
              ))}
          </View>
        </>
      )}
      <AppCard variant="inset" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <AppText variant="caption" tone="secondary">
          Achievements reward healthy habits only. No points are awarded for religious worship, and there are no public rankings. We never encourage extreme dieting or excessive exercise.
        </AppText>
      </AppCard>
      <AppButton label="Open challenges" variant="secondary" onPress={() => router.push('/challenges')} style={{ marginBottom: spacing[6] }} />
    </AppScreen>
  );
}
