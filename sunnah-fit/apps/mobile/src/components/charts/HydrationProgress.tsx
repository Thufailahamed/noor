import React from 'react';
import { View } from 'react-native';
import { Droplets } from 'lucide-react-native';
import { formatVolume, type MeasurementUnits } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { CircularProgressRing } from './CircularProgressRing';

export interface HydrationProgressProps {
  currentMl: number;
  targetMl: number;
  units?: MeasurementUnits;
  size?: number;
  compact?: boolean;
}

/** Hydration ring + volume label used on dashboard, nutrition and progress screens. */
export function HydrationProgress({ currentMl, targetMl, units = 'metric', size = 76, compact = false }: HydrationProgressProps) {
  const { colors } = useTheme();
  const progress = targetMl > 0 ? (currentMl / targetMl) * 100 : 0;
  const remaining = Math.max(0, targetMl - currentMl);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: compact ? 12 : 16 }}>
      <CircularProgressRing
        progress={progress}
        size={size}
        strokeWidth={compact ? 7 : 8}
        color={colors.information}
        accessibilityLabel={`Hydration: ${formatVolume(currentMl, units)} of ${formatVolume(targetMl, units)}`}
      >
        <AppIcon icon={Droplets} size={compact ? 20 : 24} color={colors.information} />
      </CircularProgressRing>
      <View style={{ flex: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4, flexWrap: 'wrap' }}>
          <AppText variant={compact ? 'cardTitle' : 'section'} weight="bold">
            {formatVolume(currentMl, units)}
          </AppText>
          <AppText variant="supporting" tone="secondary">
            of {formatVolume(targetMl, units)}
          </AppText>
        </View>
        <AppText variant="caption" tone="secondary" style={{ marginTop: 2 }}>
          {remaining > 0 ? `${formatVolume(remaining, units)} to go` : 'Daily hydration target reached'}
        </AppText>
      </View>
    </View>
  );
}
