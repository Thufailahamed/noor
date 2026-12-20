import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { ramadanPalette } from '@sunnahfit/design-tokens';
import { useTheme } from '@/theme';
import { AppText } from './AppText';
import { PressableScale } from './PressableScale';

export type CardVariant = 'default' | 'elevated' | 'inset' | 'feature' | 'dark' | 'ramadan' | 'outline';

export interface AppCardProps {
  children: React.ReactNode;
  variant?: CardVariant;
  padding?: number;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
  testID?: string;
}

/** Surface primitive with consistent radius, border and subtle elevation. */
export function AppCard({
  children,
  variant = 'default',
  padding,
  onPress,
  style,
  accessibilityLabel,
  testID,
}: AppCardProps) {
  const { colors, radii, spacing, elevation } = useTheme();
  let backgroundColor: string = colors.surface;
  let borderColor: string = colors.border;
  let radius: number = radii.card;
  let shadow: ViewStyle = {};
  if (variant === 'elevated') {
    backgroundColor = colors.surfaceElevated;
    shadow = { ...elevation.subtle, shadowColor: colors.shadow };
  } else if (variant === 'inset') {
    backgroundColor = colors.surfaceSecondary;
    borderColor = 'transparent';
    radius = radii.lg;
  } else if (variant === 'feature') {
    backgroundColor = colors.surface;
    radius = radii.feature;
    shadow = { ...elevation.subtle, shadowColor: colors.shadow };
  } else if (variant === 'dark') {
    backgroundColor = colors.featureDark;
    borderColor = colors.borderStrong;
  } else if (variant === 'ramadan') {
    // Always deep emerald so light-on-dark Ramadan cards stay readable in every theme.
    backgroundColor = ramadanPalette.surface;
    borderColor = ramadanPalette.border;
  } else if (variant === 'outline') {
    backgroundColor = 'transparent';
    borderColor = colors.borderStrong;
  }

  const cardStyle: StyleProp<ViewStyle> = [
    {
      backgroundColor,
      borderColor,
      borderWidth: 1,
      borderRadius: radius,
      padding: padding ?? spacing[5],
      ...shadow,
    },
    style,
  ];

  if (onPress) {
    return (
      <PressableScale
        testID={testID}
        accessibilityLabel={accessibilityLabel}
        onPress={onPress}
        style={cardStyle}
      >
        {children}
      </PressableScale>
    );
  }
  return (
    <View testID={testID} style={cardStyle}>
      {children}
    </View>
  );
}

export interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  actionLabel?: string;
  onAction?: () => void;
  style?: StyleProp<ViewStyle>;
  tone?: 'primary' | 'inverse';
}

export function SectionHeader({ title, subtitle, actionLabel, onAction, style, tone = 'primary' }: SectionHeaderProps) {
  const { colors } = useTheme();
  return (
    <View style={[styles.sectionHeader, style]}>
      <View style={styles.sectionTitleWrap}>
        <AppText variant="section" color={tone === 'inverse' ? colors.textPrimary : undefined} numberOfLines={1}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="supporting" tone={tone === 'inverse' ? 'secondary' : 'secondary'} style={{ marginTop: 2 }}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {actionLabel && onAction ? (
        <PressableScale
          onPress={onAction}
          accessibilityLabel={actionLabel}
          hitSlop={10}
          style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 4 }}
        >
          <AppText variant="label" weight="semibold" color={colors.primaryDark}>
            {actionLabel}
          </AppText>
        </PressableScale>
      ) : null}
    </View>
  );
}

export function Divider({ style, color }: { style?: StyleProp<ViewStyle>; color?: string }) {
  const { colors } = useTheme();
  return <View style={[{ height: StyleSheet.hairlineWidth, backgroundColor: color ?? colors.border }, style]} />;
}

const styles = StyleSheet.create({
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 12,
  },
  sectionTitleWrap: { flex: 1, minWidth: 0 },
});
