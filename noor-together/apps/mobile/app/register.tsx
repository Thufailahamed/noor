import { zodResolver } from '@hookform/resolvers/zod';
import { t } from '@noor-together/localization';
import { Button, Text } from '@noor-together/ui';
import { registerSchema } from '@noor-together/validation';
import { router } from 'expo-router';
import { useForm } from 'react-hook-form';
import { AuthScaffold } from '../src/features/auth-scaffold';
import { Field } from '../src/features/forms';
import { ProviderButtons } from '../src/features/provider-buttons';
import { api } from '../src/lib/api';
import { useAction } from '../src/lib/hooks';
import { useSession } from '../src/lib/state';

export default function Register() {
  const { control, handleSubmit } = useForm({ resolver: zodResolver(registerSchema), defaultValues: { email: '', password: '', displayName: '' }, mode: 'onTouched' });
  const submit = useAction(api.auth.register, {
    onDone: () => {
      useSession.setState({ status: 'in' });
      router.replace('/');
    },
  });
  return (
    <AuthScaffold art="pairing" title={t('onboarding.register.title')} subtitle={t('onboarding.register.body')}
      footer={<Button label={t('onboarding.welcome.signIn')} variant="tertiary" onPress={() => router.replace('/login')} />}>
      <Field control={control} name="displayName" label="fields.name" autoComplete="name" textContentType="givenName" returnKeyType="next" />
      <Field control={control} name="email" label="fields.email" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" returnKeyType="next" />
      <Field control={control} name="password" label="fields.password" secure autoComplete="new-password" textContentType="newPassword" hint={t('fields.passwordHint')} />
      <Button label={t('onboarding.register.submit')} loading={submit.isPending} onPress={handleSubmit((v) => submit.mutate(v))} />
      <Text variant="caption" muted center>{t('onboarding.register.terms')}</Text>
      <ProviderButtons />
    </AuthScaffold>
  );
}
