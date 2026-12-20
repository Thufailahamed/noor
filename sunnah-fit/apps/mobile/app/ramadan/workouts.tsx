import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Moon } from 'lucide-react-native';
import { WORKOUT_BY_ID, WORKOUT_PROGRAM_BY_ID } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { WorkoutCard } from '@/components/cards/WorkoutCard';
import { WorkoutPhoto } from '@/components/ui/Photo';

export default function RamadanWorkoutsScreen() {
  const router = useRouter();
  const { spacing } = useTheme();
  const program = WORKOUT_PROGRAM_BY_ID['prog_ramadan_active'];
  const workouts = (program?.workoutIds ?? ['workout_ramadan_mobility', 'workout_ramadan_strength'])
    .map((id) => WORKOUT_BY_ID[id])
    .filter((item): item is NonNullable<typeof item> => Boolean(item));

  return (
    <AppScreen>
      <AppHeader back title="Ramadan workouts" subtitle="Gentle movement for the blessed month" />
      <AppCard variant="ramadan" padding={spacing[5]} style={{ marginBottom: spacing[4] }}>
        <WorkoutPhoto photoKey="workoutMobility" width="100%" height={138} radius={16} />
        <View style={{ paddingTop: spacing[4], gap: spacing[2] }}>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <Badge label="Low impact" tone="premium" />
            <Badge label="Beginner friendly" tone="premium" />
          </View>
          <AppText variant="section" color="#F7F4EA">
            Ramadan Active Lifestyle
          </AppText>
          <AppText variant="supporting" color="#B9CEC4">
            Short mobility and light strength sessions with generous rest. Move gently, hydrate well between iftar and suhoor, and rest on days you feel tired. This is general demonstration information, not medical advice.
          </AppText>
          <AppButton
            label="Open program details"
            icon={Moon}
            variant="gold"
            size="sm"
            onPress={() => router.push('/fitness/program/prog_ramadan_active')}
            style={{ marginTop: spacing[2] }}
          />
        </View>
      </AppCard>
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
