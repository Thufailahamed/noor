import React, { useId, useMemo, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient, Path, Polyline, Stop } from 'react-native-svg';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useTheme } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { useReducedMotion } from '@/hooks/useReducedMotion';

export interface LineChartPoint {
  label: string;
  value: number;
}

export interface LineChartProps {
  data: LineChartPoint[];
  height?: number;
  color?: string;
  formatValue?: (value: number) => string;
  formatAxis?: (value: number) => string;
  unit?: string;
  showArea?: boolean;
  showYAxis?: boolean;
  tickCount?: number;
  emptyLabel?: string;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

/**
 * Interactive SVG line chart with gradient area, horizontal grid, optional
 * numeric axis and touch tooltips. Handles empty, single-point, identical and
 * negative datasets without misleading scales. Screen readers get a summary.
 */
export function LineChart({
  data,
  height = 180,
  color,
  formatValue,
  formatAxis,
  unit = '',
  showArea = true,
  showYAxis = false,
  tickCount = 4,
  emptyLabel = 'Not enough data yet',
  style,
  accessibilityLabel,
}: LineChartProps) {
  const { colors, radii } = useTheme();
  const reducedMotion = useReducedMotion();
  const gradientId = useId().replace(/:/g, '');
  const [width, setWidth] = useState(320);
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const lineColor = color ?? colors.primary;

  const padding = { top: 14, right: 14, bottom: 24, left: showYAxis ? 42 : 12 };
  const plotWidth = Math.max(1, width - padding.left - padding.right);
  const plotHeight = Math.max(1, height - padding.top - padding.bottom);

  const { points, min, max, lineD, areaD, ticks } = useMemo(() => {
    if (data.length === 0) {
      return { points: [], min: 0, max: 0, lineD: '', areaD: '', ticks: [] as number[] };
    }
    const values = data.map((point) => point.value);
    const rawMin = Math.min(...values);
    const rawMax = Math.max(...values);
    const rawSpread = rawMax - rawMin;
    const spread = rawSpread > 0 ? rawSpread : Math.max(1, Math.abs(rawMax) * 0.1 || 1);
    const minValue = rawSpread > 0 ? rawMin - spread * 0.12 : rawMin - spread;
    const maxValue = rawSpread > 0 ? rawMax + spread * 0.12 : rawMax + spread;
    const computed = data.map((point, index) => {
      const x = padding.left + (data.length === 1 ? plotWidth / 2 : (index / (data.length - 1)) * plotWidth);
      const y = padding.top + (1 - (point.value - minValue) / (maxValue - minValue)) * plotHeight;
      return { ...point, x, y };
    });
    const line = computed.map((point, index) => `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`).join(' ');
    const area = `${line} L ${computed[computed.length - 1]!.x} ${padding.top + plotHeight} L ${computed[0]!.x} ${padding.top + plotHeight} Z`;
    const tickValues = Array.from({ length: tickCount }).map(
      (_, index) => maxValue - (index / Math.max(1, tickCount - 1)) * (maxValue - minValue),
    );
    return {
      points: computed,
      min: rawMin,
      max: rawMax,
      lineD: line,
      areaD: area,
      ticks: tickValues,
    };
  }, [data, height, padding.bottom, padding.left, padding.right, padding.top, plotHeight, plotWidth, tickCount]);

  const onLayout = (event: LayoutChangeEvent) => {
    const next = event.nativeEvent.layout.width;
    if (next > 0 && Math.abs(next - width) > 1) setWidth(next);
  };

  const handleTouch = (locationX: number) => {
    if (points.length === 0) return;
    const clampedX = Math.min(width - padding.right, Math.max(padding.left, locationX));
    let nearest = 0;
    let nearestDistance = Number.POSITIVE_INFINITY;
    points.forEach((point, index) => {
      const distance = Math.abs(point.x - clampedX);
      if (distance < nearestDistance) {
        nearestDistance = distance;
        nearest = index;
      }
    });
    setActiveIndex(nearest);
  };

  const format = formatValue ?? ((value: number) => `${Math.round(value * 10) / 10}${unit ? ` ${unit}` : ''}`);
  const axisFormat =
    formatAxis ??
    ((value: number) => {
      const span = Math.abs(max - min);
      if (span > 0 && span < 6) return value.toFixed(1);
      if (Math.abs(value) >= 1000) return `${Math.round(value / 100) / 10}k`;
      return `${Math.round(value)}`;
    });
  const summary =
    accessibilityLabel ??
    (data.length === 0
      ? emptyLabel
      : `Line chart with ${data.length} points. Latest ${data[data.length - 1]!.label}: ${format(data[data.length - 1]!.value)}. Range ${format(min)} to ${format(max)}.`);

  if (data.length === 0) {
    return (
      <View style={[{ height, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 }, style]}>
        <AppText variant="supporting" tone="muted" align="center">
          {emptyLabel}
        </AppText>
      </View>
    );
  }

  const active = activeIndex != null ? points[activeIndex] : null;
  // Avoid crowding: show at most five x-axis labels, always including the latest.
  const maxXLabels = 5;
  const xLabelIndices =
    data.length <= maxXLabels
      ? data.map((_, index) => index)
      : (() => {
          const step = Math.ceil((data.length - 1) / (maxXLabels - 1));
          const indices: number[] = [];
          for (let index = 0; index < data.length; index += step) indices.push(index);
          if (indices[indices.length - 1] !== data.length - 1) indices.push(data.length - 1);
          return indices;
        })();
  const uniqueXLabels = Array.from(new Set(xLabelIndices));

  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={summary}
      style={[{ width: '100%' }, style]}
      onLayout={onLayout}
    >
      <Animated.View
        key={`${data.length}-${data[0]?.value ?? 0}-${data[data.length - 1]?.value ?? 0}`}
        entering={reducedMotion ? undefined : FadeIn.duration(450)}
        style={{ height, width: '100%' }}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={(event) => handleTouch(event.nativeEvent.locationX)}
        onResponderMove={(event) => handleTouch(event.nativeEvent.locationX)}
        onResponderRelease={() => undefined}
      >
        <Svg width={width} height={height}>
          <Defs>
            <LinearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={lineColor} stopOpacity="0.24" />
              <Stop offset="1" stopColor={lineColor} stopOpacity="0.02" />
            </LinearGradient>
          </Defs>
          {ticks.map((tick, index) => {
            const y = padding.top + (index / Math.max(1, ticks.length - 1)) * plotHeight;
            return (
              <React.Fragment key={`grid-${index}`}>
                <Line
                  x1={padding.left}
                  x2={padding.left + plotWidth}
                  y1={y}
                  y2={y}
                  stroke={colors.chartGrid}
                  strokeWidth={1}
                />
              </React.Fragment>
            );
          })}
          {showArea && points.length > 1 ? <Path d={areaD} fill={`url(#${gradientId})`} /> : null}
          {points.length > 1 ? (
            <Polyline
              points={points.map((point) => `${point.x},${point.y}`).join(' ')}
              fill="none"
              stroke={lineColor}
              strokeWidth={2.6}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}
          {points.map((point, index) => (
            <Circle
              key={`${point.label}-${index}`}
              cx={point.x}
              cy={point.y}
              r={activeIndex === index ? 6 : data.length > 30 ? 2 : 4}
              fill={activeIndex === index ? lineColor : colors.surface}
              stroke={lineColor}
              strokeWidth={2.2}
            />
          ))}
          {active ? (
            <Line
              x1={active.x}
              x2={active.x}
              y1={padding.top}
              y2={padding.top + plotHeight}
              stroke={colors.borderStrong}
              strokeDasharray="3 3"
              strokeWidth={1}
            />
          ) : null}
        </Svg>

        {showYAxis
          ? ticks.map((tick, index) => {
              const y = padding.top + (index / Math.max(1, ticks.length - 1)) * plotHeight;
              return (
                <AppText
                  key={`axis-${index}`}
                  variant="caption"
                  tone="muted"
                  tabular
                  style={{
                    position: 'absolute',
                    left: 0,
                    top: y - 8,
                    width: padding.left - 8,
                    textAlign: 'right',
                    fontSize: 10.5,
                    lineHeight: 15,
                  }}
                >
                  {axisFormat(tick)}
                </AppText>
              );
            })
          : null}

        {active ? (
          <View
            pointerEvents="none"
            style={[
              styles.tooltip,
              {
                backgroundColor: colors.surfaceElevated,
                borderColor: colors.border,
                left: Math.min(Math.max(active.x - 58, 4), width - 124),
                top: Math.max(0, active.y - 48),
              },
            ]}
          >
            <AppText variant="caption" tone="secondary" numberOfLines={1}>
              {active.label}
            </AppText>
            <AppText variant="label" weight="bold" tabular>
              {format(active.value)}
            </AppText>
          </View>
        ) : null}
      </Animated.View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', paddingLeft: padding.left, paddingRight: padding.right, marginTop: 2 }}>
        {uniqueXLabels.map((index) => (
          <AppText
            key={index}
            variant="caption"
            tone="muted"
            tabular
            style={{ fontSize: 10.5, lineHeight: 15, textAlign: index === 0 ? 'left' : index === data.length - 1 ? 'right' : 'center', flexShrink: 1 }}
            numberOfLines={1}
          >
            {data[index]?.label}
          </AppText>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tooltip: {
    position: 'absolute',
    minWidth: 110,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    borderWidth: 1,
  },
});
