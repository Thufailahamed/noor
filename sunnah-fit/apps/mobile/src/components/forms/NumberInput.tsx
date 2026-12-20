import React from 'react';
import { TextInput, type TextInputProps } from './TextInput';

export interface NumberInputProps extends Omit<TextInputProps, 'keyboardType'> {
  decimal?: boolean;
}

/** Numeric field with platform-appropriate keypad and optional unit suffix. */
export function NumberInput({ decimal = true, ...rest }: NumberInputProps) {
  return <TextInput keyboardType={decimal ? 'decimal-pad' : 'number-pad'} inputMode={decimal ? 'decimal' : 'numeric'} {...rest} />;
}
