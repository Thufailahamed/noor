import React, { useState } from 'react';
import { Pressable } from 'react-native';
import { Eye, EyeOff } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { AppIcon } from '@/components/ui/AppIcon';
import { TextInput, type TextInputProps } from './TextInput';

export type PasswordInputProps = Omit<TextInputProps, 'secureTextEntry' | 'rightElement'>;

/** Password field with accessible visibility toggle. */
export function PasswordInput(props: PasswordInputProps) {
  const { colors } = useTheme();
  const [visible, setVisible] = useState(false);
  return (
    <TextInput
      {...props}
      secureTextEntry={!visible}
      autoCapitalize="none"
      autoCorrect={false}
      textContentType={props.textContentType ?? 'password'}
      rightElement={
        <Pressable
          onPress={() => setVisible((current) => !current)}
          accessibilityRole="button"
          accessibilityLabel={visible ? 'Hide password' : 'Show password'}
          hitSlop={10}
          style={{ width: 36, height: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <AppIcon icon={visible ? EyeOff : Eye} size={19} color={colors.textSecondary} />
        </Pressable>
      }
    />
  );
}
