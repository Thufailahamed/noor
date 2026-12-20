import React from 'react';
import { View } from 'react-native';
import {
  formatWeightValue,
  kgToDisplayWeight,
  displayWeightToKg,
  roundTo,
  type MeasurementUnits,
} from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { Slider } from './Slider';

export interface WeightRulerProps {
  valueKg: number;
  onChange: (kg: number) => void;
  units: MeasurementUnits;
  label?: string;
  minKg?: number;
  maxKg?: number;
}

/** Horizontal weight ruler with tick marks and a large live value. */
export function WeightRuler({ valueKg, onChange, units, label, minKg = 35, maxKg = 200 }: WeightRulerProps) {
  const { colors, spacing } = useTheme();
  const isImperial = units === 'imperial';
  const min = isImperial ? roundTo(kgToDisplayWeight(minKg, units), 0) : minKg;
  const max = isImperial ? roundTo(kgToDisplayWeight(maxKg, units), 0) : maxKg;
  const displayValue = isImperial ? roundTo(kgToDisplayWeight(valueKg, units), 1) : roundTo(valueKg, 1);
  const unitLabel = isImperial ? 'lb' : 'kg';

  return (
    <View style={{ alignItems: 'center', gap: spacing[3] }}>
      {label ? (
        <AppText variant="label" weight="semibold" tone="secondary">
          {label}
        </AppText>
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
        <AppText variant="display" weight="extrabold" accessibilityLiveRegion="polite">
          {displayValue.toFixed(1)}
        </AppText>
        <AppText variant="section" tone="secondary" weight="semibold">
          {unitLabel}
        </AppText>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', width: '100%', justifyContent: 'space-between', paddingHorizontal: 8 }}>
        {Array.from({ length: 21 }).map((_, index) => (
          <View
            key={index}
            style={{
              width: index % 5 === 0 ? 2 : 1,
              height: index % 5 === 0 ? 22 : 12,
              borderRadius: 1,
              backgroundColor: index % 5 === 0 ? colors.primary : colors.borderStrong,
              opacity: index % 5 === 0 ? 0.85 : 0.55,
            }}
          />
        ))}
      </View>
      <Slider
        value={displayValue}
        minimumValue={min}
        maximumValue={max}
        step={isImperial ? 0.2 : 0.1}
        onValueChange={(next) => onChange(roundTo(displayWeightToKg(next, units), 2))}
        label={label ?? 'Weight'}
        valueLabel={`${formatWeightValue(valueKg, units)} ${unitLabel}`}
        minimumLabel={`${Math.round(min)} ${unitLabel}`}
        maximumLabel={`${Math.round(max)} ${unitLabel}`}
      />
    </View>
  );
}
