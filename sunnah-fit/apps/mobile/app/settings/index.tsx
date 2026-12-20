import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Apple,
  Bell,
  BookOpen,
  CircleUserRound,
  Crown,
  Dumbbell,
  FileText,
  Globe,
  HeartHandshake,
  Info,
  LifeBuoy,
  Lock,
  Mail,
  MessageSquare,
  Moon,
  Palette,
  RotateCcw,
  Scale,
  Settings2,
  Shield,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  UserRound,
  Utensils,
} from 'lucide-react-native';
import {
  MEMBERSHIP_LABELS,
  SUPPORTED_LANGUAGES,
  THEME_OPTIONS,
} from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { mobileConfig } from '@/config';
import { useAppStore } from '@/stores/useAppStore';
import { signOut, signOutAllDevices } from '@/services/authService';
import { syncPreferencesSection } from '@/services/syncService';
import { createPreviewSubscriptionService } from '@/services/subscriptionService';
import { resolveUiTier } from '@/services/devTools';
import { useToast } from '@/providers/ToastProvider';
import { useHaptics } from '@/hooks/useHaptics';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppCard } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { AppButton } from '@/components/ui/AppButton';
import { SegmentedControl } from '@/components/forms/SelectionControls';
import { UnitSelector } from '@/components/forms/UnitSelector';
import { ToggleSwitch } from '@/components/forms/ToggleSwitch';
import { AlertDialog } from '@/components/feedback/Modals';
import { SettingsRow } from '@/components/navigation/SettingsRow';
import { SettingsSection } from '@/features/settings/SettingsSection';

export default function SettingsScreen() {
  const router = useRouter();
  const { colors, spacing } = useTheme();
  const toast = useToast();
  const haptics = useHaptics();
  const preferences = useAppStore((state) => state.preferences);
  const profile = useAppStore((state) => state.profile);
  const auth = useAppStore((state) => state.auth);
  const simulatedTier = useAppStore((state) => state.simulatedMembership);
  const setTheme = useAppStore((state) => state.setTheme);
  const setRamadanMode = useAppStore((state) => state.setRamadanMode);
  const updatePreferences = useAppStore((state) => state.updatePreferences);
  const setUnits = useAppStore((state) => state.setUnits);

  const [signOutVisible, setSignOutVisible] = useState(false);
  const [signOutAllVisible, setSignOutAllVisible] = useState(false);
  const [signingOutAll, setSigningOutAll] = useState(false);
  const [infoDialog, setInfoDialog] = useState<{ title: string; message: string } | null>(null);

  const tier = resolveUiTier('free', simulatedTier, mobileConfig.devToolsEnabled);
  const language = SUPPORTED_LANGUAGES.find((item) => item.code === preferences.language)?.label ?? 'English';

  const handleSignOut = async () => {
    setSignOutVisible(false);
    await signOut();
    haptics.success();
    router.replace('/(auth)/sign-in');
  };

  const handleSignOutAll = async () => {
    setSignOutAllVisible(false);
    setSigningOutAll(true);
    const result = await signOutAllDevices();
    setSigningOutAll(false);
    if (result.ok) {
      haptics.success();
      toast.showToast(result.message ?? 'Signed out of all devices.', { variant: 'success' });
      router.replace('/(auth)/sign-in');
    } else {
      toast.showToast(result.message ?? 'Could not sign out of all devices.', { variant: 'error' });
    }
  };

  const handleRestore = async () => {
    const service = createPreviewSubscriptionService({ devToolsEnabled: mobileConfig.devToolsEnabled, simulatedTier });
    const result = await service.restore();
    setInfoDialog({
      title: 'Nothing to restore',
      message: 'message' in result ? result.message : 'No purchases were found.',
    });
  };

  return (
    <AppScreen>
      <AppHeader back title="Settings" subtitle="Your app, your preferences." />

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[5], gap: spacing[4] }}>
        <View>
          <AppText variant="label" weight="semibold" style={{ marginBottom: 8 }}>
            Theme
          </AppText>
          <SegmentedControl
            label="Theme"
            value={preferences.theme}
            onChange={(value) => {
              haptics.selection();
              setTheme(value);
              void syncPreferencesSection('global', { theme: value });
            }}
            options={THEME_OPTIONS.map((option) => ({ value: option.value, label: option.label }))}
          />
        </View>
        <View>
          <AppText variant="label" weight="semibold" style={{ marginBottom: 8 }}>
            Measurement units
          </AppText>
          <UnitSelector
            onChange={(value) => {
              setUnits(value);
              void syncPreferencesSection('global', { units: value });
            }}
          />
        </View>
        <AppText variant="caption" tone="muted">
          Saved automatically on this device and synced to your account when online. Theme and units persist across restarts.
        </AppText>
      </AppCard>

      {auth.mode === 'guest' ? (
        <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4], backgroundColor: '#DDF7EB' }}>
          <AppText variant="cardTitle" weight="bold" style={{ fontSize: 16 }}>
            Keep your guest progress
          </AppText>
          <AppText variant="supporting" tone="secondary" style={{ marginVertical: spacing[2] }}>
            You are exploring as a guest. Create an account to transfer your meals, hydration, weight, fasting logs and preferences securely.
          </AppText>
          <AppButton label="Create account & transfer" size="sm" onPress={() => router.push('/(auth)/sign-up')} />
        </AppCard>
      ) : null}

      <SettingsSection title="Account" icon={CircleUserRound}>
        <SettingsRow icon={UserRound} label="Personal information" value={profile.preferredName ?? profile.displayName} onPress={() => router.push('/profile/edit')} />
        <SettingsRow
          icon={Mail}
          label="Email"
          value={auth.mode === 'guest' ? 'Guest — no email' : profile.email || 'Not set'}
          onPress={() => router.push('/settings/account')}
        />
        <SettingsRow
          icon={Lock}
          label={auth.mode === 'guest' ? 'Create or sign in to an account' : 'Password & recovery'}
          onPress={() => router.push('/settings/account')}
        />
        <SettingsRow
          icon={Globe}
          label="Connected accounts"
          value={auth.mode === 'guest' ? 'Available after sign-up' : auth.isDemo ? 'Demo session' : 'Google & Apple'}
          onPress={() => router.push('/settings/account')}
        />
        {auth.mode === 'account' && !auth.isDemo ? (
          <SettingsRow icon={ShieldCheck} label="Active sessions" value="Devices & revocation" onPress={() => router.push('/settings/sessions')} />
        ) : null}
        <SettingsRow icon={RotateCcw} label="Sign out" onPress={() => setSignOutVisible(true)} />
        {auth.mode === 'account' && !auth.isDemo ? (
          <SettingsRow icon={RotateCcw} label="Sign out all devices" value={signingOutAll ? 'Please wait…' : 'Revoke every session'} onPress={() => setSignOutAllVisible(true)} />
        ) : null}
        <SettingsRow icon={Trash2} label={auth.mode === 'guest' ? 'Delete guest data' : 'Delete account'} destructive onPress={() => router.push('/settings/delete-account')} />
      </SettingsSection>

      <SettingsSection title="Fitness" icon={Dumbbell}>
        <SettingsRow icon={Dumbbell} label="Goals" value={preferences.units === 'metric' ? 'Demo targets' : 'Imperial display'} onPress={() => router.push('/settings/fitness')} />
        <SettingsRow icon={SlidersHorizontal} label="Workout preferences" onPress={() => router.push('/settings/fitness')} />
        <SettingsRow icon={Dumbbell} label="Available equipment" onPress={() => router.push('/settings/fitness')} />
        <SettingsRow icon={HeartHandshake} label="Activity level" onPress={() => router.push('/settings/fitness')} />
        <SettingsRow icon={Scale} label="Measurement units" value={preferences.units === 'metric' ? 'Metric' : 'Imperial'} onPress={() => router.push('/settings/appearance')} />
      </SettingsSection>

      <SettingsSection title="Nutrition" icon={Utensils}>
        <SettingsRow icon={Utensils} label="Nutrition targets" value="Demonstration values" onPress={() => router.push('/settings/nutrition')} />
        <SettingsRow icon={Utensils} label="Dietary preferences" onPress={() => router.push('/settings/nutrition')} />
        <SettingsRow icon={Utensils} label="Cuisine preferences" onPress={() => router.push('/settings/nutrition')} />
        <SettingsRow icon={Shield} label="Allergies & restrictions" onPress={() => router.push('/settings/nutrition')} />
        <SettingsRow icon={Utensils} label="Meal schedule" onPress={() => router.push('/settings/nutrition')} />
      </SettingsSection>

      <SettingsSection title="Islamic preferences" icon={Moon}>
        <SettingsRow icon={Moon} label="Prayer times" value="Sample schedule" onPress={() => router.push('/settings/islamic')} />
        <SettingsRow icon={Moon} label="Calculation method" value="Sample values only" onPress={() => router.push('/settings/islamic')} />
        <SettingsRow icon={Moon} label="Location" onPress={() => router.push('/settings/islamic')} />
        <SettingsRow icon={Moon} label="Hijri date adjustment" value={`${profile.hijriOffsetDays} day(s)`} onPress={() => router.push('/settings/islamic')} />
        <ToggleSwitch
          label="Ramadan mode"
          description="Adapts the dashboard and nutrition screens with the Ramadan theme and Suhoor/Iftar structure."
          value={preferences.ramadanModeEnabled}
          onValueChange={(value) => {
            setRamadanMode(value);
            void syncPreferencesSection('global', { ramadanModeEnabled: value });
            void syncPreferencesSection('ramadan', { enabled: value });
            haptics.selection();
            toast.showToast(value ? 'Ramadan mode enabled' : 'Ramadan mode disabled — regular preferences restored', { variant: 'success' });
          }}
        />
        <SettingsRow icon={Moon} label="Fasting preferences" onPress={() => router.push('/ramadan/preferences')} />
      </SettingsSection>

      <SettingsSection title="Application" icon={Palette}>
        <SettingsRow icon={Palette} label="Appearance" value={THEME_OPTIONS.find((option) => option.value === preferences.theme)?.label} onPress={() => router.push('/settings/appearance')} />
        <SettingsRow icon={Globe} label="Language" value={`${language} (others coming soon)`} onPress={() => router.push('/settings/appearance')} />
        <SettingsRow icon={Bell} label="Notifications" value={preferences.notificationsEnabled ? 'On' : 'Off'} onPress={() => router.push('/settings/notifications')} />
        <SettingsRow icon={Sparkles} label="Sound" value={preferences.soundEnabled ? 'On' : 'Off'} onPress={() => router.push('/settings/appearance')} />
        <SettingsRow icon={Sparkles} label="Haptic feedback" value={preferences.hapticsEnabled ? 'On' : 'Off'} onPress={() => router.push('/settings/appearance')} />
        <SettingsRow icon={Sparkles} label="Reduced motion" value={preferences.reducedMotion ? 'On' : 'Off'} onPress={() => router.push('/settings/appearance')} />
      </SettingsSection>

      <SettingsSection title="Privacy" icon={ShieldCheck}>
        <SettingsRow icon={ShieldCheck} label="Health permissions" value="Not requested yet" onPress={() => router.push('/settings/privacy')} />
        <SettingsRow icon={ShieldCheck} label="Camera permissions" value="Only when scanner opens" onPress={() => router.push('/settings/privacy')} />
        <SettingsRow icon={ShieldCheck} label="Location permissions" value="Not requested yet" onPress={() => router.push('/settings/privacy')} />
        <SettingsRow icon={Sparkles} label="AI processing preferences" value={preferences.privacyPrefs.aiProcessing ? 'Enabled' : 'Off by default'} onPress={() => router.push('/settings/privacy')} />
        <SettingsRow icon={FileText} label="Data export" onPress={() => router.push('/settings/privacy')} />
        <SettingsRow icon={Trash2} label="Account deletion" destructive onPress={() => router.push('/settings/delete-account')} />
      </SettingsSection>

      <SettingsSection title="Subscription" icon={Crown}>
        <SettingsRow icon={Crown} label="Current plan" value={MEMBERSHIP_LABELS[tier]} onPress={() => router.push('/settings/subscription')} />
        <SettingsRow icon={Crown} label="Upgrade" onPress={() => router.push('/subscription')} />
        <SettingsRow icon={Settings2} label="Manage subscription" onPress={() => router.push('/settings/subscription')} />
        <SettingsRow icon={RotateCcw} label="Restore purchases" onPress={() => void handleRestore()} />
      </SettingsSection>

      <SettingsSection title="Support" icon={LifeBuoy}>
        <SettingsRow icon={LifeBuoy} label="Help centre" onPress={() => router.push('/settings/support')} />
        <SettingsRow icon={MessageSquare} label="Frequently asked questions" onPress={() => router.push('/settings/support')} />
        <SettingsRow icon={Mail} label="Contact support" onPress={() => router.push('/settings/support')} />
        <SettingsRow icon={MessageSquare} label="Feedback" onPress={() => router.push('/settings/support')} />
        <SettingsRow icon={FileText} label="Privacy policy" onPress={() => router.push('/legal/privacy')} />
        <SettingsRow icon={FileText} label="Terms of service" onPress={() => router.push('/legal/terms')} />
        <SettingsRow icon={ShieldCheck} label="Health disclaimer" onPress={() => router.push('/legal/health')} />
        <SettingsRow icon={Info} label="About Sunnah Fit" onPress={() => router.push('/legal/about')} />
      </SettingsSection>

      {mobileConfig.devToolsEnabled ? (
        <SettingsSection title="Developer tools" icon={Settings2}>
          <SettingsRow icon={Palette} label="Design system showcase" onPress={() => router.push('/settings/design-system')} />
          <SettingsRow icon={Settings2} label="Development tools" value="Local builds only" onPress={() => router.push('/settings/development')} />
        </SettingsSection>
      ) : null}

      <View style={{ alignItems: 'center', gap: 6, marginBottom: spacing[6] }}>
        <Badge label="Sunnah Fit 0.1.0 · Preview" tone="demo" />
        <AppText variant="caption" tone="muted" align="center">
          Built by SynapX. Demonstration data only — not medical advice.
        </AppText>
      </View>

      <AlertDialog
        visible={signOutVisible}
        title="Sign out?"
        message="You can sign back in any time. Cached account data on this device is cleared."
        confirmLabel="Sign out"
        cancelLabel="Cancel"
        onConfirm={() => void handleSignOut()}
        onCancel={() => setSignOutVisible(false)}
      />
      <AlertDialog
        visible={signOutAllVisible}
        title="Sign out of all devices?"
        message="Every active session, including this device, will be revoked."
        confirmLabel="Sign out everywhere"
        cancelLabel="Cancel"
        destructive
        onConfirm={() => void handleSignOutAll()}
        onCancel={() => setSignOutAllVisible(false)}
      />
      <AlertDialog
        visible={Boolean(infoDialog)}
        title={infoDialog?.title ?? ''}
        message={infoDialog?.message ?? ''}
        confirmLabel="Got it"
        cancelLabel="Close"
        onConfirm={() => setInfoDialog(null)}
        onCancel={() => setInfoDialog(null)}
      />
    </AppScreen>
  );
}
