import React, { useState } from 'react';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { AppText } from './AppText';
import { AppIcon } from './AppIcon';
import { PressableScale } from './PressableScale';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'accent' | 'danger' | 'gold';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface AppButtonProps {
  label: string;
  onPress?: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: LucideIcon;
  iconPosition?: 'left' | 'right';
  loading?: boolean;
  disabled?: boolean;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  testID?: string;
}

/** Primary action button with variants, loading and disabled states. */
export function AppButton({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  iconPosition = 'left',
  loading = false,
  disabled = false,
  fullWidth = true,
  style,
  accessibilityLabel,
  testID,
}: AppButtonProps) {
  const { colors, radii, spacing } = useTheme();
  const [pressed, setPressed] = useState(false);
  const height = size === 'sm' ? 44 : size === 'lg' ? 56 : 50;
  const paddingHorizontal = size === 'sm' ? spacing[4] : spacing[5];
  const textSize = size === 'sm' ? 14 : size === 'lg' ? 16 : 15;

  let backgroundColor = colors.primary;
  let textColor = colors.onPrimary;
  let borderColor = 'transparent';
  let borderWidth = 0;
  if (variant === 'secondary') {
    backgroundColor = colors.surfaceSecondary;
    textColor = colors.textPrimary;
  } else if (variant === 'outline') {
    backgroundColor = 'transparent';
    textColor = colors.textPrimary;
    borderColor = colors.borderStrong;
    borderWidth = 1;
  } else if (variant === 'ghost') {
    backgroundColor = 'transparent';
    textColor = colors.textPrimary;
  } else if (variant === 'accent') {
    backgroundColor = colors.accent;
    textColor = colors.onAccent;
  } else if (variant === 'danger') {
    backgroundColor = colors.error;
    textColor = '#FFFFFF';
  } else if (variant === 'gold') {
    backgroundColor = colors.gold;
    textColor = colors.onAccent;
  }
  if (pressed && !disabled && !loading) {
    if (variant === 'primary') backgroundColor = colors.primaryPressed;
    else if (variant === 'secondary') backgroundColor = colors.border;
    else if (variant === 'accent') backgroundColor = colors.accentBright;
  }

  const content = (
    <>
      {loading ? (
        <ActivityIndicator size="small" color={textColor} />
      ) : icon && iconPosition === 'left' ? (
        <AppIcon icon={icon} size={18} color={textColor} />
      ) : null}
      <AppText
        weight="semibold"
        color={textColor}
        numberOfLines={1}
        style={{ fontSize: textSize, lineHeight: 20, flexShrink: 1 }}
      >
        {label}
      </AppText>
      {!loading && icon && iconPosition === 'right' ? <AppIcon icon={icon} size={18} color={textColor} /> : null}
    </>
  );

  return (
    <PressableScale
      testID={testID}
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      style={[
        styles.base,
        {
          height,
          paddingHorizontal,
          borderRadius: radii.button,
          backgroundColor,
          borderColor,
          borderWidth,
          alignSelf: fullWidth ? 'stretch' : 'flex-start',
        },
        style,
      ]}
    >
      <View style={styles.content}>{content}</View>
    </PressableScale>
  );
}

export interface IconButtonProps {
  icon: LucideIcon;
  accessibilityLabel: string;
  onPress?: () => void;
  variant?: 'surface' | 'ghost' | 'primary' | 'dark' | 'gold';
  size?: number;
  iconSize?: number;
  disabled?: boolean;
  badge?: string | number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** 44pt minimum touch-target icon button. */
export function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  variant = 'surface',
  size = 44,
  iconSize = 20,
  disabled = false,
  badge,
  style,
  testID,
}: IconButtonProps) {
  const { colors, radii } = useTheme();
  let backgroundColor: string = colors.surfaceSecondary;
  let iconColor: string = colors.textPrimary;
  let borderColor = 'transparent';
  if (variant === 'ghost') backgroundColor = 'transparent';
  if (variant === 'primary') {
    backgroundColor = colors.primary;
    iconColor = colors.onPrimary;
  }
  if (variant === 'dark') {
    backgroundColor = colors.surfaceElevated;
    iconColor = colors.textPrimary;
    borderColor = colors.border;
  }
  if (variant === 'gold') {
    backgroundColor = colors.gold;
    iconColor = colors.onAccent;
  }

  return (
    <PressableScale
      testID={testID}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.iconButton,
        {
          width: size,
          height: size,
          borderRadius: radii.pill,
          backgroundColor,
          borderColor,
          borderWidth: variant === 'dark' ? 1 : 0,
        },
        style,
      ]}
    >
      <AppIcon icon={icon} size={iconSize} color={iconColor} />
      {badge !== undefined && badge !== 0 ? (
        <View style={[styles.badge, { backgroundColor: colors.error, borderColor: colors.background }]}>
          <AppText variant="caption" color="#FFFFFF" weight="bold" style={{ fontSize: 10, lineHeight: 12 }}>
            {badge}
          </AppText>
        </View>
      ) : null}
    </PressableScale>
  );
}

export interface FloatingActionButtonProps {
  icon: LucideIcon;
  accessibilityLabel: string;
  onPress?: () => void;
  variant?: 'primary' | 'accent' | 'gold';
  style?: StyleProp<ViewStyle>;
  size?: number;
}

/** Elevated circular action button used for contextual primary actions. */
export function FloatingActionButton({
  icon,
  accessibilityLabel,
  onPress,
  variant = 'primary',
  style,
  size = 58,
}: FloatingActionButtonProps) {
  const { colors, radii, elevation } = useTheme();
  const backgroundColor = variant === 'accent' ? colors.accent : variant === 'gold' ? colors.gold : colors.primary;
  const iconColor = variant === 'primary' ? colors.onPrimary : colors.onAccent;
  return (
    <PressableScale
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={[
        styles.fab,
        elevation.raised,
        {
          width: size,
          height: size,
          borderRadius: radii.pill,
          backgroundColor,
          shadowColor: colors.shadow,
        },
        style,
      ]}
    >
      <AppIcon icon={icon} size={24} color={iconColor} strokeWidth={2.1} />
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  base: { justifyContent: 'center' },
  content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  iconButton: { alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: 2,
    right: 2,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fab: { alignItems: 'center', justifyContent: 'center' },
});
