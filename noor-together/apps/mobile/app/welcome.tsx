import { radius, space } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import { Atmosphere, Appear, Button, LogoMark, Row, Stack, Text, useTheme } from '@noor-together/ui';
import { router } from 'expo-router';
import { ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { layered2D, starterScene } from '../src/scene/HomeScene';

export default function Welcome() {
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const art = Math.min(width - space.md * 2, 520, height * 0.5);
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <Atmosphere />
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} bounces={false}>
        <View style={{ marginHorizontal: space.md, marginTop: insets.top + space.sm, borderRadius: radius.xl, backgroundColor: colors.stage, paddingTop: space.md, borderBottomLeftRadius: radius.xl * 1.5, borderBottomRightRadius: radius.xl * 1.5, alignItems: 'center', overflow: 'hidden' }}>
          <Row gap={space.xs} style={{ alignSelf: 'center' }}>
            <LogoMark size={28} />
            <Text variant="cardTitle">{t('app.name')}</Text>
          </Row>
          <View accessible accessibilityRole="image" accessibilityLabel={t('home.sceneLabel')}>
            {layered2D.render(starterScene('cream', scheme === 'dark' ? 'night' : 'dusk'), { width: art, height: art })}
          </View>
        </View>
        <Appear index={2}>
          <Stack gap={space.sm} style={{ paddingHorizontal: space.gutter, paddingTop: space.xl, maxWidth: 520, alignSelf: 'center' }}>
            <Text variant="display" center>{t('onboarding.welcome.title')}</Text>
            <Text muted center>{t('onboarding.welcome.body')}</Text>
          </Stack>
        </Appear>
      </ScrollView>
      <Stack gap={space.xxs} style={{ paddingHorizontal: space.gutter, paddingBottom: insets.bottom + space.sm, paddingTop: space.sm, width: '100%', maxWidth: 520, alignSelf: 'center' }}>
        <Button label={t('onboarding.welcome.start')} trailingIcon="arrow-forward" onPress={() => router.push('/intro')} />
        <Button label={t('onboarding.welcome.signIn')} variant="tertiary" onPress={() => router.push('/login')} />
      </Stack>
    </View>
  );
}
