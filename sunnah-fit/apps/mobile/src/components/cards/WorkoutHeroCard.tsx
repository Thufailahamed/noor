import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowRight, Clock, Dumbbell } from 'lucide-react-native';
import type { Workout } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { PressableScale } from '@/components/ui/PressableScale';
import { WorkoutPhoto } from '@/components/ui/Photo';
import { useHaptics } from '@/hooks/useHaptics';

export interface WorkoutHeroCardProps {
  workout: Pick<Workout, 'id' | 'title' | 'estimatedMinutes' | 'level' | 'location' | 'tags' | 'coverKey' | 'isRamadan'>;
  label?: string;
  completed?: boolean;
  onPress?: () => void;
  onStart?: () => void;
  height?: number;
  style?: StyleProp<ViewStyle>;
}

export function workoutCategoryLabel(workout: Pick<Workout, 'tags' | 'level' | 'coverKey' | 'isRamadan'>): string {
  const tags = workout.tags ?? [];
  if (workout.isRamadan) return 'Ramadan';
  if (tags.includes('mobility')) return 'Mobility';
  if (tags.includes('cardio') || workout.coverKey === 'express') return 'Cardio';
  if (tags.includes('strength') || tags.includes('full_body')) return 'Strength';
  if (tags.includes('upper_body')) return 'Upper body';
  if (tags.includes('lower_body')) return 'Lower body';
  return workout.level.charAt(0).toUpperCase() + workout.level.slice(1);
}

/** Cinematic panoramic workout card with readable overlay and lime arrow action. */
export function WorkoutHeroCard({
  workout,
  label = "Today's workout",
  completed = false,
  onPress,
  onStart,
  height = 178,
  style,
}: WorkoutHeroCardProps) {
  const { colors, radii, isRamadan } = useTheme();
  const haptics = useHaptics();
  const lime = isRamadan ? colors.accent : '#C7F76A';
  const arrowBg = lime;
  const arrowFg = '#0A261C';

  const content = (
    <>
      <WorkoutPhoto
        workout={workout}
        photoKey="fitnessToday"
        width="100%"
        height={height}
        radius={radii.feature}
        contentPosition="center"
        style={StyleSheet.absoluteFill}
      />
      <LinearGradient
        colors={['rgba(3, 16, 12, 0.05)', 'rgba(3, 16, 12, 0.42)', 'rgba(3, 16, 12, 0.93)']}
        locations={[0, 0.45, 1]}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <LinearGradient
        colors={['rgba(3, 16, 12, 0.58)', 'rgba(3, 16, 12, 0.0)']}
        start={{ x: 0, y: 0.5 }}
        end={{ x: 1, y: 0.5 }}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <View style={{ flex: 1, justifyContent: 'space-between', padding: 16, paddingRight: 68 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <AppText variant="caption" weight="semibold" color="rgba(245,248,246,0.88)" style={{ letterSpacing: 0.2 }}>
            {label}
          </AppText>
          {completed ? (
            <View style={{ backgroundColor: lime, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 }}>
              <AppText variant="caption" weight="bold" color="#0A261C" style={{ fontSize: 10.5, lineHeight: 14 }}>
                Done today
              </AppText>
            </View>
          ) : null}
        </View>
        <View style={{ gap: 7 }}>
          <AppText
            variant="section"
            weight="extrabold"
            color="#F5F8F6"
            numberOfLines={2}
            style={{ fontSize: 23, lineHeight: 28, letterSpacing: -0.5 }}
          >
            {workout.title}
          </AppText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <AppIcon icon={Clock} size={14} color="rgba(245,248,246,0.84)" />
              <AppText variant="caption" weight="medium" color="rgba(245,248,246,0.9)">
                {workout.estimatedMinutes} min
              </AppText>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
              <AppIcon icon={Dumbbell} size={14} color="rgba(245,248,246,0.84)" />
              <AppText variant="caption" weight="medium" color="rgba(245,248,246,0.9)">
                {workoutCategoryLabel(workout)}
              </AppText>
            </View>
          </View>
        </View>
      </View>
    </>
  );

  return (
    <View style={[{ height, borderRadius: radii.feature, overflow: 'hidden', backgroundColor: colors.featureDark }, style]}>
      {onPress ? (
        <PressableScale
          onPress={onPress}
          accessibilityRole="button"
          accessibilityLabel={`${label}: ${workout.title}, ${workout.estimatedMinutes} minutes, ${workoutCategoryLabel(workout)}. View details.`}
          pressedScale={0.985}
          style={[StyleSheet.absoluteFill, { borderRadius: radii.feature, overflow: 'hidden' }]}
        >
          {content}
        </PressableScale>
      ) : (
        <View style={[StyleSheet.absoluteFill, { borderRadius: radii.feature, overflow: 'hidden' }]}>{content}</View>
      )}
      {onStart ? (
        <PressableScale
          onPress={() => {
            haptics.medium();
            onStart();
          }}
          accessibilityRole="button"
          accessibilityLabel={`Start ${workout.title}`}
          pressedScale={0.92}
          style={[
            styles.arrowButton,
            {
              backgroundColor: arrowBg,
              borderRadius: radii.pill,
              borderColor: 'rgba(255,255,255,0.45)',
              shadowColor: '#000000',
            },
          ]}
        >
          <AppIcon icon={ArrowRight} size={22} color={arrowFg} strokeWidth={2.4} />
        </PressableScale>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  arrowButton: {
    position: 'absolute',
    right: 16,
    bottom: 16,
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    shadowOpacity: 0.22,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
});
