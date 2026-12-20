import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter, type Href } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import * as Notifications from 'expo-notifications';
import { getLocales } from 'expo-localization';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import {
  ArrowRight,
  Bell,
  CalendarDays,
  Check,
  ChevronLeft,
  Clock,
  Dumbbell,
  Info,
  Leaf,
  MapPin,
  Moon,
  Pencil,
  ShieldCheck,
  Sparkles,
  Target,
  UserRound,
  Utensils,
  type LucideIcon,
} from 'lucide-react-native';
import {
  ALLERGY_OPTIONS,
  BUDGET_OPTIONS,
  COOKING_PREFERENCE_OPTIONS,
  CUISINE_CATALOG,
  DEFAULT_NOTIFICATION_PREFS,
  DEMO_NUTRITION_TARGETS,
  DIETARY_OPTIONS,
  DISLIKED_INGREDIENT_OPTIONS,
  EQUIPMENT_OPTIONS,
  EXPERIENCE_OPTIONS,
  GENDER_OPTIONS,
  GOAL_OPTIONS,
  LOCATION_OPTIONS,
  PERSONAL_CONSTRAINT_OPTIONS,
  RAMADAN_FOCUS_OPTIONS,
  RAMADAN_WORKOUT_PERIOD_OPTIONS,
  SUPPORTED_LANGUAGES,
  TRAINING_PREFERENCE_OPTIONS,
  WEEK_DAYS,
  WORKOUT_TIME_OPTIONS,
  formatHeight,
  formatWeight,
  type CookingPreference,
  type DietaryPreference,
  type Equipment,
  type FastingSchedulePreference,
  type FastingType,
  type NotificationPermissionStatus,
  type NotificationPreferences,
  type OnboardingData,
  type RamadanWorkoutPeriod,
  type TrainingPreference,
} from '@sunnahfit/shared';
import {
  getOnboardingFlowSummary,
  getPreviousOnboardingStep,
  getRelevantOnboardingSteps,
  normalizeEquipmentSelection,
  validateOnboardingStep,
  type OnboardingStepDefinition,
  type OnboardingStepId,
} from '@sunnahfit/personalization';
import { useTheme } from '@/theme';
import { useAppStore } from '@/stores/useAppStore';
import { useHaptics } from '@/hooks/useHaptics';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useToast } from '@/providers/ToastProvider';
import { syncOnboardingComplete } from '@/services/syncService';
import { syncOnboardingToApi } from '@/services/authService';
import { trackEvent } from '@/services/analytics';
import { EQUIPMENT_ICONS, GOAL_ICONS } from '@/constants';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppButton, IconButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { Badge, Chip } from '@/components/ui/Badge';
import { PressableScale } from '@/components/ui/PressableScale';
import { AppImage } from '@/components/ui/AppImage';
import { PhotoHero } from '@/components/ui/Photo';
import { photos, type PhotoKey } from '@/assets/registry';
import {
  HeightSelector,
  NumberInput,
  SegmentedControl,
  SelectInput,
  Stepper,
  TextInput,
  TimePicker,
  ToggleSwitch,
  UnitSelector,
  WeightRuler,
} from '@/components/forms';

const NOTIFICATION_ROWS: Array<{
  key: keyof NotificationPreferences;
  label: string;
  description: string;
  icon: LucideIcon;
}> = [
  { key: 'mealReminders', label: 'Meal reminders', description: 'Gentle prompts for meals and Suhoor/Iftar', icon: Utensils },
  { key: 'workoutReminders', label: 'Workout reminders', description: 'Planned session nudges', icon: Dumbbell },
  { key: 'hydrationReminders', label: 'Hydration reminders', description: 'A few water check-ins through the day', icon: Sparkles },
  { key: 'prayerReminders', label: 'Prayer reminders', description: 'Optional prayer-time alerts', icon: Moon },
  { key: 'ramadanReminders', label: 'Ramadan reminders', description: 'Suhoor and Iftar reminders', icon: Moon },
  { key: 'weeklyReport', label: 'Weekly progress', description: 'A private weekly recap', icon: CalendarDays },
];

const CUISINE_PHOTOS: Record<string, PhotoKey> = {
  Arabic: 'foodMandi',
  Emirati: 'foodMandi',
  Saudi: 'foodMandi',
  Lebanese: 'foodShawarma',
  Egyptian: 'foodRiceCurry',
  Turkish: 'foodGrilledChicken',
  Indian: 'foodBiryani',
  Pakistani: 'foodBiryani',
  'Sri Lankan': 'foodRiceCurry',
  Bangladeshi: 'foodRiceCurry',
  Malaysian: 'foodRiceCurry',
  Indonesian: 'foodRiceCurry',
  Mediterranean: 'foodGrilledChicken',
  Western: 'foodOats',
  African: 'foodRiceCurry',
  International: 'foodSalmon',
};

const DURATION_OPTIONS = [10, 15, 20, 30, 45, 60] as const;

function InfoBox({ children, icon: Icon = Info, tone = 'default' }: { children: React.ReactNode; icon?: LucideIcon; tone?: 'default' | 'success' }) {
  const { colors, spacing, radii } = useTheme();
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: spacing[3],
        backgroundColor: tone === 'success' ? colors.primarySoft : colors.surfaceSecondary,
        borderRadius: radii.lg,
        padding: spacing[4],
      }}
    >
      <AppIcon icon={Icon} size={18} color={colors.primaryDark} />
      <AppText variant="supporting" tone="secondary" style={{ flex: 1 }}>
        {children}
      </AppText>
    </View>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <AppText variant="label" weight="semibold" tone="secondary" style={{ marginBottom: 8, marginTop: 4 }}>
      {children}
    </AppText>
  );
}

function OptionCard({
  title,
  description,
  selected,
  onPress,
  icon,
  emoji,
  compact = false,
  role = 'button',
}: {
  title: string;
  description?: string;
  selected: boolean;
  onPress: () => void;
  icon?: LucideIcon;
  emoji?: string;
  compact?: boolean;
  role?: 'button' | 'checkbox' | 'radio';
}) {
  const { colors, spacing } = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole={role}
      accessibilityState={role === 'checkbox' ? { checked: selected } : { selected }}
      accessibilityLabel={`${title}${description ? `. ${description}` : ''}`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing[3],
        padding: spacing[4],
        minHeight: compact ? 58 : 68,
        borderRadius: 18,
        borderWidth: selected ? 1.5 : 1,
        borderColor: selected ? colors.primary : colors.border,
        backgroundColor: selected ? colors.primarySoft : colors.surface,
      }}
    >
      {icon || emoji ? (
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: 13,
            backgroundColor: selected ? colors.surface : colors.surfaceSecondary,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {icon ? (
            <AppIcon icon={icon} size={20} color={selected ? colors.primaryDark : colors.textSecondary} />
          ) : (
            <AppText style={{ fontSize: 20, lineHeight: 24 }}>{emoji}</AppText>
          )}
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <AppText variant="body" weight="semibold">
          {title}
        </AppText>
        {description ? (
          <AppText variant="caption" tone="secondary" style={{ marginTop: 2 }}>
            {description}
          </AppText>
        ) : null}
      </View>
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 11,
          borderWidth: selected ? 0 : 1.5,
          borderColor: colors.borderStrong,
          backgroundColor: selected ? colors.primary : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {selected ? <AppIcon icon={Check} size={13} color={colors.onPrimary} strokeWidth={2.8} /> : null}
      </View>
    </PressableScale>
  );
}

function ChipMulti({
  options,
  selected,
  onToggle,
}: {
  options: Array<{ value: string; label: string }>;
  selected: string[];
  onToggle: (value: string) => void;
}) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((option) => (
        <Chip
          key={option.value}
          label={option.label}
          selected={selected.includes(option.value)}
          onPress={() => onToggle(option.value)}
        />
      ))}
    </View>
  );
}

function StepProgressBar({ progress }: { progress: number }) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const width = useSharedValue(progress);
  useEffect(() => {
    width.value = reducedMotion ? progress : withTiming(progress, { duration: 260 });
  }, [progress, reducedMotion, width]);
  const style = useAnimatedStyle(() => ({ width: `${Math.max(0.03, Math.min(1, width.value)) * 100}%` }));
  return (
    <View style={{ height: 5, borderRadius: 3, backgroundColor: colors.surfaceSecondary, overflow: 'hidden' }}>
      <Animated.View style={[{ height: '100%', borderRadius: 3, backgroundColor: colors.primary }, style]} />
    </View>
  );
}

function CuisineOptionCard({
  cuisine,
  selected,
  onPress,
}: {
  cuisine: (typeof CUISINE_CATALOG)[number];
  selected: boolean;
  onPress: () => void;
}) {
  const { colors, radii, spacing } = useTheme();
  const photo = photos[CUISINE_PHOTOS[cuisine.id] ?? 'foodBiryani'];
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: selected }}
      accessibilityLabel={`${cuisine.label}. ${cuisine.exampleDish}`}
      style={{
        width: '47.8%',
        flexGrow: 1,
        borderRadius: radii.card,
        overflow: 'hidden',
        borderWidth: selected ? 2 : 1,
        borderColor: selected ? colors.primary : colors.border,
        backgroundColor: colors.surface,
      }}
    >
      <View style={{ height: 96, width: '100%' }}>
        <AppImage source={photo} style={StyleSheet.absoluteFill} contentFit="cover" transition={180} accessibilityLabel={cuisine.exampleDish} />
        {selected ? (
          <View style={{ position: 'absolute', top: 8, right: 8, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
            <AppIcon icon={Check} size={14} color={colors.onAccent} strokeWidth={2.8} />
          </View>
        ) : null}
      </View>
      <View style={{ padding: spacing[3], gap: 2 }}>
        <AppText variant="cardTitle" weight="bold" style={{ fontSize: 15 }}>
          {cuisine.label}
        </AppText>
        <AppText variant="caption" tone="secondary" numberOfLines={1}>
          {cuisine.exampleDish}
        </AppText>
      </View>
    </PressableScale>
  );
}

function SummarySection({
  title,
  value,
  onEdit,
  icon: Icon,
}: {
  title: string;
  value: string;
  onEdit: () => void;
  icon: LucideIcon;
}) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing[3], paddingVertical: spacing[3] }}>
      <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
        <AppIcon icon={Icon} size={18} color={colors.primaryDark} />
      </View>
      <View style={{ flex: 1 }}>
        <AppText variant="caption" tone="secondary" weight="semibold">
          {title}
        </AppText>
        <AppText variant="supporting" weight="medium" style={{ marginTop: 2 }}>
          {value}
        </AppText>
      </View>
      <PressableScale
        onPress={onEdit}
        accessibilityRole="button"
        accessibilityLabel={`Edit ${title}`}
        style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4, flexDirection: 'row', alignItems: 'center', gap: 4 }}
      >
        <AppIcon icon={Pencil} size={14} color={colors.primaryDark} />
        <AppText variant="caption" weight="semibold" color={colors.primaryDark}>
          Edit
        </AppText>
      </PressableScale>
    </View>
  );
}

function mealTimeSummary(data: OnboardingData): string {
  const parts: string[] = [];
  if (data.mealTimes?.breakfast) parts.push(`Breakfast ${data.mealTimes.breakfast}`);
  if (data.mealTimes?.lunch) parts.push(`Lunch ${data.mealTimes.lunch}`);
  if (data.mealTimes?.dinner) parts.push(`Dinner ${data.mealTimes.dinner}`);
  return parts.join(' · ');
}

function pickStepData(stepId: OnboardingStepId, data: OnboardingData): Partial<OnboardingData> {
  switch (stepId) {
    case 'personal_info':
      return {
        name: data.name,
        preferredName: data.preferredName,
        age: data.age,
        countryCode: data.countryCode,
        language: data.language,
        units: data.units,
        gender: data.gender,
        calculationPreference: data.calculationPreference,
      };
    case 'goal':
      return { goal: data.goal, secondaryGoals: data.secondaryGoals };
    case 'measurements':
      return { heightCm: data.heightCm, currentWeightKg: data.currentWeightKg, targetWeightKg: data.targetWeightKg, units: data.units };
    case 'fitness_experience':
      return { experience: data.experience, activityLevel: data.activityLevel, trainingPreferences: data.trainingPreferences };
    case 'equipment':
      return { equipment: data.equipment };
    case 'workout_availability':
      return {
        preferredWorkoutDays: data.preferredWorkoutDays,
        weeklyWorkoutFrequency: data.weeklyWorkoutFrequency,
        workoutDurationMinutes: data.workoutDurationMinutes,
        workoutDurationCustomMinutes: data.workoutDurationCustomMinutes,
        preferredWorkoutTime: data.preferredWorkoutTime,
        scheduleFlexible: data.scheduleFlexible,
      };
    case 'dietary_preferences':
      return { dietaryPreferences: data.dietaryPreferences, allergies: data.allergies, otherAllergies: data.otherAllergies, dislikedIngredients: data.dislikedIngredients };
    case 'cuisine_preferences':
      return { cuisines: data.cuisines, cookingPreferences: data.cookingPreferences, foodBudget: data.foodBudget, weeklyFoodBudget: data.weeklyFoodBudget, budgetCurrency: data.budgetCurrency, budgetPeriod: data.budgetPeriod };
    case 'islamic_lifestyle':
      return {
        prayerIntegration: data.prayerIntegration,
        prayerVisibility: data.prayerVisibility,
        prayerTimeDisplay: data.prayerTimeDisplay,
        prayerReminders: data.prayerReminders,
        prayerCalculationMethod: data.prayerCalculationMethod,
        asrMethod: data.asrMethod,
        prayerLocationName: data.prayerLocationName,
        ramadanModeEnabled: data.ramadanModeEnabled,
        voluntaryFastingEnabled: data.voluntaryFastingEnabled,
        hijriCalendarEnabled: data.hijriCalendarEnabled,
        showSuhoorReminder: data.showSuhoorReminder,
        showIftarReminder: data.showIftarReminder,
        fastingEnabled: data.fastingEnabled,
        fastingSchedule: data.fastingSchedule,
        fastingPreferences: data.fastingPreferences,
      };
    case 'ramadan_personalization':
      return { ramadanFocus: data.ramadanFocus, ramadanWorkoutPeriods: data.ramadanWorkoutPeriods, ramadanNonFastingDays: data.ramadanNonFastingDays, showSuhoorReminder: data.showSuhoorReminder, showIftarReminder: data.showIftarReminder };
    case 'personal_constraints':
      return { constraints: data.constraints, avoidWeightFocus: data.avoidWeightFocus };
    case 'daily_routine':
      return {
        sleepWakeTime: data.sleepWakeTime,
        sleepBedtime: data.sleepBedtime,
        workHoursStart: data.workHoursStart,
        workHoursEnd: data.workHoursEnd,
        studyHoursStart: data.studyHoursStart,
        studyHoursEnd: data.studyHoursEnd,
        mealTimes: data.mealTimes,
        dailyStepGoal: data.dailyStepGoal,
        hydrationReminderEnabled: data.hydrationReminderEnabled,
        workoutReminderEnabled: data.workoutReminderEnabled,
      };
    case 'notifications':
      return { notificationPrefs: data.notificationPrefs, notificationPermissionStatus: data.notificationPermissionStatus, notificationPermissionAskedAt: data.notificationPermissionAskedAt };
    default:
      return {};
  }
}

export default function OnboardingStepScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ step?: string; returnTo?: string }>();
  const { colors, spacing, radii } = useTheme();
  const haptics = useHaptics();
  const toast = useToast();
  const reducedMotion = useReducedMotion();
  const onboarding = useAppStore((state) => state.onboarding);
  const profile = useAppStore((state) => state.profile);
  const preferences = useAppStore((state) => state.preferences);
  const updateOnboardingData = useAppStore((state) => state.updateOnboardingData);
  const goToOnboardingStep = useAppStore((state) => state.goToOnboardingStep);
  const completeOnboarding = useAppStore((state) => state.completeOnboarding);
  const auth = useAppStore((state) => state.auth);
  const goals = useAppStore((state) => state.goals);

  const data = onboarding.data;
  const returnToSummary = params.returnTo === 'summary';
  const flow = useMemo(() => getRelevantOnboardingSteps(data), [data]);
  const stepParam = params.step ?? onboarding.currentStepId ?? 'welcome';
  const numericStep = /^\d+$/.test(stepParam) ? Number(stepParam) : null;
  const currentStep: OnboardingStepDefinition = useMemo(() => {
    const byId = flow.find((step) => step.id === stepParam);
    if (byId) return byId;
    if (numericStep != null) {
      const byNumber = flow[Math.min(flow.length, Math.max(1, numericStep)) - 1];
      if (byNumber) return byNumber;
    }
    const firstIncomplete = flow.find(
      (step) => !data.completedStepIds?.includes(step.id) && !data.skippedStepIds?.includes(step.id),
    );
    return firstIncomplete ?? flow[flow.length - 1] ?? flow[0]!;
  }, [data.completedStepIds, data.skippedStepIds, flow, numericStep, stepParam]);
  const flowSummary = useMemo(
    () => getOnboardingFlowSummary(data, currentStep.id, data.completedStepIds, data.skippedStepIds),
    [currentStep.id, data],
  );
  const validation = validateOnboardingStep(currentStep.id, data);
  const units = data.units ?? preferences.units;
  const isMinor = (data.age ?? 99) < 18;
  const [formError, setFormError] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [permissionBusy, setPermissionBusy] = useState(false);
  const [customDurationEnabled, setCustomDurationEnabled] = useState(Boolean(data.workoutDurationCustomMinutes));
  const [customDuration, setCustomDuration] = useState(String(data.workoutDurationCustomMinutes ?? 25));
  const [workHoursEnabled, setWorkHoursEnabled] = useState(Boolean(data.workHoursStart || data.workHoursEnd));
  const [studyHoursEnabled, setStudyHoursEnabled] = useState(Boolean(data.studyHoursStart || data.studyHoursEnd));
  const [mealTimesEnabled, setMealTimesEnabled] = useState(Boolean(data.mealTimes && Object.keys(data.mealTimes).length > 0));
  const [budgetCurrency, setBudgetCurrency] = useState(data.budgetCurrency ?? 'USD');
  const [weeklyBudget, setWeeklyBudget] = useState(data.weeklyFoodBudget != null ? String(data.weeklyFoodBudget) : '');
  const viewedRef = useRef<string | null>(null);
  const resumeTrackedRef = useRef(false);

  useEffect(() => {
    if (onboarding.currentStep !== flowSummary.currentStepNumber || onboarding.currentStepId !== currentStep.id) {
      goToOnboardingStep(flowSummary.currentStepNumber, currentStep.id);
    }
  }, [currentStep.id, flowSummary.currentStepNumber, goToOnboardingStep, onboarding.currentStep, onboarding.currentStepId]);

  useEffect(() => {
    if (viewedRef.current === currentStep.id) return;
    viewedRef.current = currentStep.id;
    setFormError(null);
    if (!resumeTrackedRef.current) {
      resumeTrackedRef.current = true;
      if (
        flowSummary.currentIndex > 0 ||
        data.completedStepIds?.length ||
        data.skippedStepIds?.length
      ) {
        trackEvent('onboarding_resumed', {
          step_id: currentStep.id,
          step_number: flowSummary.currentStepNumber,
          total_steps: flowSummary.totalSteps,
        });
      } else if (currentStep.id === 'welcome') {
        trackEvent('onboarding_started', { entry_point: auth.isGuest ? 'guest' : 'account' });
      }
    }
    trackEvent('onboarding_step_viewed', {
      step_id: currentStep.id,
      step_number: flowSummary.currentStepNumber,
      total_steps: flowSummary.totalSteps,
    });
  }, [auth.isGuest, currentStep.id, data.completedStepIds?.length, data.skippedStepIds?.length, flowSummary, onboarding.currentStepId]);

  // Suggest country, language and units from the device the first time this step opens.
  useEffect(() => {
    if (currentStep.id !== 'personal_info') return;
    if (data.countryCode || data.units || data.language) return;
    try {
      const locale = getLocales()[0];
      if (!locale) return;
      const region = locale.regionCode ?? undefined;
      const measurement = (locale as { measurementSystem?: string }).measurementSystem;
      const suggestedUnits = measurement === 'us' || measurement === 'uk' ? 'imperial' : 'metric';
      const language = SUPPORTED_LANGUAGES.find((item) => item.code === locale.languageCode)?.code ?? 'en';
      updateOnboardingData({
        countryCode: region,
        units: suggestedUnits,
        language,
      });
    } catch {
      // Device locale is optional; users can enter details manually.
    }
  }, [currentStep.id, data.countryCode, data.language, data.units, updateOnboardingData]);

  // Read current OS notification permission when opening the step (never prompts automatically).
  useEffect(() => {
    if (currentStep.id !== 'notifications') return;
    if (Platform.OS === 'web') {
      if (data.notificationPermissionStatus !== 'unavailable') {
        updateOnboardingData({ notificationPermissionStatus: 'unavailable' });
      }
      return;
    }
    let active = true;
    Notifications.getPermissionsAsync()
      .then((permission) => {
        if (!active) return;
        const status: NotificationPermissionStatus = permission.granted
          ? 'granted'
          : permission.canAskAgain === false
            ? 'previously_denied'
            : permission.status === 'denied'
              ? 'denied'
              : 'undetermined';
        if (status !== data.notificationPermissionStatus) updateOnboardingData({ notificationPermissionStatus: status });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [currentStep.id, data.notificationPermissionStatus, updateOnboardingData]);

  const persistAndNavigate = useCallback(
    (options: {
      completed: boolean;
      skipped: boolean;
      nextStepId?: OnboardingStepId;
      patch?: Partial<OnboardingData>;
    }) => {
      const latest = useAppStore.getState().onboarding.data;
      const merged: OnboardingData = { ...latest, ...(options.patch ?? {}) };
      const completedIds = new Set(merged.completedStepIds ?? []);
      const skippedIds = new Set(merged.skippedStepIds ?? []);
      if (options.skipped) {
        skippedIds.add(currentStep.id);
        completedIds.delete(currentStep.id);
      } else if (options.completed) {
        completedIds.add(currentStep.id);
        skippedIds.delete(currentStep.id);
      }
      merged.completedStepIds = [...completedIds];
      merged.skippedStepIds = [...skippedIds];
      merged.onboardingFlowVersion = 3;
      updateOnboardingData(merged);
      trackEvent(options.skipped ? 'onboarding_step_skipped' : 'onboarding_step_completed', {
        step_id: currentStep.id,
        step_number: flowSummary.currentStepNumber,
        skipped: options.skipped,
      });
      if (currentStep.id === 'welcome' && !options.skipped) {
        trackEvent('onboarding_started', { entry_point: auth.isGuest ? 'guest' : 'account' });
      }
      if (returnToSummary) {
        void syncOnboardingToApi({
          stepId: currentStep.id,
          stepData: pickStepData(currentStep.id, merged) as Record<string, unknown>,
          skipped: options.skipped,
        });
        router.replace(`/(onboarding)/step/summary` as Href);
        return;
      }
      const nextFlow = getRelevantOnboardingSteps(merged);
      const currentIndex = nextFlow.findIndex((step) => step.id === currentStep.id);
      const explicitNext = options.nextStepId ? nextFlow.find((step) => step.id === options.nextStepId) : undefined;
      const next = explicitNext ?? nextFlow[currentIndex + 1] ?? nextFlow[nextFlow.length - 1];
      goToOnboardingStep(Math.max(1, currentIndex + 2), next?.id ?? 'summary');
      void syncOnboardingToApi({
        stepId: currentStep.id,
        stepData: pickStepData(currentStep.id, merged) as Record<string, unknown>,
        skipped: options.skipped,
      });
      router.replace(`/(onboarding)/step/${next?.id ?? 'summary'}` as Href);
    },
    [auth.isGuest, currentStep.id, flowSummary.currentStepNumber, goToOnboardingStep, returnToSummary, router, updateOnboardingData],
  );

  const goNext = () => {
    const result = validateOnboardingStep(currentStep.id, data);
    if (!result.valid) {
      setFormError(result.errors[0] ?? 'Please check your answer.');
      haptics.error();
      return;
    }
    if (currentStep.id === 'notifications') {
      updateOnboardingData({
        notificationPrefs: {
          ...DEFAULT_NOTIFICATION_PREFS,
          ...(data.notificationPrefs ?? {}),
        },
      });
    }
    if (currentStep.id === 'workout_availability' && customDurationEnabled) {
      const parsed = Number(customDuration);
      if (!Number.isFinite(parsed) || parsed < 5 || parsed > 240) {
        setFormError('Enter a session length between 5 and 240 minutes.');
        return;
      }
      updateOnboardingData({ workoutDurationMinutes: Math.round(parsed), workoutDurationCustomMinutes: Math.round(parsed) });
    }
    haptics.selection();
    persistAndNavigate({ completed: true, skipped: false });
  };

  const goSkip = () => {
    if (!currentStep.optional) return;
    haptics.selection();
    persistAndNavigate({ completed: false, skipped: true });
  };

  const goBack = () => {
    if (returnToSummary) {
      router.replace('/(onboarding)/step/summary' as Href);
      return;
    }
    const previous = getPreviousOnboardingStep(currentStep.id, data);
    if (!previous) {
      router.replace('/(auth)/welcome');
      return;
    }
    haptics.light();
    const index = flow.findIndex((step) => step.id === previous.id);
    goToOnboardingStep(Math.max(1, index + 1), previous.id);
    router.replace(`/(onboarding)/step/${previous.id}` as Href);
  };

  const editFromSummary = (stepId: OnboardingStepId) => {
    const target = flow.find((step) => step.id === stepId);
    if (!target) {
      const nextFlow = getRelevantOnboardingSteps({
        ...data,
        ramadanModeEnabled: stepId === 'ramadan_personalization' ? true : data.ramadanModeEnabled,
      });
      const fallback = nextFlow.find((step) => step.id === stepId) ?? nextFlow[nextFlow.length - 1];
      if (!fallback) return;
      const index = nextFlow.findIndex((step) => step.id === fallback.id);
      goToOnboardingStep(Math.max(1, index + 1), fallback.id);
      router.replace(`/(onboarding)/step/${fallback.id}?returnTo=summary` as Href);
      return;
    }
    const index = flow.findIndex((step) => step.id === stepId);
    goToOnboardingStep(Math.max(1, index + 1), stepId);
    router.replace(`/(onboarding)/step/${stepId}?returnTo=summary` as Href);
  };

  const finish = async () => {
    if (finishing) return;
    const result = validateOnboardingStep('summary', data);
    if (!result.valid) {
      setFormError(result.errors[0] ?? 'A required answer is missing.');
      haptics.error();
      return;
    }
    setFinishing(true);
    const merged: OnboardingData = {
      ...data,
      notificationPrefs: { ...DEFAULT_NOTIFICATION_PREFS, ...(data.notificationPrefs ?? {}) },
      dietaryPreferences: data.dietaryPreferences?.length ? data.dietaryPreferences : ['halal'],
      completedStepIds: [...new Set([...(data.completedStepIds ?? []), 'summary'])],
      onboardingFlowVersion: 3,
    };
    updateOnboardingData(merged);
    completeOnboarding();
    haptics.success();
    trackEvent('onboarding_completed', { success: true, is_new_account: !onboarding.completed });
    const latest = useAppStore.getState().onboarding;
    await syncOnboardingComplete({
      progress: latest,
      data: merged as Record<string, unknown>,
      currentStepId: 'summary',
      currentStep: latest.currentStep,
    });
    setFinishing(false);
    router.replace('/home');
  };

  const requestNotificationPermission = async () => {
    if (Platform.OS === 'web') {
      toast.showToast('Device notifications are not available on web previews.', { variant: 'info' });
      return;
    }
    setPermissionBusy(true);
    try {
      let permission = await Notifications.getPermissionsAsync();
      if (!permission.granted && permission.canAskAgain !== false) {
        const askedAt = new Date().toISOString();
        permission = await Notifications.requestPermissionsAsync();
        const status: NotificationPermissionStatus = permission.granted
          ? 'granted'
          : permission.canAskAgain === false
            ? 'previously_denied'
            : 'denied';
        updateOnboardingData({ notificationPermissionStatus: status, notificationPermissionAskedAt: askedAt });
        toast.showToast(
          permission.granted
            ? 'Notifications enabled on this device.'
            : 'Notifications are off. You can enable them later in Settings.',
          { variant: permission.granted ? 'success' : 'info' },
        );
      } else if (!permission.granted) {
        updateOnboardingData({ notificationPermissionStatus: 'previously_denied' });
        toast.showToast('Notifications are blocked in device settings.', { variant: 'info' });
      } else {
        updateOnboardingData({ notificationPermissionStatus: 'granted' });
      }
    } catch {
      updateOnboardingData({ notificationPermissionStatus: 'unavailable' });
      toast.showToast('Notification permission is unavailable right now.', { variant: 'info' });
    } finally {
      setPermissionBusy(false);
    }
  };

  const setField = (patch: Partial<OnboardingData>) => {
    updateOnboardingData(patch);
    setFormError(null);
  };

  const toggleArrayValue = <T extends string | number>(current: T[] | undefined, value: T): T[] => {
    const list = current ?? [];
    return list.includes(value) ? list.filter((item) => item !== value) : [...list, value];
  };

  const goalOptions = GOAL_OPTIONS;
  const selectedEquipment = data.equipment ?? [];
  const selectedDays = data.preferredWorkoutDays ?? [];
  const selectedDiet = data.dietaryPreferences ?? [];
  const selectedAllergies = data.allergies ?? [];
  const selectedCuisines = data.cuisines ?? [];
  const selectedConstraints = data.constraints ?? [];
  const selectedFasting = data.fastingSchedule ?? [];
  const notificationPrefs = { ...DEFAULT_NOTIFICATION_PREFS, ...(data.notificationPrefs ?? {}) };

  const renderStep = () => {
    switch (currentStep.id) {
      case 'welcome':
        return (
          <View style={{ gap: spacing[4] }}>
            <PhotoHero
              photoKey="fitnessHero"
              height={276}
              radius={24}
              contentPosition="center"
              overlayColors={['rgba(4, 20, 15, 0.02)', 'rgba(4, 20, 15, 0.84)']}
              accessibilityLabel="Athlete training with dumbbells"
            >
              <View style={{ flex: 1, justifyContent: 'flex-end', padding: 16 }}>
                <AppText variant="caption" weight="semibold" color="#C7F76A" style={{ letterSpacing: 0.3 }}>
                  Built around your real life
                </AppText>
                <AppText variant="section" weight="bold" color="#F5F8F6" style={{ marginTop: 3, fontSize: 20, lineHeight: 25 }}>
                  Move well. Eat well. Live with purpose.
                </AppText>
              </View>
            </PhotoHero>
            <InfoBox icon={Clock}>
              About {flowSummary.estimatedMinutes} minutes · {flowSummary.totalSteps} short screens · non-essential questions can be skipped and edited later.
            </InfoBox>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              <Badge label="Workouts" tone="primary" />
              <Badge label="Halal nutrition" tone="primary" />
              <Badge label="Optional faith routine" tone="demo" />
            </View>
          </View>
        );
      case 'personal_info':
        return (
          <View style={{ gap: spacing[4] }}>
            <TextInput
              label="Preferred first name"
              placeholder="e.g. Aisha"
              autoCapitalize="words"
              autoFocus
              value={data.preferredName ?? data.name ?? (profile.displayName !== 'Friend' ? profile.displayName : '')}
              onChangeText={(value) => setField({ preferredName: value, name: value })}
              hint="Used for greetings and your personal experience."
              maxLength={60}
              required
            />
            <Stepper
              label="Age"
              value={data.age ?? 29}
              min={13}
              max={100}
              step={1}
              suffix="years"
              onChange={(value) => setField({ age: value, ageBand: value < 18 ? '13-17' : undefined })}
            />
            {isMinor ? (
              <InfoBox icon={ShieldCheck}>
                Sunnah Fit provides age-appropriate activity and general wellness guidance for under-18s. Adult nutrition targets and restrictive weight-loss goals are not shown.
              </InfoBox>
            ) : null}
            <TextInput
              label="Country code"
              placeholder="Auto-suggested · e.g. LK, AE, SA, US"
              autoCapitalize="characters"
              autoCorrect={false}
              maxLength={2}
              value={data.countryCode ?? ''}
              onChangeText={(value) => setField({ countryCode: value.replace(/[^A-Za-z]/g, '').toUpperCase() })}
              hint="Suggested from your device. You can change it."
              required
            />
            <SelectInput
              label="Preferred language"
              value={data.language ?? preferences.language}
              onChange={(value) => setField({ language: value })}
              options={SUPPORTED_LANGUAGES.map((language) => ({
                value: language.code,
                label: `${language.label}${language.nativeName !== language.label ? ` · ${language.nativeName}` : ''}`,
              }))}
              hint="English is fully available now. Additional interface translations are being prepared."
            />
            <View>
              <SectionLabel>Measurement system</SectionLabel>
              <UnitSelector value={units} onChange={(value) => setField({ units: value })} />
            </View>
            <View>
              <SectionLabel>Calculation information (optional)</SectionLabel>
              <SelectInput
                label="Sex information"
                value={data.gender ?? 'prefer_not_to_say'}
                onChange={(value) => setField({ gender: value as OnboardingData['gender'] })}
                options={GENDER_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
                hint="Only requested because future nutrition calculations may depend on it. You can choose “Prefer not to say” and still use every tracking feature."
              />
            </View>
          </View>
        );
      case 'goal':
        return (
          <View style={{ gap: spacing[4] }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[3] }}>
              {goalOptions.map((option) => {
                const selected = data.goal === option.value;
                const Icon = GOAL_ICONS[option.value];
                return (
                  <PressableScale
                    key={option.value}
                    onPress={() => {
                      haptics.selection();
                      const nextSecondary = (data.secondaryGoals ?? []).filter((item) => item !== option.value);
                      setField({ goal: option.value, secondaryGoals: nextSecondary });
                    }}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`${option.label}. ${option.description ?? ''}`}
                    style={{
                      width: '47.8%',
                      flexGrow: 1,
                      minHeight: 128,
                      borderRadius: radii.card,
                      borderWidth: selected ? 2 : 1,
                      borderColor: selected ? colors.primary : colors.border,
                      backgroundColor: selected ? colors.primarySoft : colors.surface,
                      padding: spacing[4],
                      justifyContent: 'space-between',
                    }}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <View style={{ width: 40, height: 40, borderRadius: radii.md, backgroundColor: selected ? colors.surface : colors.surfaceSecondary, alignItems: 'center', justifyContent: 'center' }}>
                        <AppIcon icon={Icon} size={20} color={selected ? colors.primaryDark : colors.textSecondary} />
                      </View>
                      {selected ? (
                        <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' }}>
                          <AppIcon icon={Check} size={13} color={colors.onPrimary} strokeWidth={2.8} />
                        </View>
                      ) : (
                        <AppText style={{ fontSize: 18, lineHeight: 22 }}>{option.emoji}</AppText>
                      )}
                    </View>
                    <View>
                      <AppText variant="cardTitle" style={{ fontSize: 15.5 }}>
                        {option.label}
                      </AppText>
                      <AppText variant="caption" tone="secondary" style={{ marginTop: 2 }} numberOfLines={2}>
                        {option.description}
                      </AppText>
                    </View>
                  </PressableScale>
                );
              })}
            </View>
            <View>
              <SectionLabel>Secondary goals (optional)</SectionLabel>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {goalOptions
                  .filter((option) => option.value !== data.goal)
                  .map((option) => (
                    <Chip
                      key={option.value}
                      label={option.label}
                      selected={(data.secondaryGoals ?? []).includes(option.value)}
                      onPress={() => setField({ secondaryGoals: toggleArrayValue(data.secondaryGoals, option.value) })}
                    />
                  ))}
              </View>
            </View>
            <InfoBox>
              Your primary goal personalizes which questions appear next. For example, target weight is only shown for weight or muscle goals when weight focus is allowed.
            </InfoBox>
          </View>
        );
      case 'measurements':
        return (
          <View style={{ gap: spacing[4] }}>
            <UnitSelector value={units} onChange={(value) => setField({ units: value })} />
            <AppCard variant="default" padding={spacing[5]}>
              <HeightSelector
                valueCm={data.heightCm ?? 170}
                onChange={(value) => setField({ heightCm: Math.round(value) })}
                units={units}
                label="Height"
              />
            </AppCard>
            <AppCard variant="default" padding={spacing[5]}>
              <WeightRuler
                valueKg={data.currentWeightKg ?? 75}
                onChange={(value) => setField({ currentWeightKg: Math.round(value * 10) / 10 })}
                units={units}
                label="Current weight"
              />
            </AppCard>
            {!isMinor && !data.avoidWeightFocus && ['lose_fat', 'build_muscle'].includes(data.goal ?? '') ? (
              <AppCard variant="default" padding={spacing[5]}>
                <WeightRuler
                  valueKg={data.targetWeightKg ?? Math.max(45, (data.currentWeightKg ?? 75) - 5)}
                  onChange={(value) => setField({ targetWeightKg: Math.round(value * 10) / 10 })}
                  units={units}
                  label="Optional target weight"
                />
                <AppText variant="caption" tone="muted" style={{ marginTop: spacing[3] }}>
                  A gentle direction only. Sunnah Fit does not create crash plans, extreme targets or guaranteed timelines.
                </AppText>
              </AppCard>
            ) : null}
            <InfoBox icon={ShieldCheck}>
              Measurements are stored in canonical metric units on your device and only converted for display. You can skip this step or edit it later.
            </InfoBox>
          </View>
        );
      case 'fitness_experience':
        return (
          <View style={{ gap: spacing[4] }}>
            <View style={{ gap: spacing[2] }}>
              <SectionLabel>Experience level</SectionLabel>
              {EXPERIENCE_OPTIONS.map((option) => (
                <OptionCard
                  key={option.value}
                  title={option.label}
                  description={option.description}
                  selected={data.experience === option.value}
                  onPress={() => setField({ experience: option.value })}
                />
              ))}
            </View>
            <View style={{ gap: spacing[2] }}>
              <SectionLabel>Current activity</SectionLabel>
              {[
                { value: 'sedentary' as const, label: 'Mostly seated', description: 'Little movement through the day' },
                { value: 'light' as const, label: 'Lightly active', description: 'Light movement 1–2 days a week' },
                { value: 'moderate' as const, label: 'Moderately active', description: 'Active 3–4 days a week' },
                { value: 'active' as const, label: 'Highly active', description: 'Active most days' },
                { value: 'very_active' as const, label: 'Physically demanding routine', description: 'Physical work or daily training' },
              ].map((option) => (
                <OptionCard
                  key={option.value}
                  title={option.label}
                  description={option.description}
                  selected={data.activityLevel === option.value}
                  onPress={() => setField({ activityLevel: option.value })}
                  compact
                />
              ))}
            </View>
            <View>
              <SectionLabel>Preferred training (choose any)</SectionLabel>
              <ChipMulti
                options={TRAINING_PREFERENCE_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
                selected={data.trainingPreferences ?? []}
                onToggle={(value) => setField({ trainingPreferences: toggleArrayValue(data.trainingPreferences, value as TrainingPreference) })}
              />
            </View>
            <View>
              <SectionLabel>Where do you usually train?</SectionLabel>
              <ChipMulti
                options={LOCATION_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
                selected={data.workoutLocation ? [data.workoutLocation] : []}
                onToggle={(value) => setField({ workoutLocation: value as OnboardingData['workoutLocation'] })}
              />
            </View>
          </View>
        );
      case 'equipment':
        return (
          <View style={{ gap: spacing[4] }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[3] }}>
              {EQUIPMENT_OPTIONS.map((option) => {
                const isSelected = selectedEquipment.includes(option.value);
                const Icon = EQUIPMENT_ICONS[option.value];
                return (
                  <PressableScale
                    key={option.value}
                    onPress={() => {
                      haptics.selection();
                      setField({ equipment: normalizeEquipmentSelection(selectedEquipment, option.value) as Equipment[] });
                    }}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: isSelected }}
                    accessibilityLabel={option.label}
                    style={{
                      width: '47.8%',
                      flexGrow: 1,
                      minHeight: 86,
                      borderRadius: radii.lg,
                      borderWidth: isSelected ? 2 : 1,
                      borderColor: isSelected ? colors.primary : colors.border,
                      backgroundColor: isSelected ? colors.primarySoft : colors.surface,
                      padding: spacing[3],
                      gap: 6,
                    }}
                  >
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                      <AppIcon icon={Icon} size={20} color={isSelected ? colors.primaryDark : colors.textSecondary} />
                      {isSelected ? <AppIcon icon={Check} size={16} color={colors.primaryDark} strokeWidth={2.6} /> : null}
                    </View>
                    <AppText variant="label" weight="semibold" numberOfLines={1}>
                      {option.label}
                    </AppText>
                    <AppText variant="caption" tone="secondary" numberOfLines={1}>
                      {option.description}
                    </AppText>
                  </PressableScale>
                );
              })}
            </View>
            <InfoBox>Select everything you can access. Choosing “No equipment” clears incompatible choices. You can change this any time.</InfoBox>
          </View>
        );
      case 'workout_availability':
        return (
          <View style={{ gap: spacing[4] }}>
            <View>
              <SectionLabel>Preferred workout days</SectionLabel>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 4 }}>
                {WEEK_DAYS.map((day, index) => {
                  const selected = selectedDays.includes(index);
                  return (
                    <PressableScale
                      key={day}
                      onPress={() => {
                        haptics.selection();
                        setField({ preferredWorkoutDays: toggleArrayValue(data.preferredWorkoutDays, index) });
                      }}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selected }}
                      accessibilityLabel={day}
                      style={{
                        flex: 1,
                        minHeight: 48,
                        borderRadius: 16,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: selected ? colors.primary : colors.surfaceSecondary,
                        borderWidth: 1,
                        borderColor: selected ? colors.primary : colors.border,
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
            <Stepper
              label="Workouts per week"
              value={data.weeklyWorkoutFrequency ?? 4}
              min={1}
              max={7}
              onChange={(value) => setField({ weeklyWorkoutFrequency: value })}
              suffix="days"
            />
            <View>
              <SectionLabel>Session length</SectionLabel>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {DURATION_OPTIONS.map((minutes) => (
                  <Chip
                    key={minutes}
                    label={`${minutes} min`}
                    selected={!customDurationEnabled && (data.workoutDurationMinutes ?? 30) === minutes}
                    onPress={() => {
                      setCustomDurationEnabled(false);
                      setField({ workoutDurationMinutes: minutes, workoutDurationCustomMinutes: undefined });
                    }}
                  />
                ))}
                <Chip
                  label="Custom"
                  selected={customDurationEnabled}
                  onPress={() => {
                    setCustomDurationEnabled(true);
                    const parsed = Number(customDuration);
                    if (Number.isFinite(parsed) && parsed >= 5 && parsed <= 240) {
                      setField({ workoutDurationMinutes: Math.round(parsed), workoutDurationCustomMinutes: Math.round(parsed) });
                    }
                  }}
                />
              </View>
              {customDurationEnabled ? (
                <View style={{ marginTop: spacing[3] }}>
                  <NumberInput
                    label="Custom session length"
                    value={customDuration}
                    onChangeText={(value) => {
                      setCustomDuration(value);
                      const parsed = Number(value);
                      if (Number.isFinite(parsed) && parsed >= 5 && parsed <= 240) {
                        setField({ workoutDurationMinutes: Math.round(parsed), workoutDurationCustomMinutes: Math.round(parsed) });
                      }
                    }}
                    decimal={false}
                    suffix="min"
                    placeholder="e.g. 25"
                  />
                </View>
              ) : null}
            </View>
            <SelectInput
              label="Preferred time of day"
              value={data.preferredWorkoutTime ?? 'flexible'}
              onChange={(value) => setField({ preferredWorkoutTime: value })}
              options={WORKOUT_TIME_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
              hint="Includes After Isha and flexible options. Ramadan preferences can override this separately."
            />
            <ToggleSwitch
              label="My schedule changes week to week"
              description="We keep plans flexible instead of assigning rigid days."
              value={data.scheduleFlexible ?? false}
              onValueChange={(value) => setField({ scheduleFlexible: value })}
            />
            <InfoBox>We only schedule sessions within the availability you choose, and keep your scheduling preferences independent from future generated programs.</InfoBox>
          </View>
        );
      case 'dietary_preferences':
        return (
          <View style={{ gap: spacing[4] }}>
            <View>
              <SectionLabel>Dietary preferences</SectionLabel>
              <ChipMulti
                options={DIETARY_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
                selected={selectedDiet}
                onToggle={(value) => setField({ dietaryPreferences: toggleArrayValue(data.dietaryPreferences, value as DietaryPreference) })}
              />
            </View>
            <View>
              <SectionLabel>Allergies & restrictions (optional)</SectionLabel>
              <ChipMulti
                options={ALLERGY_OPTIONS.map((item) => ({ value: item, label: item }))}
                selected={selectedAllergies}
                onToggle={(value) => setField({ allergies: toggleArrayValue(data.allergies, value) })}
              />
              {selectedAllergies.includes('Other') ? (
                <View style={{ marginTop: spacing[3] }}>
                  <TextInput
                    label="Other allergy or restriction"
                    placeholder="Describe briefly"
                    value={data.otherAllergies ?? ''}
                    onChangeText={(value) => setField({ otherAllergies: value })}
                    maxLength={280}
                    hint="This stays private on your device and account."
                  />
                </View>
              ) : null}
            </View>
            <View>
              <SectionLabel>Ingredients you would rather avoid (optional)</SectionLabel>
              <ChipMulti
                options={DISLIKED_INGREDIENT_OPTIONS.map((item) => ({ value: item, label: item }))}
                selected={data.dislikedIngredients ?? []}
                onToggle={(value) => setField({ dislikedIngredients: toggleArrayValue(data.dislikedIngredients, value) })}
              />
            </View>
            <InfoBox icon={ShieldCheck}>
              Allergy information is sensitive and stored privately. Future meal suggestions will use it as a constraint, but AI-generated recipes can never be guaranteed allergen-free — always check labels and ingredients.
            </InfoBox>
          </View>
        );
      case 'cuisine_preferences':
        return (
          <View style={{ gap: spacing[4] }}>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing[3] }}>
              {CUISINE_CATALOG.map((cuisine) => (
                <CuisineOptionCard
                  key={cuisine.id}
                  cuisine={cuisine}
                  selected={selectedCuisines.includes(cuisine.id)}
                  onPress={() => {
                    haptics.selection();
                    setField({ cuisines: toggleArrayValue(data.cuisines, cuisine.id) });
                  }}
                />
              ))}
            </View>
            <View>
              <SectionLabel>How do you usually eat? (optional)</SectionLabel>
              <ChipMulti
                options={COOKING_PREFERENCE_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
                selected={data.cookingPreferences ?? []}
                onToggle={(value) => setField({ cookingPreferences: toggleArrayValue(data.cookingPreferences, value as CookingPreference) })}
              />
            </View>
            <View>
              <SectionLabel>Food budget (optional)</SectionLabel>
              <View style={{ gap: 10 }}>
                {BUDGET_OPTIONS.map((option) => (
                  <OptionCard
                    key={option.value}
                    title={option.value === 'balanced' ? 'Moderate' : option.label}
                    description={option.description}
                    selected={data.foodBudget === option.value}
                    onPress={() => setField({ foodBudget: option.value })}
                    compact
                  />
                ))}
              </View>
            </View>
            <AppCard variant="default" padding={spacing[4]} style={{ gap: spacing[3] }}>
              <AppText variant="cardTitle" style={{ fontSize: 15 }}>
                Custom budget (optional)
              </AppText>
              <View style={{ flexDirection: 'row', gap: spacing[3] }}>
                <View style={{ flex: 1 }}>
                  <TextInput
                    label="Currency"
                    value={budgetCurrency}
                    onChangeText={(value) => {
                      const next = value.replace(/[^A-Za-z]/g, '').toUpperCase().slice(0, 3);
                      setBudgetCurrency(next);
                      setField({ budgetCurrency: next });
                    }}
                    autoCapitalize="characters"
                    maxLength={3}
                    placeholder="USD"
                  />
                </View>
                <View style={{ flex: 1.4 }}>
                  <NumberInput
                    label="Amount"
                    value={weeklyBudget}
                    onChangeText={(value) => {
                      setWeeklyBudget(value);
                      const parsed = Number(value);
                      if (value.trim() === '') setField({ weeklyFoodBudget: undefined });
                      else if (Number.isFinite(parsed) && parsed >= 0) {
                        setField({ weeklyFoodBudget: parsed, budgetCurrency: budgetCurrency || 'USD', budgetPeriod: 'week' });
                      }
                    }}
                    decimal={false}
                    placeholder="Weekly"
                  />
                </View>
              </View>
              <AppText variant="caption" tone="muted">
                Optional and never inferred from your nationality or location. Stored with your preferred currency.
              </AppText>
            </AppCard>
          </View>
        );
      case 'islamic_lifestyle': {
        const prayerEnabled = Boolean(data.prayerIntegration || data.prayerTimeDisplay || data.prayerReminders || data.prayerVisibility);
        return (
          <View style={{ gap: spacing[4] }}>
            <InfoBox icon={ShieldCheck}>
              Everything on this screen is optional. You can use Sunnah Fit without enabling any religious tracking, and skipping never affects scores or recommendations.
            </InfoBox>
            <AppCard variant="default" padding={spacing[4]}>
              <AppText variant="cardTitle" style={{ fontSize: 15, marginBottom: spacing[2] }}>
                Prayer & daily rhythm
              </AppText>
              <ToggleSwitch
                label="Prayer-aware workout scheduling"
                description="Future session suggestions can avoid prayer windows."
                value={data.prayerIntegration ?? false}
                onValueChange={(value) => setField({ prayerIntegration: value, prayerVisibility: value ? (data.prayerVisibility ?? true) : data.prayerVisibility })}
              />
              <ToggleSwitch
                label="Show prayer times in the app"
                description="Uses sample times until accurate calculation is configured."
                value={data.prayerTimeDisplay ?? false}
                onValueChange={(value) => setField({ prayerTimeDisplay: value, prayerVisibility: value })}
              />
              <ToggleSwitch
                label="Prayer reminders"
                description="Optional alerts around prayer times."
                value={data.prayerReminders ?? false}
                onValueChange={(value) => setField({ prayerReminders: value })}
              />
            </AppCard>
            {prayerEnabled ? (
              <AppCard variant="default" padding={spacing[4]} style={{ gap: spacing[3] }}>
                <SelectInput
                  label="Prayer calculation method"
                  value={data.prayerCalculationMethod ?? 'muslim_world_league'}
                  onChange={(value) => setField({ prayerCalculationMethod: value })}
                  options={[
                    { value: 'muslim_world_league', label: 'Muslim World League' },
                    { value: 'isna', label: 'ISNA' },
                    { value: 'umm_al_qura', label: 'Umm al-Qura' },
                    { value: 'karachi', label: 'Karachi' },
                    { value: 'egypt', label: 'Egyptian General Authority' },
                  ]}
                  hint="Prepared for a future prayer engine. Current times are sample values."
                />
                <SegmentedControl
                  label="Asr calculation"
                  value={data.asrMethod ?? 'standard'}
                  onChange={(value) => setField({ asrMethod: value as OnboardingData['asrMethod'] })}
                  options={[
                    { value: 'standard', label: 'Standard' },
                    { value: 'hanafi', label: 'Hanafi' },
                  ]}
                />
                <TextInput
                  label="City label"
                  value={data.prayerLocationName ?? ''}
                  onChangeText={(value) => setField({ prayerLocationName: value })}
                  placeholder="e.g. Colombo"
                  hint="We never request GPS location here. Enter a city manually; you can add local mosque adjustments later."
                />
              </AppCard>
            ) : null}
            <AppCard variant="default" padding={spacing[4]}>
              <AppText variant="cardTitle" style={{ fontSize: 15, marginBottom: spacing[2] }}>
                Fasting & Ramadan
              </AppText>
              <ToggleSwitch
                label="Ramadan mode"
                description="Adds Suhoor/Iftar structure and gentle Ramadan plans. Your normal preferences are preserved."
                value={data.ramadanModeEnabled ?? false}
                onValueChange={(value) => setField({ ramadanModeEnabled: value })}
              />
              <ToggleSwitch
                label="Voluntary fasting support"
                description="Optional support for Mondays/Thursdays, White days or custom fasts."
                value={data.voluntaryFastingEnabled ?? false}
                onValueChange={(value) => setField({ voluntaryFastingEnabled: value })}
              />
              <ToggleSwitch
                label="Hijri calendar"
                description="Show Hijri dates alongside local dates."
                value={data.hijriCalendarEnabled ?? preferences.hijriDateEnabled}
                onValueChange={(value) => setField({ hijriCalendarEnabled: value })}
              />
              <ToggleSwitch
                label="Suhoor reminders"
                value={data.showSuhoorReminder ?? true}
                onValueChange={(value) => setField({ showSuhoorReminder: value })}
              />
              <ToggleSwitch
                label="Iftar reminders"
                value={data.showIftarReminder ?? true}
                onValueChange={(value) => setField({ showIftarReminder: value })}
              />
            </AppCard>
            <View>
              <SectionLabel>Fasting preferences (optional)</SectionLabel>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {[
                  { value: 'ramadan', label: 'Ramadan' },
                  { value: 'monday_thursday', label: 'Mondays & Thursdays' },
                  { value: 'white_days', label: 'White days' },
                  { value: 'custom', label: 'Occasional / custom' },
                  { value: 'none', label: 'I do not currently fast' },
                  { value: 'prefer_not_to_say', label: 'Prefer not to specify' },
                ].map((option) => (
                  <Chip
                    key={option.value}
                    label={option.label}
                    selected={selectedFasting.includes(option.value as FastingSchedulePreference)}
                    onPress={() => {
                      let next: FastingSchedulePreference[];
                      if (option.value === 'none' || option.value === 'prefer_not_to_say') {
                        next = selectedFasting.includes(option.value as FastingSchedulePreference) ? [] : [option.value as FastingSchedulePreference];
                      } else {
                        const value = option.value as FastingType;
                        const cleaned = selectedFasting.filter((item) => item !== 'none' && item !== 'prefer_not_to_say');
                        next = cleaned.includes(value)
                          ? cleaned.filter((item) => item !== value)
                          : [...cleaned, value];
                      }
                      const preferred = next.filter((item): item is FastingType => item !== 'none' && item !== 'prefer_not_to_say');
                      setField({
                        fastingSchedule: next,
                        fastingPreferences: preferred,
                        fastingEnabled: next.length > 0 && !next.every((item) => item === 'none' || item === 'prefer_not_to_say'),
                        voluntaryFastingEnabled: preferred.some((item) => item !== 'ramadan'),
                      });
                    }}
                  />
                ))}
              </View>
            </View>
          </View>
        );
      }
      case 'ramadan_personalization':
        return (
          <View style={{ gap: spacing[4] }}>
            <View>
              <SectionLabel>What would you like to focus on during Ramadan?</SectionLabel>
              <View style={{ gap: 8 }}>
                {RAMADAN_FOCUS_OPTIONS.map((option) => (
                  <OptionCard
                    key={option.value}
                    title={option.label}
                    selected={(data.ramadanFocus ?? []).includes(option.value)}
                    onPress={() => setField({ ramadanFocus: toggleArrayValue(data.ramadanFocus, option.value) })}
                    compact
                    role="checkbox"
                  />
                ))}
              </View>
            </View>
            <View>
              <SectionLabel>Preferred movement periods</SectionLabel>
              <ChipMulti
                options={RAMADAN_WORKOUT_PERIOD_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
                selected={data.ramadanWorkoutPeriods ?? []}
                onToggle={(value) => setField({ ramadanWorkoutPeriods: toggleArrayValue(data.ramadanWorkoutPeriods, value as RamadanWorkoutPeriod) })}
              />
              <AppText variant="caption" tone="muted" style={{ marginTop: 8 }}>
                These are scheduling preferences only. No time is presented as universally suitable for exercise.
              </AppText>
            </View>
            <AppCard variant="default" padding={spacing[4]}>
              <ToggleSwitch
                label="Suhoor reminders during Ramadan"
                value={data.showSuhoorReminder ?? true}
                onValueChange={(value) => setField({ showSuhoorReminder: value })}
              />
              <ToggleSwitch
                label="Iftar reminders during Ramadan"
                value={data.showIftarReminder ?? true}
                onValueChange={(value) => setField({ showIftarReminder: value })}
              />
            </AppCard>
            <View>
              <SectionLabel>Non-fasting days you want to mark (optional)</SectionLabel>
              <AppText variant="caption" tone="secondary" style={{ marginBottom: 8 }}>
                No explanation is ever required. Non-fasting days are neutral and never affect scores.
              </AppText>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
                {Array.from({ length: 30 }, (_, index) => index + 1).map((day) => {
                  const selected = (data.ramadanNonFastingDays ?? []).includes(day);
                  return (
                    <PressableScale
                      key={day}
                      onPress={() => setField({ ramadanNonFastingDays: toggleArrayValue(data.ramadanNonFastingDays, day) })}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selected }}
                      accessibilityLabel={`Ramadan day ${day}`}
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: 14,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: selected ? colors.primary : colors.surfaceSecondary,
                        borderWidth: 1,
                        borderColor: selected ? colors.primary : colors.border,
                      }}
                    >
                      <AppText variant="caption" weight="semibold" color={selected ? colors.onPrimary : colors.textSecondary}>
                        {day}
                      </AppText>
                    </PressableScale>
                  );
                })}
              </View>
            </View>
            <InfoBox>
              Ramadan preferences are stored separately. Turning Ramadan mode off later restores your regular fitness settings while keeping these preferences for next year.
            </InfoBox>
          </View>
        );
      case 'personal_constraints':
        return (
          <View style={{ gap: spacing[4] }}>
            <View style={{ gap: 8 }}>
              {PERSONAL_CONSTRAINT_OPTIONS.map((option) => (
                <OptionCard
                  key={option.value}
                  title={option.label}
                  description={option.description}
                  selected={selectedConstraints.includes(option.value)}
                  onPress={() => {
                    const next = toggleArrayValue(data.constraints, option.value);
                    setField({ constraints: next, avoidWeightFocus: next.includes('avoid_weight_focus') });
                  }}
                  role="checkbox"
                />
              ))}
            </View>
            <InfoBox icon={ShieldCheck}>
              This is optional and private. We collect only the minimum needed to adapt future movement suggestions and never request detailed medical histories, diagnose conditions or create treatment plans. General tracking remains available.
            </InfoBox>
          </View>
        );
      case 'daily_routine':
        return (
          <View style={{ gap: spacing[4] }}>
            <AppCard variant="default" padding={spacing[4]} style={{ gap: spacing[3] }}>
              <TimePicker label="Typical wake-up time" value={data.sleepWakeTime ?? '05:30'} onChange={(value) => setField({ sleepWakeTime: value })} />
              <TimePicker label="Typical bedtime" value={data.sleepBedtime ?? '22:30'} onChange={(value) => setField({ sleepBedtime: value })} />
              <AppText variant="caption" tone="muted">
                Night shifts and schedules spanning midnight are supported. Times are stored locally in your timezone.
              </AppText>
            </AppCard>
            <AppCard variant="default" padding={spacing[4]} style={{ gap: spacing[3] }}>
              <ToggleSwitch
                label="Working hours"
                description="Optional; helps place reminders around work."
                value={workHoursEnabled}
                onValueChange={(value) => {
                  setWorkHoursEnabled(value);
                  if (value) setField({ workHoursStart: data.workHoursStart ?? '09:00', workHoursEnd: data.workHoursEnd ?? '17:00' });
                  else setField({ workHoursStart: undefined, workHoursEnd: undefined });
                }}
              />
              {workHoursEnabled ? (
                <>
                  <TimePicker label="Work starts" value={data.workHoursStart ?? '09:00'} onChange={(value) => setField({ workHoursStart: value })} />
                  <TimePicker label="Work ends" value={data.workHoursEnd ?? '17:00'} onChange={(value) => setField({ workHoursEnd: value })} />
                </>
              ) : null}
              <ToggleSwitch
                label="Study hours"
                description="Optional; useful for students and shift workers."
                value={studyHoursEnabled}
                onValueChange={(value) => {
                  setStudyHoursEnabled(value);
                  if (value) setField({ studyHoursStart: data.studyHoursStart ?? '18:00', studyHoursEnd: data.studyHoursEnd ?? '20:00' });
                  else setField({ studyHoursStart: undefined, studyHoursEnd: undefined });
                }}
              />
              {studyHoursEnabled ? (
                <>
                  <TimePicker label="Study starts" value={data.studyHoursStart ?? '18:00'} onChange={(value) => setField({ studyHoursStart: value })} />
                  <TimePicker label="Study ends" value={data.studyHoursEnd ?? '20:00'} onChange={(value) => setField({ studyHoursEnd: value })} />
                </>
              ) : null}
            </AppCard>
            <AppCard variant="default" padding={spacing[4]} style={{ gap: spacing[3] }}>
              <ToggleSwitch
                label="Preferred meal times"
                description="Optional meal windows for future reminders."
                value={mealTimesEnabled}
                onValueChange={(value) => {
                  setMealTimesEnabled(value);
                  if (value) setField({ mealTimes: data.mealTimes ?? { breakfast: '07:30', lunch: '13:00', dinner: '19:00' } });
                  else setField({ mealTimes: undefined });
                }}
              />
              {mealTimesEnabled ? (
                <>
                  <TimePicker label="Breakfast" value={data.mealTimes?.breakfast ?? '07:30'} onChange={(value) => setField({ mealTimes: { ...(data.mealTimes ?? {}), breakfast: value } })} />
                  <TimePicker label="Lunch" value={data.mealTimes?.lunch ?? '13:00'} onChange={(value) => setField({ mealTimes: { ...(data.mealTimes ?? {}), lunch: value } })} />
                  <TimePicker label="Dinner" value={data.mealTimes?.dinner ?? '19:00'} onChange={(value) => setField({ mealTimes: { ...(data.mealTimes ?? {}), dinner: value } })} />
                </>
              ) : null}
            </AppCard>
            <AppCard variant="default" padding={spacing[4]} style={{ gap: spacing[3] }}>
              <Stepper
                label="Daily step preference (optional)"
                value={data.dailyStepGoal ?? 7000}
                min={0}
                max={30000}
                step={500}
                suffix="steps"
                onChange={(value) => setField({ dailyStepGoal: value })}
              />
              <ToggleSwitch
                label="Hydration reminders"
                value={data.hydrationReminderEnabled ?? true}
                onValueChange={(value) => setField({ hydrationReminderEnabled: value })}
              />
              <ToggleSwitch
                label="Workout reminders"
                value={data.workoutReminderEnabled ?? true}
                onValueChange={(value) => setField({ workoutReminderEnabled: value })}
              />
            </AppCard>
          </View>
        );
      case 'notifications': {
        const status = data.notificationPermissionStatus ?? 'undetermined';
        const statusLabel =
          status === 'granted'
            ? 'Allowed on this device'
            : status === 'denied'
              ? 'Denied — you can ask again'
              : status === 'previously_denied'
                ? 'Blocked in device settings'
                : status === 'unavailable'
                  ? 'Unavailable on this device'
                  : 'Not requested yet';
        return (
          <View style={{ gap: spacing[4] }}>
            <AppCard variant="default" padding={spacing[4]}>
              {NOTIFICATION_ROWS.map((row) => (
                <ToggleSwitch
                  key={row.key}
                  label={row.label}
                  description={row.description}
                  value={notificationPrefs[row.key]}
                  onValueChange={(value) =>
                    setField({ notificationPrefs: { ...notificationPrefs, [row.key]: value } })
                  }
                />
              ))}
            </AppCard>
            <AppCard variant="default" padding={spacing[4]} style={{ gap: spacing[3] }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
                <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                  <AppIcon icon={Bell} size={19} color={colors.primaryDark} />
                </View>
                <View style={{ flex: 1 }}>
                  <AppText variant="cardTitle" style={{ fontSize: 15 }}>
                    Device notifications
                  </AppText>
                  <AppText variant="caption" tone="secondary">
                    {statusLabel}
                  </AppText>
                </View>
              </View>
              <AppText variant="caption" tone="secondary">
                We only ask the operating system after you choose to allow reminders. You can continue without enabling notifications.
              </AppText>
              {status === 'previously_denied' ? (
                <AppButton
                  label="Open device settings"
                  variant="secondary"
                  size="sm"
                  onPress={() => void Linking.openSettings()}
                />
              ) : status !== 'granted' && status !== 'unavailable' ? (
                <AppButton
                  label="Allow notifications on this device"
                  variant="secondary"
                  size="sm"
                  loading={permissionBusy}
                  onPress={() => void requestNotificationPermission()}
                />
              ) : null}
            </AppCard>
            <InfoBox>
              Reminder preferences are saved separately from the operating-system permission, so you can choose categories now and grant permission later.
            </InfoBox>
          </View>
        );
      }
      case 'summary': {
        const name = (data.preferredName ?? data.name ?? profile.displayName).split(' ')[0] || 'Friend';
        const goalLabel = GOAL_OPTIONS.find((option) => option.value === data.goal)?.label ?? 'Not selected';
        const secondaryLabels = (data.secondaryGoals ?? [])
          .map((value) => GOAL_OPTIONS.find((option) => option.value === value)?.label)
          .filter(Boolean);
        const dayLabels = selectedDays.length
          ? selectedDays.map((day) => WEEK_DAYS[day] ?? '').join(', ')
          : 'Flexible days';
        const duration = data.workoutDurationMinutes ?? 30;
        const timeLabel = WORKOUT_TIME_OPTIONS.find((option) => option.value === data.preferredWorkoutTime)?.label ?? 'Flexible';
        const equipmentLabels = selectedEquipment.length
          ? selectedEquipment.map((value) => EQUIPMENT_OPTIONS.find((option) => option.value === value)?.label).filter(Boolean).join(', ')
          : 'No equipment selected';
        const dietLabels = selectedDiet.map((value) => DIETARY_OPTIONS.find((option) => option.value === value)?.label).filter(Boolean).join(', ') || 'Halal';
        const allergySummary = selectedAllergies.length ? ` · Allergies: ${selectedAllergies.join(', ')}` : '';
        const cuisineSummary = selectedCuisines.length ? selectedCuisines.join(', ') : 'Not selected';
        const prayerEnabled = Boolean(data.prayerIntegration || data.prayerTimeDisplay || data.prayerReminders);
        const ramadanEnabled = Boolean(data.ramadanModeEnabled);
        const faithSummary = [
          prayerEnabled ? 'Prayer-aware planning on' : 'Prayer features off',
          data.voluntaryFastingEnabled || data.fastingEnabled ? 'Fasting support on' : 'Fasting support off',
          ramadanEnabled ? 'Ramadan mode on' : 'Ramadan mode off',
        ].join(' · ');
        const ramadanSummary = ramadanEnabled
          ? `${(data.ramadanFocus ?? []).map((value) => RAMADAN_FOCUS_OPTIONS.find((option) => option.value === value)?.label).filter(Boolean).join(', ') || 'Focus not selected'}${
              (data.ramadanWorkoutPeriods ?? []).length
                ? ` · ${(data.ramadanWorkoutPeriods ?? []).map((value) => RAMADAN_WORKOUT_PERIOD_OPTIONS.find((option) => option.value === value)?.label).filter(Boolean).join(', ')}`
                : ''
            }`
          : 'Not enabled';
        const reminderLabels = NOTIFICATION_ROWS.filter((row) => notificationPrefs[row.key]).map((row) => row.label);
        const routineParts = [
          `Wake ${data.sleepWakeTime ?? '05:30'}`,
          `Bed ${data.sleepBedtime ?? '22:30'}`,
          mealTimeSummary(data),
          data.dailyStepGoal != null ? `${data.dailyStepGoal.toLocaleString()} steps` : '',
        ].filter(Boolean);
        return (
          <View style={{ gap: spacing[4] }}>
            <LinearGradient
              colors={[colors.featureDark, colors.deepEmerald]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={{ borderRadius: radii.feature, padding: spacing[5], overflow: 'hidden' }}
            >
              <Badge label="Personalized summary" tone="lime" />
              <AppText variant="section" weight="extrabold" color={colors.onFeature} style={{ marginTop: spacing[3], fontSize: 25, lineHeight: 31 }}>
                {name}, your journey starts here.
              </AppText>
              <AppText variant="supporting" color={colors.onFeatureMuted} style={{ marginTop: spacing[2] }}>
                Built from your answers — not an AI analysis. Everything can be edited later from Profile and Settings.
              </AppText>
              {goals.isDemoTargets ? (
                <View style={{ marginTop: spacing[4], borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.08)', padding: spacing[3] }}>
                  <AppText variant="caption" weight="semibold" color={colors.accent}>
                    Demonstration targets only
                  </AppText>
                  <AppText variant="caption" color={colors.onFeatureMuted} style={{ marginTop: 2 }}>
                    {DEMO_NUTRITION_TARGETS.dailyCalorieTarget} kcal · {DEMO_NUTRITION_TARGETS.proteinTargetG} g protein · {DEMO_NUTRITION_TARGETS.waterTargetMl} ml water. Personalised calculations arrive in a later phase.
                  </AppText>
                </View>
              ) : null}
            </LinearGradient>
            <AppCard variant="default" padding={spacing[4]}>
              <SummarySection title="Primary goal" value={`${goalLabel}${secondaryLabels.length ? ` · Also: ${secondaryLabels.join(', ')}` : ''}`} icon={Target} onEdit={() => editFromSummary('goal')} />
              <SummarySection title="Training schedule" value={`${dayLabels} · ${data.weeklyWorkoutFrequency ?? 4}×/week · ${duration} min · ${timeLabel}`} icon={CalendarDays} onEdit={() => editFromSummary('workout_availability')} />
              <SummarySection title="Equipment" value={equipmentLabels} icon={Dumbbell} onEdit={() => editFromSummary('equipment')} />
              <SummarySection title="Food preferences" value={`${dietLabels}${allergySummary}`} icon={Utensils} onEdit={() => editFromSummary('dietary_preferences')} />
              <SummarySection title="Cuisines" value={cuisineSummary} icon={Leaf} onEdit={() => editFromSummary('cuisine_preferences')} />
              <SummarySection title="Faith & Ramadan" value={faithSummary} icon={Moon} onEdit={() => editFromSummary('islamic_lifestyle')} />
              {ramadanEnabled ? (
                <SummarySection title="Ramadan plan" value={ramadanSummary} icon={Moon} onEdit={() => editFromSummary('ramadan_personalization')} />
              ) : null}
              <SummarySection title="Daily routine" value={routineParts.join(' · ')} icon={Clock} onEdit={() => editFromSummary('daily_routine')} />
              <SummarySection title="Reminders" value={reminderLabels.length ? reminderLabels.join(', ') : 'No reminder categories selected'} icon={Bell} onEdit={() => editFromSummary('notifications')} />
            </AppCard>
            <AppCard variant="default" padding={spacing[4]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
                <View style={{ width: 42, height: 42, borderRadius: 14, backgroundColor: colors.softGold, alignItems: 'center', justifyContent: 'center' }}>
                  <AppIcon icon={Sparkles} size={20} color={colors.gold} />
                </View>
                <View style={{ flex: 1 }}>
                  <AppText variant="cardTitle" weight="bold" style={{ fontSize: 15 }}>
                    Optional: Sunnah Fit Premium
                  </AppText>
                  <AppText variant="caption" tone="secondary">
                    Halal meal plans, AI meal recognition, adaptive workouts and Ramadan programs are planned premium features. No purchase is taken now.
                  </AppText>
                </View>
              </View>
              <AppButton
                label="Explore Premium preview"
                variant="secondary"
                size="sm"
                onPress={() => {
                  trackEvent('subscription_offer_viewed', { surface: 'onboarding_summary' });
                  router.push('/subscription');
                }}
                style={{ marginTop: spacing[3] }}
              />
            </AppCard>
            <InfoBox icon={ShieldCheck}>
              {auth.isGuest
                ? 'You are exploring as a guest. Your answers are stored only on this device until you create an account.'
                : 'Your answers are saved to your private account and can be edited at any time.'}
            </InfoBox>
            {formError ? (
              <AppText variant="supporting" color={colors.error} accessibilityLiveRegion="polite">
                {formError}
              </AppText>
            ) : null}
          </View>
        );
      }
      default:
        return null;
    }
  };

  const phaseLabel =
    currentStep.section === 'welcome' || currentStep.section === 'about'
      ? 'Getting to know you'
      : currentStep.section === 'fitness'
        ? 'Training preferences'
        : currentStep.section === 'nutrition'
          ? 'Nutrition & cuisine'
          : currentStep.section === 'islamic'
            ? 'Optional faith routine'
            : currentStep.section === 'summary'
              ? 'Your journey'
              : 'Daily rhythm & reminders';

  const footer =
    currentStep.id === 'summary' ? (
      <AppButton label="Start my journey" icon={Check} size="lg" onPress={() => void finish()} loading={finishing} disabled={finishing} />
    ) : currentStep.id === 'welcome' ? (
      <AppButton label="Let’s begin" icon={ArrowRight} iconPosition="right" size="lg" onPress={goNext} />
    ) : (
      <AppButton
        label={returnToSummary ? 'Save changes' : 'Continue'}
        icon={returnToSummary ? Check : ArrowRight}
        iconPosition="right"
        size="lg"
        onPress={goNext}
        disabled={!validation.valid}
      />
    );

  return (
    <AppScreen
      scroll
      keyboardAvoiding={currentStep.inputType === 'profile_form' || currentStep.id === 'cuisine_preferences' || currentStep.id === 'islamic_lifestyle'}
      footer={footer}
      edges={['top', 'left', 'right']}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3], marginBottom: spacing[4] }}>
        <IconButton
          icon={ChevronLeft}
          accessibilityLabel={returnToSummary ? 'Back to summary' : 'Previous step'}
          variant="surface"
          onPress={goBack}
        />
        <View style={{ flex: 1, gap: 6 }}>
          <StepProgressBar progress={(flowSummary.currentIndex + 1) / Math.max(1, flowSummary.totalSteps)} />
          <AppText variant="caption" tone="muted" weight="medium">
            Step {flowSummary.currentStepNumber} of {flowSummary.totalSteps} · about {flowSummary.remainingMinutes} min left
          </AppText>
        </View>
        {currentStep.optional && currentStep.id !== 'summary' ? (
          <PressableScale
            onPress={goSkip}
            accessibilityRole="button"
            accessibilityLabel={`Skip ${currentStep.id.replace(/_/g, ' ')}`}
            style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 6 }}
          >
            <AppText variant="label" weight="semibold" color={colors.textSecondary}>
              Skip
            </AppText>
          </PressableScale>
        ) : (
          <View style={{ width: 44 }} />
        )}
      </View>

      <View style={{ marginBottom: spacing[5] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <AppText variant="caption" tone="primary" weight="semibold" style={{ textTransform: 'uppercase', letterSpacing: 0.9 }}>
            {phaseLabel}
          </AppText>
          <AppText variant="caption" tone="muted">
            ·
          </AppText>
          <AppText variant="caption" tone="muted">
            {flowSummary.estimatedMinutes} min total
          </AppText>
        </View>
        <AppText variant="screenTitle" weight="extrabold" accessibilityRole="header" style={{ marginTop: 6, fontSize: 27, lineHeight: 33 }}>
          {currentStep.title}
        </AppText>
        <AppText variant="bodyLarge" tone="secondary" style={{ marginTop: spacing[2] }}>
          {currentStep.description}
        </AppText>
      </View>

      {renderStep()}

      {formError && currentStep.id !== 'summary' ? (
        <AppText variant="supporting" color={colors.error} style={{ marginTop: spacing[4] }} accessibilityLiveRegion="polite">
          {formError}
        </AppText>
      ) : null}

      {!validation.valid && !formError && currentStep.required ? (
        <AppText variant="caption" tone="muted" style={{ marginTop: spacing[3] }}>
          {validation.errors[0]}
        </AppText>
      ) : null}

      {currentStep.id === 'personal_info' ? (
        <View style={{ marginTop: spacing[4] }}>
          <InfoBox icon={UserRound}>
            Your name, age, country, language and units shape greetings and formatting. We do not collect precise location or unnecessary identity details.
          </InfoBox>
        </View>
      ) : null}

      {currentStep.id === 'dietary_preferences' ? (
        <View style={{ marginTop: spacing[4] }}>
          <InfoBox icon={MapPin}>
            Food budget, cuisine preferences and dietary choices are never inferred from nationality or location.
          </InfoBox>
        </View>
      ) : null}
    </AppScreen>
  );
}

