import React, { useCallback, useEffect, useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Apple,
  Check,
  Globe,
  KeyRound,
  Link2,
  LogOut,
  Mail,
  ShieldCheck,
  Trash2,
  UserRound,
} from 'lucide-react-native';
import { ApiClientError } from '@sunnahfit/api-client';
import { useTheme } from '@/theme';
import { useAppStore } from '@/stores/useAppStore';
import { useToast } from '@/providers/ToastProvider';
import { useHaptics } from '@/hooks/useHaptics';
import {
  changeEmail,
  changePassword,
  linkIdentity,
  requestPasswordReset,
  signOut,
  signOutAllDevices,
} from '@/services/authService';
import { apiClient } from '@/services/api';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { PasswordInput, TextInput } from '@/components/forms';
import { AlertDialog } from '@/components/feedback/Modals';
import { SettingsRow } from '@/components/navigation/SettingsRow';
import { SettingsSection } from '@/features/settings/SettingsSection';

export default function AccountSettingsScreen() {
  const router = useRouter();
  const { spacing, colors } = useTheme();
  const toast = useToast();
  const haptics = useHaptics();
  const profile = useAppStore((state) => state.profile);
  const auth = useAppStore((state) => state.auth);
  const [signOutVisible, setSignOutVisible] = useState(false);
  const [signOutAllVisible, setSignOutAllVisible] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [identities, setIdentities] = useState<Array<{ provider: string; connectedAt: string }>>([]);
  const [showEmailForm, setShowEmailForm] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [emailPassword, setEmailPassword] = useState('');
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const isRemoteAccount = auth.mode === 'account' && !auth.isDemo;

  const loadIdentities = useCallback(async () => {
    if (!isRemoteAccount) {
      setIdentities([]);
      return;
    }
    try {
      setIdentities(await apiClient.account.identities());
    } catch {
      // Non-blocking; identity list stays empty offline.
    }
  }, [isRemoteAccount]);

  useEffect(() => {
    void loadIdentities();
  }, [loadIdentities]);

  const handleSignOut = async () => {
    setSignOutVisible(false);
    await signOut();
    router.replace('/(auth)/sign-in');
  };

  const handleSignOutAll = async () => {
    setSignOutAllVisible(false);
    setBusy('signOutAll');
    const result = await signOutAllDevices();
    setBusy(null);
    if (result.ok) {
      toast.showToast(result.message ?? 'Signed out of all devices.', { variant: 'success' });
      router.replace('/(auth)/sign-in');
    } else {
      toast.showToast(result.message ?? 'Could not sign out of all devices.', { variant: 'error' });
    }
  };

  const handlePasswordResetEmail = async () => {
    if (!profile.email) {
      toast.showToast('Add an email address through Google/Apple or account recovery first.', { variant: 'info' });
      return;
    }
    const result = await requestPasswordReset(profile.email);
    setInfoMessage(result.message ?? 'If that email exists, reset instructions will be sent.');
  };

  const handleChangeEmail = async () => {
    if (busy) return;
    setFormError(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail.trim())) {
      setFormError('Enter a valid new email address.');
      return;
    }
    setBusy('email');
    const result = await changeEmail(newEmail.trim().toLowerCase(), emailPassword || undefined);
    setBusy(null);
    if (!result.ok) {
      setFormError(result.message ?? 'Could not change email.');
      return;
    }
    haptics.success();
    setShowEmailForm(false);
    setNewEmail('');
    setEmailPassword('');
    toast.showToast('Email updated. Verify your new email address.', { variant: 'success' });
    router.replace(
      {
        pathname: '/(auth)/verify-email',
        params: {
          email: newEmail.trim().toLowerCase(),
          ...(result.devCode ? { devCode: result.devCode } : {}),
          ...(result.expiresAt ? { expiresAt: result.expiresAt } : {}),
        },
      } as never,
    );
  };

  const handleChangePassword = async () => {
    if (busy) return;
    setFormError(null);
    if (newPassword.length < 8) {
      setFormError('New password must be at least 8 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setFormError('New passwords do not match.');
      return;
    }
    setBusy('password');
    const result = await changePassword(currentPassword || undefined, newPassword);
    setBusy(null);
    if (!result.ok) {
      setFormError(result.message ?? 'Could not change password.');
      return;
    }
    haptics.success();
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setShowPasswordForm(false);
    toast.showToast(result.message ?? 'Password updated.', { variant: 'success' });
  };

  const handleLink = async (provider: 'google' | 'apple') => {
    if (busy) return;
    setBusy(provider);
    const result = await linkIdentity(provider);
    setBusy(null);
    if (result.cancelled) return;
    if (!result.ok) {
      toast.showToast(result.message ?? `Could not connect ${provider}.`, { variant: 'error' });
      return;
    }
    haptics.success();
    toast.showToast(result.message ?? 'Account connected.', { variant: 'success' });
    await loadIdentities();
  };

  const connectedProviders = new Set(identities.map((item) => item.provider));

  return (
    <AppScreen scroll keyboardAvoiding>
      <AppHeader back title="Account" subtitle="Sign-in methods, security and sessions" />

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
          <View style={{ width: 46, height: 46, borderRadius: 15, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
            <UserRound size={22} color={colors.primaryDark} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="cardTitle" style={{ fontSize: 16 }}>
              {profile.preferredName ?? profile.displayName}
            </AppText>
            <AppText variant="caption" tone="secondary">
              {auth.mode === 'guest' ? 'Guest profile on this device' : auth.isDemo ? 'Development demo session' : profile.email}
            </AppText>
          </View>
          <Badge
            label={auth.mode === 'guest' ? 'Guest' : auth.isDemo ? 'Demo session' : auth.isGuest ? 'Guest' : 'Private account'}
            tone={auth.mode === 'guest' || auth.isDemo ? 'demo' : 'primary'}
          />
        </View>
        {auth.mode === 'guest' ? (
          <View style={{ gap: spacing[3], marginTop: spacing[4] }}>
            <AppText variant="supporting" tone="secondary">
              Your guest progress stays on this device. Create an account to convert your guest profile, log meals, workouts and preferences into a secure personal account you can sign back into.
            </AppText>
            <AppButton label="Create an account & transfer" variant="primary" size="sm" onPress={() => router.push('/(auth)/sign-up')} />
            <AppButton label="I already have an account" variant="secondary" size="sm" onPress={() => router.push('/(auth)/sign-in')} />
          </View>
        ) : null}
        {auth.mode === 'account' && !auth.isDemo && auth.emailVerified === false ? (
          <View style={{ marginTop: spacing[3], gap: spacing[2] }}>
            <Badge label="Email not verified" tone="demo" />
            <AppButton
              label="Verify email"
              variant="secondary"
              size="sm"
              onPress={() =>
                router.push(
                  {
                    pathname: '/(auth)/verify-email',
                    params: { email: auth.pendingEmail ?? auth.email ?? profile.email },
                  } as never,
                )
              }
            />
          </View>
        ) : null}
        <AppButton label="Edit personal information" variant="secondary" size="sm" onPress={() => router.push('/profile/edit')} style={{ marginTop: spacing[4] }} />
      </AppCard>

      {!auth.isDemo ? (
        <SettingsSection title="Sign-in & recovery">
          {isRemoteAccount ? (
            <>
              <SettingsRow icon={Mail} label="Email address" value={profile.email || 'Not set'} onPress={() => setShowEmailForm((value) => !value)} />
              {showEmailForm ? (
                <View style={{ gap: spacing[3], paddingVertical: spacing[3] }}>
                  <TextInput
                    label="New email address"
                    value={newEmail}
                    onChangeText={setNewEmail}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    placeholder="new@example.com"
                  />
                  <PasswordInput
                    label="Current password"
                    value={emailPassword}
                    onChangeText={setEmailPassword}
                    placeholder="Leave blank for Google/Apple-only accounts"
                  />
                  <AppButton label="Update email & verify" size="sm" loading={busy === 'email'} onPress={() => void handleChangeEmail()} />
                </View>
              ) : null}
              <SettingsRow
                icon={KeyRound}
                label="Password"
                value={connectedProviders.size > 0 && !identities.some((item) => item.provider === 'credential') ? 'Set or change password' : 'Change password'}
                onPress={() => setShowPasswordForm((value) => !value)}
              />
              {showPasswordForm ? (
                <View style={{ gap: spacing[3], paddingVertical: spacing[3] }}>
                  <PasswordInput
                    label="Current password"
                    value={currentPassword}
                    onChangeText={setCurrentPassword}
                    placeholder="Leave blank for Google/Apple-only accounts"
                  />
                  <PasswordInput
                    label="New password"
                    value={newPassword}
                    onChangeText={setNewPassword}
                    textContentType="newPassword"
                    autoComplete="new-password"
                  />
                  <PasswordInput
                    label="Confirm new password"
                    value={confirmPassword}
                    onChangeText={setConfirmPassword}
                    textContentType="newPassword"
                    autoComplete="new-password"
                  />
                  <AppButton label="Update password" size="sm" loading={busy === 'password'} onPress={() => void handleChangePassword()} />
                </View>
              ) : null}
              <SettingsRow
                icon={Globe}
                label="Google account"
                value={connectedProviders.has('google') ? 'Connected' : 'Not connected'}
                onPress={() => void handleLink('google')}
              />
              <SettingsRow
                icon={Apple}
                label="Apple account"
                value={connectedProviders.has('apple') ? 'Connected' : 'Not connected'}
                onPress={() => void handleLink('apple')}
              />
              {connectedProviders.has('google') && connectedProviders.has('apple') ? (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 8 }}>
                  <Check size={15} color={colors.primaryDark} />
                  <AppText variant="caption" tone="secondary">Both external providers are connected securely to this account.</AppText>
                </View>
              ) : null}
            </>
          ) : (
            <>
              <SettingsRow
                icon={KeyRound}
                label="Password reset"
                value="Send a reset code"
                onPress={() => void handlePasswordResetEmail()}
              />
              <SettingsRow icon={Globe} label="Google sign-in" value="Available from sign-in" onPress={() => router.replace('/(auth)/sign-in')} />
              <SettingsRow icon={Apple} label="Apple sign-in" value="Available from sign-in" onPress={() => router.replace('/(auth)/sign-in')} />
            </>
          )}
        </SettingsSection>
      ) : null}

      {formError ? (
        <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4], borderColor: colors.error }}>
          <AppText variant="supporting" color={colors.error} accessibilityLiveRegion="polite">
            {formError}
          </AppText>
        </AppCard>
      ) : null}
      {infoMessage ? (
        <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
          <AppText variant="supporting" tone="secondary">{infoMessage}</AppText>
        </AppCard>
      ) : null}

      <SettingsSection title="Sessions & security">
        <SettingsRow
          icon={ShieldCheck}
          label="Active sessions"
          value={auth.mode === 'guest' ? 'This device only' : 'View devices & revoke'}
          onPress={() => router.push('/settings/sessions')}
        />
        <SettingsRow icon={LogOut} label="Sign out" onPress={() => setSignOutVisible(true)} />
        {isRemoteAccount ? (
          <SettingsRow icon={LogOut} label="Sign out of all devices" onPress={() => setSignOutAllVisible(true)} />
        ) : null}
        <SettingsRow icon={Link2} label="Privacy & consent choices" onPress={() => router.push('/settings/privacy')} />
        <SettingsRow icon={Trash2} label={auth.mode === 'guest' ? 'Delete guest data' : 'Delete account'} destructive onPress={() => router.push('/settings/delete-account')} />
      </SettingsSection>

      <AppCard variant="inset" padding={spacing[4]} style={{ marginBottom: spacing[6] }}>
        <AppText variant="caption" tone="secondary">
          Session tokens are stored only in OS secure storage (Expo SecureStore), never in AsyncStorage, SQLite, plain app state or logs. Sessions rotate on refresh and are revoked after password changes, sign-out-all and account deletion. Keys: {auth.isDemo ? 'development demo' : auth.isGuest ? 'local guest identity' : 'account session'}.
        </AppText>
      </AppCard>

      <AlertDialog
        visible={signOutVisible}
        title="Sign out?"
        message={
          auth.mode === 'guest'
            ? 'Your guest data stays on this device, but you will need your guest session or a new account to see it again.'
            : 'You can sign back in any time. Cached account data on this device is cleared.'
        }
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
    </AppScreen>
  );
}
