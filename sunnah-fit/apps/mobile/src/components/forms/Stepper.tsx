import React from 'react';
import { View } from 'react-native';
import { Minus, Plus } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { IconButton } from '@/components/ui/AppButton';

export interface StepperProps {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  label?: string;
  suffix?: string;
  disabled?: boolean;
}

/** Accessible numeric stepper clamped to min/max. */
export function Stepper({ value, min, max, step = 1, onChange, label, suffix, disabled = false }: StepperProps) {
  const { colors, radii, spacing } = useTheme();
  const clamp = (next: number) => Math.min(max, Math.max(min, Math.round(next * 100) / 100));
  return (
    <View style={{ gap: 6 }}>
      {label ? (
        <AppText variant="label" weight="semibold">
          {label}
        </AppText>
      ) : null}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: colors.surfaceSecondary,
          borderRadius: radii.button,
          borderWidth: 1,
          borderColor: colors.border,
          padding: spacing[1],
        }}
      >
        <IconButton
          icon={Minus}
          accessibilityLabel={label ? `Decrease ${label}` : 'Decrease value'}
          variant="surface"
          size={40}
          iconSize={18}
          disabled={disabled || value <= min}
          onPress={() => onChange(clamp(value - step))}
        />
        <View style={{ alignItems: 'center', flex: 1 }}>
          <AppText variant="section" tabular accessibilityLiveRegion="polite">
            {Number.isInteger(step) ? value : value.toFixed(1)}
            {suffix ? <AppText variant="supporting" tone="secondary"> {suffix}</AppText> : null}
          </AppText>
        </View>
        <IconButton
          icon={Plus}
          accessibilityLabel={label ? `Increase ${label}` : 'Increase value'}
          variant="surface"
          size={40}
          iconSize={18}
          disabled={disabled || value >= max}
          onPress={() => onChange(clamp(value + step))}
        />
      </View>
    </View>
  );
}
