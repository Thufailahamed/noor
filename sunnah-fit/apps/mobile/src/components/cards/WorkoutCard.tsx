import React from 'react';
import { View } from 'react-native';
import { ChevronRight, Clock, Dumbbell, Play } from 'lucide-react-native';
import { capitalizeLabel, type Workout } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { AppCard } from '@/components/ui/AppCard';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { Badge } from '@/components/ui/Badge';
import { AppIcon } from '@/components/ui/AppIcon';
import { PressableScale } from '@/components/ui/PressableScale';
import { WorkoutPhoto } from '@/components/ui/Photo';
import { workoutCategoryLabel } from './WorkoutHeroCard';

export interface WorkoutCardProps {
  workout: Workout;
  onPress?: () => void;
  onStart?: () => void;
  variant?: 'default' | 'featured' | 'compact';
  progressLabel?: string;
}

/** Photography-led workout card: horizontal list row, compact carousel card or featured card. */
export function WorkoutCard({ workout, onPress, onStart, variant = 'default', progressLabel }: WorkoutCardProps) {
  const { colors, spacing, radii } = useTheme();
  const category = workoutCategoryLabel(workout);

  if (variant === 'compact') {
    return (
      <AppCard
        variant="default"
        padding={0}
        onPress={onPress ?? onStart}
        accessibilityLabel={`${workout.title}, ${workout.estimatedMinutes} minutes, ${category}`}
        style={{ width: 232, overflow: 'hidden' }}
      >
        <WorkoutPhoto workout={workout} width="100%" height={118} radius={0} />
        <View style={{ padding: 12, gap: 5 }}>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
            <Badge label={workout.isRamadan ? 'Ramadan' : capitalizeLabel(workout.level)} tone={workout.isRamadan ? 'premium' : 'primary'} />
            <Badge label={category} tone="demo" />
          </View>
          <AppText variant="cardTitle" weight="bold" numberOfLines={2} style={{ fontSize: 16, lineHeight: 21 }}>
            {workout.title}
          </AppText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <AppIcon icon={Clock} size={13} color={colors.textMuted} />
              <AppText variant="caption" tone="secondary">
                {workout.estimatedMinutes} min
              </AppText>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <AppIcon icon={Dumbbell} size={13} color={colors.textMuted} />
              <AppText variant="caption" tone="secondary">
                {workout.exercises.length} exercises
              </AppText>
            </View>
          </View>
        </View>
      </AppCard>
    );
  }

  if (variant === 'featured') {
    return (
      <AppCard variant="default" padding={0} style={{ overflow: 'hidden' }}>
        <PressableScale
          onPress={onPress ?? onStart}
          accessibilityRole="button"
          accessibilityLabel={`${workout.title}, ${workout.estimatedMinutes} minutes, ${category}. View details.`}
          pressedScale={0.99}
        >
          <WorkoutPhoto workout={workout} width="100%" height={170} radius={0} />
          <View style={{ padding: 16, gap: 8 }}>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap' }}>
              <Badge label={workout.isRamadan ? 'Ramadan' : capitalizeLabel(workout.level)} tone={workout.isRamadan ? 'premium' : 'primary'} />
              <Badge label={category} tone="demo" />
              <Badge label={workout.location === 'home' ? 'At home' : workout.location === 'gym' ? 'Gym' : 'Outdoors'} tone="demo" />
            </View>
            <AppText variant="section" weight="bold" style={{ fontSize: 20, lineHeight: 25 }}>
              {workout.title}
            </AppText>
            <AppText variant="supporting" tone="secondary" numberOfLines={2}>
              {workout.description}
            </AppText>
            {progressLabel ? (
              <AppText variant="caption" tone="muted">
                {progressLabel}
              </AppText>
            ) : null}
          </View>
        </PressableScale>
        {onStart ? (
          <View style={{ paddingHorizontal: 16, paddingBottom: 16 }}>
            <AppButton label="Start workout" icon={Play} size="sm" onPress={onStart} />
          </View>
        ) : null}
      </AppCard>
    );
  }

  return (
    <AppCard
      variant="default"
      padding={10}
      onPress={onPress ?? onStart}
      accessibilityLabel={`${workout.title}, ${workout.estimatedMinutes} minutes, ${category}`}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <WorkoutPhoto workout={workout} width={104} height={82} radius={16} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText variant="cardTitle" weight="bold" numberOfLines={2} style={{ fontSize: 16, lineHeight: 21 }}>
            {workout.title}
          </AppText>
          <AppText variant="supporting" tone="secondary" numberOfLines={1} style={{ marginTop: 3, fontSize: 13 }}>
            {workout.estimatedMinutes} min · {category}
          </AppText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 5 }}>
            <Badge label={workout.isRamadan ? 'Ramadan' : capitalizeLabel(workout.level)} tone={workout.isRamadan ? 'premium' : 'demo'} />
            {progressLabel ? (
              <AppText variant="caption" tone="muted" numberOfLines={1} style={{ flex: 1 }}>
                {progressLabel}
              </AppText>
            ) : null}
          </View>
        </View>
        <View
          style={{
            width: 28,
            height: 28,
            borderRadius: radii.pill,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: colors.surfaceSecondary,
          }}
        >
          <AppIcon icon={ChevronRight} size={16} color={colors.textSecondary} />
        </View>
      </View>
    </AppCard>
  );
}
