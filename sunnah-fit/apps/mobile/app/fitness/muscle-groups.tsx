import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { MUSCLE_GROUPS, EXERCISE_CATALOG } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { PressableScale } from '@/components/ui/PressableScale';
import { Badge } from '@/components/ui/Badge';

export default function MuscleGroupsScreen() {
  const router = useRouter();
  const { colors, spacing, radii } = useTheme();
  return (
    <AppScreen>
      <AppHeader back title="Muscle groups" subtitle="Choose a focus to filter the exercise library" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[3] }}>
        {MUSCLE_GROUPS.map((group) => {
          const count = EXERCISE_CATALOG.filter(
            (exercise) =>
              exercise.primaryMuscleGroup === group.slug || exercise.secondaryMuscleGroups.includes(group.slug),
          ).length;
          return (
            <PressableScale
              key={group.id}
              onPress={() => router.push(`/fitness/exercises?muscleGroup=${group.slug}` as never)}
              accessibilityRole="button"
              accessibilityLabel={`${group.name}, ${count} exercises`}
              style={{
                width: '47.8%',
                flexGrow: 1,
                minHeight: 112,
                padding: spacing[4],
                borderRadius: radii.card,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
                justifyContent: 'space-between',
              }}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Badge label={group.bodyRegion.replace(/_/g, ' ')} tone="demo" />
                <AppIcon icon={ChevronRight} size={17} color={colors.textMuted} />
              </View>
              <View>
                <AppText variant="cardTitle" style={{ fontSize: 16 }}>
                  {group.name}
                </AppText>
                <AppText variant="caption" tone="secondary">
                  {count} exercise{count === 1 ? '' : 's'}
                </AppText>
              </View>
            </PressableScale>
          );
        })}
      </View>
    </AppScreen>
  );
}
