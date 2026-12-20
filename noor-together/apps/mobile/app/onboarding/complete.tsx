import { space } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import { Appear, Button, CoupleAvatars, IllustrationFrame, Screen, Stack, Text, useTheme } from '@noor-together/ui';
import { router } from 'expo-router';
import { useEffect } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { queryClient } from '../../src/lib/api';
import { useMe } from '../../src/lib/hooks';
import { layered2D, starterScene } from '../../src/scene/HomeScene';

export default function Complete() {
  const me = useMe().data;
  const { feedback, scheme } = useTheme();
  const width = Math.min(useWindowDimensions().width - space.gutter * 2, 560);
  useEffect(() => { feedback.success(); }, [feedback]);
  return (
    <Screen footer={<Button label={t('onboarding.complete.enter')} trailingIcon="arrow-forward" onPress={async () => {
      await queryClient.invalidateQueries({ queryKey: ['me'] });
      // The launch route picks the destination after the signed-in guard has seen the new state.
      // Going straight to /home can run ahead of the guard and redirect in a loop.
      router.replace('/');
    }} />}>
      <Appear>
        <IllustrationFrame label={t('home.sceneLabel')} height={width * 0.82}>{layered2D.render(starterScene('cream', scheme === 'dark' ? 'night' : 'day'), { width: width * 0.82, height: width * 0.82 })}</IllustrationFrame>
      </Appear>
      <View style={{ alignItems: 'center', marginTop: -space.xxl }}>
        <CoupleAvatars me={me?.profile.displayName ?? '?'} myRole={me?.preferences.role} partner={me?.couple?.partner?.displayName ?? null} size={72} linked />
      </View>
      <Appear index={1}>
        <Stack gap={space.xs}>
          <Text variant="display" center>{t('onboarding.complete.title')}</Text>
          <Text muted center>{t(me?.couple?.partner ? 'onboarding.complete.bodyPaired' : 'onboarding.complete.body')}</Text>
        </Stack>
      </Appear>
    </Screen>
  );
}
