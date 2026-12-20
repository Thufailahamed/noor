import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bookmark, ChevronRight, Clock, Dumbbell, Play } from 'lucide-react-native';
import {
  EXERCISE_BY_ID,
  WORKOUT_BY_ID,
  capitalizeLabel,
  type Workout,
} from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { repository } from '@/repositories';
import { useToast } from '@/providers/ToastProvider';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton, IconButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { PressableScale } from '@/components/ui/PressableScale';
import { AppIcon } from '@/components/ui/AppIcon';
import { EmptyState } from '@/components/feedback';
import { WorkoutPhoto } from '@/components/ui/Photo';

export default function WorkoutDetailsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string }>();
  const { colors, spacing } = useTheme();
  const toast = useToast();
  const queryClient = useQueryClient();
  const workout = WORKOUT_BY_ID[params.id ?? ''];
  const { data: saved } = useQuery({ queryKey: ['saved-workouts'], queryFn: () => repository.getSavedWorkouts() });
  const [saving, setSaving] = useState(false);
  const isSaved = useMemo(() => Boolean(saved?.some((item) => item.id === workout?.id)), [saved, workout?.id]);

  if (!workout) {
    return (
      <AppScreen>
        <AppHeader back title="Workout details" />
        <EmptyState
          icon={Dumbbell}
          title="Workout not found"
          body="Browse the demonstration programmes to find another session."
          actionLabel="Browse workouts"
          onAction={() => router.replace('/fitness')}
        />
      </AppScreen>
    );
  }

  const toggleSaved = async () => {
    setSaving(true);
    try {
      if (isSaved) await repository.unsaveWorkout(workout.id);
      else await repository.saveWorkout(workout);
      await queryClient.invalidateQueries({ queryKey: ['saved-workouts'] });
      toast.showToast(isSaved ? 'Removed from saved workouts' : 'Saved to your workouts', { variant: 'success' });
    } catch {
      toast.showToast('Could not update saved workouts.', { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppScreen
      footer={
        <View style={{ flexDirection: 'row', gap: spacing[2] }}>
          <AppButton
            label={isSaved ? 'Saved' : 'Save'}
            icon={Bookmark}
            variant="outline"
            onPress={() => void toggleSaved()}
            loading={saving}
            style={{ flex: 1 }}
          />
          <AppButton
            label="Start workout"
            icon={Play}
            onPress={() => router.push(`/fitness/active/${workout.id}` as never)}
            style={{ flex: 1.7 }}
          />
        </View>
      }
    >
      <AppHeader
        back
        title="Workout details"
        right={
          <IconButton
            icon={Bookmark}
            accessibilityLabel={isSaved ? 'Remove from saved workouts' : 'Save workout'}
            variant={isSaved ? 'primary' : 'surface'}
            onPress={() => void toggleSaved()}
          />
        }
      />
      <WorkoutPhoto workout={workout} width="100%" height={196} radius={24} />
      <View style={{ marginTop: spacing[4], marginBottom: spacing[4] }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: spacing[2] }}>
          <Badge label={capitalizeLabel(workout.level)} tone="primary" />
          <Badge label={workout.location === 'home' ? 'At home' : workout.location === 'gym' ? 'Gym' : 'Outdoors'} tone="demo" />
          {workout.isRamadan ? <Badge label="Ramadan program" tone="premium" /> : null}
        </View>
        <AppText variant="title">{workout.title}</AppText>
        <AppText variant="body" tone="secondary" style={{ marginTop: spacing[2] }}>
          {workout.description}
        </AppText>
      </View>

      <View style={{ flexDirection: 'row', gap: spacing[3], marginBottom: spacing[5] }}>
        {[
          { label: 'Duration', value: `${workout.estimatedMinutes} min`, icon: Clock },
          { label: 'Exercises', value: `${workout.exercises.length}`, icon: Dumbbell },
        ].map((item) => (
          <AppCard key={item.label} variant="default" padding={spacing[4]} style={{ flex: 1 }}>
            <AppIcon icon={item.icon} size={19} color={colors.primaryDark} />
            <AppText variant="cardTitle" style={{ marginTop: spacing[2] }}>
              {item.value}
            </AppText>
            <AppText variant="caption" tone="secondary">
              {item.label}
            </AppText>
          </AppCard>
        ))}
      </View>

      <AppCard variant="inset" padding={spacing[4]} style={{ marginBottom: spacing[5] }}>
        <AppText variant="label" weight="semibold" tone="secondary">
          Equipment
        </AppText>
        <AppText variant="body" weight="semibold" style={{ marginTop: 2 }}>
          {workout.equipment.map((item) => (item === 'none' ? 'No equipment' : item.replace(/_/g, ' '))).join(' · ')}
        </AppText>
      </AppCard>

      <AppText variant="section" style={{ marginBottom: spacing[3] }}>
        Exercises
      </AppText>
      <View style={{ gap: spacing[2], marginBottom: spacing[6] }}>
        {workout.exercises.map((exercise, index) => {
          const meta = EXERCISE_BY_ID[exercise.exerciseId];
          return (
            <PressableScale
              key={exercise.id}
              onPress={() => router.push(`/fitness/exercise/${exercise.exerciseId}` as never)}
              accessibilityRole="button"
              accessibilityLabel={`${exercise.exerciseName}, ${exercise.sets} sets of ${exercise.reps}`}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: spacing[3],
                padding: spacing[4],
                borderRadius: 18,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
                minHeight: 72,
              }}
            >
              <View
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 12,
                  backgroundColor: colors.surfaceSecondary,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <AppText variant="label" weight="bold">
                  {index + 1}
                </AppText>
              </View>
              <View style={{ flex: 1 }}>
                <AppText variant="body" weight="semibold" numberOfLines={1}>
                  {exercise.exerciseName}
                </AppText>
                <AppText variant="caption" tone="secondary">
                  {exercise.sets} sets × {exercise.reps} · {exercise.restSeconds}s rest
                  {meta ? ` · ${meta.primaryMuscleGroup.replace(/_/g, ' ')}` : ''}
                </AppText>
              </View>
              <AppIcon icon={ChevronRight} size={18} color={colors.textMuted} />
            </PressableScale>
          );
        })}
      </View>
    </AppScreen>
  );
}
