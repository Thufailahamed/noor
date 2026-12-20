import React, { useEffect } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { useReducedMotion } from '@/hooks/useReducedMotion';

/** Subtle screen entrance that becomes a no-op when reduced motion is enabled. */
export function AnimatedScreen({
  children,
  style,
  delay = 0,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  delay?: number;
}) {
  const reducedMotion = useReducedMotion();
  if (reducedMotion) return <View style={[{ flex: 1 }, style]}>{children}</View>;
  return (
    <Animated.View entering={FadeInDown.delay(delay).duration(260)} style={[{ flex: 1 }, style]}>
      {children}
    </Animated.View>
  );
}

/** Soft looping pulse for scanner framing guides and loading affordances. */
export function ScanningPulse({ children, style }: { children?: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  const reducedMotion = useReducedMotion();
  const opacity = useSharedValue(0.4);
  useEffect(() => {
    if (reducedMotion) {
      opacity.value = 0.7;
      return;
    }
    opacity.value = withRepeat(withTiming(1, { duration: 750 }), -1, true);
  }, [opacity, reducedMotion]);
  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>;
}

/** Restrained celebration burst for workout completion and milestones. */
export function CelebrationBurst({ size = 190, color = '#C7F76A' }: { size?: number; color?: string }) {
  const reducedMotion = useReducedMotion();
  const progress = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    if (reducedMotion) {
      progress.value = 1;
      return;
    }
    progress.value = withTiming(1, { duration: 800 });
  }, [progress, reducedMotion]);

  const ringOne = useAnimatedStyle(() => ({
    opacity: reducedMotion ? 0.18 : Math.max(0, 1 - progress.value) * 0.55,
    transform: [{ scale: 0.55 + progress.value * 0.85 }],
  }));
  const ringTwo = useAnimatedStyle(() => ({
    opacity: reducedMotion ? 0.1 : Math.max(0, 1 - progress.value) * 0.35,
    transform: [{ scale: 0.35 + progress.value * 0.7 }],
  }));

  return (
    <View pointerEvents="none" style={{ position: 'absolute', width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View
        style={[
          { position: 'absolute', width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: color },
          ringOne,
        ]}
      />
      <Animated.View
        style={[
          { position: 'absolute', width: size * 0.72, height: size * 0.72, borderRadius: size, borderWidth: 1.5, borderColor: color },
          ringTwo,
        ]}
      />
      {!reducedMotion
        ? Array.from({ length: 8 }).map((_, index) => (
            <BurstDot
              key={index}
              index={index}
              angle={(index / 8) * Math.PI * 2}
              distance={size * 0.44}
              progress={progress}
              color={index % 3 === 0 ? '#DDB569' : color}
            />
          ))
        : null}
    </View>
  );
}

function BurstDot({
  index,
  angle,
  distance,
  progress,
  color,
}: {
  index: number;
  angle: number;
  distance: number;
  progress: { value: number };
  color: string;
}) {
  const dotStyle = useAnimatedStyle(() => ({
    opacity: Math.max(0, 1 - progress.value * 1.1),
    transform: [
      { translateX: Math.cos(angle) * distance * progress.value },
      { translateY: Math.sin(angle) * distance * progress.value },
      { scale: 0.6 + (1 - progress.value) * 0.5 },
    ],
  }));
  return (
    <Animated.View
      style={[
        {
          position: 'absolute',
          width: index % 2 === 0 ? 8 : 5,
          height: index % 2 === 0 ? 8 : 5,
          borderRadius: 4,
          backgroundColor: color,
        },
        dotStyle,
      ]}
    />
  );
}

/** Full-width scanning beam that travels vertically over a captured food photo. */
export function ScanBeam({ height = 260 }: { height?: number }) {
  const reducedMotion = useReducedMotion();
  const translateY = useSharedValue(0);
  useEffect(() => {
    if (reducedMotion) {
      translateY.value = height / 2;
      return;
    }
    translateY.value = withRepeat(withTiming(height - 4, { duration: 1500 }), -1, false);
  }, [height, reducedMotion, translateY]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: translateY.value }] }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        {
          position: 'absolute',
          left: 16,
          right: 16,
          top: 0,
          height: 2,
          borderRadius: 2,
          backgroundColor: '#C7F76A',
          shadowColor: '#C7F76A',
          shadowOpacity: 0.8,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 0 },
        },
        style,
      ]}
    />
  );
}
