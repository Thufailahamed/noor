import React, { useMemo } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import { Award, CalendarCheck, Check, Clock, Dumbbell, History, TrendingUp } from 'lucide-react-native';
import { WORKOUT_BY_ID, formatDateLong, formatMinutes } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { usePersonalRecords, useWorkoutSessions } from '@/hooks/queries';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { AppIcon } from '@/components/ui/AppIcon';
import { WorkoutPhoto } from '@/components/ui/Photo';
import { CelebrationBurst } from '@/components/animations';
import { EmptyState, LoadingSpinner } from '@/components/feedback/Feedback';

export default function WorkoutCompleteScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ sessionId?: string }>();
  const { spacing, colors, radii, isRamadan } = useTheme();
  const { data: sessions, isLoading } = useWorkoutSessions();
  const { data: records } = usePersonalRecords();
  const session = useMemo(() => sessions?.find((item) => item.id === params.sessionId), [params.sessionId, sessions]);

  if (isLoading) {
    return (
      <AppScreen edges={['top', 'bottom', 'left', 'right']} scroll={false}>
        <LoadingSpinner label="Saving your workout…" />
      </AppScreen>
    );
  }

  if (!session) {
    return (
      <AppScreen edges={['top', 'bottom', 'left', 'right']}>
        <EmptyState
          icon={Dumbbell}
          title="Session not found"
          body="Your workout history is available from the Fitness tab."
          actionLabel="Back to fitness"
          onAction={() => router.replace('/fitness')}
        />
      </AppScreen>
    );
  }

  const completedSets = session.sets.filter((set) => set.completed);
  const exercisesCompleted = new Set(completedSets.map((set) => set.exerciseId)).size;
  const totalReps = completedSets.reduce((sum, set) => sum + set.reps, 0);
  const newRecords = (records ?? []).filter((record) => record.sessionId === session.id);
  const workout = WORKOUT_BY_ID[session.workoutId ?? ''];
  const lime = isRamadan ? colors.accent : '#C7F76A';

  const metrics = [
    { label: 'Total time', value: formatMinutes(Math.round(session.durationSeconds / 60)), icon: Clock },
    { label: 'Sets completed', value: `${completedSets.length}`, icon: CalendarCheck },
    { label: 'Reps completed', value: `${totalReps}`, icon: Dumbbell },
    { label: 'Total volume', value: `${Math.round(session.totalVolumeKg)} kg`, icon: TrendingUp },
  ];

  return (
    <AppScreen edges={['top', 'bottom', 'left', 'right']}>
      <View
        style={{
          height: 228,
          borderRadius: radii.feature,
          overflow: 'hidden',
          marginBottom: spacing[4],
          backgroundColor: colors.featureDark,
        }}
      >
        <WorkoutPhoto workout={workout} width="100%" height={228} radius={radii.feature} />
        <LinearGradient
          colors={['rgba(4, 20, 15, 0.55)', 'rgba(4, 20, 15, 0.93)']}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }}
          pointerEvents="none"
        />
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
          <CelebrationBurst size={190} color={lime} />
          <View
            style={{
              width: 64,
              height: 64,
              borderRadius: 32,
              backgroundColor: lime,
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: 10,
            }}
          >
            <AppIcon icon={Check} size={32} color={colors.onAccent} strokeWidth={2.8} />
          </View>
          <AppText variant="title" weight="extrabold" color="#F5F8F6" align="center" style={{ fontSize: 29, lineHeight: 35 }}>
            Workout complete
          </AppText>
          <AppText variant="supporting" color="rgba(245,248,246,0.84)" align="center" style={{ marginTop: 4, maxWidth: 280 }}>
            Strong work — {session.workoutTitle}
          </AppText>
        </View>
      </View>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[3], marginBottom: spacing[4] }}>
        {metrics.map((metric) => (
          <AppCard key={metric.label} variant="default" padding={spacing[4]} style={{ width: '47.8%', flexGrow: 1 }}>
            <AppIcon icon={metric.icon} size={19} color={colors.primary} />
            <AppText variant="section" weight="bold" tabular style={{ marginTop: spacing[2], fontSize: 24, lineHeight: 29 }}>
              {metric.value}
            </AppText>
            <AppText variant="caption" tone="secondary" style={{ marginTop: 1 }}>
              {metric.label}
            </AppText>
          </AppCard>
        ))}
      </View>

      {newRecords.length > 0 ? (
        <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2], marginBottom: spacing[3] }}>
            <View style={{ width: 34, height: 34, borderRadius: 12, backgroundColor: colors.softGold, alignItems: 'center', justifyContent: 'center' }}>
              <AppIcon icon={Award} size={18} color={colors.gold} />
            </View>
            <View style={{ flex: 1 }}>
              <AppText variant="cardTitle" weight="bold" style={{ fontSize: 16 }}>
                New personal record{newRecords.length > 1 ? 's' : ''}
              </AppText>
              <AppText variant="caption" tone="secondary">
                Saved to your local records
              </AppText>
            </View>
          </View>
          {newRecords.slice(0, 4).map((record, index) => (
            <View
              key={record.id}
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                paddingVertical: 9,
                borderTopWidth: index === 0 ? 0 : 1,
                borderTopColor: colors.border,
              }}
            >
              <AppText variant="supporting" weight="medium">
                {record.exerciseName}
              </AppText>
              <Badge label={`${record.value} ${record.unit === 'kg' ? 'kg' : record.unit === 'reps' ? 'reps' : 'kg vol'}`} tone="lime" />
            </View>
          ))}
        </AppCard>
      ) : null}

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[5] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
          <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: colors.surfaceSecondary, alignItems: 'center', justifyContent: 'center' }}>
            <AppIcon icon={CalendarCheck} size={19} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="dataLabel" weight="semibold">
              {formatDateLong(session.localDate)}
            </AppText>
            <AppText variant="caption" tone="secondary">
              {exercisesCompleted} of {session.exercises.length} exercises trained · {completedSets.length} sets · saved locally
            </AppText>
          </View>
        </View>
        <View style={{ height: 1, backgroundColor: colors.border, marginVertical: spacing[3] }} />
        <AppText variant="caption" tone="muted" style={{ fontSize: 11.5, lineHeight: 16 }}>
          Calorie burn is not estimated. Duration, sets, reps, volume and personal records are calculated from the sets you completed.
        </AppText>
      </AppCard>

      <View style={{ gap: spacing[2], marginBottom: spacing[6] }}>
        <AppButton label="Back to fitness" onPress={() => router.replace('/fitness')} size="lg" />
        <AppButton label="View progress" variant="secondary" onPress={() => router.replace('/progress')} />
        <AppButton label="Workout history" icon={History} variant="ghost" onPress={() => router.replace('/fitness/history')} />
      </View>
    </AppScreen>
  );
}
