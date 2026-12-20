import React, { useState } from 'react';
import {
  StyleSheet,
  TextInput as RNTextInput,
  View,
  type StyleProp,
  type TextInputProps as RNTextInputProps,
  type ViewStyle,
} from 'react-native';
import type { LucideIcon } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';

export interface TextInputProps extends Omit<RNTextInputProps, 'style'> {
  label?: string;
  error?: string | null;
  hint?: string;
  leftIcon?: LucideIcon;
  rightElement?: React.ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
  inputStyle?: RNTextInputProps['style'];
  required?: boolean;
  suffix?: string;
}

/** Accessible themed text field with label, hint and error states. */
export function TextInput({
  label,
  error,
  hint,
  leftIcon,
  rightElement,
  containerStyle,
  inputStyle,
  required,
  suffix,
  onFocus,
  onBlur,
  editable = true,
  multiline,
  ...rest
}: TextInputProps) {
  const { colors, spacing, radii } = useTheme();
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.error : focused ? colors.primary : colors.border;

  return (
    <View style={[{ gap: 6 }, containerStyle]}>
      {label ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <AppText variant="label" weight="semibold">
            {label}
          </AppText>
          {required ? (
            <AppText variant="caption" color={colors.error} accessibilityLabel="required">
              *
            </AppText>
          ) : null}
        </View>
      ) : null}
      <View
        style={[
          styles.field,
          {
            backgroundColor: colors.surfaceSecondary,
            borderColor,
            borderRadius: radii.input,
            paddingHorizontal: spacing[4],
            minHeight: multiline ? 112 : 52,
            alignItems: multiline ? 'flex-start' : 'center',
            opacity: editable ? 1 : 0.6,
          },
        ]}
      >
        {leftIcon ? <AppIcon icon={leftIcon} size={18} color={colors.textMuted} /> : null}
        <RNTextInput
          accessibilityLabel={rest.accessibilityLabel ?? label ?? rest.placeholder}
          accessibilityHint={error ?? hint}
          placeholderTextColor={colors.placeholder}
          selectionColor={colors.primary}
          cursorColor={colors.primary}
          editable={editable}
          multiline={multiline}
          allowFontScaling
          maxFontSizeMultiplier={1.35}
          onFocus={(event) => {
            setFocused(true);
            onFocus?.(event);
          }}
          onBlur={(event) => {
            setFocused(false);
            onBlur?.(event);
          }}
          style={[
            {
              flex: 1,
              color: colors.textPrimary,
              fontFamily: 'Inter_400Regular',
              fontSize: 15,
              lineHeight: 21,
              paddingVertical: multiline ? 12 : 0,
              minHeight: multiline ? 100 : 48,
              textAlignVertical: multiline ? 'top' : 'center',
            },
            inputStyle,
          ]}
          {...rest}
        />
        {suffix ? (
          <AppText variant="supporting" tone="secondary" weight="medium">
            {suffix}
          </AppText>
        ) : null}
        {rightElement}
      </View>
      {error ? (
        <AppText variant="caption" color={colors.error} accessibilityLiveRegion="polite">
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="caption" tone="muted">
          {hint}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { flexDirection: 'row', gap: 10, borderWidth: 1 },
});
