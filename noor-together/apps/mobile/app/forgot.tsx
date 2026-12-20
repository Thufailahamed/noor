import { t } from '@noor-together/localization';
import { Button, CodeInput, PasswordField, TextField, useToast } from '@noor-together/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { AuthScaffold } from '../src/features/auth-scaffold';
import { api } from '../src/lib/api';
import { useAction } from '../src/lib/hooks';

/** Two steps: send a code, then set a new password. What was typed survives a failed attempt. */
export default function Forgot() {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [sent, setSent] = useState(false);
  const [touched, setTouched] = useState(false);
  const toast = useToast();
  const send = useAction(() => api.auth.forgot(email.trim()), { onDone: () => setSent(true) });
  const reset = useAction(() => api.auth.reset({ email: email.trim(), code, password }), {
    onDone: () => {
      toast({ message: t('onboarding.forgot.done'), tone: 'success' });
      router.replace('/login');
    },
  });
  const validEmail = /.+@.+\..+/.test(email.trim());
  return (
    <AuthScaffold art={sent ? 'mail' : 'secure'} step={t('onboarding.forgot.step', { current: sent ? 2 : 1, total: 2 })}
      title={t('onboarding.forgot.title')} subtitle={t(sent ? 'onboarding.forgot.sent' : 'onboarding.forgot.body')}
      onBack={() => (sent ? setSent(false) : router.back())}>
      {sent ? (
        <>
          <CodeInput label={t('fields.code')} value={code} onChange={setCode} autoFocus />
          <PasswordField label={t('fields.newPassword')} value={password} onChangeText={setPassword} hint={t('fields.passwordHint')} autoComplete="new-password" />
          <Button label={t('onboarding.forgot.reset')} loading={reset.isPending} disabled={code.length !== 6 || password.length < 10} onPress={() => reset.mutate(undefined)} />
          <Button label={t('onboarding.verify.resend')} variant="tertiary" loading={send.isPending} onPress={() => send.mutate(undefined)} />
        </>
      ) : (
        <>
          <TextField label={t('fields.email')} value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress"
            onBlur={() => setTouched(true)} error={touched && !validEmail ? t('fields.invalidEmail') : undefined} />
          <Button label={t('onboarding.forgot.send')} loading={send.isPending} disabled={!validEmail} onPress={() => send.mutate(undefined)} />
        </>
      )}
    </AuthScaffold>
  );
}
