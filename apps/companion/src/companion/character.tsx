/** Lightweight native fallback for the light option and devices without WebGL. */
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  cancelAnimation,
} from 'react-native-reanimated';
import type { AccessoryId, Mood, Species } from './model';

interface Props {
  species: Species;
  color: string;
  accessory: AccessoryId;
  mood: Mood;
  size?: number;
  reduced?: boolean;
}

const INK = '#2F3A33';

export function Character({ species, color, accessory, mood, reduced, size = 180 }: Props) {
  const system = useReducedMotion();
  const still = system || reduced;
  const breath = useSharedValue(0);
  const blink = useSharedValue(1);
  const hop = useSharedValue(0);
  const tilt = useSharedValue(0);
  const asleep = mood === 'sleeping';

  useEffect(() => {
    if (still) {
      breath.value = 0;
      blink.value = 1;
      hop.value = 0;
      tilt.value = 0;
      return;
    }
    breath.value = withRepeat(
      withTiming(1, { duration: asleep ? 2800 : 1700, easing: Easing.inOut(Easing.sin) }),
      -1,
      true,
    );
    blink.value = asleep
      ? withTiming(0.1)
      : withRepeat(
          withSequence(
            withTiming(1, { duration: 3200 }),
            withTiming(0.1, { duration: 90 }),
            withTiming(1, { duration: 110 }),
          ),
          -1,
        );
    return () => {
      cancelAnimation(breath);
      cancelAnimation(blink);
    };
  }, [asleep, still, breath, blink]);

  useEffect(() => {
    if (still) return;
    const jump = (height: number, times: number) =>
      withRepeat(
        withSequence(withTiming(-height, { duration: 180 }), withTiming(0, { duration: 220, easing: Easing.bounce })),
        times,
      );
    if (mood === 'celebrating') hop.value = jump(size * 0.12, 3);
    else if (mood === 'greeting') {
      hop.value = jump(size * 0.05, 1);
      tilt.value = withSequence(
        withTiming(-7, { duration: 200 }),
        withTiming(7, { duration: 250 }),
        withTiming(0, { duration: 200 }),
      );
    } else if (mood === 'talking') hop.value = jump(size * 0.02, 4);
    else tilt.value = withTiming(mood === 'curious' || mood === 'thinking' ? 8 : 0, { duration: 350 });
  }, [mood, still, size, hop, tilt]);

  const body = useAnimatedStyle(() => ({
    transform: [{ translateY: hop.value }, { scale: 1 + breath.value * 0.025 }],
  }));
  const head = useAnimatedStyle(() => ({ transform: [{ rotate: `${tilt.value}deg` }] }));
  const eye = useAnimatedStyle(() => ({ transform: [{ scaleY: asleep ? 0.1 : blink.value }] }));
  const halo = useAnimatedStyle(() => ({
    opacity: 0.35 + breath.value * 0.35,
    transform: [{ scale: 0.9 + breath.value * 0.15 }],
  }));

  const u = size / 100;
  const at = (left: number, top: number, width: number, height: number, backgroundColor: string) => ({
    position: 'absolute' as const,
    left: left * u,
    top: top * u,
    width: width * u,
    height: height * u,
    borderRadius: (Math.min(width, height) / 2) * u,
    backgroundColor,
  });

  if (species === 'light') {
    const ring =
      accessory === 'none'
        ? '#F6E3AE'
        : accessory === 'scarf'
          ? '#8FAE91'
          : accessory === 'flower'
            ? '#E7A6B4'
            : '#9DBCE0';
    return (
      <Animated.View style={[{ width: size, height: size }, body]} pointerEvents="none">
        <Animated.View style={[at(5, 5, 90, 90, ring), halo]} />
        <View style={[at(20, 20, 60, 60, color), styles.glow]} />
        <View style={[at(33, 29, 22, 16, '#FFFFFF'), { opacity: 0.85 }]} />
        {[
          [8, 22],
          [84, 30],
          [70, 80],
          [16, 74],
        ].map(([x, y]) => (
          <Animated.View key={`${x}-${y}`} style={[at(x!, y!, 5, 5, '#FFF4CF'), halo]} />
        ))}
      </Animated.View>
    );
  }

  return (
    <Animated.View style={[{ width: size, height: size }, body]} pointerEvents="none">
      <View style={at(30, 76, 9, 20, INK)} />
      <View style={at(61, 76, 9, 20, INK)} />
      {[
        [14, 46, 34],
        [30, 38, 40],
        [52, 45, 34],
        [20, 58, 32],
        [46, 56, 36],
        [34, 52, 34],
      ].map(([x, y, d]) => (
        <View key={`${x}-${y}`} style={at(x!, y!, d!, d!, color)} />
      ))}
      <Animated.View style={[StyleSheet.absoluteFill, head]}>
        <View style={[at(17, 30, 18, 10, '#C9A98C'), { transform: [{ rotate: '-20deg' }] }]} />
        <View style={[at(65, 30, 18, 10, '#C9A98C'), { transform: [{ rotate: '20deg' }] }]} />
        <View style={at(29, 22, 42, 44, '#EBD3BC')} />
        {[
          [30, 16, 18],
          [42, 11, 20],
          [55, 16, 17],
        ].map(([x, y, d]) => (
          <View key={x} style={at(x!, y!, d!, d!, color)} />
        ))}
        <Animated.View style={[at(39, 39, 6, 8, INK), eye]} />
        <Animated.View style={[at(55, 39, 6, 8, INK), eye]} />
        <View style={[at(33, 49, 8, 5, '#E9A99A'), { opacity: 0.8 }]} />
        <View style={[at(59, 49, 8, 5, '#E9A99A'), { opacity: 0.8 }]} />
        <View style={at(46, 49, 8, 5, '#9C7462')} />
        <View style={at(46, 56, 8, mood === 'talking' || mood === 'celebrating' ? 6 : 2, '#7A5548')} />
        {accessory === 'cap' ? (
          <>
            <View style={at(33, 9, 34, 18, '#315D49')} />
            <View style={at(31, 21, 38, 6, '#D9B76F')} />
          </>
        ) : null}
        {accessory === 'flower' ? (
          <>
            {[
              [62, 17],
              [70, 17],
              [66, 11],
              [66, 23],
            ].map(([x, y]) => (
              <View key={`${x}-${y}`} style={at(x!, y!, 8, 8, '#E7A6B4')} />
            ))}
            <View style={at(67, 18, 6, 6, '#F6D77E')} />
          </>
        ) : null}
      </Animated.View>
      {accessory === 'scarf' ? (
        <>
          <View style={at(30, 62, 40, 9, '#C4695A')} />
          <View style={at(58, 66, 9, 20, '#C4695A')} />
        </>
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  glow: { boxShadow: '0px 0px 40px rgba(255, 236, 170, 0.9)' },
});
