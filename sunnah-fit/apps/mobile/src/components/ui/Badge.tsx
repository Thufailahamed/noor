import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { AppText } from './AppText';
import { AppIcon } from './AppIcon';
import { PressableScale } from './PressableScale';

export type BadgeTone = 'neutral' | 'primary' | 'success' | 'warning' | 'error' | 'info' | 'premium' | 'demo' | 'lime';

export interface BadgeProps {
  label: string;
  tone?: BadgeTone;
  icon?: LucideIcon;
  style?: StyleProp<ViewStyle>;
}

export function badgeColors(
  tone: BadgeTone,
  colors: ReturnType<typeof useTheme>['colors'],
  isDark: boolean,
): { bg: string; fg: string; border: string } {
  switch (tone) {
    case 'primary':
      return { bg: colors.primarySoft, fg: colors.primaryDark, border: 'transparent' };
    case 'success':
      return { bg: colors.primarySoft, fg: colors.primaryDark, border: 'transparent' };
    case 'warning':
      return { bg: isDark ? '#3B2A0B' : '#FEF3C7', fg: isDark ? '#FBBF24' : '#92400E', border: 'transparent' };
    case 'error':
      return { bg: isDark ? '#3A1717' : '#FEE2E2', fg: isDark ? '#FCA5A5' : '#991B1B', border: 'transparent' };
    case 'info':
      return { bg: isDark ? '#102A43' : '#DBEAFE', fg: isDark ? '#93C5FD' : '#1E40AF', border: 'transparent' };
    case 'premium':
      return { bg: isDark ? '#2B2416' : '#FBF1D9', fg: isDark ? colors.gold : '#7A5A1E', border: 'transparent' };
    case 'demo':
      return { bg: colors.surfaceSecondary, fg: colors.textSecondary, border: colors.border };
    case 'lime':
      return { bg: colors.accent, fg: colors.onAccent, border: 'transparent' };
    default:
      return { bg: colors.surfaceSecondary, fg: colors.textSecondary, border: 'transparent' };
  }
}

/** Compact status badge. */
export function Badge({ label, tone = 'neutral', icon, style }: BadgeProps) {
  const theme = useTheme();
  const { colors, isDark } = theme;
  const palette = badgeColors(tone, colors, isDark);
  return (
    <View
      style={[
        styles.badge,
        { backgroundColor: palette.bg, borderColor: palette.border, borderWidth: 1 },
        style,
      ]}
    >
      {icon ? <AppIcon icon={icon} size={12} color={palette.fg} /> : null}
      <AppText variant="caption" weight="semibold" color={palette.fg} style={{ fontSize: 11, lineHeight: 14 }}>
        {label}
      </AppText>
    </View>
  );
}

export interface StatusPillProps extends BadgeProps {
  dot?: boolean;
}

/** Status pill with optional leading dot, used for live states and badges. */
export function StatusPill({ label, tone = 'neutral', icon, dot = false, style }: StatusPillProps) {
  const theme = useTheme();
  const palette = badgeColors(tone, theme.colors, theme.isDark);
  return (
    <View
      style={[
        styles.statusPill,
        { backgroundColor: palette.bg, borderColor: palette.border, borderWidth: 1 },
        style,
      ]}
    >
      {dot ? <View style={[styles.dot, { backgroundColor: palette.fg }]} /> : null}
      {icon ? <AppIcon icon={icon} size={12} color={palette.fg} /> : null}
      <AppText variant="caption" weight="semibold" color={palette.fg}>
        {label}
      </AppText>
    </View>
  );
}

export interface ChipProps {
  label: string;
  selected?: boolean;
  onPress?: () => void;
  icon?: LucideIcon;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

/** Selectable pill chip with 44pt touch target and deep emerald selected state. */
export function Chip({ label, selected = false, onPress, icon, disabled, style, accessibilityLabel }: ChipProps) {
  const { colors, isRamadan } = useTheme();
  const selectedBackground = isRamadan ? colors.deepEmerald : colors.deepEmerald;
  const selectedForeground = colors.onFeature;
  return (
    <PressableScale
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled }}
      accessibilityLabel={accessibilityLabel ?? label}
      style={[
        styles.chip,
        {
          backgroundColor: selected ? selectedBackground : colors.surfaceSecondary,
          borderColor: selected ? (isRamadan ? colors.gold : selectedBackground) : 'transparent',
          borderWidth: selected && isRamadan ? 1 : 0,
        },
        style,
      ]}
    >
      {icon ? (
        <AppIcon icon={icon} size={15} color={selected ? selectedForeground : colors.textSecondary} />
      ) : null}
      <AppText
        variant="label"
        weight="semibold"
        color={selected ? selectedForeground : colors.textSecondary}
        style={{ fontSize: 13 }}
      >
        {label}
      </AppText>
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 40,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
  },
});
