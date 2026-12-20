import React from 'react';
import { View } from 'react-native';
import { ChevronRight, Dumbbell } from 'lucide-react-native';
import type { Exercise } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { Badge } from '@/components/ui/Badge';
import { PressableScale } from '@/components/ui/PressableScale';

export interface ExerciseCardProps {
  exercise: Exercise;
  onPress?: () => void;
  selected?: boolean;
  rightElement?: React.ReactNode;
}

/** Exercise library row with muscle group, equipment and difficulty. */
export function ExerciseCard({ exercise, onPress, selected = false, rightElement }: ExerciseCardProps) {
  const { colors, spacing, radii } = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${exercise.name}, ${exercise.primaryMuscleGroup}, ${exercise.equipment}, ${exercise.difficulty}`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing[3],
        padding: spacing[3],
        borderRadius: radii.lg,
        backgroundColor: selected ? colors.primarySoft : colors.surface,
        borderWidth: 1,
        borderColor: selected ? colors.primary : colors.border,
        minHeight: 72,
      }}
    >
      <View
        style={{
          width: 46,
          height: 46,
          borderRadius: radii.md,
          backgroundColor: colors.surfaceSecondary,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <AppIcon icon={Dumbbell} size={21} color={colors.primaryDark} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText variant="body" weight="semibold" numberOfLines={1}>
          {exercise.name}
        </AppText>
        <AppText variant="caption" tone="secondary" numberOfLines={1}>
          {exercise.primaryMuscleGroup.replace(/_/g, ' ')} · {exercise.equipment.replace(/_/g, ' ')}
        </AppText>
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>
          <Badge label={exercise.difficulty} tone="demo" />
        </View>
      </View>
      {rightElement ?? (onPress ? <AppIcon icon={ChevronRight} size={18} color={colors.textMuted} /> : null)}
    </PressableScale>
  );
}
