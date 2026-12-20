import { t } from '@noor-together/localization';
import { Button, CodeInput, useToast } from '@noor-together/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { AuthScaffold } from '../../src/features/auth-scaffold';
import { api } from '../../src/lib/api';
import { useAction, useMe } from '../../src/lib/hooks';

export default function Verify() {
  const [code, setCode] = useState('');
  const me = useMe().data;
  const toast = useToast();
  const verify = useAction(() => api.auth.verifyEmail(code), { invalidate: [['me']], onDone: () => router.replace('/onboarding/profile') });
  const resend = useAction(api.auth.resendCode, { onDone: () => toast({ message: t('onboarding.verify.resent'), tone: 'success' }) });
  return (
    <AuthScaffold art="mail" onBack={null} title={t('onboarding.verify.title')} subtitle={t('onboarding.verify.body', { email: me?.user.email ?? '' })}
      action={<Button size="sm" label={t('profile.signOut')} variant="tertiary" onPress={() => void api.auth.logout()} />}
      footer={<Button label={t('onboarding.verify.later')} variant="tertiary" onPress={() => router.replace('/onboarding/profile')} />}>
      <CodeInput label={t('fields.code')} value={code} onChange={(v) => { setCode(v); if (v.length === 6 && !verify.isPending) verify.mutate(undefined); }} autoFocus />
      <Button label={t('onboarding.verify.submit')} loading={verify.isPending} disabled={code.length !== 6} onPress={() => verify.mutate(undefined)} />
      <Button label={t('onboarding.verify.resend')} variant="tertiary" loading={resend.isPending} onPress={() => resend.mutate(undefined)} />
    </AuthScaffold>
  );
}
