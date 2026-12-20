import React from 'react';
import { Text, type TextProps, type TextStyle } from 'react-native';
import type { ThemeColors } from '@sunnahfit/design-tokens';
import { useTheme } from '@/theme';
import { useTranslation } from '@/hooks/useTranslation';

export type TextVariant =
  | 'displayXl'
  | 'display'
  | 'displayCompact'
  | 'screenTitle'
  | 'title'
  | 'section'
  | 'cardTitle'
  | 'bodyLarge'
  | 'body'
  | 'supporting'
  | 'caption'
  | 'label'
  | 'dataLabel';

export type TextWeight = 'regular' | 'medium' | 'semibold' | 'bold' | 'extrabold';
export type TextTone =
  | 'primary'
  | 'secondary'
  | 'muted'
  | 'accent'
  | 'success'
  | 'danger'
  | 'inverse'
  | 'gold'
  | 'primaryOnSurface';

export interface AppTextProps extends TextProps {
  variant?: TextVariant;
  weight?: TextWeight;
  tone?: TextTone;
  color?: string;
  align?: TextStyle['textAlign'];
  /** Enables tabular figures for counters, timers, weights and nutrition values. */
  tabular?: boolean;
  children?: React.ReactNode;
}

const HEADING_VARIANTS: TextVariant[] = [
  'displayXl',
  'display',
  'displayCompact',
  'screenTitle',
  'title',
  'section',
  'cardTitle',
];

function resolveTone(tone: TextTone, colors: ThemeColors): string {
  switch (tone) {
    case 'secondary':
      return colors.textSecondary;
    case 'muted':
      return colors.textMuted;
    case 'accent':
      return colors.accent;
    case 'success':
      return colors.success;
    case 'danger':
      return colors.error;
    case 'inverse':
      return colors.onPrimary;
    case 'gold':
      return colors.gold;
    case 'primaryOnSurface':
      return colors.primaryDark;
    default:
      return colors.textPrimary;
  }
}

/**
 * Typography primitive. Manrope for headings and Inter for body content,
 * with dynamic type, RTL direction and optional tabular figures.
 */
export function AppText({
  variant = 'body',
  weight,
  tone = 'primary',
  color,
  align,
  tabular = false,
  style,
  children,
  ...rest
}: AppTextProps) {
  const { colors, typography } = useTheme();
  const { isRTL } = useTranslation();
  const scale = typography.scale[variant];
  const isHeading = HEADING_VARIANTS.includes(variant);
  const resolvedWeight: TextWeight =
    weight ?? (isHeading ? 'bold' : variant === 'dataLabel' ? 'semibold' : variant === 'bodyLarge' ? 'medium' : 'regular');

  const fontFamily = isHeading
    ? resolvedWeight === 'extrabold'
      ? typography.fonts.headingExtraBold
      : resolvedWeight === 'bold'
        ? typography.fonts.heading
        : resolvedWeight === 'semibold'
          ? typography.fonts.headingSemiBold
          : typography.fonts.headingMedium
    : resolvedWeight === 'extrabold'
      ? typography.fonts.headingExtraBold
      : resolvedWeight === 'bold'
        ? typography.fonts.bodyBold
        : resolvedWeight === 'semibold'
          ? typography.fonts.bodySemiBold
          : resolvedWeight === 'medium'
            ? typography.fonts.bodyMedium
            : typography.fonts.body;

  return (
    <Text
      allowFontScaling
      maxFontSizeMultiplier={1.45}
      accessibilityRole="text"
      {...rest}
      style={[
        {
          fontFamily,
          fontSize: scale.fontSize,
          lineHeight: scale.lineHeight,
          letterSpacing: 'letterSpacing' in scale ? scale.letterSpacing : 0,
          color: color ?? resolveTone(tone, colors),
          textAlign: align ?? (isRTL ? 'right' : 'left'),
          writingDirection: isRTL ? 'rtl' : 'ltr',
          ...(tabular ? { fontVariant: ['tabular-nums' as const] } : null),
        },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
