import React, { useState } from 'react';
import { View } from 'react-native';
import { ShieldCheck } from 'lucide-react-native';
import {
  FASTING_TYPE_OPTIONS,
  RELIGIOUS_DATES_DISCLAIMER,
  type FastingType,
} from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { useAppStore } from '@/stores/useAppStore';
import { useToast } from '@/providers/ToastProvider';
import { useHaptics } from '@/hooks/useHaptics';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { Chip } from '@/components/ui/Badge';
import { ToggleSwitch } from '@/components/forms/ToggleSwitch';

/** Persisted fasting preferences shared by Ramadan and general fasting routes. */
export function FastingPreferencesScreen() {
  const { colors, spacing, radii } = useTheme();
  const toast = useToast();
  const haptics = useHaptics();
  const onboarding = useAppStore((state) => state.onboarding);
  const preferences = useAppStore((state) => state.preferences);
  const updateOnboardingData = useAppStore((state) => state.updateOnboardingData);
  const setRamadanMode = useAppStore((state) => state.setRamadanMode);
  const [days, setDays] = useState<FastingType[]>(onboarding.data.fastingPreferences ?? ['ramadan', 'monday_thursday']);
  const [showNonFasting, setShowNonFasting] = useState(onboarding.data.showNonFastingDays ?? true);
  const [suhoorReminder, setSuhoorReminder] = useState(onboarding.data.showSuhoorReminder ?? true);
  const [iftarReminder, setIftarReminder] = useState(onboarding.data.showIftarReminder ?? true);

  const save = () => {
    updateOnboardingData({
      fastingPreferences: days,
      showNonFastingDays: showNonFasting,
      showSuhoorReminder: suhoorReminder,
      showIftarReminder: iftarReminder,
    });
    haptics.success();
    toast.showToast('Fasting preferences saved', { variant: 'success' });
  };

  return (
    <AppScreen footer={<AppButton label="Save preferences" onPress={save} size="lg" />}>
      <AppHeader back title="Fasting preferences" subtitle="Private, flexible and judgement-free" />
      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <ToggleSwitch
          label="Ramadan mode"
          description="Adapts the dashboard and nutrition screens with a Ramadan theme and Suhoor/Iftar structure."
          value={preferences.ramadanModeEnabled}
          onValueChange={(value) => {
            haptics.selection();
            setRamadanMode(value);
          }}
        />
      </AppCard>

      <AppText variant="cardTitle" style={{ marginBottom: spacing[2] }}>
        Fasting days you’d like to plan for
      </AppText>
      <AppText variant="supporting" tone="secondary" style={{ marginBottom: spacing[3] }}>
        Optional. These categories prepare future tracking; current check-ins are local demonstrations.
      </AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing[5] }}>
        {FASTING_TYPE_OPTIONS.map((option) => (
          <Chip
            key={option.value}
            label={option.label}
            selected={days.includes(option.value)}
            onPress={() => {
              haptics.selection();
              setDays((current) =>
                current.includes(option.value) ? current.filter((item) => item !== option.value) : [...current, option.value],
              );
            }}
          />
        ))}
      </View>

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <ToggleSwitch
          label="Show non-fasting days in calendar"
          description="Rest days are displayed neutrally, with no penalties or negative messaging."
          value={showNonFasting}
          onValueChange={setShowNonFasting}
        />
        <ToggleSwitch
          label="Suhoor reminder"
          description="Reminder preference for future local notifications."
          value={suhoorReminder}
          onValueChange={setSuhoorReminder}
        />
        <ToggleSwitch
          label="Iftar reminder"
          description="Reminder preference for future local notifications."
          value={iftarReminder}
          onValueChange={setIftarReminder}
        />
      </AppCard>

      <View
        style={{
          flexDirection: 'row',
          alignItems: 'flex-start',
          gap: spacing[3],
          padding: spacing[4],
          borderRadius: radii.lg,
          backgroundColor: colors.surfaceSecondary,
          marginBottom: spacing[5],
        }}
      >
        <ShieldCheck size={18} color={colors.primaryDark} />
        <View style={{ flex: 1 }}>
          <AppText variant="label" weight="semibold">
            Your choices stay private
          </AppText>
          <AppText variant="caption" tone="secondary" style={{ marginTop: 2 }}>
            {RELIGIOUS_DATES_DISCLAIMER} Sunnah Fit does not issue religious rulings, does not award points for worship, and never creates public rankings of religious activity.
          </AppText>
        </View>
      </View>
    </AppScreen>
  );
}
