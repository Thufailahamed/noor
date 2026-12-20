import { radius, space } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import { Button, Divider, Row, Stack, Text, useTheme } from '@noor-together/ui';
import { useQuery } from '@tanstack/react-query';
import * as AppleAuthentication from 'expo-apple-authentication';
import { router } from 'expo-router';
import { Platform, View } from 'react-native';
import { api } from '../lib/api';
import { useAction } from '../lib/hooks';
import { signInWithApple, signInWithGoogle } from '../lib/providers';
import { useSession } from '../lib/state';

/** Buttons appear only for providers the server has actually configured. Apple uses its own system button. */
export function ProviderButtons() {
  const { scheme } = useTheme();
  const providers = useQuery({ queryKey: ['providers'], queryFn: api.auth.providers }).data;
  const signIn = useAction((fn: () => Promise<boolean>) => fn(), {
    onDone: (ok) => {
      if (!ok) return;
      useSession.setState({ status: 'in' });
      router.replace('/');
    },
  });
  const apple = providers?.apple && Platform.OS === 'ios';
  if (!providers?.google && !apple) return <Text variant="caption" muted center>{t('onboarding.providers.unavailable')}</Text>;
  return (
    <Stack gap={space.sm}>
      <Row gap={space.sm}>
        <View style={{ flex: 1 }}><Divider /></View>
        <Text variant="caption" muted>{t('onboarding.providers.or')}</Text>
        <View style={{ flex: 1 }}><Divider /></View>
      </Row>
      {apple ? (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={scheme === 'dark' ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
          cornerRadius={radius.pill}
          style={{ height: 52, width: '100%' }}
          onPress={() => signIn.mutate(signInWithApple)}
        />
      ) : null}
      {providers?.google ? <Button label={t('onboarding.providers.google')} variant="outline" icon="logo-google" loading={signIn.isPending} onPress={() => signIn.mutate(signInWithGoogle)} /> : null}
    </Stack>
  );
}
