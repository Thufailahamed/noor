import { radius, space } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import { Button, DevelopmentNote, IllustrationFrame, Row, Screen, Text, useTheme } from '@noor-together/ui';
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, useWindowDimensions, View } from 'react-native';
import { api } from '../../src/lib/api';
import { useAction } from '../../src/lib/hooks';
import { layered2D, starterScene } from '../../src/scene/HomeScene';

const walls = { cream: '#EFE5D3', sage: '#B9C9B4', rose: '#E9C3C3' } as const;

export default function HomeStyle() {
  const [theme, setTheme] = useState<keyof typeof walls>('cream');
  const { colors, tap } = useTheme();
  const width = Math.min(useWindowDimensions().width - space.gutter * 2, 560);
  const finish = useAction(api.completeOnboarding, { onDone: () => router.push('/onboarding/complete') });
  return (
    <Screen title={t('onboarding.style.title')} subtitle={t('onboarding.style.body')} onBack={() => router.back()}
      footer={<Button label={t('common.continue')} loading={finish.isPending} onPress={() => finish.mutate(undefined)} />}>
      <IllustrationFrame label={t('home.sceneLabel')} height={width * 0.8}>{layered2D.render(starterScene(theme, 'day'), { width: width * 0.8, height: width * 0.8 })}</IllustrationFrame>
      <Row gap={space.md} style={{ justifyContent: 'center' }} accessibilityRole="radiogroup">
        {(Object.keys(walls) as (keyof typeof walls)[]).map((w) => (
          <Pressable key={w} accessibilityRole="radio" accessibilityState={{ checked: w === theme }} accessibilityLabel={t(`walls.${w}`)} onPress={() => { tap(); setTheme(w); }} style={{ alignItems: 'center', gap: 6 }}>
            <View style={{ width: 52, height: 52, borderRadius: radius.pill, backgroundColor: walls[w], borderWidth: w === theme ? 3 : 1, borderColor: w === theme ? colors.primary : colors.border }} />
            <Text variant="caption" weight={w === theme ? 'bold' : 'medium'}>{t(`walls.${w}`)}</Text>
          </Pressable>
        ))}
      </Row>
      <DevelopmentNote title={t('onboarding.style.noteTitle')} body={t('onboarding.style.note')} />
    </Screen>
  );
}
