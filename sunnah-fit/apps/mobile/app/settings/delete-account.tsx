import React, { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { AlertTriangle, CheckCircle2, ShieldCheck, Trash2 } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { useAppStore } from '@/stores/useAppStore';
import { useToast } from '@/providers/ToastProvider';
import { useHaptics } from '@/hooks/useHaptics';
import { deleteAccount } from '@/services/authService';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { AppIcon } from '@/components/ui/AppIcon';
import { Checkbox, PasswordInput } from '@/components/forms';

const DELETED_ITEMS = [
  'Personal profile, preferred name, age band, country and measurement preferences',
  'Fitness goal, onboarding answers, training, equipment and schedule preferences',
  'Dietary preferences, allergies, disliked ingredients, cuisines and food budget',
  'Optional prayer, fasting and Ramadan preferences',
  'Meal diary, hydration logs, weight logs, activity, sleep and workout history',
  'Personal records, achievements progress, notification preferences and consents',
  'Private profile photographs stored in Cloudflare R2',
  'All active sessions and sign-in access to the account',
];

export default function DeleteAccountScreen() {
  const router = useRouter();
  const { colors, spacing } = useTheme();
  const toast = useToast();
  const haptics = useHaptics();
  const auth = useAppStore((state) => state.auth);
  const profile = useAppStore((state) => state.profile);
  const [password, setPassword] = useState('');
  const [understood, setUnderstood] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleted, setDeleted] = useState(false);

  const isAccount = auth.mode === 'account' && !auth.isDemo;
  const isDemo = auth.mode === 'demo' || auth.isDemo;
  const isGuest = auth.mode === 'guest';

  const confirmDelete = async () => {
    if (busy || !understood) return;
    setBusy(true);
    setError(null);
    const result = await deleteAccount(isAccount ? { password: password || undefined } : {});
    setBusy(false);
    if (result.ok) {
      setDeleted(true);
      haptics.success();
    } else {
      haptics.error();
      setError(result.message ?? 'Account deletion could not be completed. You can safely try again.');
    }
  };

  if (deleted) {
    return (
      <AppScreen>
        <AppHeader title="Account deleted" />
        <AppCard variant="feature" padding={spacing[6]} style={{ marginTop: spacing[4] }}>
          <AppIcon icon={CheckCircle2} size={38} color={colors.onFeature} />
          <AppText variant="title" color={colors.onFeature} style={{ marginTop: spacing[4] }}>
            Deletion complete
          </AppText>
          <AppText variant="body" color={colors.onFeatureMuted} style={{ marginTop: spacing[2], marginBottom: spacing[5] }}>
            {isGuest
              ? 'Your guest profile and local records were removed from this device.'
              : 'Your account, personal records, sessions and private profile photographs were deleted. Local caches for this account were cleared from this device.'}
          </AppText>
          <AppText variant="caption" color={colors.onFeatureMuted} style={{ marginBottom: spacing[5] }}>
            If you had an App Store or Google Play subscription, it is managed separately by Apple or Google and is not cancelled automatically by deleting your Sunnah Fit account.
          </AppText>
          <AppButton label="Return to welcome" onPress={() => router.replace('/(auth)/welcome')} />
        </AppCard>
      </AppScreen>
    );
  }

  return (
    <AppScreen scroll keyboardAvoiding>
      <AppHeader back title="Delete account" subtitle="Permanent, private and reversible only by you confirming" />

      {isDemo ? (
        <AppCard variant="default" padding={spacing[5]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
            <AppIcon icon={AlertTriangle} size={22} color={colors.warning} />
            <AppText variant="cardTitle" style={{ flex: 1 }}>
              Demo accounts cannot be deleted
            </AppText>
          </View>
          <AppText variant="supporting" tone="secondary" style={{ marginTop: spacing[2], marginBottom: spacing[4] }}>
            This is a development-only demonstration session with local fictional data. Use Developer tools to reset demo data, or sign out and create a private guest or account profile.
          </AppText>
          <AppButton label="Back to settings" variant="secondary" onPress={() => router.back()} />
        </AppCard>
      ) : (
        <>
          <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4], borderColor: colors.error }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2], marginBottom: spacing[2] }}>
              <AppIcon icon={AlertTriangle} size={20} color={colors.error} />
              <AppText variant="cardTitle" weight="bold" style={{ fontSize: 17 }}>
                {isGuest ? 'Delete local guest data?' : `Delete ${profile.preferredName ?? profile.displayName}’s account?`}
              </AppText>
            </View>
            <AppText variant="supporting" tone="secondary">
              {isGuest
                ? 'This removes your guest profile, local records, preferences and local guest photo from this device. It cannot be undone.'
                : 'This permanently deletes your Sunnah Fit account and the personal data listed below. It cannot be undone.'}
            </AppText>
          </AppCard>

          {!isGuest ? (
            <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
              <AppText variant="cardTitle" weight="bold" style={{ fontSize: 15, marginBottom: spacing[2] }}>
                What will be deleted
              </AppText>
              {DELETED_ITEMS.map((item) => (
                <View key={item} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8, marginBottom: 8 }}>
                  <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: colors.error, marginTop: 8 }} />
                  <AppText variant="caption" tone="secondary" style={{ flex: 1, lineHeight: 19 }}>
                    {item}
                  </AppText>
                </View>
              ))}
              <View style={{ backgroundColor: colors.surfaceSecondary, borderRadius: 12, padding: spacing[3], marginTop: spacing[2] }}>
                <AppText variant="caption" tone="secondary">
                  App store subscriptions are managed separately by Apple or Google. Deleting your Sunnah Fit account does not automatically cancel a store subscription — cancel it in your store account settings.
                </AppText>
              </View>
            </AppCard>
          ) : null}

          {isAccount ? (
            <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
              <AppText variant="cardTitle" weight="bold" style={{ fontSize: 15, marginBottom: spacing[3] }}>
                Confirm it’s you
              </AppText>
              <PasswordInput
                label="Current password"
                placeholder="Enter your password"
                autoComplete="current-password"
                textContentType="password"
                value={password}
                onChangeText={(value) => {
                  setPassword(value);
                  setError(null);
                }}
                hint="Required for email/password accounts. Apple or Google-only accounts can leave this blank if you signed in recently."
              />
              <AppText variant="caption" tone="muted" style={{ marginTop: spacing[3] }}>
                All active sessions are revoked when deletion completes. If any step fails, your account stays intact and you can retry safely.
              </AppText>
            </AppCard>
          ) : null}

          <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
            <Checkbox
              label={isGuest ? 'I understand my local guest data will be removed' : 'I understand my account and personal data will be permanently deleted'}
              checked={understood}
              onChange={(value) => {
                setUnderstood(value);
                setError(null);
              }}
            />
          </AppCard>

          {error ? (
            <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4], borderColor: colors.error }}>
              <AppText variant="supporting" color={colors.error} accessibilityLiveRegion="polite">
                {error}
              </AppText>
            </AppCard>
          ) : null}

          <AppButton
            label={isGuest ? 'Delete guest data' : 'Permanently delete my account'}
            icon={Trash2}
            variant="danger"
            size="lg"
            loading={busy}
            disabled={!understood || busy}
            onPress={() => void confirmDelete()}
            accessibilityLabel={isGuest ? 'Delete guest data' : 'Permanently delete my account'}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, marginTop: spacing[4], marginBottom: spacing[6] }}>
            <AppIcon icon={ShieldCheck} size={15} color={colors.textMuted} />
            <AppText variant="caption" tone="muted">
              Sensitive data is removed privately and never logged.
            </AppText>
          </View>
        </>
      )}
    </AppScreen>
  );
}
