import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { Check, Plus } from 'lucide-react-native';
import {
  EXERCISE_BY_ID,
  EXERCISE_CATALOG,
  roundTo,
  uuid,
  type Workout,
} from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { repository } from '@/repositories';
import { useToast } from '@/providers/ToastProvider';
import { useHaptics } from '@/hooks/useHaptics';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { TextInput, SearchInput } from '@/components/forms';
import { ExerciseCard } from '@/components/cards/ExerciseCard';
import { AppIcon } from '@/components/ui/AppIcon';

export default function CustomWorkoutBuilderScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ exerciseId?: string }>();
  const { colors, spacing } = useTheme();
  const toast = useToast();
  const haptics = useHaptics();
  const queryClient = useQueryClient();
  const initialSelected = params.exerciseId && EXERCISE_BY_ID[params.exerciseId] ? [params.exerciseId] : [];
  const [name, setName] = useState('My custom session');
  const [selected, setSelected] = useState<string[]>(initialSelected);
  const [query, setQuery] = useState('');
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return EXERCISE_CATALOG.filter((exercise) =>
      needle ? `${exercise.name} ${exercise.primaryMuscleGroup} ${exercise.equipment}`.toLowerCase().includes(needle) : true,
    );
  }, [query]);

  const toggle = (id: string) => {
    haptics.selection();
    setSelected((current) => (current.includes(id) ? current.filter((item) => item !== id) : [...current, id]));
  };

  const save = async () => {
    if (!name.trim() || selected.length === 0) return;
    setSaving(true);
    try {
      const exercises = selected
        .map((id) => EXERCISE_BY_ID[id])
        .filter((exercise): exercise is NonNullable<typeof exercise> => Boolean(exercise));
      const equipment = Array.from(new Set(exercises.map((exercise) => exercise.equipment)));
      const workout: Workout = {
        id: `custom_${uuid()}`,
        slug: `custom-${Date.now()}`,
        title: name.trim(),
        description: 'Your custom session, built on this device.',
        level: 'intermediate',
        location: 'home',
        estimatedMinutes: Math.max(10, roundTo(exercises.length * 4.5 + 5, 0)),
        equipment,
        tags: ['custom'],
        coverKey: 'bodyweight',
        isRamadan: false,
        exercises: exercises.map((exercise, index) => ({
          id: `custom_${index}_${exercise.slug}`,
          exerciseId: exercise.id,
          exerciseName: exercise.name,
          sets: 3,
          reps: '10',
          restSeconds: 60,
        })),
      };
      await repository.saveWorkout(workout);
      await queryClient.invalidateQueries({ queryKey: ['saved-workouts'] });
      haptics.success();
      toast.showToast('Custom workout saved', { variant: 'success' });
      router.replace('/fitness/saved');
    } catch {
      toast.showToast('Could not save your custom workout.', { variant: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppScreen
      footer={
        <AppButton
          label={selected.length > 0 ? `Save workout · ${selected.length} exercise${selected.length === 1 ? '' : 's'}` : 'Select exercises'}
          onPress={() => void save()}
          disabled={!name.trim() || selected.length === 0}
          loading={saving}
          size="lg"
        />
      }
    >
      <AppHeader back title="Custom workout builder" subtitle="Pick exercises and save a reusable session" />
      <View style={{ gap: spacing[3], marginBottom: spacing[4] }}>
        <TextInput label="Workout name" value={name} onChangeText={setName} placeholder="e.g. Morning home circuit" maxLength={60} required />
        <SearchInput value={query} onChangeText={setQuery} placeholder="Search exercises to add…" />
      </View>
      {selected.length > 0 ? (
        <AppCard variant="inset" padding={spacing[3]} style={{ marginBottom: spacing[4] }}>
          <AppText variant="label" weight="semibold" tone="secondary">
            Selected ({selected.length}) · default 3 sets × 10 reps · 60s rest
          </AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing[2] }}>
            {selected.map((id) => (
              <View
                key={id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  paddingHorizontal: 10,
                  paddingVertical: 5,
                  borderRadius: 999,
                  backgroundColor: colors.primarySoft,
                }}
              >
                <AppIcon icon={Check} size={12} color={colors.primaryDark} />
                <AppText variant="caption" weight="semibold" color={colors.primaryDark}>
                  {EXERCISE_BY_ID[id]?.name ?? 'Exercise'}
                </AppText>
              </View>
            ))}
          </View>
        </AppCard>
      ) : null}
      <View style={{ gap: spacing[2], marginBottom: spacing[6] }}>
        {filtered.map((exercise) => {
          const isSelected = selected.includes(exercise.id);
          return (
            <ExerciseCard
              key={exercise.id}
              exercise={exercise}
              selected={isSelected}
              onPress={() => toggle(exercise.id)}
              rightElement={
                <View
                  style={{
                    width: 28,
                    height: 28,
                    borderRadius: 14,
                    backgroundColor: isSelected ? colors.primary : colors.surfaceSecondary,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <AppIcon icon={isSelected ? Check : Plus} size={15} color={isSelected ? colors.onPrimary : colors.textSecondary} />
                </View>
              }
            />
          );
        })}
      </View>
    </AppScreen>
  );
}
