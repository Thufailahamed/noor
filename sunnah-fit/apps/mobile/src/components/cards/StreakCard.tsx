import React from 'react';
import { View } from 'react-native';
import { Flame } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { AppCard } from '@/components/ui/AppCard';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';

export interface StreakCardProps {
  days: number;
  title?: string;
  subtitle?: string;
  onPress?: () => void;
}

/** Personal streak card with a seven-day dot rhythm. */
export function StreakCard({ days, title = 'Current streak', subtitle, onPress }: StreakCardProps) {
  const { colors, spacing, radii, isDark } = useTheme();
  return (
    <AppCard variant="default" padding={spacing[4]} onPress={onPress} accessibilityLabel={`${title}: ${days} days`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
        <View
          style={{
            width: 46,
            height: 46,
            borderRadius: radii.md,
            backgroundColor: isDark ? '#3A2A0D' : '#FEF3C7',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <AppIcon icon={Flame} size={22} color="#F59E0B" />
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="caption" tone="secondary" weight="semibold" style={{ textTransform: 'uppercase', letterSpacing: 0.6 }}>
            {title}
          </AppText>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4 }}>
            <AppText variant="section">{days}</AppText>
            <AppText variant="supporting" tone="secondary">
              {days === 1 ? 'day' : 'days'}
            </AppText>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {Array.from({ length: 7 }).map((_, index) => (
            <View
              key={index}
              style={{
                width: 7,
                height: 7,
                borderRadius: 4,
                backgroundColor: index < Math.min(7, days) ? colors.primary : colors.surfaceSecondary,
              }}
            />
          ))}
        </View>
      </View>
      {subtitle ? (
        <AppText variant="caption" tone="secondary" style={{ marginTop: spacing[2] }}>
          {subtitle}
        </AppText>
      ) : null}
    </AppCard>
  );
}
