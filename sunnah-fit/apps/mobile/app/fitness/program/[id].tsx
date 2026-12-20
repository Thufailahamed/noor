import React from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Layers } from 'lucide-react-native';
import { WORKOUT_BY_ID, WORKOUT_PROGRAM_BY_ID, capitalizeLabel } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppCard } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { WorkoutPhoto } from '@/components/ui/Photo';
import { WorkoutCard } from '@/components/cards/WorkoutCard';
import { EmptyState } from '@/components/feedback';

export default function ProgramDetailsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string }>();
  const { spacing } = useTheme();
  const program = WORKOUT_PROGRAM_BY_ID[params.id ?? ''];

  if (!program) {
    return (
      <AppScreen>
        <AppHeader back title="Program details" />
        <EmptyState
          icon={Layers}
          title="Program not found"
          body="Explore the featured programs to find a plan that fits your week."
          actionLabel="Browse programs"
          onAction={() => router.replace('/fitness/programs')}
        />
      </AppScreen>
    );
  }

  const workouts = program.workoutIds.map((id) => WORKOUT_BY_ID[id]).filter((item): item is NonNullable<typeof item> => Boolean(item));

  return (
    <AppScreen>
      <AppHeader back title="Program details" subtitle={program.title} />
      <WorkoutPhoto workout={{ id: program.id, coverKey: program.coverKey, tags: [], location: program.location, isRamadan: program.isRamadan }} width="100%" height={188} radius={24} />
      <View style={{ marginTop: spacing[4], marginBottom: spacing[4] }}>
        <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginBottom: spacing[2] }}>
          <Badge label={capitalizeLabel(program.level)} tone="primary" />
          <Badge label={`${program.durationWeeks} weeks`} tone="demo" />
          <Badge label={`${program.sessionsPerWeek} sessions / week`} tone="demo" />
          {program.isRamadan ? <Badge label="Ramadan program" tone="premium" /> : null}
        </View>
        <AppText variant="title">{program.title}</AppText>
        <AppText variant="body" tone="secondary" style={{ marginTop: spacing[2] }}>
          {program.description}
        </AppText>
      </View>

      <AppCard variant="inset" padding={spacing[4]} style={{ marginBottom: spacing[5] }}>
        <AppText variant="label" weight="semibold" tone="secondary">
          Program focus
        </AppText>
        <AppText variant="body" weight="semibold" style={{ marginTop: 2 }}>
          {program.goal.replace(/_/g, ' ')} · {program.location === 'home' ? 'At home' : program.location === 'gym' ? 'At the gym' : 'Outdoors'}
        </AppText>
        <AppText variant="caption" tone="secondary" style={{ marginTop: 6 }}>
          Demonstration program. Move at your own pace and rest when needed. During Ramadan, favour gentle sessions and how you feel.
        </AppText>
      </AppCard>

      <AppText variant="section" style={{ marginBottom: spacing[3] }}>
        Sessions in this program
      </AppText>
      <View style={{ gap: spacing[4], marginBottom: spacing[6] }}>
        {workouts.map((workout) => (
          <WorkoutCard
            key={workout.id}
            workout={workout}
            onPress={() => router.push(`/fitness/workout/${workout.id}` as never)}
            onStart={() => router.push(`/fitness/active/${workout.id}` as never)}
          />
        ))}
      </View>
    </AppScreen>
  );
}
