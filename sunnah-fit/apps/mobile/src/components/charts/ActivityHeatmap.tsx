import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@/theme';
import { AppText } from '@/components/ui/AppText';

export interface HeatmapDatum {
  date: string;
  intensity: 0 | 1 | 2 | 3 | 4;
  label?: string;
}

export interface ActivityHeatmapProps {
  data: HeatmapDatum[];
  columns?: number;
  accessibilityLabel?: string;
}

/** Calendar-style consistency heatmap with an accessible summary. */
export function ActivityHeatmap({ data, columns = 7, accessibilityLabel }: ActivityHeatmapProps) {
  const { colors, spacing, radii, isDark } = useTheme();
  const palette = [
    colors.surfaceSecondary,
    isDark ? '#123A2E' : '#D5F2E5',
    isDark ? '#155E49' : '#A7E8CD',
    isDark ? '#1F8A65' : '#5FD3A5',
    colors.primary,
  ];
  const activeDays = data.filter((item) => item.intensity > 0).length;
  const label = accessibilityLabel ?? `Activity heatmap: ${activeDays} active days out of ${data.length}.`;
  return (
    <View accessible accessibilityRole="image" accessibilityLabel={label} style={{ gap: spacing[2] }}>
      <View style={styles.grid}>
        {data.map((item) => (
          <View
            key={item.date}
            style={{
              width: `${100 / columns - 2}%`,
              aspectRatio: 1,
              maxWidth: 36,
              borderRadius: radii.sm,
              backgroundColor: palette[item.intensity],
            }}
          />
        ))}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <AppText variant="caption" tone="muted">
          {activeDays} active days
        </AppText>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <AppText variant="caption" tone="muted">
            Less
          </AppText>
          {palette.map((color, index) => (
            <View key={index} style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: color }} />
          ))}
          <AppText variant="caption" tone="muted">
            More
          </AppText>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
});
