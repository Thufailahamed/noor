import { space, radius } from '@noor-together/design-tokens';
import { t } from '@noor-together/localization';
import { Icon, Stack, Text, useTheme, memoryArt } from '@noor-together/ui';
import { useEffect, useRef } from 'react';
import { Animated, Image, Pressable, View, useWindowDimensions } from 'react-native';
import type { GameProps } from './use-session';

interface View_ { collection?: string; board: (string | null)[]; matched: boolean[]; up: number[]; mismatch: boolean; columns: number; moves: number; moveLimit?: number | null; pairsLeft: number; variant: 'turns' | 'coop'; yourTurn: boolean }

const ICON: Record<string, string> = { lamp: 'bulb-outline', sofa: 'bed-outline', rug: 'grid-outline', vase: 'flower-outline', clock: 'time-outline', shelf: 'library-outline', plant: 'leaf-outline', cushion: 'square-outline', mirror: 'contrast-outline', curtain: 'albums-outline', candle: 'flame-outline', frame: 'image-outline', teapot: 'cafe-outline', basket: 'basket-outline', lantern: 'moon-outline', bowl: 'restaurant-outline' };
const HUES = ['#C2576F', '#7A5BC4', '#2E8B7A', '#C98A2B', '#3E63DD', '#B5527E', '#4F8A3C', '#C25E2B'];
const hue = (name: string) => HUES[[...name].reduce((n, c) => n + c.charCodeAt(0), 0) % HUES.length]!;

function Card({ index, symbol, matched, onPress, disabled, size }: { index: number; symbol: string | null; matched: boolean; onPress: () => void; disabled: boolean; size: number }) {
  const { colors, reduceMotion } = useTheme();
  const flip = useRef(new Animated.Value(symbol ? 1 : 0)).current;
  useEffect(() => {
    if (reduceMotion) flip.setValue(symbol ? 1 : 0);
    else Animated.timing(flip, { toValue: symbol ? 1 : 0, duration: 180, useNativeDriver: true }).start();
  }, [symbol, flip, reduceMotion]);
  const up = !!symbol;
  const label = symbol?.split(':').pop();
  // Face up is shown by an icon AND its name, so colour is never the only signal.
  return (
    <Pressable accessibilityRole="button" disabled={disabled || matched} onPress={onPress}
      accessibilityLabel={up ? `${t('gamesUi.mmCard', { n: index + 1 })}, ${label}` : `${t('gamesUi.mmCard', { n: index + 1 })}, ${t('gamesUi.mmFaceDown')}`}
      style={{ width: size, height: size * 1.15 }}>
      <Animated.View style={{ flex: 1, transform: [{ scaleX: flip.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, 0.15, 1] }) }], borderRadius: radius.md, alignItems: 'center', justifyContent: 'center',
        backgroundColor: up ? colors.surface : colors.primary, borderWidth: 2, borderColor: matched ? hue(symbol ?? '') : colors.border, opacity: matched ? 0.75 : 1 }}>
        {up ? <>{memoryArt[symbol!] ? <Image source={memoryArt[symbol!]} accessible={false} style={{ width: size*0.72, height: size*0.72 }} resizeMode="contain" /> : <Icon name={ICON[symbol!] ?? 'help-outline'} size={size * 0.38} color={hue(symbol!)} /> }<Text variant="caption" style={{ color: hue(symbol!) }} numberOfLines={1}>{label}</Text></> : <Icon name="sparkles-outline" size={size * 0.3} color={colors.surface} />}
      </Animated.View>
    </Pressable>
  );
}

export function Memory({ s, send, sending, partnerName }: GameProps) {
  const v = s.view as View_;
  const cols = v.columns;
  const { width } = useWindowDimensions();
  const size = Math.floor((Math.min(380, width - 48) - space.xs * (cols - 1)) / cols);
  return (
    <Stack gap={space.md}>
      {v.collection?<Text center variant="headline">{v.collection}</Text>:null}
      <Text variant="small" muted accessibilityLiveRegion="polite">
        {v.variant === 'coop' ? t('gamesUi.mmTogether') : v.yourTurn ? t('gamesUi.mmTurn') : t('gamesUi.mmWait', { name: partnerName })}
        {' · '}{t('gamesUi.mmFound', { count: v.pairsLeft })}{' · '}{t('gamesUi.mmMoves', { count: v.moves })}{v.moveLimit ? ` · ${Math.max(0, v.moveLimit - v.moves)} moves left` : ''}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs, alignSelf: 'center', width: size * cols + space.xs * (cols - 1) }}>
        {v.board.map((symbol, i) => (
          <Card key={i} index={i} symbol={symbol} matched={v.matched[i]!} size={size} disabled={sending || !v.yourTurn || (!v.mismatch && !!symbol)} onPress={() => send({ type: 'flip', index: i })} />
        ))}
      </View>
    </Stack>
  );
}
