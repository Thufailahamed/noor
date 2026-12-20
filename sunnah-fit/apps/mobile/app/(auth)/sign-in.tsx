import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Controller, useForm } from 'react-hook-form';
import { z } from 'zod';
import { useTheme } from '@/theme';
import { useTranslation } from '@/hooks/useTranslation';
import { useHaptics } from '@/hooks/useHaptics';
import { useToast } from '@/providers/ToastProvider';
import {
  continueAsGuest,
  signInDemo,
  signInWithApple,
  signInWithEmail,
  signInWithGoogle,
} from '@/services/authService';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { TextInput, PasswordInput } from '@/components/forms';
import { AppButton } from '@/components/ui/AppButton';
import {
  AuthHero,
  DemoAccountCard,
  FormError,
  GuestConversionDialog,
  GuestEntryButton,
  LegalLinks,
  OAuthButtons,
  OrDivider,
  postAuthTarget,
} from '@/features/auth/AuthComponents';
import { useGuestConversionFlow } from '@/features/auth/useGuestConversion';

interface SignInValues {
  email: string;
  password: string;
}

const signInSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.'),
});

export default function SignInScreen() {
  const router = useRouter();
  const { spacing, colors } = useTheme();
  const { t } = useTranslation();
  const haptics = useHaptics();
  const toast = useToast();
  const guestFlow = useGuestConversionFlow();
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [guestLoading, setGuestLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [appleLoading, setAppleLoading] = useState(false);
  const { control, handleSubmit, setError, formState } = useForm<SignInValues>({
    defaultValues: { email: '', password: '' },
  });

  const navigateAfterAuth = (email: string, result: { requiresEmailVerification?: boolean }) => {
    if (result.requiresEmailVerification) {
      router.replace({ pathname: '/(auth)/verify-email', params: { email } } as never);
    } else {
      router.replace(postAuthTarget());
    }
  };

  const onValid = async (values: SignInValues) => {
    if (submitting) return;
    const parsed = signInSchema.safeParse(values);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const field = issue.path[0];
        if (field === 'email' || field === 'password') setError(field, { message: issue.message });
      }
      return;
    }
    setSubmitting(true);
    setFormError(null);
    const email = parsed.data.email.toLowerCase();
    const result = await signInWithEmail(email, parsed.data.password);
    setSubmitting(false);
    if (result.ok) {
      haptics.success();
      await guestFlow.continueAfterAuth(() => navigateAfterAuth(email, result));
    } else {
      haptics.error();
      setFormError(result.message ?? 'Sign in failed.');
    }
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

  const handleGuest = async () => {
    if (guestLoading) return;
    setGuestLoading(true);
    const result = await continueAsGuest();
    setGuestLoading(false);
    if (result.ok) {
      haptics.success();
      router.replace(postAuthTarget());
    } else {
      haptics.error();
      toast.showToast(result.message ?? 'Guest mode could not be started.', { variant: 'error' });
    }
  };

  const handleDemo = async () => {
    const result = await signInDemo();
    if (!result.ok) {
      toast.showToast(result.message ?? 'Demo mode is unavailable.', { variant: 'error' });
      return;
    }
    haptics.success();
    router.replace(postAuthTarget());
  };

  return (
    <AppScreen scroll keyboardAvoiding>
      <AppHeader
        back
        onBack={() => router.replace('/(auth)/welcome')}
        right={<AppText variant="caption" tone="muted">Welcome back</AppText>}
      />
      <AuthHero title={t('auth.signInTitle')} subtitle={t('auth.signInSubtitle')} />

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
          name="password"
          render={({ field }) => (
            <PasswordInput
              label="Password"
              placeholder="Enter your password"
              autoComplete="current-password"
              textContentType="password"
              value={field.value}
              onChangeText={field.onChange}
              onBlur={field.onBlur}
              error={formState.errors.password?.message}
              required
            />
          )}
        />
        <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: -8 }}>
          <Pressable
            onPress={() => router.push('/(auth)/forgot-password')}
            accessibilityRole="link"
            hitSlop={10}
            style={{ minHeight: 44, justifyContent: 'center' }}
          >
            <AppText variant="label" weight="semibold" color={colors.primaryDark}>
              Forgot password?
            </AppText>
          </Pressable>
        </View>
        <FormError message={formError} />
        <AppButton label="Sign in" onPress={handleSubmit(onValid)} loading={submitting} />
      </View>

      <OrDivider />
      <OAuthButtons
        onGoogle={() => void handleOAuth('google')}
        onApple={() => void handleOAuth('apple')}
        googleLoading={googleLoading}
        appleLoading={appleLoading}
      />
      <OrDivider label="or explore first" />
      <GuestEntryButton onPress={() => void handleGuest()} loading={guestLoading} />
      <View style={{ height: spacing[5] }} />
      <DemoAccountCard onPress={() => void handleDemo()} loading={demoLoading} />

      <View style={{ flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginTop: spacing[6], flexWrap: 'wrap' }}>
        <AppText variant="supporting" tone="secondary">
          New to Sunnah Fit?
        </AppText>
        <Pressable
          onPress={() => router.replace('/(auth)/sign-up')}
          accessibilityRole="link"
          hitSlop={8}
          style={{ minHeight: 44, justifyContent: 'center' }}
        >
          <AppText variant="supporting" weight="semibold" color={colors.primaryDark}>
            Create account
          </AppText>
        </Pressable>
      </View>
      <View style={{ marginTop: spacing[2], marginBottom: spacing[4] }}>
        <LegalLinks />
      </View>
      <GuestConversionDialog flow={guestFlow} />
    </AppScreen>
  );
}
