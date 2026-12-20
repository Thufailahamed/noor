import React from 'react';
import { View } from 'react-native';
import CommunitySlider from '@react-native-community/slider';
import { useTheme } from '@/theme';
import { AppText } from '@/components/ui/AppText';

export interface SliderProps {
  value: number;
  minimumValue: number;
  maximumValue: number;
  step?: number;
  onValueChange: (value: number) => void;
  label?: string;
  valueLabel?: string;
  minimumLabel?: string;
  maximumLabel?: string;
  disabled?: boolean;
}

/** Themed slider wrapper with accessible value announcements. */
export function Slider({
  value,
  minimumValue,
  maximumValue,
  step = 1,
  onValueChange,
  label,
  valueLabel,
  minimumLabel,
  maximumLabel,
  disabled = false,
}: SliderProps) {
  const { colors } = useTheme();
  return (
    <View style={{ width: '100%' }}>
      {label || valueLabel ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 2 }}>
          {label ? (
            <AppText variant="label" weight="semibold">
              {label}
            </AppText>
          ) : (
            <View />
          )}
          {valueLabel ? (
            <AppText variant="label" weight="semibold" tone="primary">
              {valueLabel}
            </AppText>
          ) : null}
        </View>
      ) : null}
      <CommunitySlider
        style={{ width: '100%', height: 40 }}
        minimumValue={minimumValue}
        maximumValue={maximumValue}
        step={step}
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        minimumTrackTintColor={colors.primary}
        maximumTrackTintColor={colors.borderStrong}
        thumbTintColor={colors.primary}
        accessibilityLabel={label ?? 'Slider'}
        accessibilityValue={{ min: minimumValue, max: maximumValue, now: Math.round(value) }}
      />
      {minimumLabel || maximumLabel ? (
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          <AppText variant="caption" tone="muted">
            {minimumLabel ?? ''}
          </AppText>
          <AppText variant="caption" tone="muted">
            {maximumLabel ?? ''}
          </AppText>
        </View>
      ) : null}
    </View>
  );
}
