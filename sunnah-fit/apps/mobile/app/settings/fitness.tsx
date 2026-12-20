import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  ACTIVITY_LEVEL_OPTIONS,
  EQUIPMENT_OPTIONS,
  EXPERIENCE_OPTIONS,
  GOAL_OPTIONS,
  LOCATION_OPTIONS,
  PERSONAL_CONSTRAINT_OPTIONS,
  TRAINING_PREFERENCE_OPTIONS,
  WEEK_DAYS,
  WORKOUT_TIME_OPTIONS,
  type ActivityLevel,
  type Equipment,
  type FitnessExperience,
  type FitnessGoal,
  type WorkoutLocation,
  type WorkoutTimeOfDay,
} from '@sunnahfit/shared';
import { normalizeEquipmentSelection } from '@sunnahfit/personalization';
import { useTheme } from '@/theme';
import { useAppStore } from '@/stores/useAppStore';
import { useToast } from '@/providers/ToastProvider';
import { useHaptics } from '@/hooks/useHaptics';
import { syncPreferencesSection } from '@/services/syncService';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { PressableScale } from '@/components/ui/PressableScale';
import { Chip } from '@/components/ui/Badge';
import { AlertDialog } from '@/components/feedback/Modals';
import { SelectInput, Stepper, ToggleSwitch } from '@/components/forms';

export default function FitnessSettingsScreen() {
  const router = useRouter();
  const { colors, spacing } = useTheme();
  const toast = useToast();
  const haptics = useHaptics();
  const onboarding = useAppStore((state) => state.onboarding);
  const goals = useAppStore((state) => state.goals);
  const profile = useAppStore((state) => state.profile);
  const preferences = useAppStore((state) => state.preferences);
  const updateOnboardingData = useAppStore((state) => state.updateOnboardingData);
  const updateGoals = useAppStore((state) => state.updateGoals);

  const data = onboarding.data;
  const initialTraining = data.trainingPreferences ?? [];
  const initialDays = data.preferredWorkoutDays ?? [1, 3, 5];
  const initialEquipment = data.equipment ?? [];
  const initialConstraints = data.constraints ?? [];
  const [goal, setGoal] = useState<FitnessGoal>(data.goal ?? goals.objective);
  const [experience, setExperience] = useState<FitnessExperience>(data.experience ?? 'beginner');
  const [activity, setActivity] = useState<ActivityLevel>(data.activityLevel ?? 'moderate');
  const [location, setLocation] = useState<WorkoutLocation>(data.workoutLocation ?? 'home');
  const [equipment, setEquipment] = useState<Equipment[]>(initialEquipment);
  const [training, setTraining] = useState(initialTraining);
  const [days, setDays] = useState<number[]>(initialDays);
  const [timeOfDay, setTimeOfDay] = useState<WorkoutTimeOfDay>(data.preferredWorkoutTime ?? 'flexible');
  const [flexible, setFlexible] = useState(data.scheduleFlexible ?? true);
  const [frequency, setFrequency] = useState(data.weeklyWorkoutFrequency ?? goals.weeklyWorkoutTarget);
  const [duration, setDuration] = useState(data.workoutDurationMinutes ?? 30);
  const [constraints, setConstraints] = useState(initialConstraints);
  const [discardVisible, setDiscardVisible] = useState(false);
  const [saving, setSaving] = useState(false);

  const dirty = useMemo(
    () =>
      goal !== (data.goal ?? goals.objective) ||
      experience !== (data.experience ?? 'beginner') ||
      activity !== (data.activityLevel ?? 'moderate') ||
      location !== (data.workoutLocation ?? 'home') ||
      JSON.stringify(equipment) !== JSON.stringify(initialEquipment) ||
      JSON.stringify(training) !== JSON.stringify(initialTraining) ||
      JSON.stringify(days) !== JSON.stringify(initialDays) ||
      timeOfDay !== (data.preferredWorkoutTime ?? 'flexible') ||
      flexible !== (data.scheduleFlexible ?? true) ||
      frequency !== (data.weeklyWorkoutFrequency ?? goals.weeklyWorkoutTarget) ||
      duration !== (data.workoutDurationMinutes ?? 30) ||
      JSON.stringify(constraints) !== JSON.stringify(initialConstraints),
    [
      activity,
      constraints,
      data.activityLevel,
      data.experience,
      data.preferredWorkoutTime,
      data.scheduleFlexible,
      data.trainingPreferences,
      data.weeklyWorkoutFrequency,
      data.workoutDurationMinutes,
      data.workoutLocation,
      days,
      duration,
      equipment,
      experience,
      flexible,
      frequency,
      goal,
      goals.objective,
      goals.weeklyWorkoutTarget,
      initialConstraints,
      initialDays,
      initialEquipment,
      initialTraining,
      location,
      timeOfDay,
      training,
    ],
  );

  const toggle = <T extends string | number>(list: T[], value: T): T[] =>
    list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

  const requestBack = () => {
    if (dirty) setDiscardVisible(true);
    else router.back();
  };

  const save = async () => {
    if (saving) return;
    setSaving(true);
    const normalizedEquipment: Equipment[] = equipment.includes('none') ? ['none'] : equipment;
    const avoidWeightFocus = constraints.includes('avoid_weight_focus');
    const patch = {
      goal,
      experience,
      activityLevel: activity,
      workoutLocation: location,
      equipment: normalizedEquipment,
      trainingPreferences: training,
      preferredWorkoutDays: days.length ? days : [1, 3, 5],
      preferredWorkoutTime: timeOfDay,
      scheduleFlexible: flexible,
      weeklyWorkoutFrequency: frequency,
      workoutDurationMinutes: duration,
      constraints,
      avoidWeightFocus,
    };
    updateOnboardingData(patch);
    updateGoals({ objective: goal, weeklyWorkoutTarget: frequency });
    await Promise.all([
      syncPreferencesSection('fitness', {
        fitnessGoal: { primary: goal, secondary: data.secondaryGoals ?? [], avoidWeightFocus },
        training: {
          experience,
          activityLevel: activity,
          preferredTraining: training,
          preferredLocation: location,
        },
        equipment: { available: normalizedEquipment, noEquipment: normalizedEquipment.includes('none') },
        availability: {
          days: days.length ? days : [1, 3, 5],
          workoutsPerWeek: frequency,
          durationMinutes: duration,
          timeOfDay,
          flexible,
          respectsPrayerWindows: Boolean(data.prayerIntegration),
          ramadanAdjusted: false,
        },
        measurements: {
          heightCm: profile.heightCm,
          currentWeightKg: data.currentWeightKg,
          targetWeightKg: data.targetWeightKg,
        },
      }),
      syncPreferencesSection('constraints', { items: constraints }),
    ]);
    setSaving(false);
    haptics.success();
    toast.showToast('Fitness preferences saved', { variant: 'success' });
    router.back();
  };

  return (
    <AppScreen
      scroll
      footer={<AppButton label="Save fitness preferences" onPress={() => void save()} size="lg" loading={saving} />}
    >
      <AppHeader back onBack={requestBack} title="Fitness preferences" subtitle="Goals, equipment, activity and training rhythm" />
      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4], gap: spacing[4] }}>
        <SelectInput
          label="Main focus"
          value={goal}
          onChange={setGoal}
          options={GOAL_OPTIONS.map((option) => ({ value: option.value, label: option.label, description: option.description }))}
        />
        <SelectInput
          label="Training experience"
          value={experience}
          onChange={setExperience}
          options={EXPERIENCE_OPTIONS.map((option) => ({ value: option.value, label: option.label, description: option.description }))}
        />
        <SelectInput
          label="Activity level"
          value={activity}
          onChange={setActivity}
          options={ACTIVITY_LEVEL_OPTIONS.map((option) => ({ value: option.value, label: option.label, description: option.description }))}
        />
        <SelectInput
          label="Preferred workout location"
          value={location}
          onChange={setLocation}
          options={LOCATION_OPTIONS.map((option) => ({ value: option.value, label: option.label, description: option.description }))}
        />
      </AppCard>

      <AppText variant="cardTitle" style={{ marginBottom: spacing[2] }}>
        Preferred training
      </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing[4] }}>
        {TRAINING_PREFERENCE_OPTIONS.map((option) => (
          <Chip
            key={option.value}
            label={option.label}
            selected={training.includes(option.value)}
            onPress={() => setTraining((current) => toggle(current, option.value))}
          />
        ))}
      </View>

      <AppText variant="cardTitle" style={{ marginBottom: spacing[2] }}>
        Available equipment
      </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing[4] }}>
        {EQUIPMENT_OPTIONS.map((option) => (
          <Chip
            key={option.value}
            label={option.label}
            selected={equipment.includes(option.value)}
            onPress={() => setEquipment((current) => normalizeEquipmentSelection(current, option.value))}
          />
        ))}
      </View>

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4], gap: spacing[4] }}>
        <View>
          <AppText variant="label" weight="semibold" style={{ marginBottom: 8 }}>
            Preferred training days
          </AppText>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 4 }}>
            {WEEK_DAYS.map((day, index) => {
              const selected = days.includes(index);
              return (
                <PressableScale
                  key={day}
                  onPress={() => {
                    haptics.selection();
                    setDays((current) => toggle(current, index));
                  }}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={day}
                  style={{
                    flex: 1,
                    minHeight: 44,
                    borderRadius: 14,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: selected ? colors.primary : colors.surfaceSecondary,
                  }}
                >
                  <AppText variant="caption" weight="semibold" color={selected ? colors.onPrimary : colors.textSecondary}>
                    {day.slice(0, 1)}
                  </AppText>
                </PressableScale>
              );
            })}
          </View>
        </View>
        <Stepper label="Training days per week" value={frequency} min={1} max={7} onChange={setFrequency} suffix="days" />
        <Stepper label="Preferred session length" value={duration} min={5} max={180} step={5} onChange={setDuration} suffix="min" />
        <SelectInput
          label="Preferred time of day"
          value={timeOfDay}
          onChange={setTimeOfDay}
          options={WORKOUT_TIME_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
        />
        <ToggleSwitch
          label="Schedule changes week to week"
          description="Keep suggestions flexible instead of fixed to rigid days."
          value={flexible}
          onValueChange={setFlexible}
        />
      </AppCard>

      <AppText variant="cardTitle" style={{ marginBottom: spacing[2] }}>
        Personal constraints (optional & private)
      </AppText>
      <AppText variant="caption" tone="secondary" style={{ marginBottom: spacing[3] }}>
        Planning preferences only. Sunnah Fit does not diagnose conditions, request full medical histories or create treatment plans.
      </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing[4] }}>
        {PERSONAL_CONSTRAINT_OPTIONS.map((option) => (
          <Chip
            key={option.value}
            label={option.label}
            selected={constraints.includes(option.value)}
            onPress={() => setConstraints((current) => toggle(current, option.value))}
          />
        ))}
      </View>

      <AppCard variant="inset" padding={spacing[4]} style={{ marginBottom: spacing[6] }}>
        <AppText variant="caption" tone="secondary">
          {preferences.ramadanModeEnabled
            ? 'Ramadan mode is on. Your regular scheduling preferences stay saved and return when Ramadan mode is turned off.'
            : 'These preferences shape your recommendations and dashboard. They are stored privately and can be changed at any time.'}
        </AppText>
      </AppCard>
      <AlertDialog
        visible={discardVisible}
        title="Discard unsaved changes?"
        message="Your fitness preferences have not been saved."
        confirmLabel="Discard"
        cancelLabel="Keep editing"
        destructive
        onConfirm={() => {
          setDiscardVisible(false);
          router.back();
        }}
        onCancel={() => setDiscardVisible(false)}
      />
    </AppScreen>
  );
}
