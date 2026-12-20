import React from 'react';
import { View } from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { AppCard } from '@/components/ui/AppCard';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { CircularProgressRing } from './CircularProgressRing';

export interface GoalProgressCardProps {
  title: string;
  subtitle?: string;
  current: number;
  target: number;
  unit: string;
  color?: string;
  icon?: LucideIcon;
  onPress?: () => void;
}

/** Compact goal card combining icon, value, target and a circular ring. */
export function GoalProgressCard({
  title,
  subtitle,
  current,
  target,
  unit,
  color,
  icon,
  onPress,
}: GoalProgressCardProps) {
  const { colors, spacing } = useTheme();
  const progress = target > 0 ? (current / target) * 100 : 0;
  return (
    <AppCard variant="default" padding={spacing[4]} onPress={onPress} accessibilityLabel={`${title}: ${current} of ${target} ${unit}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
        <CircularProgressRing progress={progress} size={64} strokeWidth={7} color={color ?? colors.primary}>
          {icon ? <AppIcon icon={icon} size={20} color={color ?? colors.primary} /> : null}
        </CircularProgressRing>
        <View style={{ flex: 1 }}>
          <AppText variant="cardTitle" numberOfLines={1}>
            {title}
          </AppText>
          {subtitle ? (
            <AppText variant="caption" tone="secondary" numberOfLines={2}>
              {subtitle}
            </AppText>
          ) : null}
          <AppText variant="label" weight="semibold" tone="secondary" style={{ marginTop: 4 }}>
            {Math.round(current * 10) / 10} / {target} {unit}
          </AppText>
        </View>
      </View>
    </AppCard>
  );
}
