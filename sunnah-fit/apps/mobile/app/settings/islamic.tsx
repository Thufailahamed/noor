import React, { useMemo, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  PRAYER_SAMPLE_DISCLAIMER,
  RAMADAN_FOCUS_OPTIONS,
  RAMADAN_WORKOUT_PERIOD_OPTIONS,
  RELIGIOUS_DATES_DISCLAIMER,
  type FastingSchedulePreference,
  type FastingType,
  type RamadanFocus,
  type RamadanWorkoutPeriod,
} from '@sunnahfit/shared';
import { PRAYER_CALCULATION_METHODS } from '@sunnahfit/islamic';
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
import { Chip } from '@/components/ui/Badge';
import { AlertDialog } from '@/components/feedback/Modals';
import { SegmentedControl, SelectInput, Stepper, TextInput, ToggleSwitch } from '@/components/forms';

const METHOD_OPTIONS = PRAYER_CALCULATION_METHODS.map((method) => ({ value: method.value, label: method.label }));

export default function IslamicSettingsScreen() {
  const router = useRouter();
  const { spacing } = useTheme();
  const toast = useToast();
  const haptics = useHaptics();
  const onboarding = useAppStore((state) => state.onboarding);
  const profile = useAppStore((state) => state.profile);
  const preferences = useAppStore((state) => state.preferences);
  const setRamadanMode = useAppStore((state) => state.setRamadanMode);
  const updateProfile = useAppStore((state) => state.updateProfile);
  const updatePreferences = useAppStore((state) => state.updatePreferences);
  const updateOnboardingData = useAppStore((state) => state.updateOnboardingData);

  const data = onboarding.data;
  const initialMethod = data.prayerCalculationMethod ?? 'muslim_world_league';
  const initialAsr = data.asrMethod ?? 'standard';
  const initialLocation = data.prayerLocationName ?? '';
  const initialOffset = profile.hijriOffsetDays;
  const initialPrayerDisplay = data.prayerTimeDisplay ?? data.prayerVisibility ?? false;
  const initialPrayerScheduling = data.prayerIntegration ?? false;
  const initialPrayerReminders = data.prayerReminders ?? false;
  const initialFasting = data.fastingSchedule ?? [];
  const initialFocus = data.ramadanFocus ?? [];
  const initialPeriods = data.ramadanWorkoutPeriods ?? [];
  const initialSuhoor = data.showSuhoorReminder ?? true;
  const initialIftar = data.showIftarReminder ?? true;
  const initialHijriCalendar = data.hijriCalendarEnabled ?? preferences.hijriDateEnabled;

  const [method, setMethod] = useState(initialMethod);
  const [asrMethod, setAsrMethod] = useState<'standard' | 'hanafi'>(initialAsr);
  const [locationName, setLocationName] = useState(initialLocation);
  const [hijriOffset, setHijriOffset] = useState(initialOffset);
  const [prayerDisplay, setPrayerDisplay] = useState(initialPrayerDisplay);
  const [prayerScheduling, setPrayerScheduling] = useState(initialPrayerScheduling);
  const [prayerReminders, setPrayerReminders] = useState(initialPrayerReminders);
  const [fastingSchedule, setFastingSchedule] = useState<FastingSchedulePreference[]>(initialFasting);
  const [focus, setFocus] = useState<RamadanFocus[]>(initialFocus);
  const [periods, setPeriods] = useState<RamadanWorkoutPeriod[]>(initialPeriods);
  const [suhoorReminders, setSuhoorReminders] = useState(initialSuhoor);
  const [iftarReminders, setIftarReminders] = useState(initialIftar);
  const [hijriCalendar, setHijriCalendar] = useState(initialHijriCalendar);
  const [discardVisible, setDiscardVisible] = useState(false);
  const [saving, setSaving] = useState(false);

  const toggle = <T extends string>(list: T[], value: T): T[] =>
    list.includes(value) ? list.filter((item) => item !== value) : [...list, value];

  const dirty = useMemo(
    () =>
      method !== initialMethod ||
      asrMethod !== initialAsr ||
      locationName !== initialLocation ||
      hijriOffset !== initialOffset ||
      prayerDisplay !== initialPrayerDisplay ||
      prayerScheduling !== initialPrayerScheduling ||
      prayerReminders !== initialPrayerReminders ||
      JSON.stringify(fastingSchedule) !== JSON.stringify(initialFasting) ||
      JSON.stringify(focus) !== JSON.stringify(initialFocus) ||
      JSON.stringify(periods) !== JSON.stringify(initialPeriods) ||
      suhoorReminders !== initialSuhoor ||
      iftarReminders !== initialIftar ||
      hijriCalendar !== initialHijriCalendar,
    [
      asrMethod,
      fastingSchedule,
      focus,
      hijriCalendar,
      hijriOffset,
      iftarReminders,
      initialAsr,
      initialFasting,
      initialFocus,
      initialHijriCalendar,
      initialIftar,
      initialLocation,
      initialMethod,
      initialOffset,
      initialPeriods,
      initialPrayerDisplay,
      initialPrayerReminders,
      initialPrayerScheduling,
      initialSuhoor,
      locationName,
      method,
      periods,
      prayerDisplay,
      prayerReminders,
      prayerScheduling,
      suhoorReminders,
    ],
  );

  const requestBack = () => {
    if (dirty) setDiscardVisible(true);
    else router.back();
  };

  const save = async () => {
    if (saving) return;
    setSaving(true);
    const prayerEnabled = prayerDisplay || prayerScheduling || prayerReminders;
    const preferredFasting = fastingSchedule.filter(
      (item): item is Exclude<FastingSchedulePreference, 'none' | 'prefer_not_to_say'> =>
        item !== 'none' && item !== 'prefer_not_to_say',
    );
    updateOnboardingData({
      prayerIntegration: prayerScheduling,
      prayerVisibility: prayerDisplay,
      prayerTimeDisplay: prayerDisplay,
      prayerReminders,
      prayerCalculationMethod: method,
      asrMethod,
      prayerLocationName: locationName.trim() || undefined,
      hijriCalendarEnabled: hijriCalendar,
      fastingEnabled: fastingSchedule.length > 0 && !fastingSchedule.every((item) => item === 'none' || item === 'prefer_not_to_say'),
      fastingSchedule,
      fastingPreferences: preferredFasting,
      showSuhoorReminder: suhoorReminders,
      showIftarReminder: iftarReminders,
      ramadanFocus: focus,
      ramadanWorkoutPeriods: periods,
    });
    updateProfile({ hijriOffsetDays: hijriOffset });
    updatePreferences({ hijriDateEnabled: hijriCalendar });
    await Promise.all([
      syncPreferencesSection('prayer', {
        enabled: prayerEnabled,
        schedulingAware: prayerScheduling,
        showOnDashboard: prayerDisplay,
        reminders: prayerReminders,
        timeDisplay: prayerDisplay,
        calculationMethod: method,
        asrMethod,
        cityMode: 'manual_city',
        ...(locationName.trim() ? { cityName: locationName.trim() } : {}),
        timezone: profile.timezone,
        hijriOffsetDays: hijriOffset,
        hijriCalendarEnabled: hijriCalendar,
      }),
      syncPreferencesSection('fasting', {
        enabled: fastingSchedule.length > 0 && !fastingSchedule.every((item) => item === 'none' || item === 'prefer_not_to_say'),
        ramadanModeEnabled: preferences.ramadanModeEnabled,
        schedule: fastingSchedule,
        preferredFastingDays: preferredFasting,
        showNonFastingDays: true,
        suhoorReminders,
        iftarReminders,
        skippedOrPreferNotToSay: fastingSchedule.includes('prefer_not_to_say'),
      }),
      syncPreferencesSection('ramadan', {
        enabled: preferences.ramadanModeEnabled,
        focus,
        workoutPeriods: periods,
        suhoorReminders,
        iftarReminders,
      }),
      syncPreferencesSection('global', {
        ramadanModeEnabled: preferences.ramadanModeEnabled,
        hijriDateEnabled: hijriCalendar,
      }),
    ]);
    setSaving(false);
    haptics.success();
    toast.showToast('Islamic preferences saved', { variant: 'success' });
    router.back();
  };

  return (
    <AppScreen
      scroll
      keyboardAvoiding
      footer={<AppButton label="Save Islamic preferences" onPress={() => void save()} size="lg" loading={saving} />}
    >
      <AppHeader back onBack={requestBack} title="Islamic preferences" subtitle="Optional prayer, fasting and Ramadan settings" />

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <ToggleSwitch
          label="Ramadan mode"
          description="Adapts the dashboard and nutrition with Ramadan structure. Regular fitness settings stay saved."
          value={preferences.ramadanModeEnabled}
          onValueChange={(value) => {
            setRamadanMode(value);
            void syncPreferencesSection('global', { ramadanModeEnabled: value });
            void syncPreferencesSection('ramadan', { enabled: value });
            haptics.selection();
            toast.showToast(value ? 'Ramadan mode enabled' : 'Ramadan mode disabled — regular preferences restored', { variant: 'success' });
          }}
        />
        <ToggleSwitch
          label="Keep my plan mindful of prayer times"
          description="Future workout and meal suggestions can respect prayer windows."
          value={prayerScheduling}
          onValueChange={setPrayerScheduling}
        />
        <ToggleSwitch
          label="Show prayer times in the app"
          description="Shows the dashboard prayer card. You can also hide or reorder cards from Dashboard → Customize."
          value={prayerDisplay}
          onValueChange={setPrayerDisplay}
        />
        <ToggleSwitch
          label="Prayer reminders"
          description="Optional reminders around prayer times."
          value={prayerReminders}
          onValueChange={setPrayerReminders}
        />
      </AppCard>

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4], gap: spacing[4] }}>
        <SelectInput
          label="Calculation method"
          value={method}
          onChange={setMethod}
          options={METHOD_OPTIONS}
          hint="Prepared for a future prayer engine. Current prayer times are clearly labelled sample values."
        />
        <SegmentedControl
          label="Asr calculation"
          value={asrMethod}
          onChange={setAsrMethod}
          options={[
            { value: 'standard', label: 'Standard' },
            { value: 'hanafi', label: 'Hanafi' },
          ]}
        />
        <TextInput
          label="City label (manual)"
          value={locationName}
          onChangeText={setLocationName}
          placeholder="e.g. Colombo"
          hint="Location permission is not requested. Enter a city manually; local mosque adjustments can be added later."
        />
        <Stepper
          label="Hijri date adjustment"
          value={hijriOffset}
          min={-3}
          max={3}
          step={1}
          onChange={setHijriOffset}
          suffix="days"
        />
        <ToggleSwitch label="Show Hijri dates" value={hijriCalendar} onValueChange={setHijriCalendar} />
      </AppCard>

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <AppText variant="cardTitle" weight="bold" style={{ fontSize: 16, marginBottom: spacing[2] }}>
          Fasting preferences (optional & private)
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing[3] }}>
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
              selected={fastingSchedule.includes(option.value as FastingSchedulePreference)}
              onPress={() => {
                let next: FastingSchedulePreference[];
                if (option.value === 'none' || option.value === 'prefer_not_to_say') {
                  next = fastingSchedule.includes(option.value as FastingSchedulePreference)
                    ? []
                    : [option.value as FastingSchedulePreference];
                } else {
                  const value = option.value as FastingType;
                  const cleaned = fastingSchedule.filter((item) => item !== 'none' && item !== 'prefer_not_to_say');
                  next = cleaned.includes(value)
                    ? cleaned.filter((item) => item !== value)
                    : [...cleaned, value];
                }
                setFastingSchedule(next);
              }}
            />
          ))}
        </View>
        <ToggleSwitch label="Suhoor reminders" value={suhoorReminders} onValueChange={setSuhoorReminders} />
        <ToggleSwitch label="Iftar reminders" value={iftarReminders} onValueChange={setIftarReminders} />
        <AppText variant="caption" tone="muted" style={{ marginTop: spacing[2] }}>
          Non-fasting days are neutral. Sunnah Fit never assigns negative scores or asks for personal reasons.
        </AppText>
      </AppCard>

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <AppText variant="cardTitle" weight="bold" style={{ fontSize: 16, marginBottom: spacing[2] }}>
          Ramadan preferences
        </AppText>
        <AppText variant="caption" tone="secondary" style={{ marginBottom: spacing[2] }}>
          Kept separately from your regular fitness profile.
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing[3] }}>
          {RAMADAN_FOCUS_OPTIONS.map((option) => (
            <Chip
              key={option.value}
              label={option.label}
              selected={focus.includes(option.value)}
              onPress={() => setFocus((current) => toggle(current, option.value))}
            />
          ))}
        </View>
        <AppText variant="label" weight="semibold" style={{ marginBottom: 8 }}>
          Preferred movement periods
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {RAMADAN_WORKOUT_PERIOD_OPTIONS.map((option) => (
            <Chip
              key={option.value}
              label={option.label}
              selected={periods.includes(option.value)}
              onPress={() => setPeriods((current) => toggle(current, option.value))}
            />
          ))}
        </View>
      </AppCard>

      <AppCard variant="inset" padding={spacing[4]} style={{ marginBottom: spacing[6] }}>
        <AppText variant="caption" tone="secondary">
          {PRAYER_SAMPLE_DISCLAIMER} {RELIGIOUS_DATES_DISCLAIMER} Sunnah Fit does not issue religious rulings. Location permission is never requested without an enabled feature.
        </AppText>
      </AppCard>

      <AlertDialog
        visible={discardVisible}
        title="Discard unsaved changes?"
        message="Your Islamic preferences have not been saved."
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
