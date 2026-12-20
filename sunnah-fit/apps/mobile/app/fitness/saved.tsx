import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { capitalizeLabel } from '@sunnahfit/shared';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, Trash2 } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { repository } from '@/repositories';
import { useToast } from '@/providers/ToastProvider';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton, IconButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { EmptyState, LoadingSpinner } from '@/components/feedback';
import { WorkoutPhoto } from '@/components/ui/Photo';

export default function SavedWorkoutsScreen() {
  const router = useRouter();
  const { spacing } = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { data: saved, isLoading } = useQuery({ queryKey: ['saved-workouts'], queryFn: () => repository.getSavedWorkouts() });

  const remove = async (workoutId: string, title: string) => {
    await repository.unsaveWorkout(workoutId);
    await queryClient.invalidateQueries({ queryKey: ['saved-workouts'] });
    toast.showToast(`${title} removed from saved workouts`, { variant: 'info' });
  };

  return (
    <AppScreen
      footer={<AppButton label="Build a custom workout" variant="secondary" onPress={() => router.push('/fitness/builder')} />}
    >
      <AppHeader back title="Saved workouts" subtitle="Your bookmarked and custom sessions" />
      {isLoading ? (
        <LoadingSpinner label="Loading saved workouts…" />
      ) : !saved || saved.length === 0 ? (
        <EmptyState
          icon={Bookmark}
          title="No saved workouts yet"
          body="Save a workout from its details or build your own."
          actionLabel="Browse programs"
          onAction={() => router.push('/fitness/programs')}
        />
      ) : (
        <View style={{ gap: spacing[4] }}>
          {saved.map((workout) => (
            <AppCard key={workout.id} variant="default" padding={spacing[4]}>
              <WorkoutPhoto workout={workout} width="100%" height={128} radius={16} />
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2], marginTop: spacing[3] }}>
                <View style={{ flex: 1 }}>
                  <AppText variant="cardTitle" style={{ fontSize: 16 }}>
                    {workout.title}
                  </AppText>
                  <AppText variant="caption" tone="secondary">
                    {workout.estimatedMinutes} min · {workout.exercises.length} exercises · {capitalizeLabel(workout.level)}
                  </AppText>
                </View>
                <IconButton
                  icon={Trash2}
                  accessibilityLabel={`Remove ${workout.title} from saved workouts`}
                  variant="ghost"
                  onPress={() => void remove(workout.id, workout.title)}
                />
              </View>
              <View style={{ flexDirection: 'row', gap: spacing[2], marginTop: spacing[3] }}>
                <AppButton
                  label="Start"
                  size="sm"
                  onPress={() => router.push(`/fitness/active/${workout.id}` as never)}
                  style={{ flex: 1 }}
                />
                <AppButton
                  label="Details"
                  size="sm"
                  variant="outline"
                  onPress={() => router.push(`/fitness/workout/${workout.id}` as never)}
                  style={{ flex: 1 }}
                />
              </View>
            </AppCard>
          ))}
        </View>
      )}
    </AppScreen>
  );
}
