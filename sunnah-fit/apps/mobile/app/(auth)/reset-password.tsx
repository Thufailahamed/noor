import React, { useState } from 'react';
import { View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { CheckCircle2 } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { useTranslation } from '@/hooks/useTranslation';
import { useHaptics } from '@/hooks/useHaptics';
import { resetPassword } from '@/services/authService';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { AppText } from '@/components/ui/AppText';
import { PasswordInput, TextInput } from '@/components/forms';
import { AuthHero, FormError, PasswordStrength } from '@/features/auth/AuthComponents';

interface ResetValues {
  email: string;
  code: string;
  password: string;
  confirmPassword: string;
}

const schema = z
  .object({
    email: z.string().trim().email('Enter a valid email address.'),
    code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit reset code.'),
    password: z.string().min(8, 'Use at least 8 characters.').max(128),
    confirmPassword: z.string(),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

export default function ResetPasswordScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ token?: string; email?: string; code?: string }>();
  const { spacing, colors } = useTheme();
  const { t } = useTranslation();
  const haptics = useHaptics();
  const [formError, setFormError] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const { control, handleSubmit, setError, watch, formState } = useForm<ResetValues>({
    defaultValues: { email: params.email ?? '', code: params.code ?? '', password: '', confirmPassword: '' },
  });
  const passwordValue = watch('password');

  const onValid = async (values: ResetValues) => {
    if (submitting) return;
    const parsed = schema.safeParse(values);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === 'email' || field === 'code' || field === 'password' || field === 'confirmPassword') {
          setError(field, { message: issue.message });
        }
      }
      return;
    }
    setSubmitting(true);
    setFormError(null);
    const result = await resetPassword({
      email: parsed.data.email.toLowerCase(),
      code: parsed.data.code,
      password: parsed.data.password,
    });
    setSubmitting(false);
    if (result.ok) {
      haptics.success();
      setCompleted(true);
    } else {
      haptics.error();
      setFormError(result.message ?? 'Password reset failed. Request a new code and try again.');
    }
  };

  if (completed) {
    return (
      <AppScreen>
        <AppHeader back title="Password reset" />
        <AppCard variant="feature" padding={spacing[6]}>
          <CheckCircle2 size={36} color={colors.onFeature} />
          <AppText variant="title" color={colors.onFeature} style={{ marginTop: spacing[4] }}>
            Password updated
          </AppText>
          <AppText variant="body" color={colors.onFeatureMuted} style={{ marginTop: spacing[2], marginBottom: spacing[5] }}>
            All active sessions were signed out to protect your account. Sign in with your new password.
          </AppText>
          <AppButton label="Sign in" onPress={() => router.replace('/(auth)/sign-in')} />
        </AppCard>
      </AppScreen>
    );
  }

  return (
    <AppScreen scroll keyboardAvoiding>
      <AppHeader back title="Reset password" />
      <AuthHero title={t('auth.resetTitle')} subtitle="Enter the 6-digit code from your email and choose a new password." />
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
        <Controller
          control={control}
          name="code"
          render={({ field }) => (
            <TextInput
              label="6-digit reset code"
              placeholder="••••••"
              keyboardType="number-pad"
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              maxLength={6}
              value={field.value}
              onChangeText={(value) => field.onChange(value.replace(/[^\d]/g, '').slice(0, 6))}
              onBlur={field.onBlur}
              error={formState.errors.code?.message}
              inputStyle={{ textAlign: 'center', fontSize: 22, letterSpacing: 8, fontFamily: 'Manrope_700Bold' }}
              required
            />
          )}
        />
        <Controller
          control={control}
          name="password"
          render={({ field }) => (
            <>
              <PasswordInput
                label="New password"
                placeholder="At least 8 characters"
                textContentType="newPassword"
                autoComplete="new-password"
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                error={formState.errors.password?.message}
                required
              />
              <PasswordStrength password={passwordValue ?? ''} />
            </>
          )}
        />
        <Controller
          control={control}
          name="confirmPassword"
          render={({ field }) => (
            <PasswordInput
              label="Confirm new password"
              placeholder="Re-enter your new password"
              textContentType="newPassword"
              autoComplete="new-password"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={formState.errors.confirmPassword?.message}
              required
            />
          )}
        />
        <FormError message={formError} />
        <AppButton label="Reset password" onPress={handleSubmit(onValid)} loading={submitting} />
        <AppButton label="Request a new code" variant="ghost" onPress={() => router.replace('/(auth)/forgot-password')} />
      </View>
    </AppScreen>
  );
}
