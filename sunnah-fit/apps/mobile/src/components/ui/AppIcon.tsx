import React from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useTheme } from '@/theme';

export interface AppIconProps {
  icon: LucideIcon;
  size?: number;
  color?: string;
  strokeWidth?: number;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

/** Thin, consistent wrapper around Lucide icons. */
export function AppIcon({ icon: Icon, size = 20, color, strokeWidth = 1.9, style, accessibilityLabel }: AppIconProps) {
  const { colors } = useTheme();
  return (
    <Icon
      size={size}
      color={color ?? colors.textPrimary}
      strokeWidth={strokeWidth}
      style={style}
      accessibilityLabel={accessibilityLabel}
      accessibilityElementsHidden={!accessibilityLabel}
      importantForAccessibility={accessibilityLabel ? 'yes' : 'no-hide-descendants'}
    />
  );
}
