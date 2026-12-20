import { Image } from 'react-native';
/** Five-page product introduction. Swipe or use Continue; Skip is always available. */
import { motion, radius, space } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import { Atmosphere, Button, IconButton, covers, scenes, Row, Stack, Text, useTheme } from '@noor-together/ui';
import { router } from 'expo-router';
import { useRef, useState } from 'react';
import { FlatList, I18nManager, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { layered2D, starterScene } from '../src/scene/HomeScene';

const pages: { key: string; art: 'together' | 'discover' | 'play' | 'grow' | 'scene' }[] = [
  { key: 'world', art: 'together' }, { key: 'home', art: 'scene' }, { key: 'discover', art: 'discover' }, { key: 'play', art: 'play' }, { key: 'grow', art: 'grow' },
];

function Dot({ on }: { on: boolean }) {
  const { colors, reduceMotion } = useTheme();
  const style = useAnimatedStyle(() => ({
    width: reduceMotion ? (on ? 24 : 8) : withTiming(on ? 24 : 8, { duration: motion.standard }),
    backgroundColor: on ? colors.primary : colors.borderStrong,
  }));
  return <Animated.View style={[{ height: 8, borderRadius: radius.pill }, style]} />;
}

export default function Intro() {
  const { colors, reduceMotion } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const list = useRef<FlatList>(null);
  const [index, setIndex] = useState(0);
  const last = index === pages.length - 1;
  const art = Math.min(width - space.gutter * 2, 420, height * 0.42);
  const go = (i: number) => {
    list.current?.scrollToIndex({ index: i, animated: !reduceMotion });
    setIndex(i);
  };
  return (
    <View style={{ flex: 1, backgroundColor: colors.background, paddingTop: insets.top }}>
      <Atmosphere />
      <Row style={{ paddingHorizontal: space.md, minHeight: 52 }}>
        {index > 0 ? <IconButton icon={I18nManager.isRTL ? 'chevron-forward' : 'chevron-back'} label={t('common.back')} onPress={() => go(index - 1)} /> : <IconButton icon="close" label={t('common.close')} onPress={() => router.back()} />}
        <View style={{ flex: 1 }} />
        {!last ? <Button size="sm" variant="tertiary" label={t('onboarding.intro.skip')} onPress={() => router.push('/register')} /> : null}
      </Row>
      <FlatList
        ref={list}
        data={pages}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(p) => p.key}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
        renderItem={({ item }) => (
          <View style={{ width, paddingHorizontal: space.gutter, justifyContent: 'center' }} accessible accessibilityLabel={`${t(`onboarding.intro.${item.key}.title`)}. ${t(`onboarding.intro.${item.key}.body`)}`}>
            <Stack gap={space.lg} style={{ alignItems: 'center', maxWidth: 480, alignSelf: 'center' }}>
              <View style={{ width: art, height: art * 0.8, borderRadius: radius.xl, backgroundColor: item.art === 'scene' ? colors.stage : 'transparent', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                {item.art === 'scene' ? layered2D.render(starterScene('sage', 'day'), { width: art * 0.8, height: art * 0.8 }) : <Image accessible={false} source={item.art === 'play' ? covers['puzzle'] : scenes[item.art === 'grow' ? 'future' : item.art === 'discover' ? 'mail' : 'together']} style={{ width: art, height: art * 0.8 }} />}
              </View>
              <Text variant="display" center>{t(`onboarding.intro.${item.key}.title`)}</Text>
              <Text muted center>{t(`onboarding.intro.${item.key}.body`)}</Text>
            </Stack>
          </View>
        )}
      />
      <Stack gap={space.md} style={{ paddingHorizontal: space.gutter, paddingBottom: insets.bottom + space.sm, width: '100%', maxWidth: 520, alignSelf: 'center' }}>
        <Row gap={6} style={{ justifyContent: 'center' }} accessible accessibilityRole="progressbar" accessibilityLabel={t('onboarding.intro.progress', { current: index + 1, total: pages.length })}>
          {pages.map((p, i) => <Dot key={p.key} on={i === index} />)}
        </Row>
        <Button label={t(last ? 'onboarding.welcome.start' : 'common.continue')} trailingIcon={last ? undefined : 'arrow-forward'}
          onPress={() => (last ? router.push('/register') : go(index + 1))} />
      </Stack>
    </View>
  );
}
