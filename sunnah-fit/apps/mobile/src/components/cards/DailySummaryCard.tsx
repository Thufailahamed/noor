import React from 'react';
import { View } from 'react-native';
import { BedDouble, Flame, Footprints, Timer } from 'lucide-react-native';
import {
  formatMinutes,
  formatNumber,
  formatWeight,
  type ActivityLog,
  type MeasurementUnits,
  type SleepLog,
} from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { AppCard } from '@/components/ui/AppCard';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { Badge } from '@/components/ui/Badge';

export interface DailySummaryCardProps {
  activity?: ActivityLog;
  sleep?: SleepLog;
  weightKg?: number;
  units?: MeasurementUnits;
}

/** Compact four-metric daily activity card: steps, active minutes, sleep and energy. */
export function DailySummaryCard({ activity, sleep, weightKg, units = 'metric' }: DailySummaryCardProps) {
  const { colors, nutrition, spacing } = useTheme();
  const metrics = [
    {
      label: 'Steps',
      value: activity ? formatNumber(activity.steps) : '—',
      icon: Footprints,
      color: colors.primary,
    },
    {
      label: 'Active',
      value: activity ? formatMinutes(activity.activeMinutes) : '—',
      icon: Timer,
      color: colors.information,
    },
    {
      label: 'Sleep',
      value: sleep ? formatMinutes(sleep.durationMinutes) : '—',
      icon: BedDouble,
      color: nutrition.fat,
    },
    {
      label: 'Energy',
      value: activity ? `${activity.activeCalories}` : '—',
      unit: activity ? 'kcal' : '',
      icon: Flame,
      color: nutrition.carbohydrates,
    },
  ];
  return (
    <AppCard variant="default" padding={spacing[4]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing[3] }}>
        <AppText variant="cardTitle" weight="bold">
          Daily activity
        </AppText>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {weightKg != null ? <Badge label={formatWeight(weightKg, units)} tone="demo" /> : null}
          <Badge label="Demo" tone="demo" />
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'stretch' }}>
        {metrics.map((metric, index) => (
          <React.Fragment key={metric.label}>
            {index > 0 ? <View style={{ width: 1, backgroundColor: colors.border, marginHorizontal: 8 }} /> : null}
            <View style={{ flex: 1, gap: 4, minWidth: 0 }}>
              <AppIcon icon={metric.icon} size={17} color={metric.color} />
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 3, flexWrap: 'wrap' }}>
                <AppText variant="dataLabel" weight="bold" tabular numberOfLines={1} style={{ fontSize: 14 }}>
                  {metric.value}
                </AppText>
                {metric.unit ? (
                  <AppText variant="caption" tone="muted" style={{ fontSize: 10 }}>
                    {metric.unit}
                  </AppText>
                ) : null}
              </View>
              <AppText variant="caption" tone="secondary" numberOfLines={1} style={{ fontSize: 11 }}>
                {metric.label}
              </AppText>
            </View>
          </React.Fragment>
        ))}
      </View>
    </AppCard>
  );
}
