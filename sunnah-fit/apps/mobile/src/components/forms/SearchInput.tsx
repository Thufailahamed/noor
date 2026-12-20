import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { Search, X } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { AppIcon } from '@/components/ui/AppIcon';
import { TextInput, type TextInputProps } from './TextInput';

export interface SearchInputProps extends Omit<TextInputProps, 'leftIcon' | 'rightElement' | 'label'> {
  onClear?: () => void;
}

/** Search field with leading icon and clear control. */
export function SearchInput({ value, onChangeText, onClear, placeholder = 'Search', ...rest }: SearchInputProps) {
  const { colors } = useTheme();
  return (
    <TextInput
      {...rest}
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      leftIcon={Search}
      returnKeyType="search"
      autoCorrect={false}
      accessibilityLabel={rest.accessibilityLabel ?? placeholder}
      rightElement={
        value ? (
          <Pressable
            onPress={() => {
              onChangeText?.('');
              onClear?.();
            }}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            hitSlop={10}
            style={styles.clear}
          >
            <AppIcon icon={X} size={18} color={colors.textSecondary} />
          </Pressable>
        ) : null
      }
    />
  );
}

const styles = StyleSheet.create({
  clear: { width: 36, height: 44, alignItems: 'center', justifyContent: 'center' },
});
