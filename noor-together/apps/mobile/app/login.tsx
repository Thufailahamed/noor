import { zodResolver } from '@hookform/resolvers/zod';
import { t } from '@noor-together/localization';
import { Button } from '@noor-together/ui';
import { loginSchema } from '@noor-together/validation';
import { router } from 'expo-router';
import { useForm } from 'react-hook-form';
import { AuthScaffold } from '../src/features/auth-scaffold';
import { Field } from '../src/features/forms';
import { ProviderButtons } from '../src/features/provider-buttons';
import { api } from '../src/lib/api';
import { useAction } from '../src/lib/hooks';
import { useSession } from '../src/lib/state';

export default function Login() {
  const { control, handleSubmit } = useForm({ resolver: zodResolver(loginSchema), defaultValues: { email: '', password: '' }, mode: 'onTouched' });
  const submit = useAction(api.auth.login, {
    onDone: () => {
      useSession.setState({ status: 'in' });
      router.replace('/');
    },
  });
  return (
    <AuthScaffold art="together" title={t('onboarding.login.title')} subtitle={t('onboarding.login.body')}
      footer={<Button label={t('onboarding.login.create')} variant="tertiary" onPress={() => router.replace('/register')} />}>
      <Field control={control} name="email" label="fields.email" keyboardType="email-address" autoCapitalize="none" autoComplete="email" textContentType="emailAddress" returnKeyType="next" />
      <Field control={control} name="password" label="fields.password" secure autoComplete="current-password" textContentType="password" returnKeyType="go" onSubmitEditing={() => void handleSubmit((v) => submit.mutate(v))()} />
      <Button size="sm" variant="tertiary" label={t('onboarding.login.forgot')} onPress={() => router.push('/forgot')} style={{ alignSelf: 'flex-end' }} />
      <Button label={t('onboarding.login.submit')} loading={submit.isPending} onPress={handleSubmit((v) => submit.mutate(v))} />
      <ProviderButtons />
    </AuthScaffold>
  );
}
