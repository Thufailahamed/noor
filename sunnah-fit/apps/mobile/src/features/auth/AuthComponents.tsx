import React from 'react';
import { Pressable, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import { AlertCircle, Apple, Globe, Sparkles } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { useAppStore } from '@/stores/useAppStore';
import { mobileConfig } from '@/config';
import { BrandMark } from '@/components/brand/BrandMark';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';

export { GuestConversionDialog } from './useGuestConversion';

export function postAuthTarget(): Href {
  const state = useAppStore.getState();
  if (state.auth.machineStatus === 'pending_email_verification') {
    return '/(auth)/verify-email';
  }
  if (!state.onboarding.completed) {
    return `/(onboarding)/step/${state.onboarding.currentStepId ?? state.onboarding.currentStep ?? 1}` as Href;
  }
  return '/home';
}

export function AuthHero({ title, subtitle }: { title: string; subtitle: string }) {
  const { spacing } = useTheme();
  return (
    <View style={{ marginBottom: spacing[5] }}>
      <BrandMark size={46} />
      <AppText variant="screenTitle" weight="extrabold" style={{ marginTop: spacing[4], fontSize: 29, lineHeight: 35 }}>
        {title}
      </AppText>
      <AppText variant="bodyLarge" tone="secondary" style={{ marginTop: spacing[1] }}>
        {subtitle}
      </AppText>
    </View>
  );
}

export function FormError({ message }: { message?: string | null }) {
  const { colors, spacing, radii, isDark } = useTheme();
  if (!message) return null;
  return (
    <View
      accessibilityRole="alert"
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: spacing[2],
        backgroundColor: isDark ? '#3A1717' : '#FEF2F2',
        borderColor: colors.error,
        borderWidth: 1,
        borderRadius: radii.md,
        padding: spacing[3],
      }}
    >
      <AppIcon icon={AlertCircle} size={17} color={colors.error} />
      <AppText variant="supporting" color={colors.error} style={{ flex: 1 }}>
        {message}
      </AppText>
    </View>
  );
}

export function PasswordStrength({ password }: { password: string }) {
  const { colors, spacing } = useTheme();
  if (!password) return null;
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score += 1;
  const label = ['Too short', 'Weak', 'Fair', 'Good', 'Strong'][score] ?? 'Weak';
  const barColors = [colors.error, colors.warning, colors.warning, colors.primary, colors.success];
  const activeColor = barColors[score] ?? colors.error;
  return (
    <View
      accessible
      accessibilityLabel={`Password strength: ${label}`}
      style={{ gap: 6, marginTop: -6 }}
    >
      <View style={{ flexDirection: 'row', gap: spacing[1] }}>
        {[0, 1, 2, 3].map((index) => (
          <View
            key={index}
            style={{
              flex: 1,
              height: 4,
              borderRadius: 2,
              backgroundColor: index < score ? activeColor : colors.surfaceSecondary,
            }}
          />
        ))}
      </View>
      <AppText variant="caption" tone={score >= 3 ? 'secondary' : 'muted'}>
        Password strength: {label} · use 8+ characters with a mix of letters and numbers
      </AppText>
    </View>
  );
}

export function OAuthButtons({
  onGoogle,
  onApple,
  googleLoading = false,
  appleLoading = false,
}: {
  onGoogle: () => void;
  onApple: () => void;
  googleLoading?: boolean;
  appleLoading?: boolean;
}) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: spacing[2] }}>
      <AppButton
        label="Continue with Google"
        icon={Globe}
        variant="outline"
        onPress={onGoogle}
        loading={googleLoading}
        disabled={appleLoading}
        accessibilityLabel="Continue with Google"
      />
      <AppButton
        label="Continue with Apple"
        icon={Apple}
        variant="outline"
        onPress={onApple}
        loading={appleLoading}
        disabled={googleLoading}
        accessibilityLabel="Continue with Apple"
      />
    </View>
  );
}

export function OrDivider({ label = 'or' }: { label?: string }) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3], marginVertical: spacing[4] }}>
      <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
      <AppText variant="caption" tone="muted">
        {label}
      </AppText>
      <View style={{ flex: 1, height: 1, backgroundColor: colors.border }} />
    </View>
  );
}

export function GuestEntryButton({
  onPress,
  loading = false,
  label = 'Continue as guest',
}: {
  onPress: () => void;
  loading?: boolean;
  label?: string;
}) {
  const { spacing } = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <AppButton
        label={label}
        icon={Sparkles}
        variant="secondary"
        size="lg"
        onPress={onPress}
        loading={loading}
        accessibilityLabel="Continue as guest. Your data stays on this device until you create an account."
      />
      <AppText variant="caption" tone="muted" align="center" style={{ paddingHorizontal: spacing[3] }}>
        Explore every feature first. Guest data stays on this device until you create an account.
      </AppText>
    </View>
  );
}

export function DemoAccountCard({ onPress, loading }: { onPress: () => void; loading: boolean }) {
  const { spacing, colors } = useTheme();
  if (!mobileConfig.demoMode || !mobileConfig.devToolsEnabled) return null;
  return (
    <AppCard variant="default" padding={spacing[4]} style={{ backgroundColor: colors.primarySoft, borderColor: 'transparent' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[2], marginBottom: spacing[2] }}>
        <AppIcon icon={Sparkles} size={18} color={colors.primary} />
        <AppText variant="cardTitle" weight="bold" style={{ flex: 1, fontSize: 16 }}>
          Explore with a demo account
        </AppText>
        <Badge label="Development only" tone="demo" />
      </View>
      <AppText variant="supporting" tone="secondary" style={{ marginBottom: spacing[4] }}>
        No credentials needed and no real account is created. Works offline with local demonstration data.
      </AppText>
      <AppButton label="Continue with demo account" onPress={onPress} loading={loading} variant="primary" />
    </AppCard>
  );
}

export function LegalLinks() {
  const router = useRouter();
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 16, flexWrap: 'wrap' }}>
      <Pressable onPress={() => router.push('/legal/privacy')} hitSlop={8} accessibilityRole="link">
        <AppText variant="caption" tone="muted">Privacy Policy</AppText>
      </Pressable>
      <Pressable onPress={() => router.push('/legal/terms')} hitSlop={8} accessibilityRole="link">
        <AppText variant="caption" tone="muted">Terms of Service</AppText>
      </Pressable>
    </View>
  );
}
