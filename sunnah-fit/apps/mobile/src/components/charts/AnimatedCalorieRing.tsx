import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { Canvas, Circle, Path, Skia } from '@shopify/react-native-skia';
import { useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTheme } from '@/theme';
import { useReducedMotion } from '@/hooks/useReducedMotion';

export interface AnimatedCalorieRingProps {
  consumed: number;
  target: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  trackColor?: string;
  children?: React.ReactNode;
  accessibilityLabel?: string;
}

/**
 * Calorie progress ring rendered with React Native Skia for crisp arcs at any
 * pixel density. Falls back gracefully when progress is zero or over target.
 */
export function AnimatedCalorieRing({
  consumed,
  target,
  size = 196,
  strokeWidth = 16,
  color,
  trackColor,
  children,
  accessibilityLabel,
}: AnimatedCalorieRingProps) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const progress = useSharedValue(0);
  const ratio = target > 0 ? Math.min(1, Math.max(0, consumed / target)) : 0;

  useEffect(() => {
    progress.value = reducedMotion ? ratio : withTiming(ratio, { duration: 700 });
  }, [progress, ratio, reducedMotion]);

  const arcPath = useDerivedValue(() => {
    const builder = Skia.PathBuilder.Make();
    const inset = strokeWidth / 2;
    const sweep = Math.max(0.2, Math.min(0.9999, progress.value) * 359.9);
    builder.addArc(
      { x: inset, y: inset, width: size - strokeWidth, height: size - strokeWidth },
      -90,
      sweep,
    );
    return builder.detach();
  });

  const center = size / 2;
  const radius = (size - strokeWidth) / 2;

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={accessibilityLabel ?? `${consumed} of ${target} calories`}
      accessibilityValue={{ min: 0, max: target, now: consumed }}
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}
    >
      <Canvas style={{ width: size, height: size, position: 'absolute' }}>
        <Circle
          cx={center}
          cy={center}
          r={radius}
          color={trackColor ?? colors.surfaceSecondary}
          style="stroke"
          strokeWidth={strokeWidth}
        />
        {ratio > 0 ? (
          <Path
            path={arcPath}
            color={color ?? colors.primary}
            style="stroke"
            strokeWidth={strokeWidth}
            strokeCap="round"
          />
        ) : null}
      </Canvas>
      <View style={styles.center}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
});
