import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Clock, Dumbbell, Layers, MapPin } from 'lucide-react-native';
import { WORKOUT_PROGRAM_CATALOG, capitalizeLabel } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { WorkoutPhoto } from '@/components/ui/Photo';

export default function ProgramsScreen() {
  const router = useRouter();
  const { spacing, colors } = useTheme();
  return (
    <AppScreen>
      <AppHeader back title="Workout programs" subtitle="Structured demonstration plans you can follow at your pace" />
      <View style={{ gap: spacing[4] }}>
        {WORKOUT_PROGRAM_CATALOG.map((program) => (
          <AppCard key={program.id} variant="feature" padding={spacing[4]}>
            <WorkoutPhoto workout={{ id: program.id, coverKey: program.coverKey, tags: [], location: program.location, isRamadan: program.isRamadan }} width="100%" height={140} radius={18} />
            <View style={{ paddingTop: spacing[4], gap: spacing[2] }}>
              <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
                <Badge label={capitalizeLabel(program.level)} tone="primary" />
                <Badge label={`${program.durationWeeks} weeks`} tone="demo" icon={Layers} />
                <Badge label={`${program.sessionsPerWeek} / week`} tone="demo" icon={Clock} />
                {program.isRamadan ? <Badge label="Ramadan" tone="premium" /> : null}
              </View>
              <AppText variant="section" style={{ fontSize: 20, lineHeight: 26 }}>
                {program.title}
              </AppText>
              <AppText variant="supporting" tone="secondary">
                {program.description}
              </AppText>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[4], marginTop: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <Dumbbell size={14} color={colors.textSecondary} />
                  <AppText variant="caption" tone="secondary">
                    {program.workoutIds.length} session{program.workoutIds.length === 1 ? '' : 's'}
                  </AppText>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <MapPin size={14} color={colors.textSecondary} />
                  <AppText variant="caption" tone="secondary">
                    {program.location === 'home' ? 'At home' : program.location === 'gym' ? 'Gym' : 'Outdoors'}
                  </AppText>
                </View>
              </View>
              <AppButton
                label="View program"
                size="sm"
                onPress={() => router.push(`/fitness/program/${program.id}` as never)}
                style={{ marginTop: spacing[2] }}
              />
            </View>
          </AppCard>
        ))}
      </View>
    </AppScreen>
  );
}
