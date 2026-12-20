import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTheme } from '@/theme';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { AppText } from '@/components/ui/AppText';

export interface WorkoutBarDatum {
  label: string;
  value: number;
  completed?: boolean;
  isToday?: boolean;
}

export interface WorkoutWeekBarsProps {
  data: WorkoutBarDatum[];
  plotHeight?: number;
  accessibilityLabel?: string;
}

function AnimatedBar({
  height,
  color,
  delay,
}: {
  height: number;
  color: string;
  delay: number;
}) {
  const reducedMotion = useReducedMotion();
  const progress = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    progress.value = reducedMotion ? 1 : withTiming(1, { duration: 520 + delay });
  }, [delay, progress, reducedMotion]);

  const style = useAnimatedStyle(() => ({ height: Math.max(6, height * progress.value) }));
  return <Animated.View style={[{ width: 20, borderRadius: 7, backgroundColor: color }, style]} />;
}

/** Rounded weekly workout bars with numeric axis, completed and rest-day tones. */
export function WorkoutWeekBars({ data, plotHeight = 112, accessibilityLabel }: WorkoutWeekBarsProps) {
  const { colors, isDark } = useTheme();
  const rawMax = Math.max(60, ...data.map((item) => item.value));
  const maxValue = Math.ceil(rawMax / 15) * 15;
  const ticks = [maxValue, (maxValue * 3) / 4, maxValue / 2, maxValue / 4, 0];
  const activeColor = isDark ? colors.primary : colors.deepEmerald;
  const idleColor = isDark ? colors.surfaceSecondary : '#DCEFE5';
  const summary =
    accessibilityLabel ??
    `Workouts this week: ${data.map((item) => `${item.label} ${Math.round(item.value)} minutes${item.completed ? ' completed' : ''}`).join(', ')}`;

  return (
    <View accessible accessibilityRole="image" accessibilityLabel={summary}>
      <View style={{ flexDirection: 'row' }}>
        <View style={{ width: 26, height: plotHeight, justifyContent: 'space-between' }}>
          {ticks.map((tick, index) => (
            <AppText
              key={index}
              variant="caption"
              tone="muted"
              tabular
              style={{ fontSize: 10, lineHeight: 13, marginTop: index === 0 ? -2 : index === ticks.length - 1 ? 0 : -5 }}
            >
              {Math.round(tick)}
            </AppText>
          ))}
        </View>
        <View style={{ flex: 1 }}>
          <View style={{ height: plotHeight }}>
            {ticks.map((_, index) => (
              <View
                key={index}
                pointerEvents="none"
                style={{
                  position: 'absolute',
                  left: 0,
                  right: 0,
                  top: (index / (ticks.length - 1)) * plotHeight,
                  height: 1,
                  backgroundColor: colors.chartGrid,
                }}
              />
            ))}
            <View style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-around' }}>
              {data.map((item, index) => {
                const filled = item.completed || item.value > 0;
                const barHeight = filled ? Math.max(10, (item.value / maxValue) * plotHeight) : 9;
                return (
                  <View key={`${item.label}-${index}`} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end' }}>
                    <AnimatedBar
                      height={Math.min(plotHeight, barHeight)}
                      color={filled ? activeColor : idleColor}
                      delay={index * 35}
                    />
                  </View>
                );
              })}
            </View>
          </View>
          <View style={{ flexDirection: 'row', marginTop: 7 }}>
            {data.map((item, index) => (
              <View key={`${item.label}-${index}`} style={{ flex: 1, alignItems: 'center' }}>
                <AppText
                  variant="caption"
                  weight={item.isToday ? 'bold' : 'medium'}
                  color={item.isToday ? colors.primary : colors.textMuted}
                  style={{ fontSize: 10.5, lineHeight: 14 }}
                >
                  {item.label}
                </AppText>
              </View>
            ))}
          </View>
        </View>
      </View>
    </View>
  );
}
