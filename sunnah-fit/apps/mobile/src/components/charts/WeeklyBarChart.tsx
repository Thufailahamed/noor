import React from 'react';
import { View } from 'react-native';
import Animated, { FadeInUp } from 'react-native-reanimated';
import { useTheme } from '@/theme';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { AppText } from '@/components/ui/AppText';
import { PressableScale } from '@/components/ui/PressableScale';

export interface WeeklyBarDatum {
  label: string;
  value: number;
  target?: number;
  highlighted?: boolean;
}

export interface WeeklyBarChartProps {
  data: WeeklyBarDatum[];
  height?: number;
  color?: string;
  targetColor?: string;
  unit?: string;
  onBarPress?: (index: number) => void;
  accessibilityLabel?: string;
}

/** Compact seven-day bar chart with optional target ticks and press feedback. */
export function WeeklyBarChart({
  data,
  height = 120,
  color,
  targetColor,
  unit = '',
  onBarPress,
  accessibilityLabel,
}: WeeklyBarChartProps) {
  const { colors, isDark } = useTheme();
  const reducedMotion = useReducedMotion();
  const maxValue = Math.max(
    1,
    ...data.map((item) => Math.max(item.value, item.target ?? 0)),
  );
  const barColor = color ?? colors.primary;
  const targetLineColor = targetColor ?? colors.borderStrong;

  return (
    <View
      accessible={!onBarPress}
      accessibilityLabel={
        accessibilityLabel ??
        `Weekly bar chart: ${data.map((item) => `${item.label} ${Math.round(item.value)}${unit}`).join(', ')}`
      }
      style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 8 }}
    >
      {data.map((item, index) => {
        const barHeight = Math.max(4, Math.round((item.value / maxValue) * height));
        const targetHeight = item.target ? Math.max(4, Math.round((item.target / maxValue) * height)) : null;
        const bar = (
          <View style={{ flex: 1, alignItems: 'center', gap: 6 }}>
            <View style={{ height, width: '100%', justifyContent: 'flex-end', alignItems: 'center' }}>
              {targetHeight ? (
                <View
                  style={{
                    position: 'absolute',
                    bottom: targetHeight,
                    left: 4,
                    right: 4,
                    height: 1,
                    backgroundColor: targetLineColor,
                    opacity: 0.6,
                  }}
                />
              ) : null}
              <Animated.View
                entering={reducedMotion ? undefined : FadeInUp.delay(index * 35).duration(260)}
                style={{
                  width: '64%',
                  maxWidth: 22,
                  height: barHeight,
                  borderRadius: 6,
                  backgroundColor: item.highlighted ? barColor : isDark ? colors.borderStrong : '#D7E5DE',
                }}
              />
            </View>
            <AppText variant="caption" tone={item.highlighted ? 'primary' : 'muted'} weight={item.highlighted ? 'bold' : 'regular'}>
              {item.label}
            </AppText>
          </View>
        );
        if (onBarPress) {
          return (
            <PressableScale
              key={`${item.label}-${index}`}
              onPress={() => onBarPress(index)}
              accessibilityRole="button"
              accessibilityLabel={`${item.label}: ${Math.round(item.value)} ${unit}`}
              style={{ flex: 1, minHeight: 44, justifyContent: 'flex-end' }}
            >
              {bar}
            </PressableScale>
          );
        }
        return <View key={`${item.label}-${index}`} style={{ flex: 1 }}>{bar}</View>;
      })}
    </View>
  );
}
