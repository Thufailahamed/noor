import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Check } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { PressableScale } from '@/components/ui/PressableScale';

export interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  description?: string;
  disabled?: boolean;
}

export function Checkbox({ checked, onChange, label, description, disabled = false }: CheckboxProps) {
  const { colors, spacing, radii } = useTheme();
  return (
    <PressableScale
      onPress={() => !disabled && onChange(!checked)}
      disabled={disabled}
      accessibilityRole="checkbox"
      accessibilityState={{ checked, disabled }}
      accessibilityLabel={label}
      style={[styles.row, { paddingVertical: spacing[2] }]}
    >
      <View
        style={{
          width: 24,
          height: 24,
          borderRadius: radii.sm,
          borderWidth: checked ? 0 : 1.5,
          borderColor: colors.borderStrong,
          backgroundColor: checked ? colors.primary : 'transparent',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {checked ? <AppIcon icon={Check} size={15} color={colors.onPrimary} strokeWidth={2.8} /> : null}
      </View>
      <View style={{ flex: 1 }}>
        <AppText variant="body" weight="medium">
          {label}
        </AppText>
        {description ? (
          <AppText variant="caption" tone="secondary">
            {description}
          </AppText>
        ) : null}
      </View>
    </PressableScale>
  );
}

export interface RadioOption<T extends string> {
  value: T;
  label: string;
  description?: string;
}

export interface RadioGroupProps<T extends string> {
  options: Array<RadioOption<T>>;
  value: T | null | undefined;
  onChange: (value: T) => void;
  label?: string;
}

export function RadioGroup<T extends string>({ options, value, onChange, label }: RadioGroupProps<T>) {
  const { colors, spacing, radii } = useTheme();
  return (
    <View style={{ gap: spacing[2] }} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {label ? (
        <AppText variant="label" weight="semibold">
          {label}
        </AppText>
      ) : null}
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <PressableScale
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            accessibilityLabel={option.label}
            style={[
              styles.radioRow,
              {
                borderRadius: radii.lg,
                padding: spacing[3],
                backgroundColor: selected ? colors.primarySoft : colors.surfaceSecondary,
                borderColor: selected ? colors.primary : 'transparent',
              },
            ]}
          >
            <View
              style={{
                width: 22,
                height: 22,
                borderRadius: 11,
                borderWidth: 2,
                borderColor: selected ? colors.primaryDark : colors.borderStrong,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {selected ? (
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.primaryDark }} />
              ) : null}
            </View>
            <View style={{ flex: 1 }}>
              <AppText variant="body" weight="semibold">
                {option.label}
              </AppText>
              {option.description ? (
                <AppText variant="caption" tone="secondary">
                  {option.description}
                </AppText>
              ) : null}
            </View>
          </PressableScale>
        );
      })}
    </View>
  );
}

export interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

export interface SegmentedControlProps<T extends string> {
  options: Array<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  label?: string;
  size?: 'sm' | 'md';
}

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  label,
  size = 'md',
}: SegmentedControlProps<T>) {
  const { colors, radii, isDark, isRamadan } = useTheme();
  const selectedBackground = isDark && !isRamadan ? colors.primary : colors.deepEmerald;
  const selectedForeground = isDark && !isRamadan ? colors.onPrimary : colors.onFeature;
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={label}
      style={{
        flexDirection: 'row',
        backgroundColor: colors.surface,
        borderRadius: radii.pill,
        padding: 4,
        gap: 2,
        borderWidth: 1,
        borderColor: colors.border,
      }}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <PressableScale
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            accessibilityLabel={option.label}
            style={{
              flex: 1,
              minHeight: size === 'sm' ? 36 : 42,
              paddingHorizontal: 8,
              borderRadius: radii.pill,
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: selected ? selectedBackground : 'transparent',
            }}
          >
            <AppText
              variant="dataLabel"
              weight="semibold"
              color={selected ? selectedForeground : colors.textSecondary}
              numberOfLines={1}
              style={{ fontSize: size === 'sm' ? 12 : 13 }}
            >
              {option.label}
            </AppText>
          </PressableScale>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  radioRow: { flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, minHeight: 52 },
});
