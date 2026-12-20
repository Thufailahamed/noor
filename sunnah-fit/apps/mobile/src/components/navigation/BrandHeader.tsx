import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useRouter } from 'expo-router';
import { Bell } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { BrandWordmark } from '@/components/brand/BrandMark';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppText } from '@/components/ui/AppText';
import { PressableScale } from '@/components/ui/PressableScale';
import { useHaptics } from '@/hooks/useHaptics';

export interface BrandHeaderProps {
  tone?: 'light' | 'dark';
  unread?: number;
  onBellPress?: () => void;
  /** Set to true to hide the default notifications bell. */
  hideBell?: boolean;
  right?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
}

/** Compact brand header: original symbol + wordmark on the left, notifications on the right. */
export function BrandHeader({ tone = 'dark', unread = 0, onBellPress, hideBell = false, right, style, compact = false }: BrandHeaderProps) {
  const { colors } = useTheme();
  const router = useRouter();
  const haptics = useHaptics();
  const iconColor = tone === 'light' ? '#F5F8F6' : colors.textPrimary;

  return (
    <View style={[styles.row, { marginBottom: compact ? 14 : 18 }, style]}>
      <BrandWordmark size={compact ? 26 : 29} tone={tone} />
      <View style={{ flex: 1 }} />
      {right}
      {!hideBell ? (
        <PressableScale
          onPress={() => {
            haptics.light();
            if (onBellPress) onBellPress();
            else router.push('/notifications');
          }}
          accessibilityRole="button"
          accessibilityLabel={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
          style={styles.bell}
          hitSlop={8}
        >
          <AppIcon icon={Bell} size={22} color={iconColor} strokeWidth={1.9} />
          {unread > 0 ? (
            <View style={[styles.badge, { backgroundColor: '#EF4444', borderColor: tone === 'light' ? '#073D32' : colors.background }]}>
              <AppText color="#FFFFFF" weight="bold" style={{ fontSize: 10, lineHeight: 13 }}>
                {unread > 9 ? '9+' : unread}
              </AppText>
            </View>
          ) : null}
        </PressableScale>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  bell: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  badge: {
    position: 'absolute',
    top: 6,
    right: 4,
    minWidth: 17,
    height: 17,
    borderRadius: 9,
    borderWidth: 2,
    paddingHorizontal: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
