import React, { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { SearchX } from 'lucide-react-native';
import { EXERCISE_CATALOG, MUSCLE_GROUPS } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { Chip } from '@/components/ui/Badge';
import { SearchInput } from '@/components/forms';
import { ExerciseCard } from '@/components/cards/ExerciseCard';
import { EmptyState } from '@/components/feedback';

export default function ExerciseLibraryScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ muscleGroup?: string }>();
  const { spacing } = useTheme();
  const [query, setQuery] = useState('');
  const [muscle, setMuscle] = useState(params.muscleGroup ?? 'all');

  const results = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return EXERCISE_CATALOG.filter((exercise) => {
      if (muscle !== 'all' && exercise.primaryMuscleGroup !== muscle) return false;
      if (!needle) return true;
      return `${exercise.name} ${exercise.primaryMuscleGroup} ${exercise.equipment} ${exercise.difficulty}`
        .toLowerCase()
        .includes(needle);
    });
  }, [muscle, query]);

  return (
    <AppScreen>
      <AppHeader back title="Exercise library" subtitle={`${EXERCISE_CATALOG.length} demonstration exercises with original guides`} />
      <View style={{ gap: spacing[3], marginBottom: spacing[4] }}>
        <SearchInput value={query} onChangeText={setQuery} placeholder="Search exercises, equipment…" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 8 }}>
          <Chip label="All muscles" selected={muscle === 'all'} onPress={() => setMuscle('all')} />
          {MUSCLE_GROUPS.map((group) => (
            <Chip key={group.slug} label={group.name} selected={muscle === group.slug} onPress={() => setMuscle(group.slug)} />
          ))}
        </ScrollView>
      </View>
      {results.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title="No exercises match"
          body="Try another search or clear the muscle group filter."
          actionLabel="Clear filters"
          onAction={() => {
            setQuery('');
            setMuscle('all');
          }}
        />
      ) : (
        <View style={{ gap: spacing[2] }}>
          <AppText variant="caption" tone="muted">
            {results.length} exercise{results.length === 1 ? '' : 's'}
          </AppText>
          {results.map((exercise) => (
            <ExerciseCard
              key={exercise.id}
              exercise={exercise}
              onPress={() => router.push(`/fitness/exercise/${exercise.id}` as never)}
            />
          ))}
        </View>
      )}
    </AppScreen>
  );
}
