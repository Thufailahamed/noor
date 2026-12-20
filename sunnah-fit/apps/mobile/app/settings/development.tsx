import React, { useState } from 'react';
import { View } from 'react-native';
import { Redirect, useRouter } from 'expo-router';
import {
  DatabaseBackup,
  Moon,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  WifiOff,
} from 'lucide-react-native';
import { MEMBERSHIP_LABELS, THEME_OPTIONS, type MembershipTier } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { mobileConfig } from '@/config';
import { useAppStore } from '@/stores/useAppStore';
import { useResetDemoData } from '@/hooks/queries';
import { useToast } from '@/providers/ToastProvider';
import { useHaptics } from '@/hooks/useHaptics';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { SegmentedControl } from '@/components/forms/SelectionControls';
import { ToggleSwitch } from '@/components/forms/ToggleSwitch';
import { ConfirmationModal } from '@/components/feedback/Modals';

export default function DevelopmentToolsScreen() {
  const router = useRouter();
  const { colors, spacing } = useTheme();
  const toast = useToast();
  const haptics = useHaptics();
  const preferences = useAppStore((state) => state.preferences);
  const devFlags = useAppStore((state) => state.devFlags);
  const simulatedMembership = useAppStore((state) => state.simulatedMembership);
  const onboarding = useAppStore((state) => state.onboarding);
  const setTheme = useAppStore((state) => state.setTheme);
  const setRamadanMode = useAppStore((state) => state.setRamadanMode);
  const setSimulatedMembership = useAppStore((state) => state.setSimulatedMembership);
  const setDevFlag = useAppStore((state) => state.setDevFlag);
  const resetDevFlags = useAppStore((state) => state.resetDevFlags);
  const resetOnboarding = useAppStore((state) => state.resetOnboarding);
  const updateProfile = useAppStore((state) => state.updateProfile);
  const resetDemoData = useResetDemoData();
  const [resetPrompt, setResetPrompt] = useState(false);
  const [restartPrompt, setRestartPrompt] = useState(false);

  if (!mobileConfig.devToolsEnabled) {
    return <Redirect href="/settings" />;
  }

  const handleReset = () => {
    setResetPrompt(false);
    resetDemoData.mutate(undefined, {
      onSuccess: () => {
        updateProfile({ displayName: 'Thufail' });
        haptics.success();
        toast.showToast('Demonstration data reset', { variant: 'success' });
      },
      onError: () => {
        haptics.error();
        toast.showToast('Could not reset demonstration data.', { variant: 'error' });
      },
    });
  };

  const handleRestartOnboarding = () => {
    setRestartPrompt(false);
    resetOnboarding();
    haptics.selection();
    toast.showToast('Onboarding restarted', { variant: 'success' });
    router.replace('/(onboarding)/step/1');
  };

  return (
    <AppScreen>
      <AppHeader back title="Development tools" subtitle="Local-only controls for testing." right={<Badge label="Dev only" tone="warning" />} />

      <AppCard variant="inset" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing[3] }}>
          <ShieldAlert size={18} color={colors.warning} />
          <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
            These switches affect only local UI state in development builds. They never grant production entitlements, bypass server checks or appear in production.
          </AppText>
        </View>
      </AppCard>

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4], gap: spacing[4] }}>
        <View>
          <AppText variant="label" weight="semibold" style={{ marginBottom: 8 }}>
            Theme override
          </AppText>
          <SegmentedControl
            label="Theme override"
            value={preferences.theme}
            onChange={(value) => {
              haptics.selection();
              setTheme(value);
            }}
            options={THEME_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
          />
        </View>
        <ToggleSwitch
          label="Ramadan mode"
          description="Applies the deep emerald & gold theme and Suhoor/Iftar structure."
          value={preferences.ramadanModeEnabled}
          onValueChange={(value) => {
            setRamadanMode(value);
            haptics.selection();
          }}
        />
      </AppCard>

      <AppText variant="cardTitle" style={{ marginBottom: spacing[2] }}>
        Simulated membership
      </AppText>
      <AppText variant="supporting" tone="secondary" style={{ marginBottom: spacing[3] }}>
        Preview premium UI gating in development. This never grants production premium access or simulates a purchase.
      </AppText>
      <View style={{ marginBottom: spacing[4] }}>
        <SegmentedControl
          label="Simulated membership"
          size="sm"
          value={simulatedMembership}
          onChange={(value: MembershipTier) => {
            haptics.selection();
            setSimulatedMembership(value);
            toast.showToast(`Simulated membership: ${MEMBERSHIP_LABELS[value]} (dev only)`, { variant: 'info' });
          }}
          options={[
            { value: 'free', label: 'Free' },
            { value: 'monthly', label: 'Monthly' },
            { value: 'annual', label: 'Annual' },
            { value: 'ramadan_pass', label: 'Ramadan' },
          ]}
        />
      </View>

      <AppText variant="cardTitle" style={{ marginBottom: spacing[2] }}>
        State simulations
      </AppText>
      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <ToggleSwitch
          label="Simulate empty states"
          description="Shows the dashboard and charts with no records so you can review empty states."
          value={devFlags.simulateEmptyStates}
          onValueChange={(value) => setDevFlag('simulateEmptyStates', value)}
        />
        <ToggleSwitch
          label="Simulate network errors"
          description="Local write actions fail with a readable error. Local reads still work."
          value={devFlags.simulateNetworkErrors}
          onValueChange={(value) => setDevFlag('simulateNetworkErrors', value)}
        />
        <ToggleSwitch
          label="Simulate offline mode"
          description="Shows the offline banner. Local features remain fully usable."
          value={devFlags.simulateOffline}
          onValueChange={(value) => setDevFlag('simulateOffline', value)}
        />
      </AppCard>

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <AppText variant="label" weight="semibold" style={{ marginBottom: spacing[3] }}>
          Current simulation state
        </AppText>
        {[
          { label: 'Theme', value: preferences.theme },
          { label: 'Ramadan mode', value: preferences.ramadanModeEnabled ? 'On' : 'Off' },
          { label: 'Membership', value: `${MEMBERSHIP_LABELS[simulatedMembership]} (simulated)` },
          { label: 'Empty states', value: devFlags.simulateEmptyStates ? 'On' : 'Off' },
          { label: 'Network errors', value: devFlags.simulateNetworkErrors ? 'On' : 'Off' },
          { label: 'Offline mode', value: devFlags.simulateOffline ? 'On' : 'Off' },
          { label: 'Onboarding', value: `${onboarding.completed ? 'Complete' : 'In progress'} · step ${onboarding.currentStep}` },
        ].map((row, index) => (
          <View
            key={row.label}
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              paddingVertical: 8,
              borderTopWidth: index === 0 ? 0 : 1,
              borderTopColor: colors.border,
            }}
          >
            <AppText variant="supporting" tone="secondary">
              {row.label}
            </AppText>
            <AppText variant="supporting" weight="semibold">
              {row.value}
            </AppText>
          </View>
        ))}
      </AppCard>

      <View style={{ gap: spacing[2], marginBottom: spacing[4] }}>
        <AppButton label="Reset demonstration data" icon={DatabaseBackup} variant="secondary" onPress={() => setResetPrompt(true)} loading={resetDemoData.isPending} />
        <AppButton label="Restart onboarding" icon={RotateCcw} variant="secondary" onPress={() => setRestartPrompt(true)} />
        <AppButton label="Clear simulation flags" icon={WifiOff} variant="ghost" onPress={() => { resetDevFlags(); toast.showToast('Simulation flags cleared', { variant: 'info' }); }} />
      </View>

      <AppCard variant="inset" padding={spacing[4]} style={{ marginBottom: spacing[6] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2] }}>
          <SlidersHorizontal size={15} color={colors.textSecondary} />
          <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
            For design review, open the Design system showcase from Settings. Reset data restores the seeded profile, meals, hydration, weights and workouts for today.
          </AppText>
        </View>
      </AppCard>

      <ConfirmationModal
        visible={resetPrompt}
        title="Reset everything?"
        message="This restores seeded demonstration meals, hydration, weights, workouts, coach conversation and achievements for today. Your theme, units and onboarding answers are kept."
        confirmLabel="Reset demonstration data"
        cancelLabel="Cancel"
        onConfirm={handleReset}
        onCancel={() => setResetPrompt(false)}
      />
      <ConfirmationModal
        visible={restartPrompt}
        title="Restart onboarding?"
        message="You will go back to the first onboarding step. Your local diary and history stay on this device."
        confirmLabel="Restart onboarding"
        cancelLabel="Cancel"
        onConfirm={handleRestartOnboarding}
        onCancel={() => setRestartPrompt(false)}
      />
    </AppScreen>
  );
}
