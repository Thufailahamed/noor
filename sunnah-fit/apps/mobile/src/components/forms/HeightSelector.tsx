import React from 'react';
import { View } from 'react-native';
import {
  cmToFeetInches,
  feetInchesToCm,
  formatHeight,
  inchesToCm,
  roundTo,
  type MeasurementUnits,
} from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { Slider } from './Slider';

export interface HeightSelectorProps {
  valueCm: number;
  onChange: (cm: number) => void;
  units: MeasurementUnits;
  label?: string;
  minCm?: number;
  maxCm?: number;
}

/** Height selector with metric and imperial display, backed by a ruler slider. */
export function HeightSelector({ valueCm, onChange, units, label, minCm = 120, maxCm = 220 }: HeightSelectorProps) {
  const { colors, spacing } = useTheme();
  const isImperial = units === 'imperial';
  const { feet, inches } = cmToFeetInches(valueCm);
  const imperialTotalInches = feet * 12 + inches;
  const minInches = Math.round(valueCmToInches(minCm));
  const maxInches = Math.round(valueCmToInches(maxCm));

  return (
    <View style={{ alignItems: 'center', gap: spacing[3] }}>
      {label ? (
        <AppText variant="label" weight="semibold" tone="secondary">
          {label}
        </AppText>
      ) : null}
      <AppText variant="display" weight="extrabold" accessibilityLiveRegion="polite">
        {formatHeight(valueCm, units)}
      </AppText>
      <View style={{ flexDirection: 'row', alignItems: 'center', width: '100%', justifyContent: 'space-between', paddingHorizontal: 8 }}>
        {Array.from({ length: 17 }).map((_, index) => (
          <View
            key={index}
            style={{
              width: index % 4 === 0 ? 2 : 1,
              height: index % 4 === 0 ? 20 : 11,
              borderRadius: 1,
              backgroundColor: index % 4 === 0 ? colors.primary : colors.borderStrong,
              opacity: index % 4 === 0 ? 0.85 : 0.55,
            }}
          />
        ))}
      </View>
      {isImperial ? (
        <Slider
          value={imperialTotalInches}
          minimumValue={minInches}
          maximumValue={maxInches}
          step={1}
          onValueChange={(next) => onChange(roundTo(inchesToCm(next), 1))}
          label="Height"
          valueLabel={`${feet}′ ${inches}″`}
          minimumLabel={`${Math.floor(minInches / 12)}′`}
          maximumLabel={`${Math.floor(maxInches / 12)}′`}
        />
      ) : (
        <Slider
          value={valueCm}
          minimumValue={minCm}
          maximumValue={maxCm}
          step={1}
          onValueChange={(next) => onChange(Math.round(next))}
          label="Height"
          valueLabel={`${Math.round(valueCm)} cm`}
          minimumLabel={`${minCm} cm`}
          maximumLabel={`${maxCm} cm`}
        />
      )}
    </View>
  );
}

function valueCmToInches(cm: number): number {
  return cm / 2.54;
}

export { feetInchesToCm };
