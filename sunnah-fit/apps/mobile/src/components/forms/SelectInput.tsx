import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Check, ChevronDown } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { PressableScale } from '@/components/ui/PressableScale';
import { BottomSheet } from '@/components/feedback/BottomSheet';

export interface SelectOption<T extends string = string> {
  label: string;
  value: T;
  description?: string;
}

export interface SelectInputProps<T extends string = string> {
  label?: string;
  value: T | null | undefined;
  options: Array<SelectOption<T>>;
  onChange: (value: T) => void;
  placeholder?: string;
  error?: string | null;
  hint?: string;
  disabled?: boolean;
  title?: string;
}

/** Accessible select control backed by a bottom sheet option list. */
export function SelectInput<T extends string = string>({
  label,
  value,
  options,
  onChange,
  placeholder = 'Select an option',
  error,
  hint,
  disabled = false,
  title,
}: SelectInputProps<T>) {
  const { colors, spacing, radii } = useTheme();
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);

  return (
    <View style={{ gap: 6 }}>
      {label ? (
        <AppText variant="label" weight="semibold">
          {label}
        </AppText>
      ) : null}
      <PressableScale
        onPress={() => !disabled && setOpen(true)}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityLabel={label ? `${label}: ${selected?.label ?? placeholder}` : placeholder}
        accessibilityState={{ disabled, expanded: open }}
        style={[
          styles.field,
          {
            backgroundColor: colors.surfaceSecondary,
            borderColor: error ? colors.error : colors.border,
            borderRadius: radii.lg,
            paddingHorizontal: spacing[4],
          },
        ]}
      >
        <AppText variant="body" tone={selected ? 'primary' : 'muted'} style={{ flex: 1 }} numberOfLines={1}>
          {selected?.label ?? placeholder}
        </AppText>
        <AppIcon icon={ChevronDown} size={18} color={colors.textSecondary} />
      </PressableScale>
      {error ? (
        <AppText variant="caption" color={colors.error}>
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="caption" tone="muted">
          {hint}
        </AppText>
      ) : null}
      <BottomSheet visible={open} onClose={() => setOpen(false)} title={title ?? label ?? placeholder}>
        <View style={{ gap: spacing[2] }}>
          {options.map((option) => {
            const isSelected = option.value === value;
            return (
              <PressableScale
                key={option.value}
                accessibilityRole="button"
                accessibilityState={{ selected: isSelected }}
                onPress={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing[3],
                  minHeight: 52,
                  paddingHorizontal: spacing[4],
                  paddingVertical: spacing[3],
                  borderRadius: radii.lg,
                  backgroundColor: isSelected ? colors.primarySoft : colors.surfaceSecondary,
                  borderWidth: 1,
                  borderColor: isSelected ? colors.primary : 'transparent',
                }}
              >
                <View style={{ flex: 1 }}>
                  <AppText variant="body" weight="semibold" tone={isSelected ? 'primary' : 'primary'}>
                    {option.label}
                  </AppText>
                  {option.description ? (
                    <AppText variant="caption" tone="secondary">
                      {option.description}
                    </AppText>
                  ) : null}
                </View>
                {isSelected ? <AppIcon icon={Check} size={18} color={colors.primaryDark} /> : null}
              </PressableScale>
            );
          })}
        </View>
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  field: { flexDirection: 'row', alignItems: 'center', minHeight: 52, gap: 8, borderWidth: 1 },
});
