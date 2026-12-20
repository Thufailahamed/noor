import React from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Check, Dumbbell, Plus, ShieldCheck } from 'lucide-react-native';
import { EXERCISE_BY_ID } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { AppIcon } from '@/components/ui/AppIcon';
import { EmptyState } from '@/components/feedback';
import { ExerciseGuidePlaceholder } from '@/components/illustrations/Illustrations';

export default function ExerciseDetailsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string }>();
  const { colors, spacing } = useTheme();
  const exercise = EXERCISE_BY_ID[params.id ?? ''];

  if (!exercise) {
    return (
      <AppScreen>
        <AppHeader back title="Exercise details" />
        <EmptyState
          icon={Dumbbell}
          title="Exercise not found"
          body="Browse the library for another movement."
          actionLabel="Open exercise library"
          onAction={() => router.replace('/fitness/exercises')}
        />
      </AppScreen>
    );
  }

  return (
    <AppScreen
      footer={
        <AppButton
          label="Add to custom workout"
          icon={Plus}
          onPress={() => router.push(`/fitness/builder?exerciseId=${exercise.id}` as never)}
          size="lg"
        />
      }
    >
      <AppHeader back title={exercise.name} subtitle={exercise.primaryMuscleGroup.replace(/_/g, ' ')} />
      <ExerciseGuidePlaceholder exerciseName={exercise.name} muscleGroup={exercise.primaryMuscleGroup} height={210} />
      <AppText variant="caption" tone="muted" align="center" style={{ marginTop: spacing[2], marginBottom: spacing[4] }}>
        Original motion-guide placeholder. No inaccurate demonstration media is shown; licensed exercise video arrives in a future update.
      </AppText>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginBottom: spacing[4] }}>
        <Badge label={exercise.difficulty} tone="primary" />
        <Badge label={exercise.equipment === 'none' ? 'No equipment' : exercise.equipment.replace(/_/g, ' ')} tone="demo" />
        <Badge label={exercise.primaryMuscleGroup.replace(/_/g, ' ')} tone="demo" />
      </View>

      <AppText variant="body" tone="secondary" style={{ marginBottom: spacing[5] }}>
        {exercise.description}
      </AppText>

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <AppText variant="cardTitle" style={{ marginBottom: spacing[3] }}>
          How to perform
        </AppText>
        <View style={{ gap: spacing[3] }}>
          {exercise.instructions.map((step, index) => (
            <View key={step} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing[3] }}>
              <View
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 13,
                  backgroundColor: colors.primarySoft,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <AppText variant="caption" weight="bold" color={colors.primaryDark}>
                  {index + 1}
                </AppText>
              </View>
              <AppText variant="supporting" tone="secondary" style={{ flex: 1, marginTop: 3 }}>
                {step}
              </AppText>
            </View>
          ))}
        </View>
      </AppCard>

      <AppCard variant="inset" padding={spacing[4]} style={{ marginBottom: spacing[5] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2], marginBottom: spacing[3] }}>
          <AppIcon icon={ShieldCheck} size={18} color={colors.primaryDark} />
          <AppText variant="cardTitle" style={{ fontSize: 16 }}>
            Coaching tips
          </AppText>
        </View>
        {exercise.tips.map((tip) => (
          <View key={tip} style={{ flexDirection: 'row', gap: spacing[2], marginBottom: spacing[2] }}>
            <AppIcon icon={Check} size={14} color={colors.primaryDark} style={{ marginTop: 2 }} />
            <AppText variant="supporting" tone="secondary" style={{ flex: 1 }}>
              {tip}
            </AppText>
          </View>
        ))}
      </AppCard>

      <AppText variant="caption" tone="muted" style={{ marginBottom: spacing[6] }}>
        Move within a comfortable range and stop if you feel pain or dizziness. This is general demonstration information, not medical advice.
      </AppText>
    </AppScreen>
  );
}
