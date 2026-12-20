import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import {
  addDays,
  getWeekDates,
  parseISODate,
  toISODate,
  WEEK_DAYS,
  type ISODate,
} from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { PressableScale } from '@/components/ui/PressableScale';
import { IconButton } from '@/components/ui/AppButton';
import { useHaptics } from '@/hooks/useHaptics';
import { useReducedMotion } from '@/hooks/useReducedMotion';

export interface DateStripProps {
  heading?: string;
  subheading?: string;
  selectedDate: ISODate;
  onSelectDate: (date: ISODate) => void;
  weekStartsOn?: 0 | 1 | 6;
  /** Dates with logged activity/meals, used for the completion check. */
  completionByDate?: Record<string, boolean>;
  showTodayButton?: boolean;
  style?: React.ComponentProps<typeof View>['style'];
}

function DayCell({
  date,
  selected,
  isToday,
  completed,
  onPress,
}: {
  date: ISODate;
  selected: boolean;
  isToday: boolean;
  completed: boolean;
  onPress: () => void;
}) {
  const { colors, isDark, isRamadan } = useTheme();
  const reducedMotion = useReducedMotion();
  const parsed = parseISODate(date);
  const scale = useSharedValue(selected ? 1 : 0);

  useEffect(() => {
    scale.value = reducedMotion ? (selected ? 1 : 0) : withTiming(selected ? 1 : 0, { duration: 160 });
  }, [reducedMotion, scale, selected]);

  const cellStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + scale.value * 0.025 }],
  }));

  const selectedBg = isDark && !isRamadan ? colors.primary : colors.deepEmerald;
  const selectedFg = isDark && !isRamadan ? colors.onPrimary : colors.onFeature;
  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${WEEK_DAYS[parsed.getDay()]} ${parsed.getDate()}${isToday ? ', today' : ''}${completed ? ', logged' : ''}`}
      style={{ flex: 1 }}
      pressedScale={0.96}
    >
      <Animated.View
        style={[
          styles.day,
          {
            borderRadius: 16,
            backgroundColor: selected ? selectedBg : 'transparent',
            borderColor: selected ? selectedBg : isToday ? colors.primary : colors.border,
            borderWidth: isToday && !selected ? 1 : 0,
          },
          cellStyle,
        ]}
      >
        <AppText
          variant="caption"
          weight="medium"
          color={selected ? selectedFg : colors.textSecondary}
          style={{ fontSize: 11, lineHeight: 14, opacity: selected ? 0.88 : 1 }}
        >
          {WEEK_DAYS[parsed.getDay()]?.slice(0, 3)}
        </AppText>
        <AppText
          variant="cardTitle"
          weight="bold"
          tabular
          color={selected ? selectedFg : colors.textPrimary}
          style={{ marginTop: 2, fontSize: 17, lineHeight: 22 }}
        >
          {parsed.getDate()}
        </AppText>
        <View style={[styles.dot, { backgroundColor: selected ? colors.accent : colors.primary, opacity: completed ? 1 : 0 }]} />
      </Animated.View>
    </PressableScale>
  );
}

/**
 * Weekly calendar strip with swipe navigation, animated selected day,
 * completion dots and jump-to-today. Uses absolute local dates.
 */
export function DateStrip({
  heading,
  subheading,
  selectedDate,
  onSelectDate,
  weekStartsOn = 0,
  completionByDate = {},
  showTodayButton = true,
  style,
}: DateStripProps) {
  const { colors, spacing } = useTheme();
  const haptics = useHaptics();
  const today = toISODate(new Date());
  const [anchor, setAnchor] = useState(selectedDate);

  useEffect(() => {
    const week = getWeekDates(anchor, weekStartsOn);
    if (!week.includes(selectedDate)) setAnchor(selectedDate);
  }, [anchor, selectedDate, weekStartsOn]);

  const weekDates = useMemo(() => getWeekDates(anchor, weekStartsOn), [anchor, weekStartsOn]);

  const select = (date: ISODate, withHaptic = true) => {
    if (withHaptic) haptics.light();
    onSelectDate(date);
  };

  const shiftWeek = (direction: -1 | 1) => {
    const next = addDays(selectedDate, direction * 7);
    setAnchor(next);
    select(next);
  };

  const pan = Gesture.Pan()
    .runOnJS(true)
    .activeOffsetX([-18, 18])
    .onEnd((event) => {
      if (event.translationX > 48) shiftWeek(-1);
      else if (event.translationX < -48) shiftWeek(1);
    });

  const monthLabel = parseISODate(weekDates[0]!).toLocaleDateString('en-US', { month: 'long', year: 'numeric' });

  return (
    <View style={style}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: spacing[3], marginRight: -8 }}>
        <View style={{ flex: 1 }}>
          <AppText variant="cardTitle" weight="bold" style={{ letterSpacing: -0.4 }}>
            {heading ?? monthLabel}
          </AppText>
          {subheading ? <AppText variant="caption" tone="secondary" style={{ marginTop: 2 }}>{subheading}</AppText> : null}
        </View>
        {showTodayButton && selectedDate !== today ? (
          <PressableScale
            onPress={() => {
              setAnchor(today);
              select(today);
            }}
            accessibilityLabel="Jump to today"
            style={{
              minHeight: 44,
              paddingHorizontal: spacing[3],
              borderRadius: 999,
              backgroundColor: colors.primarySoft,
              justifyContent: 'center',
              marginRight: 4,
            }}
          >
            <AppText variant="caption" weight="semibold" color={colors.primaryDark}>
              Today
            </AppText>
          </PressableScale>
        ) : null}
        <IconButton
          icon={ChevronLeft}
          accessibilityLabel="Previous week"
          variant="ghost"
          size={44}
          iconSize={18}
          onPress={() => shiftWeek(-1)}
        />
        <IconButton
          icon={ChevronRight}
          accessibilityLabel="Next week"
          variant="ghost"
          size={44}
          iconSize={18}
          onPress={() => shiftWeek(1)}
        />
      </View>
      <GestureDetector gesture={pan}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {weekDates.map((date) => (
            <DayCell
              key={date}
              date={date}
              selected={date === selectedDate}
              isToday={date === today}
              completed={completionByDate[date] === true}
              onPress={() => select(date)}
            />
          ))}
        </View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  dot: { width: 5, height: 5, borderRadius: 3, marginTop: 6 },
  day: { marginHorizontal: 2, alignItems: 'center', paddingVertical: 8, minHeight: 68, justifyContent: 'center' },
});
