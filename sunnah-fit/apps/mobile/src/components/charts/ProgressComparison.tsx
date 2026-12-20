import React from 'react';
import { View } from 'react-native';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';

export interface ComparisonItem {
  label: string;
  before: string;
  after: string;
  delta: string;
  trend: 'up' | 'down' | 'flat';
  /** Whether an upward trend is positive (e.g. strength) or negative (e.g. weight loss). */
  upIsGood?: boolean;
}

export interface ProgressComparisonProps {
  title?: string;
  beforeLabel?: string;
  afterLabel?: string;
  items: ComparisonItem[];
}

/** Before/after comparison for transformation previews and reports. */
export function ProgressComparison({ title, beforeLabel = 'Before', afterLabel = 'After', items }: ProgressComparisonProps) {
  const { colors, spacing, radii } = useTheme();
  return (
    <View style={{ gap: spacing[3] }}>
      {title ? (
        <AppText variant="cardTitle" weight="bold">
          {title}
        </AppText>
      ) : null}
      <View style={{ flexDirection: 'row', gap: spacing[2] }}>
        <View style={{ flex: 1 }}>
          <AppText variant="caption" tone="muted" weight="semibold">
            {beforeLabel}
          </AppText>
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="caption" tone="muted" weight="semibold">
            {afterLabel}
          </AppText>
        </View>
        <View style={{ width: 86 }}>
          <AppText variant="caption" tone="muted" weight="semibold" align="right">
            Change
          </AppText>
        </View>
      </View>
      {items.map((item) => {
        const good = item.trend === 'flat' ? null : item.upIsGood ? item.trend === 'up' : item.trend === 'down';
        const trendColor = good == null ? colors.textSecondary : good ? colors.success : colors.warning;
        const TrendIcon = item.trend === 'up' ? ArrowUpRight : item.trend === 'down' ? ArrowDownRight : Minus;
        return (
          <View
            key={item.label}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: spacing[2],
              paddingVertical: spacing[3],
              paddingHorizontal: spacing[3],
              borderRadius: radii.lg,
              backgroundColor: colors.surfaceSecondary,
            }}
          >
            <View style={{ flex: 1 }}>
              <AppText variant="caption" tone="secondary">
                {item.label}
              </AppText>
              <AppText variant="body" weight="semibold">
                {item.before}
              </AppText>
            </View>
            <View style={{ flex: 1 }}>
              <AppText variant="caption" tone="secondary">
                Now
              </AppText>
              <AppText variant="body" weight="bold">
                {item.after}
              </AppText>
            </View>
            <View style={{ width: 86, alignItems: 'flex-end' }}>
              <AppIcon icon={TrendIcon} size={18} color={trendColor} />
              <AppText variant="label" weight="semibold" color={trendColor}>
                {item.delta}
              </AppText>
            </View>
          </View>
        );
      })}
    </View>
  );
}
