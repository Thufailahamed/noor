import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { MailCheck, ShieldCheck } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { useTranslation } from '@/hooks/useTranslation';
import { useToast } from '@/providers/ToastProvider';
import { useHaptics } from '@/hooks/useHaptics';
import { mobileConfig } from '@/config';
import { useAppStore } from '@/stores/useAppStore';
import { resendVerification, verifyEmail } from '@/services/authService';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppCard } from '@/components/ui/AppCard';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppIcon } from '@/components/ui/AppIcon';
import { TextInput } from '@/components/forms';
import { FormError, postAuthTarget } from '@/features/auth/AuthComponents';

function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export default function VerifyEmailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ email?: string; token?: string; devCode?: string; expiresAt?: string }>();
  const { colors, spacing, radii } = useTheme();
  const { t } = useTranslation();
  const toast = useToast();
  const haptics = useHaptics();
  const auth = useAppStore((state) => state.auth);
  const email = params.email ?? auth.pendingEmail ?? auth.email ?? '';
  const devCode = mobileConfig.devToolsEnabled ? params.devCode : undefined;
  const initialExpiry = useMemo(() => {
    if (params.expiresAt) {
      const parsed = Date.parse(params.expiresAt);
      if (Number.isFinite(parsed)) return parsed;
    }
    if (auth.pendingVerificationExpiresAt) {
      const parsed = Date.parse(auth.pendingVerificationExpiresAt);
      if (Number.isFinite(parsed)) return parsed;
    }
    return Date.now() + 10 * 60_000;
  }, [auth.pendingVerificationExpiresAt, params.expiresAt]);
  const [expiresAt, setExpiresAt] = useState(initialExpiry);
  const [now, setNow] = useState(Date.now());
  const [code, setCode] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    setExpiresAt(initialExpiry);
  }, [initialExpiry]);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => setResendCooldown((value) => Math.max(0, value - 1)), 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const secondsLeft = Math.max(0, Math.ceil((expiresAt - now) / 1000));
  const expired = secondsLeft <= 0;

  const verify = useCallback(async () => {
    if (submitting) return;
    if (!/^\d{6}$/.test(code)) {
      setMessage('Enter the 6-digit code from your email.');
      haptics.error();
      return;
    }
    setSubmitting(true);
    setMessage(null);
    setInfo(null);
    const result = params.token
      ? await verifyEmail({ token: params.token })
      : await verifyEmail({ email: email.trim().toLowerCase(), code });
    setSubmitting(false);
    if (result.ok) {
      haptics.success();
      toast.showToast('Email verified', { variant: 'success' });
      router.replace(postAuthTarget());
    } else {
      haptics.error();
      setMessage(result.message ?? 'That code is incorrect or has expired.');
    }
  }, [code, email, haptics, params.token, router, submitting, toast]);

  const resend = async () => {
    if (resending || resendCooldown > 0 || !email) return;
    setResending(true);
    setMessage(null);
    setInfo(null);
    const result = await resendVerification(email);
    setResending(false);
    if (!result.ok) {
      setMessage(result.message ?? 'A new code could not be sent yet.');
      return;
    }
    setInfo(result.message ?? 'If that account needs verification, a new code has been sent.');
    const wait = Math.max(1, result.retryAfterSeconds ?? 60);
    setResendCooldown(wait);
    if (result.expiresAt) {
      const parsed = Date.parse(result.expiresAt);
      if (Number.isFinite(parsed)) setExpiresAt(parsed);
    }
    if (result.devCode) {
      setCode(result.devCode);
      toast.showToast(`Local development code filled: ${result.devCode}`, {
        variant: 'info',
        durationMs: 3600,
      });
    }
  };

  return (
    <AppScreen scroll keyboardAvoiding>
      <AppHeader back onBack={() => router.replace('/(auth)/sign-in')} />
      <AppCard variant="feature" padding={spacing[6]} style={{ marginBottom: spacing[4] }}>
        <AppIcon icon={MailCheck} size={34} color={colors.onFeature} />
        <AppText variant="title" color={colors.onFeature} style={{ marginTop: spacing[4] }}>
          {t('auth.verifyTitle')}
        </AppText>
        <AppText variant="body" color={colors.onFeatureMuted} style={{ marginTop: spacing[2] }}>
          {t('auth.verifySubtitle', { email: email || 'your email address' })}
        </AppText>
      </AppCard>

      <AppCard variant="default" padding={spacing[5]} style={{ gap: spacing[4] }}>
        <TextInput
          label="6-digit verification code"
          placeholder="••••••"
          value={code}
          onChangeText={(value) => {
            setCode(value.replace(/[^\d]/g, '').slice(0, 6));
            setMessage(null);
          }}
          keyboardType="number-pad"
          autoComplete="one-time-code"
          textContentType="oneTimeCode"
          maxLength={6}
          inputMode="numeric"
          inputStyle={{ textAlign: 'center', fontSize: 26, letterSpacing: 10, fontFamily: 'Manrope_700Bold' }}
          hint="Paste or use your keyboard’s one-time-code autofill. Codes are single-use."
          accessibilityLabel="Six digit email verification code"
          required
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <AppText variant="caption" tone={expired ? 'muted' : 'secondary'}>
            {expired ? 'Code expired — request a new one.' : `Code expires in ${formatCountdown(secondsLeft)}`}
          </AppText>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <AppIcon icon={ShieldCheck} size={14} color={colors.primaryDark} />
            <AppText variant="caption" tone="muted">
              Single-use
            </AppText>
          </View>
        </View>
        {devCode && !expired ? (
          <Pressable
            onPress={() => {
              setCode(devCode);
              setMessage(null);
            }}
            accessibilityRole="button"
            accessibilityLabel="Fill local development verification code"
            style={{ backgroundColor: colors.primarySoft, borderRadius: radii.md, padding: spacing[3], minHeight: 44, justifyContent: 'center' }}
          >
            <AppText variant="caption" weight="semibold" color={colors.primaryDark}>
              Local development code: {devCode} · tap to fill
            </AppText>
          </Pressable>
        ) : null}
        <FormError message={message} />
        {info ? (
          <AppText variant="supporting" tone="success" accessibilityLiveRegion="polite">
            {info}
          </AppText>
        ) : null}
        <AppButton label="Verify email" onPress={() => void verify()} loading={submitting} disabled={expired && !params.token} />
        <AppButton
          label={resendCooldown > 0 ? `Resend code in ${resendCooldown}s` : 'Resend code'}
          variant="secondary"
          onPress={() => void resend()}
          loading={resending}
          disabled={resendCooldown > 0 || !email}
        />
      </AppCard>

      <AppText variant="caption" tone="muted" style={{ marginTop: spacing[4] }}>
        Codes expire after 10 minutes. Repeated incorrect attempts are limited and a used code cannot be reused. Email delivery uses Resend when configured or a local development provider.
      </AppText>
      <AppButton label="Back to sign in" variant="ghost" onPress={() => router.replace('/(auth)/sign-in')} style={{ marginTop: spacing[4] }} />
    </AppScreen>
  );
}
