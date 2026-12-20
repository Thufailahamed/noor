import { space } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import { featureById } from '@noor-together/types';
import { Button, DevelopmentNote, EmptyState, Screen, useTheme } from '@noor-together/ui';
import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { manifest, noBanner } from '../../src/features/manifest';
import { components } from '../../src/features/registry';
import { useMe, useOffline } from '../../src/lib/hooks';

export default function ModuleScreen() {
  const { module = '', screen = '' } = useLocalSearchParams<{ module: string; screen: string }>();
  const me = useMe().data;
  const offline = useOffline();
  const { colors } = useTheme();
  const meta = manifest[module]?.[screen];
  const Content = components[module]?.[screen];
  const back = () => (router.canGoBack() ? router.back() : router.replace('/home'));

  if (!meta || !Content) return <Screen onBack={back}><EmptyState art="empty" title={t('common.notFound')} actionLabel={t('tabs.home')} onAction={() => router.replace('/home')} /></Screen>;

  const feature = featureById(meta.feature)!;
  const blocked = meta.couple === 'space' && me && !me.couple;
  const needSpace = <EmptyState art="pairing" title={t('connect.needSpouse')} body={t('connect.needSpouseBody')} actionLabel={t('onboarding.relationship.title')} onAction={() => router.push('/onboarding/relationship')} />;
  if (meta.immersive && !blocked) return <View style={{ flex: 1, backgroundColor: colors.background }}><Content /></View>;

  const gameDetail = module === 'play' && ['game', 'session'].includes(screen);
  return (
    <Screen key={`${module}/${screen}`} title={gameDetail ? undefined : t(`screens.${module}.${screen}.title`)} subtitle={gameDetail || module === 'store' && ['premium', 'paywall'].includes(screen) ? undefined : t(`screens.${module}.${screen}.intro`)} onBack={back} offline={offline}>
      {!meta.live && !noBanner.has(`${module}/${screen}`) ? <DevelopmentNote /> : null}
      {feature.entitlement && me && !me.entitlements.includes(feature.entitlement) ? (
        <Button label={t('store.unlockWithPlus')} variant="secondary" icon="sparkles-outline" onPress={() => router.push('/store/premium')} />
      ) : null}
      <View style={{ gap: space.lg }}>{blocked ? needSpace : <Content />}</View>
    </Screen>
  );
}
