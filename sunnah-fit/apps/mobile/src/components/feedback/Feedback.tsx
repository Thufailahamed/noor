import React, { useEffect } from 'react';
import {
  ActivityIndicator,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import {
  AlertCircle,
  CheckCircle2,
  Info,
  RefreshCw,
  WifiOff,
  type LucideIcon,
} from 'lucide-react-native';
import { useTheme } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppCard } from '@/components/ui/AppCard';
import { PressableScale } from '@/components/ui/PressableScale';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useTranslation } from '@/hooks/useTranslation';
import { useAppStore } from '@/stores/useAppStore';

export function LoadingSpinner({ label, size = 'small' }: { label?: string; size?: 'small' | 'large' }) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ alignItems: 'center', justifyContent: 'center', padding: spacing[4], gap: spacing[2] }}>
      <ActivityIndicator size={size} color={colors.primary} />
      {label ? (
        <AppText variant="supporting" tone="secondary">
          {label}
        </AppText>
      ) : null}
    </View>
  );
}

export function SkeletonLoader({
  width = '100%',
  height = 16,
  radius = 8,
  style,
}: {
  width?: number | `${number}%`;
  height?: number;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const opacity = useSharedValue(0.55);
  useEffect(() => {
    if (reducedMotion) {
      opacity.value = 0.55;
      return;
    }
    opacity.value = withRepeat(withTiming(0.95, { duration: 750 }), -1, true);
  }, [opacity, reducedMotion]);
  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      accessibilityElementsHidden
      style={[{ width, height, borderRadius: radius, backgroundColor: colors.surfaceSecondary }, animatedStyle, style]}
    />
  );
}

export interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
}

export function EmptyState({ icon, title, body, actionLabel, onAction, style }: EmptyStateProps) {
  const { colors, spacing, radii } = useTheme();
  return (
    <View style={[{ alignItems: 'center', paddingVertical: spacing[8], paddingHorizontal: spacing[5] }, style]}>
      {icon ? (
        <View
          style={{
            width: 64,
            height: 64,
            borderRadius: radii.card,
            backgroundColor: colors.surfaceSecondary,
            alignItems: 'center',
            justifyContent: 'center',
            marginBottom: spacing[4],
          }}
        >
          <AppIcon icon={icon} size={28} color={colors.primaryDark} />
        </View>
      ) : null}
      <AppText variant="cardTitle" align="center">
        {title}
      </AppText>
      {body ? (
        <AppText variant="supporting" tone="secondary" align="center" style={{ marginTop: 6, maxWidth: 300 }}>
          {body}
        </AppText>
      ) : null}
      {actionLabel && onAction ? (
        <AppButton label={actionLabel} onPress={onAction} size="sm" fullWidth={false} style={{ marginTop: spacing[4] }} />
      ) : null}
    </View>
  );
}

export function ErrorState({
  title,
  body,
  onRetry,
  style,
}: {
  title?: string;
  body?: string;
  onRetry?: () => void;
  style?: StyleProp<ViewStyle>;
}) {
  const { t } = useTranslation();
  return (
    <EmptyState
      icon={AlertCircle}
      title={title ?? t('common.errorTitle')}
      body={body ?? t('common.errorBody')}
      actionLabel={onRetry ? t('common.retry') : undefined}
      onAction={onRetry}
      style={style}
    />
  );
}

export function OfflineBanner({ style }: { style?: StyleProp<ViewStyle> }) {
  const { colors, spacing, radii } = useTheme();
  const offline = useAppStore((state) => state.devFlags.simulateOffline);
  const { t } = useTranslation();
  if (!offline) return null;
  return (
    <View
      accessibilityRole="alert"
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing[2],
          backgroundColor: colors.surfaceSecondary,
          borderColor: colors.border,
          borderWidth: 1,
          borderRadius: radii.md,
          paddingHorizontal: spacing[3],
          paddingVertical: spacing[2],
          marginBottom: spacing[3],
        },
        style,
      ]}
    >
      <WifiOff size={16} color={colors.textSecondary} />
      <AppText variant="caption" tone="secondary" style={{ flex: 1 }}>
        {t('common.offlineSimulated')}
      </AppText>
    </View>
  );
}

export function FullScreenLoader({ label }: { label?: string }) {
  const { colors, spacing } = useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background, gap: spacing[4] }}>
      <View
        style={{
          width: 64,
          height: 64,
          borderRadius: 20,
          backgroundColor: colors.primarySoft,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <ActivityIndicator color={colors.primary} size="large" />
      </View>
      <AppText variant="supporting" tone="secondary">
        {label ?? 'Loading Sunnah Fit…'}
      </AppText>
    </View>
  );
}

export interface PermissionRequestCardProps {
  icon: LucideIcon;
  title: string;
  body: string;
  primaryLabel: string;
  onPrimary: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
  statusLabel?: string;
}

export function PermissionRequestCard({
  icon,
  title,
  body,
  primaryLabel,
  onPrimary,
  secondaryLabel,
  onSecondary,
  statusLabel,
}: PermissionRequestCardProps) {
  const { colors, spacing, radii } = useTheme();
  return (
    <AppCard variant="elevated" padding={spacing[6]}>
      <View
        style={{
          width: 64,
          height: 64,
          borderRadius: radii.card,
          backgroundColor: colors.primarySoft,
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: spacing[4],
        }}
      >
        <AppIcon icon={icon} size={28} color={colors.primaryDark} />
      </View>
      {statusLabel ? (
        <AppText variant="caption" tone="muted" weight="semibold" style={{ textTransform: 'uppercase', letterSpacing: 0.8 }}>
          {statusLabel}
        </AppText>
      ) : null}
      <AppText variant="section" style={{ marginTop: 4 }}>
        {title}
      </AppText>
      <AppText variant="body" tone="secondary" style={{ marginTop: spacing[2], marginBottom: spacing[5] }}>
        {body}
      </AppText>
      <AppButton label={primaryLabel} onPress={onPrimary} icon={icon} />
      {secondaryLabel && onSecondary ? (
        <AppButton label={secondaryLabel} onPress={onSecondary} variant="ghost" style={{ marginTop: spacing[2] }} />
      ) : null}
    </AppCard>
  );
}

export interface ToastProps {
  message: string;
  variant?: 'success' | 'error' | 'info';
  actionLabel?: string;
  onAction?: () => void;
  onDismiss?: () => void;
}

/** Presentational toast. Use `useToast()` from ToastProvider for global display. */
export function Toast({ message, variant = 'info', actionLabel, onAction, onDismiss }: ToastProps) {
  const { colors, spacing, radii, elevation } = useTheme();
  const icon = variant === 'success' ? CheckCircle2 : variant === 'error' ? AlertCircle : Info;
  const accent = variant === 'success' ? colors.success : variant === 'error' ? colors.error : colors.information;
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: spacing[3],
          backgroundColor: colors.surfaceElevated,
          borderColor: colors.border,
          borderWidth: 1,
          borderRadius: radii.lg,
          paddingHorizontal: spacing[4],
          paddingVertical: spacing[3],
          ...elevation.raised,
          shadowColor: colors.shadow,
        },
      ]}
    >
      <AppIcon icon={icon} size={20} color={accent} />
      <AppText variant="supporting" weight="medium" style={{ flex: 1 }}>
        {message}
      </AppText>
      {actionLabel && onAction ? (
        <PressableScale onPress={onAction} accessibilityLabel={actionLabel} hitSlop={8} style={{ minHeight: 36, justifyContent: 'center' }}>
          <AppText variant="label" weight="semibold" color={colors.primaryDark}>
            {actionLabel}
          </AppText>
        </PressableScale>
      ) : null}
      {onDismiss ? (
        <PressableScale onPress={onDismiss} accessibilityLabel="Dismiss message" hitSlop={8} style={{ minHeight: 36, justifyContent: 'center' }}>
          <AppText variant="caption" tone="muted">
            ✕
          </AppText>
        </PressableScale>
      ) : null}
    </View>
  );
}

/** Snackbar variant with bottom alignment, used for action confirmations. */
export function Snackbar(props: ToastProps) {
  return (
    <View style={{ width: '100%' }}>
      <Toast {...props} />
    </View>
  );
}

const styles = StyleSheet.create({});
