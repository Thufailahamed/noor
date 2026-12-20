import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Clock, Dumbbell, History, TrendingUp } from 'lucide-react-native';
import { formatDateMedium, formatMinutes } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { useWorkoutSessions } from '@/hooks/queries';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppCard } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { AppIcon } from '@/components/ui/AppIcon';
import { EmptyState, LoadingSpinner } from '@/components/feedback';

export default function WorkoutHistoryScreen() {
  const router = useRouter();
  const { colors, spacing } = useTheme();
  const { data: sessions, isLoading } = useWorkoutSessions();
  const completed = (sessions ?? []).filter((session) => session.status === 'completed');

  return (
    <AppScreen>
      <AppHeader back title="Workout history" subtitle="Sessions saved on this device" />
      {isLoading ? (
        <LoadingSpinner label="Loading workout history…" />
      ) : completed.length === 0 ? (
        <EmptyState
          icon={History}
          title="No workouts yet"
          body="Complete a workout and it will appear here."
          actionLabel="Browse workouts"
          onAction={() => router.replace('/fitness')}
        />
      ) : (
        <View style={{ gap: spacing[3] }}>
          {completed.map((session) => {
            const sets = session.sets.filter((set) => set.completed);
            return (
              <AppCard key={session.id} variant="default" padding={spacing[4]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing[2] }}>
                  <View style={{ flex: 1 }}>
                    <AppText variant="cardTitle" style={{ fontSize: 16 }} numberOfLines={1}>
                      {session.workoutTitle}
                    </AppText>
                    <AppText variant="caption" tone="secondary">
                      {formatDateMedium(session.localDate)}
                    </AppText>
                  </View>
                  <Badge label="Completed" tone="success" />
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[3], marginTop: spacing[2] }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <AppIcon icon={Clock} size={14} color={colors.textSecondary} />
                    <AppText variant="caption" tone="secondary">
                      {formatMinutes(Math.round(session.durationSeconds / 60))}
                    </AppText>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <AppIcon icon={Dumbbell} size={14} color={colors.textSecondary} />
                    <AppText variant="caption" tone="secondary">
                      {sets.length} sets
                    </AppText>
                  </View>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                    <AppIcon icon={TrendingUp} size={14} color={colors.textSecondary} />
                    <AppText variant="caption" tone="secondary">
                      {Math.round(session.totalVolumeKg)} kg volume
                    </AppText>
                  </View>
                </View>
              </AppCard>
            );
          })}
        </View>
      )}
    </AppScreen>
  );
}
