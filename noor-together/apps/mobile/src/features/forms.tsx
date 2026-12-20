/** React Hook Form bound to the shared Zod schemas. */
import { hasKey, t } from '@noor-together/localization';
import { PasswordField, TextField } from '@noor-together/ui';
import type { ComponentProps } from 'react';
import { Controller, type Control, type FieldPath, type FieldValues } from 'react-hook-form';

const messages: Record<string, string> = { email: 'fields.invalidEmail', password: 'fields.passwordHint', newPassword: 'fields.passwordHint' };

export function Field<T extends FieldValues>({ control, name, label, secure, ...rest }: {
  control: Control<T>; name: FieldPath<T>; label: string; secure?: boolean;
} & Partial<ComponentProps<typeof TextField>>) {
  const Input = secure ? PasswordField : TextField;
  return (
    <Controller control={control} name={name} render={({ field, fieldState }) => (
      <Input {...rest} label={t(label)} value={(field.value as string) ?? ''} onChangeText={field.onChange} onBlur={field.onBlur}
        error={fieldState.error ? t(hasKey(messages[name] ?? '') ? messages[name]! : 'fields.required') : undefined} />
    )} />
  );
}
