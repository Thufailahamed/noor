import React from 'react';
import { View } from 'react-native';
import { Minus, Plus } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { PressableScale } from '@/components/ui/PressableScale';

export interface QuantityStepperProps {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  step?: number;
  label: string;
  disabled?: boolean;
}

/** Compact inline quantity stepper used in food diary rows. */
export function QuantityStepper({
  value,
  onChange,
  min = 0.5,
  max = 10,
  step = 0.5,
  label,
  disabled = false,
}: QuantityStepperProps) {
  const { colors, radii } = useTheme();
  const clamp = (next: number) => Math.min(max, Math.max(min, Math.round(next * 2) / 2));
  const canDecrease = !disabled && value > min;
  const canIncrease = !disabled && value < max;

  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        height: 40,
        borderRadius: radii.pill,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
        paddingHorizontal: 2,
        opacity: disabled ? 0.55 : 1,
      }}
    >
      <PressableScale
        onPress={() => canDecrease && onChange(clamp(value - step))}
        disabled={!canDecrease}
        accessibilityRole="button"
        accessibilityLabel={`Decrease ${label} quantity`}
        accessibilityState={{ disabled: !canDecrease }}
        hitSlop={6}
        pressedScale={0.88}
        style={{ width: 34, height: 34, alignItems: 'center', justifyContent: 'center', opacity: canDecrease ? 1 : 0.35 }}
      >
        <AppIcon icon={Minus} size={15} color={colors.textPrimary} strokeWidth={2.2} />
      </PressableScale>
      <AppText
        variant="dataLabel"
        weight="bold"
        tabular
        align="center"
        style={{ minWidth: 26, fontSize: 14 }}
        accessibilityLabel={`${label} quantity ${Number.isInteger(value) ? value : value.toFixed(1)}`}
      >
        {Number.isInteger(value) ? value : value.toFixed(1)}
      </AppText>
      <PressableScale
        onPress={() => canIncrease && onChange(clamp(value + step))}
        disabled={!canIncrease}
        accessibilityRole="button"
        accessibilityLabel={`Increase ${label} quantity`}
        accessibilityState={{ disabled: !canIncrease }}
        hitSlop={6}
        pressedScale={0.88}
        style={{ width: 34, height: 34, alignItems: 'center', justifyContent: 'center', opacity: canIncrease ? 1 : 0.35 }}
      >
        <AppIcon icon={Plus} size={15} color={colors.textPrimary} strokeWidth={2.2} />
      </PressableScale>
    </View>
  );
}
