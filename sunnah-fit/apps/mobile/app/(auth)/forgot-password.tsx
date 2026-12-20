import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { MailCheck } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { useTranslation } from '@/hooks/useTranslation';
import { useHaptics } from '@/hooks/useHaptics';
import { mobileConfig } from '@/config';
import { requestPasswordReset } from '@/services/authService';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { AppText } from '@/components/ui/AppText';
import { TextInput } from '@/components/forms';
import { AuthHero, FormError } from '@/features/auth/AuthComponents';

interface ForgotValues {
  email: string;
}

const schema = z.object({ email: z.string().trim().email('Enter a valid email address.') });

export default function ForgotPasswordScreen() {
  const router = useRouter();
  const { spacing, colors } = useTheme();
  const { t } = useTranslation();
  const haptics = useHaptics();
  const [message, setMessage] = useState<string | null>(null);
  const [devCode, setDevCode] = useState<string | null>(null);
  const [submittedEmail, setSubmittedEmail] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const { control, handleSubmit, setError, formState } = useForm<ForgotValues>({ defaultValues: { email: '' } });

  const onValid = async (values: ForgotValues) => {
    if (submitting) return;
    const parsed = schema.safeParse(values);
    if (!parsed.success) {
      setError('email', { message: parsed.error.issues[0]?.message ?? 'Enter a valid email.' });
      return;
    }
    setSubmitting(true);
    setFormError(null);
    const email = parsed.data.email.toLowerCase();
    setSubmittedEmail(email);
    const result = await requestPasswordReset(email);
    setSubmitting(false);
    if (result.ok) {
      setMessage(result.message ?? 'If that email exists, a reset code has been sent.');
      setDevCode(mobileConfig.devToolsEnabled ? result.devCode ?? null : null);
      haptics.success();
    } else {
      haptics.error();
      setFormError(result.message ?? 'Could not send reset instructions. Please try again.');
    }
  };

  return (
    <AppScreen scroll keyboardAvoiding>
      <AppHeader back title="Forgot password" />
      <AuthHero title={t('auth.forgotTitle')} subtitle={t('auth.forgotSubtitle')} />
      {message ? (
        <AppCard variant="feature" padding={spacing[5]}>
          <MailCheck size={30} color={colors.onFeature} />
          <AppText variant="section" color={colors.onFeature} style={{ marginTop: spacing[3] }}>
            Check your email
          </AppText>
          <AppText variant="body" color={colors.onFeatureMuted} style={{ marginTop: spacing[2], marginBottom: spacing[4] }}>
            {message} For your privacy, the same message is shown whether or not an account exists.
          </AppText>
          {devCode ? (
            <View style={{ backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 14, padding: spacing[3], marginBottom: spacing[4] }}>
              <AppText variant="caption" weight="semibold" color={colors.accent}>
                Local development reset code
              </AppText>
              <AppText variant="title" color={colors.onFeature} style={{ letterSpacing: 4, marginTop: 4 }}>
                {devCode}
              </AppText>
              <AppText variant="caption" color={colors.onFeatureMuted} style={{ marginTop: 2 }}>
                Shown only in local development builds. Never shown in production.
              </AppText>
            </View>
          ) : null}
          <View style={{ gap: spacing[2] }}>
            <AppButton
              label="Enter reset code"
              onPress={() =>
                router.replace(
                  {
                    pathname: '/(auth)/reset-password',
                    params: { email: submittedEmail, ...(devCode ? { code: devCode } : {}) },
                  } as never,
                )
              }
            />
            <AppButton label="Back to sign in" variant="secondary" onPress={() => router.replace('/(auth)/sign-in')} />
          </View>
        </AppCard>
      ) : (
        <View style={{ gap: spacing[4] }}>
          <Controller
            control={control}
            name="email"
            render={({ field }) => (
              <TextInput
                label="Email address"
                placeholder="you@example.com"
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                autoComplete="email"
                textContentType="emailAddress"
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                error={formState.errors.email?.message}
                required
              />
            )}
          />
          <FormError message={formError} />
          <AppButton label="Send reset code" onPress={handleSubmit(onValid)} loading={submitting} />
          <AppButton label="Back to sign in" variant="ghost" onPress={() => router.replace('/(auth)/sign-in')} />
          <AppText variant="caption" tone="muted">
            Reset codes expire after 10 minutes and can be used once. Requesting a new code replaces the previous one.
          </AppText>
        </View>
      )}
    </AppScreen>
  );
}
