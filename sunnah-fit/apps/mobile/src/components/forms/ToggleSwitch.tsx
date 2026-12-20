import React from 'react';
import { StyleSheet, Switch, View } from 'react-native';
import { useTheme } from '@/theme';
import { AppText } from '@/components/ui/AppText';

export interface ToggleSwitchProps {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (value: boolean) => void;
  disabled?: boolean;
}

/** Themed settings switch with label, description and accessible state. */
export function ToggleSwitch({ label, description, value, onValueChange, disabled = false }: ToggleSwitchProps) {
  const { colors, spacing } = useTheme();
  return (
    <View style={[styles.row, { paddingVertical: spacing[2], opacity: disabled ? 0.55 : 1 }]}>
      <View style={{ flex: 1, paddingRight: spacing[3] }}>
        <AppText variant="body" weight="medium">
          {label}
        </AppText>
        {description ? (
          <AppText variant="caption" tone="secondary" style={{ marginTop: 2 }}>
            {description}
          </AppText>
        ) : null}
      </View>
      <Switch
        accessibilityLabel={label}
        accessibilityRole="switch"
        accessibilityState={{ checked: value, disabled }}
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{ false: colors.borderStrong, true: colors.primary }}
        thumbColor={value ? colors.surface : colors.surface}
        ios_backgroundColor={colors.borderStrong}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 48 },
});
