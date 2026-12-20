import React, { useState } from 'react';
import { Share, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Camera,
  Download,
  HeartPulse,
  MapPin,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react-native';
import { ApiClientError } from '@sunnahfit/api-client';
import { useTheme } from '@/theme';
import { useAppStore } from '@/stores/useAppStore';
import { apiClient } from '@/services/api';
import { repository } from '@/repositories';
import { syncPreferencesSection } from '@/services/syncService';
import { useToast } from '@/providers/ToastProvider';
import { useHaptics } from '@/hooks/useHaptics';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { AppIcon } from '@/components/ui/AppIcon';
import { ToggleSwitch } from '@/components/forms/ToggleSwitch';

const PERMISSIONS = [
  { icon: HeartPulse, title: 'Health permissions', body: 'Apple HealthKit and Android Health Connect are planned integrations. No health permissions are requested yet.' },
  { icon: Camera, title: 'Camera & photo permissions', body: 'Scanner camera access is requested only when you open the scanner. Profile photos are requested only when you choose or capture one, cropped and re-encoded without EXIF metadata.' },
  { icon: MapPin, title: 'Location permissions', body: 'Location is never requested automatically. Prayer features use a manually entered city label and clearly labelled sample times in this phase.' },
];

const PRIVACY_PREF_MAP: Array<{
  key: 'aiProcessing' | 'analytics' | 'healthDataSync' | 'allowProgressPhotoAnalysis';
  label: string;
  description: string;
  consentType: string;
}> = [
  {
    key: 'aiProcessing',
    label: 'AI processing preference',
    description: 'Off by default. Coach responses are local demonstrations in this phase; nothing is sent to an AI provider.',
    consentType: 'ai_processing',
  },
  {
    key: 'analytics',
    label: 'Anonymous product analytics',
    description: 'Opt-in only. Events never include health measurements, religious answers, allergies, location, names, emails or tokens. No provider is connected yet.',
    consentType: 'analytics',
  },
  {
    key: 'healthDataSync',
    label: 'Optional cloud sync',
    description: 'Health and fitness records stay local by default. Cloud sync is limited to account preferences and confirmed guest transfers in this phase.',
    consentType: 'cloud_sync',
  },
  {
    key: 'allowProgressPhotoAnalysis',
    label: 'Progress photo analysis',
    description: 'Progress photos are private by default and never uploaded or sent to AI providers.',
    consentType: 'profile_photo_analysis',
  },
];

export default function PrivacySettingsScreen() {
  const router = useRouter();
  const { colors, spacing } = useTheme();
  const toast = useToast();
  const haptics = useHaptics();
  const preferences = useAppStore((state) => state.preferences);
  const auth = useAppStore((state) => state.auth);
  const updatePreferences = useAppStore((state) => state.updatePreferences);
  const [exporting, setExporting] = useState(false);

  const updatePrivacyPref = async (key: (typeof PRIVACY_PREF_MAP)[number]['key'], value: boolean, consentType: string) => {
    const next = { ...preferences.privacyPrefs, [key]: value };
    updatePreferences({ privacyPrefs: next });
    haptics.selection();
    await syncPreferencesSection('global', { privacyPrefs: next });
    if (auth.mode === 'account' && !auth.isDemo) {
      try {
        await apiClient.account.recordConsent({ consentType, granted: value, version: '2026-12' });
      } catch {
        // Local preference is still saved; consent retry is non-blocking.
      }
    }
  };

  const exportData = async () => {
    setExporting(true);
    try {
      const state = useAppStore.getState();
      let payload: Record<string, unknown>;
      if (auth.mode === 'account' && !auth.isDemo) {
        const grant = await apiClient.account.requestExport();
        const exported = await apiClient.account.downloadExport(grant.downloadPath);
        payload = {
          ...exported,
          note: 'Account data export. One-time short-lived download. Authentication secrets are never included.',
          exportedAt: new Date().toISOString(),
        };
      } else {
        const domain = await repository.exportData();
        payload = {
          exportedAt: new Date().toISOString(),
          format: 'sunnahfit.local.export.v2',
          note:
            auth.mode === 'guest'
              ? 'Guest data export. Stored on this device until shared or removed. No data has left your device unless you share it.'
              : 'Local demonstration export. No data has left your device unless you share it.',
          profile: state.profile,
          preferences: state.preferences,
          goals: state.goals,
          onboarding: state.onboarding,
          ...domain,
        };
      }
      await Share.share({
        title: 'Sunnah Fit personal data export',
        message: JSON.stringify(payload, null, 2),
      });
      haptics.success();
      toast.showToast('Personal data export prepared', { variant: 'success' });
    } catch (error) {
      toast.showToast(
        error instanceof ApiClientError ? error.message : 'Could not prepare the export. Please try again.',
        { variant: 'error' },
      );
    } finally {
      setExporting(false);
    }
  };

  const prefs = preferences.privacyPrefs;

  return (
    <AppScreen scroll>
      <AppHeader back title="Privacy & data" subtitle="Sensitive data stays under your control" />

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2], marginBottom: spacing[3] }}>
          <AppIcon icon={ShieldCheck} size={18} color={colors.primaryDark} />
          <AppText variant="cardTitle" weight="bold" style={{ fontSize: 16 }}>
            Your consent choices
          </AppText>
        </View>
        {PRIVACY_PREF_MAP.map((item) => (
          <ToggleSwitch
            key={item.key}
            label={item.label}
            description={item.description}
            value={prefs[item.key]}
            onValueChange={(value) => void updatePrivacyPref(item.key, value, item.consentType)}
          />
        ))}
      </AppCard>

      <AppText variant="cardTitle" style={{ marginBottom: spacing[3] }}>
        Permissions
      </AppText>
      <View style={{ gap: spacing[3], marginBottom: spacing[4] }}>
        {PERMISSIONS.map((item) => (
          <AppCard key={item.title} variant="default" padding={spacing[4]}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing[3] }}>
              <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                <AppIcon icon={item.icon} size={18} color={colors.primaryDark} />
              </View>
              <View style={{ flex: 1 }}>
                <AppText variant="body" weight="semibold">
                  {item.title}
                </AppText>
                <AppText variant="caption" tone="secondary" style={{ marginTop: 2 }}>
                  {item.body}
                </AppText>
              </View>
            </View>
          </AppCard>
        ))}
      </View>

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2], marginBottom: spacing[2] }}>
          <AppIcon icon={Download} size={18} color={colors.primaryDark} />
          <AppText variant="cardTitle" style={{ fontSize: 16 }}>
            Export personal data
          </AppText>
        </View>
        <AppText variant="supporting" tone="secondary" style={{ marginBottom: spacing[4] }}>
          {auth.mode === 'account' && !auth.isDemo
            ? 'Creates a one-time, 15-minute secure export link for your authenticated account and shares a JSON copy only when you choose. Authentication secrets, passwords and session tokens are excluded.'
            : 'Creates a JSON copy of your local data and shares it only if you choose. No data leaves your device unless you share it.'}
        </AppText>
        <AppButton label="Prepare export" icon={Download} variant="secondary" onPress={() => void exportData()} loading={exporting} />
      </AppCard>

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4], borderColor: colors.error }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2], marginBottom: spacing[2] }}>
          <AppIcon icon={Trash2} size={18} color={colors.error} />
          <AppText variant="cardTitle" style={{ fontSize: 16 }}>
            Delete account
          </AppText>
        </View>
        <AppText variant="supporting" tone="secondary" style={{ marginBottom: spacing[4] }}>
          {auth.mode === 'guest'
            ? 'Removes your local guest profile, diary, hydration, weight, workout, fasting records and local guest photo from this device. This cannot be undone.'
            : 'Deletes your profile, diary, hydration, weight, workout, fasting, onboarding answers, preferences, consents, sessions and private profile photos. Reauthentication is required and deletion can be retried safely if a step fails.'}
        </AppText>
        <AppButton label="Continue to delete account" icon={Trash2} variant="danger" onPress={() => router.push('/settings/delete-account')} />
      </AppCard>

      <AppCard variant="inset" padding={spacing[4]} style={{ marginBottom: spacing[6] }}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing[2] }}>
          <AppIcon icon={Sparkles} size={16} color={colors.primaryDark} />
          <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
            Health measurements, allergies, religious preferences, location labels and photographs are treated as sensitive. They are never sent to advertising or analytics services, never logged in request diagnostics and stay isolated per account on this device.
          </AppText>
        </View>
      </AppCard>
    </AppScreen>
  );
}
