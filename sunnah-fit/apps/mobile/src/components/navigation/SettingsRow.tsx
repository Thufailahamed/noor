import React from 'react';
import { View } from 'react-native';
import { ChevronRight, type LucideIcon } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { PressableScale } from '@/components/ui/PressableScale';

export interface SettingsRowProps {
  icon?: LucideIcon;
  label: string;
  value?: string;
  onPress?: () => void;
  destructive?: boolean;
  showChevron?: boolean;
  rightElement?: React.ReactNode;
  accessibilityLabel?: string;
}

/** Reusable settings list row with 48pt+ touch target and optional value text. */
export function SettingsRow({
  icon,
  label,
  value,
  onPress,
  destructive = false,
  showChevron = true,
  rightElement,
  accessibilityLabel,
}: SettingsRowProps) {
  const { colors, spacing, isDark } = useTheme();
  const content = (
    <>
      {icon ? (
        <View
          style={{
            width: 36,
            height: 36,
            borderRadius: 12,
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: destructive
              ? isDark
                ? 'rgba(248,113,113,0.14)'
                : 'rgba(220,38,38,0.08)'
              : colors.surfaceSecondary,
          }}
        >
          <AppIcon icon={icon} size={18} color={destructive ? colors.error : colors.primary} />
        </View>
      ) : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText variant="bodyLarge" weight="medium" color={destructive ? colors.error : colors.textPrimary} style={{ fontSize: 15, lineHeight: 20 }}>
          {label}
        </AppText>
        {value ? (
          <AppText variant="caption" tone="secondary" numberOfLines={1} style={{ marginTop: 1 }}>
            {value}
          </AppText>
        ) : null}
      </View>
      {rightElement}
      {onPress && showChevron && !rightElement ? (
        <AppIcon icon={ChevronRight} size={18} color={colors.textMuted} />
      ) : null}
    </>
  );
  const style = {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: spacing[3],
    minHeight: 56,
    paddingVertical: spacing[2],
  };
  if (!onPress) return <View style={style}>{content}</View>;
  return (
    <PressableScale onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel ?? label} style={style}>
      {content}
    </PressableScale>
  );
}
