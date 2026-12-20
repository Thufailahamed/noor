import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { useTheme } from '@/theme';
import { useHaptics } from '@/hooks/useHaptics';
import { useTranslation } from '@/hooks/useTranslation';
import { signInWithApple, signInWithGoogle, signInDemo, signUpWithEmail } from '@/services/authService';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { Checkbox, PasswordInput, TextInput } from '@/components/forms';
import {
  AuthHero,
  DemoAccountCard,
  FormError,
  GuestConversionDialog,
  LegalLinks,
  OAuthButtons,
  OrDivider,
  PasswordStrength,
  postAuthTarget,
} from '@/features/auth/AuthComponents';
import { useGuestConversionFlow } from '@/features/auth/useGuestConversion';

interface SignUpValues {
  firstName: string;
  email: string;
  password: string;
  confirmPassword: string;
  acceptedTerms: boolean;
  acceptedPrivacy: boolean;
}

const signUpSchema = z
  .object({
    firstName: z.string().trim().min(1, 'Enter your first name.').max(60),
    email: z.string().trim().email('Enter a valid email address.'),
    password: z.string().min(8, 'Use at least 8 characters.').max(128),
    confirmPassword: z.string(),
    acceptedTerms: z.boolean().refine((value) => value, { message: 'Accept the Terms of Service to continue.' }),
    acceptedPrivacy: z.boolean().refine((value) => value, { message: 'Acknowledge the Privacy Policy to continue.' }),
  })
  .refine((values) => values.password === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Passwords do not match.',
  });

export default function SignUpScreen() {
  const router = useRouter();
  const { spacing, colors } = useTheme();
  const haptics = useHaptics();
  const { t } = useTranslation();
  const guestFlow = useGuestConversionFlow();
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [appleLoading, setAppleLoading] = useState(false);
  const { control, handleSubmit, setError, watch, formState } = useForm<SignUpValues>({
    defaultValues: {
      firstName: '',
      email: '',
      password: '',
      confirmPassword: '',
      acceptedTerms: false,
      acceptedPrivacy: false,
    },
  });
  const passwordValue = watch('password');

  const navigateAfterAuth = (email: string, result: { requiresEmailVerification?: boolean; devCode?: string; expiresAt?: string }) => {
    if (result.requiresEmailVerification) {
      router.replace(
        {
          pathname: '/(auth)/verify-email',
          params: {
            email,
            ...(result.devCode ? { devCode: result.devCode } : {}),
            ...(result.expiresAt ? { expiresAt: result.expiresAt } : {}),
          },
        } as never,
      );
    } else {
      router.replace(postAuthTarget());
    }
  };

  const onValid = async (values: SignUpValues) => {
    if (submitting) return;
    const parsed = signUpSchema.safeParse(values);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (
          field === 'firstName' ||
          field === 'email' ||
          field === 'password' ||
          field === 'confirmPassword' ||
          field === 'acceptedTerms' ||
          field === 'acceptedPrivacy'
        ) {
          setError(field, { message: issue.message });
        }
      }
      return;
    }
    setSubmitting(true);
    setFormError(null);
    const email = parsed.data.email.toLowerCase();
    const result = await signUpWithEmail({
      firstName: parsed.data.firstName,
      email,
      password: parsed.data.password,
      acceptedTerms: parsed.data.acceptedTerms,
      acceptedPrivacy: parsed.data.acceptedPrivacy,
    });
    setSubmitting(false);
    if (!result.ok) {
      haptics.error();
      setFormError(result.message ?? 'Account creation failed. Please try again.');
      return;
    }
    haptics.success();
    await guestFlow.continueAfterAuth(() => navigateAfterAuth(email, result));
  };

  const handleOAuth = async (provider: 'google' | 'apple') => {
    if (googleLoading || appleLoading) return;
    const setLoading = provider === 'google' ? setGoogleLoading : setAppleLoading;
    setLoading(true);
    setFormError(null);
    const result = provider === 'google' ? await signInWithGoogle() : await signInWithApple();
    setLoading(false);
    if (result.cancelled) return;
    if (!result.ok) {
      haptics.error();
      setFormError(result.message ?? `${provider === 'google' ? 'Google' : 'Apple'} sign-in failed.`);
      return;
    }
    haptics.success();
    await guestFlow.continueAfterAuth(() =>
      navigateAfterAuth(result.user?.email ?? '', { requiresEmailVerification: false }),
    );
  };

  const handleDemo = async () => {
    setDemoLoading(true);
    await signInDemo();
    setDemoLoading(false);
    haptics.success();
    router.replace(postAuthTarget());
  };

  return (
    <AppScreen scroll keyboardAvoiding>
      <AppHeader back onBack={() => router.replace('/(auth)/sign-in')} />
      <AuthHero title={t('auth.createTitle')} subtitle={t('auth.createSubtitle')} />
      <View style={{ gap: spacing[4] }}>
        <Controller
          control={control}
          name="firstName"
          render={({ field }) => (
            <TextInput
              label="First name"
              placeholder="e.g. Aisha"
              autoCapitalize="words"
              autoComplete="given-name"
              textContentType="givenName"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={formState.errors.firstName?.message}
              maxLength={60}
              required
            />
          )}
        />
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
          name="password"
          render={({ field }) => (
            <>
              <PasswordInput
                label="Password"
                placeholder="At least 8 characters"
                textContentType="newPassword"
                autoComplete="new-password"
                value={field.value}
                onChangeText={field.onChange}
                onBlur={field.onBlur}
                error={formState.errors.password?.message}
                hint="Use a unique password. It is hashed and never stored in plain text."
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
              label="Confirm password"
              placeholder="Re-enter your password"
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
        <Controller
          control={control}
          name="acceptedTerms"
          render={({ field }) => (
            <View>
              <Checkbox
                label="I accept the Terms of Service"
                checked={field.value}
                onChange={(value) => {
                  field.onChange(value);
                  setFormError(null);
                }}
              />
              {formState.errors.acceptedTerms?.message ? (
                <AppText variant="caption" color={colors.error}>
                  {formState.errors.acceptedTerms.message}
                </AppText>
              ) : null}
            </View>
          )}
        />
        <Controller
          control={control}
          name="acceptedPrivacy"
          render={({ field }) => (
            <View>
              <Checkbox
                label="I acknowledge the Privacy Policy"
                description="Health, religious and dietary information is treated as sensitive."
                checked={field.value}
                onChange={(value) => {
                  field.onChange(value);
                  setFormError(null);
                }}
              />
              {formState.errors.acceptedPrivacy?.message ? (
                <AppText variant="caption" color={colors.error}>
                  {formState.errors.acceptedPrivacy.message}
                </AppText>
              ) : null}
            </View>
          )}
        />
        <FormError message={formError} />
        <AppButton label="Create account" onPress={handleSubmit(onValid)} loading={submitting} />
      </View>

      <OrDivider />
      <OAuthButtons
        onGoogle={() => void handleOAuth('google')}
        onApple={() => void handleOAuth('apple')}
        googleLoading={googleLoading}
        appleLoading={appleLoading}
      />
      <View style={{ height: spacing[4] }} />
      <DemoAccountCard onPress={() => void handleDemo()} loading={demoLoading} />
      <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginTop: spacing[6] }}>
        <AppText variant="supporting" tone="secondary">
          Already have an account?
        </AppText>
        <Pressable
          onPress={() => router.replace('/(auth)/sign-in')}
          accessibilityRole="link"
          hitSlop={8}
          style={{ minHeight: 44, justifyContent: 'center' }}
        >
          <AppText variant="supporting" weight="semibold" color={colors.primaryDark}>
            Sign in
          </AppText>
        </Pressable>
      </View>
      <View style={{ marginTop: spacing[2], marginBottom: spacing[6] }}>
        <LegalLinks />
      </View>
      <GuestConversionDialog flow={guestFlow} />
    </AppScreen>
  );
}
