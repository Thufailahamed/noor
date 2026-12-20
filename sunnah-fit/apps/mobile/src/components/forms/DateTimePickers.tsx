import React from 'react';
import { StyleSheet, View } from 'react-native';
import { ChevronLeft, ChevronRight, Minus, Plus } from 'lucide-react-native';
import {
  addDays,
  formatDateLong,
  formatTimeLabel,
  minutesToTime,
  parseTimeToMinutes,
  toISODate,
  type ISODate,
} from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { IconButton } from '@/components/ui/AppButton';
import { PressableScale } from '@/components/ui/PressableScale';

export interface DatePickerProps {
  value: ISODate;
  onChange: (value: ISODate) => void;
  label?: string;
  minDate?: ISODate;
  maxDate?: ISODate;
}

/** Accessible calendar-day stepper with jump-to-today. */
export function DatePicker({ value, onChange, label, minDate, maxDate }: DatePickerProps) {
  const { colors, spacing, radii } = useTheme();
  const today = toISODate(new Date());
  const canGoBack = !minDate || value > minDate;
  const canGoForward = !maxDate || value < maxDate;
  return (
    <View style={{ gap: 6 }}>
      {label ? (
        <AppText variant="label" weight="semibold">
          {label}
        </AppText>
      ) : null}
      <View
        style={[
          styles.row,
          { backgroundColor: colors.surfaceSecondary, borderColor: colors.border, borderRadius: radii.lg, padding: spacing[2] },
        ]}
      >
        <IconButton
          icon={ChevronLeft}
          accessibilityLabel="Previous day"
          variant="ghost"
          disabled={!canGoBack}
          onPress={() => canGoBack && onChange(addDays(value, -1))}
        />
        <PressableScale
          onPress={() => onChange(today)}
          accessibilityLabel={`${formatDateLong(value)}. Jump to today`}
          style={{ flex: 1, alignItems: 'center', minHeight: 44, justifyContent: 'center' }}
        >
          <AppText variant="body" weight="semibold" align="center" numberOfLines={1}>
            {value === today ? 'Today' : formatDateLong(value)}
          </AppText>
          {value !== today ? (
            <AppText variant="caption" tone="muted">
              Tap for today
            </AppText>
          ) : null}
        </PressableScale>
        <IconButton
          icon={ChevronRight}
          accessibilityLabel="Next day"
          variant="ghost"
          disabled={!canGoForward}
          onPress={() => canGoForward && onChange(addDays(value, 1))}
        />
      </View>
    </View>
  );
}

export interface TimePickerProps {
  value: string;
  onChange: (value: string) => void;
  label?: string;
  minuteStep?: number;
}

/** 24-hour time stepper with hour and minute controls. */
export function TimePicker({ value, onChange, label, minuteStep = 5 }: TimePickerProps) {
  const { colors, spacing, radii } = useTheme();
  const total = parseTimeToMinutes(value) ?? 0;
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  const setTotal = (next: number) => onChange(minutesToTime(next));
  const adjustHours = (delta: number) => setTotal(total + delta * 60);
  const adjustMinutes = (delta: number) => setTotal(total + delta * minuteStep);

  return (
    <View style={{ gap: 6 }}>
      {label ? (
        <AppText variant="label" weight="semibold">
          {label}
        </AppText>
      ) : null}
      <View
        style={[
          styles.timeRow,
          { backgroundColor: colors.surfaceSecondary, borderColor: colors.border, borderRadius: radii.lg, padding: spacing[2] },
        ]}
      >
        <View style={styles.timeGroup}>
          <IconButton icon={Minus} accessibilityLabel="Decrease hour" variant="ghost" onPress={() => adjustHours(-1)} />
          <View style={{ alignItems: 'center', minWidth: 44 }}>
            <AppText variant="section">{String(hours).padStart(2, '0')}</AppText>
            <AppText variant="caption" tone="muted">
              hour
            </AppText>
          </View>
          <IconButton icon={Plus} accessibilityLabel="Increase hour" variant="ghost" onPress={() => adjustHours(1)} />
        </View>
        <AppText variant="section" tone="muted">
          :
        </AppText>
        <View style={styles.timeGroup}>
          <IconButton icon={Minus} accessibilityLabel="Decrease minutes" variant="ghost" onPress={() => adjustMinutes(-1)} />
          <View style={{ alignItems: 'center', minWidth: 44 }}>
            <AppText variant="section">{String(minutes).padStart(2, '0')}</AppText>
            <AppText variant="caption" tone="muted">
              min
            </AppText>
          </View>
          <IconButton icon={Plus} accessibilityLabel="Increase minutes" variant="ghost" onPress={() => adjustMinutes(1)} />
        </View>
      </View>
      <AppText variant="caption" tone="muted" align="center">
        {formatTimeLabel(value)}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', borderWidth: 1 },
  timeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, borderWidth: 1 },
  timeGroup: { flexDirection: 'row', alignItems: 'center', gap: 2 },
});
