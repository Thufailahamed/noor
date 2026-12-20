import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { LinearGradient } from 'expo-linear-gradient';
import {
  Activity,
  Check,
  ChevronRight,
  Dumbbell,
  HeartPulse,
  Minus,
  Pause,
  Play,
  Plus,
  Repeat2,
  SkipForward,
  Timer,
  X,
} from 'lucide-react-native';
import {
  EXERCISE_BY_ID,
  EXERCISE_CATALOG,
  WORKOUT_BY_ID,
  formatCountdown,
  formatDuration,
  toISODate,
  type Exercise,
} from '@sunnahfit/shared';
import {
  getElapsedWorkoutSeconds,
  getRestRemainingSeconds,
  isRestComplete,
} from '@sunnahfit/fitness';
import { useTheme } from '@/theme';
import { useAppStore } from '@/stores/useAppStore';
import { useWorkoutStore } from '@/stores/useWorkoutStore';
import { useWorkoutSessions } from '@/hooks/queries';
import { useNow } from '@/hooks/useNow';
import { useHaptics } from '@/hooks/useHaptics';
import { useToast } from '@/providers/ToastProvider';
import { repository } from '@/repositories';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppText } from '@/components/ui/AppText';
import { AppButton, IconButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { Badge, StatusPill } from '@/components/ui/Badge';
import { AppIcon } from '@/components/ui/AppIcon';
import { WorkoutPhoto } from '@/components/ui/Photo';
import { PressableScale } from '@/components/ui/PressableScale';
import { NumberInput } from '@/components/forms';
import { AlertDialog } from '@/components/feedback/Modals';
import { BottomSheet } from '@/components/feedback/BottomSheet';
import { EmptyState, LoadingSpinner } from '@/components/feedback/Feedback';
import { CircularProgressRing } from '@/components/charts/CircularProgressRing';
import { ExerciseCard } from '@/components/cards/ExerciseCard';

export default function ActiveWorkoutScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ workoutId: string }>();
  const workoutId = params.workoutId ?? '';
  const workout = WORKOUT_BY_ID[workoutId];
  const { colors, spacing, radii, isDark, isRamadan } = useTheme();
  const queryClient = useQueryClient();
  const haptics = useHaptics();
  const toast = useToast();
  const userId = useAppStore((state) => state.auth.userId ?? 'local-demo-user');
  const timezone = useAppStore((state) => state.profile.timezone);
  const now = useNow(250);

  const session = useWorkoutStore((state) => state.session);
  const startedAtMs = useWorkoutStore((state) => state.startedAtMs);
  const pausedAtMs = useWorkoutStore((state) => state.pausedAtMs);
  const totalPausedMs = useWorkoutStore((state) => state.totalPausedMs);
  const restTimer = useWorkoutStore((state) => state.restTimer);
  const pausedRestSeconds = useWorkoutStore((state) => state.pausedRestSeconds);
  const currentExerciseIndex = useWorkoutStore((state) => state.currentExerciseIndex);
  const startWorkout = useWorkoutStore((state) => state.startWorkout);
  const updateSet = useWorkoutStore((state) => state.updateSet);
  const completeSet = useWorkoutStore((state) => state.completeSet);
  const startRest = useWorkoutStore((state) => state.startRest);
  const extendRest = useWorkoutStore((state) => state.extendRest);
  const clearRest = useWorkoutStore((state) => state.clearRest);
  const pause = useWorkoutStore((state) => state.pause);
  const resume = useWorkoutStore((state) => state.resume);
  const goToExercise = useWorkoutStore((state) => state.goToExercise);
  const skipExercise = useWorkoutStore((state) => state.skipExercise);
  const replaceCurrentExercise = useWorkoutStore((state) => state.replaceCurrentExercise);
  const finishWorkout = useWorkoutStore((state) => state.finishWorkout);
  const { data: previousSessions } = useWorkoutSessions();

  const [replacePrompt, setReplacePrompt] = useState(false);
  const [finishPrompt, setFinishPrompt] = useState(false);
  const [exitPrompt, setExitPrompt] = useState(false);
  const [replaceOpen, setReplaceOpen] = useState(false);
  const [finishing, setFinishing] = useState(false);

  useEffect(() => {
    if (!workout) return;
    if (!session) {
      startWorkout(workout, userId, toISODate(new Date()), timezone);
    } else if (session.workoutId !== workout.id) {
      setReplacePrompt(true);
    }
  }, [workout?.id, session?.workoutId]);

  useEffect(() => {
    if (restTimer && isRestComplete(restTimer, now)) {
      clearRest();
      haptics.success();
    }
  }, [restTimer, now]);

  const currentExercise = session?.exercises[currentExerciseIndex];
  const exerciseSets = useMemo(
    () => (session && currentExercise ? session.sets.filter((set) => set.workoutExerciseId === currentExercise.id) : []),
    [currentExercise, session],
  );
  const currentSet = exerciseSets.find((set) => !set.completed) ?? exerciseSets[exerciseSets.length - 1];
  const allSetsCompleted = exerciseSets.length > 0 && exerciseSets.every((set) => set.completed);
  const [weightText, setWeightText] = useState('');
  const currentSetId = currentSet?.id;
  const currentSetWeight = currentSet?.weightKg;

  useEffect(() => {
    setWeightText(currentSetWeight != null ? String(currentSetWeight) : '0');
  }, [currentSetId]);

  const previousPerformance = useMemo(() => {
    if (!currentExercise || !previousSessions) return null;
    for (const past of previousSessions) {
      if (past.status !== 'completed') continue;
      const match = past.sets.find((set) => set.exerciseId === currentExercise.exerciseId && set.completed);
      if (match) return match;
    }
    return null;
  }, [currentExercise, previousSessions]);

  const exerciseMeta = currentExercise ? EXERCISE_BY_ID[currentExercise.exerciseId] : undefined;
  const replacementOptions = useMemo<Exercise[]>(() => {
    if (!exerciseMeta) return [];
    const preferred = EXERCISE_CATALOG.filter(
      (item) =>
        item.id !== exerciseMeta.id &&
        (item.primaryMuscleGroup === exerciseMeta.primaryMuscleGroup || item.primaryMuscleGroup === 'full_body'),
    );
    return preferred.length > 0 ? preferred : EXERCISE_CATALOG.filter((item) => item.id !== exerciseMeta.id).slice(0, 8);
  }, [exerciseMeta]);

  if (!workout) {
    return (
      <AppScreen edges={['top', 'bottom', 'left', 'right']}>
        <EmptyState
          icon={Timer}
          title="Workout not found"
          body="This workout may have been removed from the demonstration catalogue."
          actionLabel="Back to fitness"
          onAction={() => router.replace('/fitness')}
        />
      </AppScreen>
    );
  }

  if (!session || !currentExercise || !currentSet) {
    return (
      <AppScreen edges={['top', 'bottom', 'left', 'right']} scroll={false}>
        <LoadingSpinner label="Preparing your workout…" />
        <AlertDialog
          visible={replacePrompt}
          title="Replace active workout?"
          message="You already have another workout in progress on this device. Starting this one will replace it."
          confirmLabel="Start new workout"
          cancelLabel="Keep previous"
          onConfirm={() => {
            setReplacePrompt(false);
            startWorkout(workout, userId, toISODate(new Date()), timezone);
          }}
          onCancel={() => {
            setReplacePrompt(false);
            router.back();
          }}
        />
      </AppScreen>
    );
  }

  const paused = pausedAtMs != null;
  const elapsedSeconds = getElapsedWorkoutSeconds(startedAtMs ?? now, now, pausedAtMs, totalPausedMs);
  const restRemaining = getRestRemainingSeconds(restTimer, now);
  const isLastExercise = currentExerciseIndex >= session.exercises.length - 1;
  const nextExercise = session.exercises[currentExerciseIndex + 1];
  const completedSets = exerciseSets.filter((set) => set.completed).length;

  const handleCompleteSet = () => {
    if (paused || currentSet.completed) return;
    const nowMs = Date.now();
    completeSet(currentSet.id, nowMs);
    haptics.medium();
    if (currentExercise.restSeconds > 0) startRest(currentExercise.restSeconds, nowMs);
  };

  const handleNextExercise = () => {
    if (isLastExercise) {
      setFinishPrompt(true);
      return;
    }
    haptics.selection();
    goToExercise(currentExerciseIndex + 1);
  };

  const handleSkip = () => {
    const next = skipExercise();
    if (next == null) {
      toast.showToast('This is the last exercise. Finish when you’re ready.', { variant: 'info' });
    } else {
      haptics.light();
    }
  };

  const handleFinish = async () => {
    setFinishPrompt(false);
    setFinishing(true);
    // No calorie burn is estimated; only activity actually logged is saved.
    const result = finishWorkout(Date.now(), 0);
    if (!result) {
      setFinishing(false);
      return;
    }
    await repository.saveWorkoutSession(result.session);
    await queryClient.invalidateQueries();
    setFinishing(false);
    haptics.success();
    router.replace(`/fitness/complete?sessionId=${result.session.id}` as never);
  };

  const repsIsTime = /\bsec/i.test(currentExercise.reps);
  const progressPercent = ((currentExerciseIndex + (allSetsCompleted ? 1 : 0)) / session.exercises.length) * 100;
  const lime = isRamadan ? colors.accent : '#C7F76A';
  const restActive = Boolean(restTimer && restRemaining > 0);
  const pausedRest = paused && pausedRestSeconds > 0;
  const showRest = restActive || pausedRest;
  const restSecondsToShow = pausedRest ? pausedRestSeconds : restRemaining;
  const restProgress =
    restTimer && restTimer.durationSeconds > 0
      ? (restSecondsToShow / restTimer.durationSeconds) * 100
      : pausedRest
        ? Math.min(100, (pausedRestSeconds / 30) * 100)
        : 0;
  const GuideIcon =
    exerciseMeta?.primaryMuscleGroup === 'mobility'
      ? HeartPulse
      : exerciseMeta?.primaryMuscleGroup === 'core'
        ? Activity
        : Dumbbell;

  const handleSkipRest = () => {
    haptics.light();
    if (paused) resume(Date.now());
    clearRest();
  };

  const handlePauseRest = () => {
    haptics.selection();
    if (paused) resume(Date.now());
    else pause(Date.now());
  };

  const handleAddRest = () => {
    if (paused) return;
    haptics.light();
    extendRest(15, Date.now());
  };

  return (
    <AppScreen
      edges={['top', 'bottom', 'left', 'right']}
      footer={
        <View style={{ flexDirection: 'row', gap: spacing[2] }}>
          <AppButton label="Skip" icon={SkipForward} variant="outline" size="sm" onPress={handleSkip} style={{ flex: 1 }} />
          <AppButton label="Replace" icon={Repeat2} variant="secondary" size="sm" onPress={() => setReplaceOpen(true)} style={{ flex: 1 }} />
          <AppButton
            label="Finish"
            variant="primary"
            size="sm"
            loading={finishing}
            onPress={() => setFinishPrompt(true)}
            style={{ flex: 1 }}
          />
        </View>
      }
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3], marginBottom: spacing[3] }}>
        <IconButton icon={X} accessibilityLabel="Close workout" variant="surface" onPress={() => setExitPrompt(true)} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText variant="cardTitle" weight="bold" numberOfLines={1} style={{ fontSize: 17 }}>
            {session.workoutTitle}
          </AppText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <AppIcon icon={Timer} size={13} color={colors.textSecondary} />
            <AppText variant="caption" tone="secondary" weight="medium" tabular>
              {formatDuration(elapsedSeconds)} elapsed
            </AppText>
            {paused ? <StatusPill label="Paused" tone="warning" dot /> : null}
          </View>
        </View>
        <IconButton
          icon={paused ? Play : Pause}
          accessibilityLabel={paused ? 'Resume workout' : 'Pause workout'}
          variant={paused ? 'primary' : 'surface'}
          onPress={() => {
            haptics.selection();
            if (paused) resume(Date.now());
            else pause(Date.now());
          }}
        />
      </View>

      <View style={{ marginBottom: spacing[3] }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
          <AppText variant="caption" weight="semibold" tone="secondary">
            Exercise {currentExerciseIndex + 1} of {session.exercises.length}
          </AppText>
          <AppText variant="caption" weight="semibold" tone="secondary" tabular>
            {completedSets} / {exerciseSets.length} sets
          </AppText>
        </View>
        <View style={{ height: 6, borderRadius: 3, backgroundColor: colors.surfaceSecondary, overflow: 'hidden' }}>
          <View style={{ width: `${Math.min(100, progressPercent)}%`, height: '100%', backgroundColor: colors.primary, borderRadius: 3 }} />
        </View>
      </View>

      <View style={{ marginBottom: spacing[3] }}>
        <View style={{ height: 166, borderRadius: radii.feature, overflow: 'hidden', backgroundColor: colors.featureDark }}>
          <WorkoutPhoto workout={workout} width="100%" height={166} radius={radii.feature} />
          <LinearGradient
            colors={['rgba(3, 15, 11, 0.2)', 'rgba(3, 15, 11, 0.82)']}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
          <View style={styles.guideCenter}>
            <View
              style={{
                width: 68,
                height: 68,
                borderRadius: 24,
                backgroundColor: 'rgba(4, 20, 15, 0.55)',
                borderWidth: 1,
                borderColor: 'rgba(199,247,106,0.35)',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AppIcon icon={GuideIcon} size={30} color={lime} strokeWidth={1.8} />
            </View>
          </View>
          <View style={{ position: 'absolute', left: 12, bottom: 12, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(4,20,15,0.72)', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 999 }}>
            <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: lime }} />
            <AppText variant="caption" weight="medium" color="#F5F8F6" style={{ fontSize: 11 }}>
              Guide preview · placeholder media
            </AppText>
          </View>
        </View>
      </View>

      <View style={{ marginBottom: spacing[3] }}>
        <AppText variant="section" weight="bold" style={{ fontSize: 22, lineHeight: 28 }}>
          {currentExercise.exerciseName}
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: spacing[2] }}>
          <Badge label={`${currentExercise.sets} sets`} tone="primary" />
          <Badge label={repsIsTime ? currentExercise.reps : `${currentExercise.reps} reps`} tone="primary" />
          <Badge label={`${currentExercise.restSeconds}s rest`} tone="demo" />
          {exerciseMeta ? <Badge label={exerciseMeta.primaryMuscleGroup.replace(/_/g, ' ')} tone="demo" /> : null}
        </View>
        <AppText variant="supporting" tone="secondary" style={{ marginTop: spacing[2], fontSize: 13 }}>
          {previousPerformance
            ? `Previous: ${previousPerformance.weightKg > 0 ? `${previousPerformance.weightKg} kg × ` : ''}${previousPerformance.reps} ${repsIsTime ? 'sec' : 'reps'}`
            : 'No previous performance yet'}
        </AppText>
      </View>

      {showRest ? (
        <LinearGradient
          colors={[colors.featureDark, colors.deepEmerald]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={{ borderRadius: radii.feature, padding: spacing[5], marginBottom: spacing[4], overflow: 'hidden' }}
        >
          <View style={{ alignItems: 'center' }}>
            <AppText variant="caption" weight="semibold" color={colors.onFeatureMuted} style={{ letterSpacing: 0.8, textTransform: 'uppercase' }}>
              {pausedRest ? 'Rest paused' : 'Rest'}
            </AppText>
            <View style={{ marginTop: spacing[3], marginBottom: spacing[3] }}>
              <CircularProgressRing
                progress={restProgress}
                size={132}
                strokeWidth={10}
                color={lime}
                trackColor="rgba(255,255,255,0.14)"
                accessibilityLabel={`Rest timer: ${restSecondsToShow} seconds remaining`}
              >
                <AppText variant="displayCompact" weight="extrabold" color={colors.onFeature} tabular style={{ fontSize: 32, lineHeight: 38 }}>
                  {formatCountdown(restSecondsToShow)}
                </AppText>
                <AppText variant="caption" color={colors.onFeatureMuted}>
                  remaining
                </AppText>
              </CircularProgressRing>
            </View>
            <AppText variant="supporting" color={colors.onFeature} align="center" style={{ fontSize: 14 }}>
              {nextExercise
                ? `Up next · ${nextExercise.exerciseName} · ${nextExercise.sets} × ${nextExercise.reps}`
                : 'Last exercise complete — finish when ready.'}
            </AppText>
            <View style={{ flexDirection: 'row', gap: 8, marginTop: spacing[4], width: '100%' }}>
              <PressableScale
                onPress={handleAddRest}
                disabled={paused}
                accessibilityRole="button"
                accessibilityLabel="Add 15 seconds to rest"
                style={{
                  flex: 1,
                  minHeight: 46,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: 'rgba(255,255,255,0.22)',
                  backgroundColor: 'rgba(255,255,255,0.06)',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexDirection: 'row',
                  gap: 5,
                  opacity: paused ? 0.45 : 1,
                }}
              >
                <AppIcon icon={Plus} size={15} color={colors.onFeature} />
                <AppText variant="dataLabel" weight="semibold" color={colors.onFeature} style={{ fontSize: 12.5 }}>
                  Add 15s
                </AppText>
              </PressableScale>
              <PressableScale
                onPress={handlePauseRest}
                accessibilityRole="button"
                accessibilityLabel={paused ? 'Resume rest' : 'Pause rest'}
                style={{
                  flex: 1,
                  minHeight: 46,
                  borderRadius: 14,
                  borderWidth: 1,
                  borderColor: 'rgba(255,255,255,0.22)',
                  backgroundColor: 'rgba(255,255,255,0.06)',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexDirection: 'row',
                  gap: 5,
                }}
              >
                <AppIcon icon={paused ? Play : Pause} size={15} color={colors.onFeature} />
                <AppText variant="dataLabel" weight="semibold" color={colors.onFeature} style={{ fontSize: 12.5 }}>
                  {paused ? 'Resume' : 'Pause'}
                </AppText>
              </PressableScale>
              <PressableScale
                onPress={handleSkipRest}
                accessibilityRole="button"
                accessibilityLabel="Skip rest"
                style={{
                  flex: 1.15,
                  minHeight: 46,
                  borderRadius: 14,
                  backgroundColor: lime,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <AppText variant="dataLabel" weight="bold" color={colors.onAccent} style={{ fontSize: 12.5 }}>
                  Skip rest
                </AppText>
              </PressableScale>
            </View>
          </View>
        </LinearGradient>
      ) : (
        <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
          <View style={{ flexDirection: 'row', gap: 6, marginBottom: spacing[3] }}>
            {exerciseSets.map((set) => {
              const active = set.id === currentSet.id;
              return (
                <View
                  key={set.id}
                  style={{
                    flex: 1,
                    minHeight: 38,
                    borderRadius: 12,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: set.completed ? colors.primary : active ? colors.primarySoft : colors.surfaceSecondary,
                    borderWidth: active && !set.completed ? 1.5 : 0,
                    borderColor: colors.primary,
                  }}
                >
                  {set.completed ? (
                    <AppIcon icon={Check} size={16} color={colors.onPrimary} strokeWidth={2.8} />
                  ) : (
                    <AppText variant="dataLabel" weight="semibold" tone={active ? 'primary' : 'secondary'} tabular>
                      {set.setNumber}
                    </AppText>
                  )}
                </View>
              );
            })}
          </View>

          {allSetsCompleted ? (
            <View style={{ gap: spacing[3] }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                  <AppIcon icon={Check} size={15} color={colors.primaryDark} />
                </View>
                <AppText variant="cardTitle" weight="bold" style={{ flex: 1 }}>
                  All sets complete
                </AppText>
              </View>
              {nextExercise ? (
                <AppText variant="supporting" tone="secondary">
                  Up next: {nextExercise.exerciseName} · {nextExercise.sets} × {nextExercise.reps}
                </AppText>
              ) : (
                <AppText variant="supporting" tone="secondary">
                  That was the last exercise. Finish to save your session.
                </AppText>
              )}
              <AppButton
                label={isLastExercise ? 'Finish workout' : 'Next exercise'}
                icon={isLastExercise ? Check : ChevronRight}
                iconPosition="right"
                size="lg"
                onPress={isLastExercise ? () => setFinishPrompt(true) : handleNextExercise}
              />
            </View>
          ) : (
            <View style={{ gap: spacing[3] }}>
              <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
                <View style={{ flex: 1 }}>
                  <AppText variant="dataLabel" weight="semibold" style={{ marginBottom: 6 }}>
                    {repsIsTime ? 'Seconds' : 'Reps'}
                  </AppText>
                  <View
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      height: 52,
                      borderRadius: radii.input,
                      backgroundColor: colors.surfaceSecondary,
                      borderWidth: 1,
                      borderColor: colors.border,
                      paddingHorizontal: 4,
                    }}
                  >
                    <PressableScale
                      onPress={() => {
                        if (paused) return;
                        haptics.light();
                        updateSet(currentSet.id, { reps: Math.max(1, currentSet.reps - (repsIsTime ? 5 : 1)) });
                      }}
                      disabled={paused}
                      accessibilityRole="button"
                      accessibilityLabel={`Decrease ${repsIsTime ? 'Seconds' : 'Reps'}`}
                      style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}
                    >
                      <AppIcon icon={Minus} size={17} color={colors.textPrimary} strokeWidth={2.2} />
                    </PressableScale>
                    <AppText variant="section" weight="bold" tabular accessibilityLiveRegion="polite" style={{ fontSize: 20 }}>
                      {currentSet.reps}
                    </AppText>
                    <PressableScale
                      onPress={() => {
                        if (paused) return;
                        haptics.light();
                        updateSet(currentSet.id, { reps: Math.min(repsIsTime ? 600 : 60, currentSet.reps + (repsIsTime ? 5 : 1)) });
                      }}
                      disabled={paused}
                      accessibilityRole="button"
                      accessibilityLabel={`Increase ${repsIsTime ? 'Seconds' : 'Reps'}`}
                      style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}
                    >
                      <AppIcon icon={Plus} size={17} color={colors.textPrimary} strokeWidth={2.2} />
                    </PressableScale>
                  </View>
                </View>
                <View style={{ flex: 1 }}>
                  <NumberInput
                    label="Weight"
                    value={weightText}
                    onChangeText={(text) => {
                      const cleaned = text.replace(/[^0-9.]/g, '');
                      setWeightText(cleaned);
                      const parsed = Number(cleaned);
                      updateSet(currentSet.id, { weightKg: Number.isFinite(parsed) && parsed >= 0 ? parsed : 0 });
                    }}
                    suffix="kg"
                    placeholder="0"
                    editable={!paused}
                    containerStyle={{ gap: 6 }}
                    inputStyle={{ height: 52 }}
                  />
                </View>
              </View>
              <AppButton
                label={paused ? 'Resume to complete set' : `Complete set ${currentSet.setNumber}`}
                icon={Check}
                size="lg"
                onPress={handleCompleteSet}
                disabled={paused}
              />
              <AppText variant="caption" tone="muted" align="center" style={{ fontSize: 11 }}>
                Weight 0 = bodyweight · sets save automatically on this device
              </AppText>
            </View>
          )}
        </AppCard>
      )}

      <AlertDialog
        visible={replacePrompt}
        title="Replace active workout?"
        message="You already have another workout in progress on this device. Starting this one will replace it."
        confirmLabel="Start new workout"
        cancelLabel="Keep previous"
        onConfirm={() => {
          setReplacePrompt(false);
          startWorkout(workout, userId, toISODate(new Date()), timezone);
        }}
        onCancel={() => {
          setReplacePrompt(false);
          router.back();
        }}
      />
      <AlertDialog
        visible={finishPrompt}
        title="Finish this workout?"
        message="Completed sets will be saved to your history and progress."
        confirmLabel="Finish and save"
        cancelLabel="Keep training"
        onConfirm={() => void handleFinish()}
        onCancel={() => setFinishPrompt(false)}
      />
      <AlertDialog
        visible={exitPrompt}
        title="Leave this workout?"
        message="Your active session and timers stay saved on this device. You can resume from Fitness or the dashboard."
        confirmLabel="Save & exit"
        cancelLabel="Keep training"
        onConfirm={() => {
          setExitPrompt(false);
          router.back();
        }}
        onCancel={() => setExitPrompt(false)}
      />

      <BottomSheet
        visible={replaceOpen}
        onClose={() => setReplaceOpen(false)}
        title="Replace exercise"
        subtitle="Choose an alternative. Current sets for this exercise will be reset."
      >
        <View style={{ gap: spacing[2] }}>
          {replacementOptions.map((candidate) => (
            <ExerciseCard
              key={candidate.id}
              exercise={candidate}
              onPress={() => {
                replaceCurrentExercise(candidate);
                setReplaceOpen(false);
                haptics.selection();
                toast.showToast(`Replaced with ${candidate.name}`, { variant: 'success' });
              }}
            />
          ))}
        </View>
      </BottomSheet>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  guideCenter: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
