import Ionicons from '@expo/vector-icons/Ionicons';
import { fonts, radius, spacing } from '@noor/design-system';
import {
  JUZ_STARTS,
  QURAN_FONT,
  type DailyActivitySeriesItem,
  type JuzProgress,
  type Surah,
  type SurahHifzProgress,
  type SurahProgress,
} from '@noor/quran-content';
import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { useT } from './store';
import { Card, ProgressBar, StarBadge, T, goldBackground, softShadow, usePalette, type IconName } from './ui';

const GOAL_PRESETS = [5, 10, 20, 30, 50] as const;
const GOAL_MAX = 300;
const DARK_INK = '#1A1307';

/** Tabular, heavy figures for every number on the progress screens. */
export const numeric = StyleSheet.create({
  base: {
    fontFamily: fonts.extrabold,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.4,
  },
});

export function formatDuration(seconds: number, minLabel: string, hrLabel: string): string {
  if (seconds <= 0) return `0 ${minLabel}`;
  if (seconds < 60) return `<1 ${minLabel}`;
  const mins = Math.round(seconds / 60);
  if (mins < 60) return `${mins} ${minLabel}`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs} ${hrLabel} ${rem} ${minLabel}` : `${hrs} ${hrLabel}`;
}

/** A percentage that never claims more than was done: 100% only when complete, and a sliver of progress is never 0%. */
export function formatPercent(value: number): string {
  if (!Number.isFinite(value) || value <= 0) return '0%';
  if (value >= 100) return '100%';
  if (value < 0.1) return '<0.1%';
  if (value < 10) return `${(Math.floor(value * 10) / 10).toString()}%`;
  return `${Math.min(99, Math.floor(value))}%`;
}

/** Eases an Animated value to `value` whenever it changes, on the native thread. */
function useAnimatedValue(value: number, duration = 900, delay = 0) {
  const anim = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const animation = Animated.timing(anim, {
      toValue: value,
      duration,
      delay,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    });
    animation.start();
    return () => animation.stop();
  }, [anim, value, duration, delay]);
  return anim;
}

/**
 * Circular progress ring built from two clipped half-circles, with rounded caps.
 * The fill animates in on the native driver.
 */
export function ProgressRing({
  progress,
  size = 120,
  stroke = 10,
  trackColor,
  fillColor,
  children,
}: {
  progress: number;
  size?: number;
  stroke?: number;
  trackColor: string;
  fillColor: string;
  children?: ReactNode;
}) {
  const clamped = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const anim = useAnimatedValue(clamped, 1100);
  const half = size / 2;

  const rightRotate = anim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: ['-135deg', '45deg', '45deg'],
  });
  const leftRotate = anim.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: ['-135deg', '-135deg', '45deg'],
  });
  const capRotate = anim.interpolate({
    inputRange: [0, 1],
    outputRange: ['0deg', '360deg'],
  });
  // Hidden at exactly zero so no anti-aliased seam shows at the clip edges.
  const shown = anim.interpolate({
    inputRange: [0, 0.002, 1],
    outputRange: [0, 1, 1],
    extrapolate: 'clamp',
  });
  const leftShown = anim.interpolate({
    inputRange: [0, 0.5, 0.502, 1],
    outputRange: [0, 0, 1, 1],
    extrapolate: 'clamp',
  });

  const arc = {
    position: 'absolute' as const,
    top: 0,
    width: size,
    height: size,
    borderRadius: half,
    borderWidth: stroke,
    borderColor: 'transparent',
  };
  const cap = {
    position: 'absolute' as const,
    top: 0,
    left: half - stroke / 2,
    width: stroke,
    height: stroke,
    borderRadius: stroke / 2,
    backgroundColor: fillColor,
  };

  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: Math.round(clamped * 100) }}
      style={{
        width: size,
        height: size,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <View style={[arc, { left: 0, borderColor: trackColor }]} />
      <Animated.View
        style={{
          position: 'absolute',
          right: 0,
          top: 0,
          width: half,
          height: size,
          overflow: 'hidden',
          opacity: shown,
        }}
      >
        <Animated.View
          style={[
            arc,
            {
              left: -half,
              borderTopColor: fillColor,
              borderRightColor: fillColor,
              transform: [{ rotate: rightRotate }],
            },
          ]}
        />
      </Animated.View>
      <Animated.View
        style={{
          position: 'absolute',
          left: 0,
          top: 0,
          width: half,
          height: size,
          overflow: 'hidden',
          opacity: leftShown,
        }}
      >
        <Animated.View
          style={[
            arc,
            {
              left: 0,
              borderBottomColor: fillColor,
              borderLeftColor: fillColor,
              transform: [{ rotate: leftRotate }],
            },
          ]}
        />
      </Animated.View>
      <Animated.View pointerEvents="none" style={[cap, { opacity: shown }]} />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity: shown, transform: [{ rotate: capRotate }] }]}>
        <View style={cap} />
      </Animated.View>
      {children}
    </View>
  );
}

/** Daily ayah target: stepper plus quick presets, for the emerald hero. */
export function GoalAdjuster({ dailyTarget, onChange, isRTL }: { dailyTarget: number; onChange: (next: number) => void; isRTL: boolean }) {
  const t = useT();
  const p = usePalette();
  const rowDir = isRTL ? 'row-reverse' : 'row';
  const step = (dir: 1 | -1) => {
    const size = dir > 0 ? (dailyTarget < 5 ? 1 : 5) : dailyTarget <= 5 ? 1 : 5;
    onChange(Math.max(1, Math.min(GOAL_MAX, dailyTarget + dir * size)));
  };

  return (
    <View style={styles.adjusterWrap}>
      <View
        style={{
          flexDirection: rowDir,
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: spacing.sm,
        }}
      >
        <Pressable
          onPress={() => step(-1)}
          disabled={dailyTarget <= 1}
          accessibilityRole="button"
          accessibilityLabel="−"
          hitSlop={6}
          style={({ pressed }) => [styles.stepBtn, pressed && styles.pressed, dailyTarget <= 1 && { opacity: 0.4 }]}
        >
          <Ionicons name="remove" size={18} color={p.onHero} />
        </Pressable>
        <View style={{ alignItems: 'center' }}>
          <T color={p.onHero} style={[numeric.base, { fontSize: 30, lineHeight: 36 }]}>
            {dailyTarget}
          </T>
          <T variant="caption" color={p.onHeroSecondary} style={{ fontSize: 12 }}>
            {t('ayahsPerDay')}
          </T>
        </View>
        <Pressable
          onPress={() => step(1)}
          disabled={dailyTarget >= GOAL_MAX}
          accessibilityRole="button"
          accessibilityLabel="+"
          hitSlop={6}
          style={({ pressed }) => [styles.stepBtn, pressed && styles.pressed]}
        >
          <Ionicons name="add" size={18} color={p.onHero} />
        </Pressable>
      </View>
      <View
        style={{
          flexDirection: rowDir,
          gap: 6,
          justifyContent: 'space-between',
        }}
      >
        {GOAL_PRESETS.map((preset) => {
          const active = dailyTarget === preset;
          return (
            <Pressable
              key={preset}
              onPress={() => onChange(preset)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={({ pressed }) => [
                styles.presetChip,
                active
                  ? {
                      backgroundImage: goldBackground,
                      borderColor: 'transparent',
                    }
                  : {
                      backgroundColor: 'rgba(249, 244, 236, 0.08)',
                      borderColor: 'rgba(229, 208, 172, 0.20)',
                    },
                pressed && styles.pressed,
              ]}
            >
              <T color={active ? DARK_INK : p.onHero} style={[numeric.base, { fontSize: 14, lineHeight: 18 }]}>
                {preset}
              </T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const weekdayFormatter = (language: 'en' | 'ar', style: 'narrow' | 'short') => {
  try {
    return new Intl.DateTimeFormat(language === 'ar' ? 'ar' : 'en', {
      weekday: style,
    });
  } catch {
    return null;
  }
};

const parseDay = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number);
  return y && m && d ? new Date(y, m - 1, d) : null;
};

/** Seven-day streak strip: gold when the reading goal was met, emerald ring when active, quiet otherwise. */
export function WeekStrip({
  series,
  today,
  isRTL,
  language,
}: {
  series: DailyActivitySeriesItem[];
  today: string;
  isRTL: boolean;
  language: 'en' | 'ar';
}) {
  const p = usePalette();
  const fmt = weekdayFormatter(language, 'narrow');

  return (
    <View
      style={{
        flexDirection: isRTL ? 'row-reverse' : 'row',
        justifyContent: 'space-between',
      }}
    >
      {series.map((d) => {
        const dt = parseDay(d.day);
        const isToday = d.day === today;
        const active = d.totalActions > 0;
        return (
          <View key={d.day} style={{ alignItems: 'center', gap: 6, flex: 1 }}>
            <T
              variant="caption"
              color={isToday ? p.accent : p.textSecondary}
              style={{
                fontSize: 11,
                lineHeight: 14,
                fontFamily: isToday ? fonts.extrabold : fonts.semibold,
              }}
            >
              {dt && fmt ? fmt.format(dt) : d.day.slice(-2)}
            </T>
            <View
              style={[
                styles.weekDot,
                d.metTarget
                  ? {
                      backgroundImage: goldBackground,
                      boxShadow: '0px 4px 10px rgba(184, 138, 69, 0.35)',
                    }
                  : active
                    ? {
                        borderWidth: 2,
                        borderColor: p.primary,
                        backgroundColor: p.surface,
                      }
                    : { backgroundColor: p.surfaceMuted },
                isToday &&
                  !d.metTarget &&
                  !active && {
                    borderWidth: 1.5,
                    borderColor: p.accent,
                    borderStyle: 'dashed',
                  },
              ]}
            >
              {d.metTarget ? (
                <Ionicons name="checkmark" size={15} color={DARK_INK} />
              ) : active ? (
                <View
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 3,
                    backgroundColor: p.primary,
                  }}
                />
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const CHART_HEIGHT = 132;

/** Horizontal dashed rule built from short segments, since one-sided dashed borders are unreliable on iOS. */
function DashedLine({ color }: { color: string }) {
  return (
    <View style={{ flexDirection: 'row', overflow: 'hidden', gap: 4 }}>
      {Array.from({ length: 60 }, (_, i) => (
        <View
          key={i}
          style={{
            width: 5,
            height: 1.5,
            borderRadius: 1,
            backgroundColor: color,
          }}
        />
      ))}
    </View>
  );
}

/** Stacked daily activity bars across reading, hifz, study and listening, with the reading goal drawn as a guide. */
export function ActivityChart({
  series,
  dailyTarget,
  today,
  isRTL,
  language,
}: {
  series: DailyActivitySeriesItem[];
  dailyTarget: number;
  today: string;
  isRTL: boolean;
  language: 'en' | 'ar';
}) {
  const t = useT();
  const p = usePalette();
  const ordered = isRTL ? [...series].reverse() : series;
  const compact = series.length > 7;
  const hasAny = ordered.some((d) => d.totalActions > 0);
  const scaleMax = Math.max(1, dailyTarget, ...ordered.map((d) => d.totalActions));
  const grow = useAnimatedValue(1, 700, 80);
  const fmt = weekdayFormatter(language, 'narrow');

  const colors = {
    reading: p.primary,
    hifz: p.accent,
    study: '#3E8F75',
    audio: '#9C8762',
  };

  if (!hasAny) {
    return (
      <View style={styles.emptyChart}>
        <View style={[styles.emptyIcon, { backgroundColor: p.surfaceMuted }]}>
          <Ionicons name="bar-chart-outline" size={22} color={p.accent} />
        </View>
        <T variant="caption" secondary style={{ textAlign: 'center', maxWidth: 240 }}>
          {t('progressNoActivity')}
        </T>
      </View>
    );
  }

  const goalBottom = dailyTarget > 0 ? (dailyTarget / scaleMax) * CHART_HEIGHT : null;

  return (
    <View style={{ gap: spacing.md }}>
      <View>
        <View style={{ height: CHART_HEIGHT + 18, justifyContent: 'flex-end' }}>
          {/* Faint guides */}
          {[0.5, 1].map((f) => (
            <View
              key={f}
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: f * CHART_HEIGHT,
                height: StyleSheet.hairlineWidth,
                backgroundColor: p.border,
              }}
            />
          ))}
          {goalBottom !== null ? (
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: goalBottom,
              }}
            >
              <DashedLine color={p.accent} />
              <View
                style={[
                  styles.goalTag,
                  { backgroundColor: p.surface, borderColor: p.accent },
                  // Today's bar sits at the end of the row: keep the tag at the start so the two never collide.
                  isRTL ? { right: 0 } : { left: 0 },
                ]}
              >
                <T
                  variant="caption"
                  color={p.accent}
                  style={{
                    fontSize: 10,
                    lineHeight: 12,
                    fontFamily: fonts.extrabold,
                  }}
                >
                  {t('progressGoalLine')} {dailyTarget}
                </T>
              </View>
            </View>
          ) : null}

          <View
            style={{
              flexDirection: 'row',
              alignItems: 'flex-end',
              height: CHART_HEIGHT,
              gap: compact ? 4 : 10,
            }}
          >
            {ordered.map((item) => {
              const study = item.tafsirViewed + item.aiExplained;
              const audioMins = Math.floor(item.audioSeconds / 60);
              const total = item.totalActions;
              const height = total > 0 ? Math.max(8, (total / scaleMax) * CHART_HEIGHT) : 3;
              const isToday = item.day === today;
              return (
                <View
                  key={item.day}
                  style={{
                    flex: 1,
                    alignItems: 'center',
                    justifyContent: 'flex-end',
                    height: '100%',
                  }}
                >
                  {total > 0 && (!compact || isToday) ? (
                    <T
                      variant="caption"
                      color={isToday ? p.accent : p.textSecondary}
                      style={[numeric.base, { fontSize: 11, lineHeight: 14, marginBottom: 4 }]}
                    >
                      {total}
                    </T>
                  ) : null}
                  <Animated.View
                    style={{
                      width: '100%',
                      maxWidth: compact ? 14 : 26,
                      height,
                      borderRadius: compact ? 5 : 8,
                      overflow: 'hidden',
                      flexDirection: 'column-reverse',
                      backgroundColor: total > 0 ? undefined : p.border,
                      transformOrigin: 'bottom',
                      transform: [{ scaleY: grow }],
                      boxShadow: isToday && total > 0 ? '0px 6px 14px rgba(14, 74, 58, 0.25)' : undefined,
                    }}
                  >
                    {item.ayahsRead > 0 ? (
                      <View
                        style={{
                          flex: item.ayahsRead,
                          backgroundColor: colors.reading,
                        }}
                      />
                    ) : null}
                    {item.hifzReviewed > 0 ? (
                      <View
                        style={{
                          flex: item.hifzReviewed,
                          backgroundColor: colors.hifz,
                        }}
                      />
                    ) : null}
                    {study > 0 ? <View style={{ flex: study, backgroundColor: colors.study }} /> : null}
                    {audioMins > 0 ? (
                      <View
                        style={{
                          flex: audioMins,
                          backgroundColor: colors.audio,
                        }}
                      />
                    ) : null}
                  </Animated.View>
                </View>
              );
            })}
          </View>
        </View>

        <View style={{ flexDirection: 'row', gap: compact ? 4 : 10, marginTop: 8 }}>
          {ordered.map((item) => {
            const isToday = item.day === today;
            const dt = parseDay(item.day);
            const label = compact ? String(dt?.getDate() ?? item.day.slice(-2)) : dt && fmt ? fmt.format(dt) : item.day.slice(-2);
            return (
              <View key={item.day} style={{ flex: 1, alignItems: 'center', gap: 3 }}>
                <T
                  variant="caption"
                  color={isToday ? p.accent : p.textSecondary}
                  style={{
                    fontSize: compact ? 10 : 11,
                    lineHeight: 14,
                    fontFamily: isToday ? fonts.extrabold : fonts.semibold,
                  }}
                >
                  {label}
                </T>
                <View
                  style={{
                    width: 4,
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: item.metTarget ? p.accent : 'transparent',
                  }}
                />
              </View>
            );
          })}
        </View>
      </View>

      <View style={[styles.legendRow, { flexDirection: isRTL ? 'row-reverse' : 'row' }]}>
        {(
          [
            { key: 'progressReading', color: colors.reading },
            { key: 'progressMemorising', color: colors.hifz },
            { key: 'progressStudying', color: colors.study },
            { key: 'progressListening', color: colors.audio },
          ] as const
        ).map((entry) => (
          <View
            key={entry.key}
            style={{
              flexDirection: isRTL ? 'row-reverse' : 'row',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <View
              style={{
                width: 8,
                height: 8,
                borderRadius: 2.5,
                backgroundColor: entry.color,
              }}
            />
            <T variant="caption" secondary style={{ fontSize: 11, lineHeight: 14 }}>
              {t(entry.key)}
            </T>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Small figure with a caption, used in rows of summary numbers. */
export function Stat({
  value,
  label,
  align = 'left',
  color,
  labelColor,
}: {
  value: string;
  label: string;
  align?: 'left' | 'right' | 'center';
  color?: string;
  labelColor?: string;
}) {
  const p = usePalette();
  return (
    <View style={{ flex: 1, gap: 2 }}>
      <T color={color ?? p.text} style={[numeric.base, { fontSize: 22, lineHeight: 28, textAlign: align }]}>
        {value}
      </T>
      <T variant="caption" color={labelColor ?? p.textSecondary} style={{ fontSize: 12, lineHeight: 16, textAlign: align }}>
        {label}
      </T>
    </View>
  );
}

/** Tappable feature tile for the "Across Noor" grid. */
export function StatTile({
  icon,
  label,
  value,
  sub,
  badge,
  progress,
  onPress,
  isRTL,
}: {
  icon: IconName;
  label: string;
  value: string;
  sub?: string;
  badge?: string;
  progress?: number;
  onPress: () => void;
  isRTL: boolean;
}) {
  const p = usePalette();
  const rowDir = isRTL ? 'row-reverse' : 'row';
  const textAlign = isRTL ? 'right' : 'left';

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value}`}
      style={({ pressed }) => [
        styles.tile,
        {
          backgroundColor: p.surface,
          borderColor: p.border,
          boxShadow: softShadow(p),
        },
        pressed && styles.pressed,
      ]}
    >
      <View
        style={{
          flexDirection: rowDir,
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <View style={[styles.tileIcon, { backgroundColor: p.surfaceMuted }]}>
          <Ionicons name={icon} size={18} color={p.primary} />
        </View>
        {badge ? (
          <View style={[styles.badgeChip, { backgroundImage: goldBackground }]}>
            <T
              variant="caption"
              color={DARK_INK}
              style={{
                fontFamily: fonts.extrabold,
                fontSize: 10,
                lineHeight: 13,
              }}
            >
              {badge}
            </T>
          </View>
        ) : (
          <Ionicons name={isRTL ? 'chevron-back' : 'chevron-forward'} size={15} color={p.textSecondary} />
        )}
      </View>
      <View style={{ gap: 1 }}>
        <T numberOfLines={1} adjustsFontSizeToFit style={[numeric.base, { fontSize: 24, lineHeight: 30, textAlign, color: p.text }]}>
          {value}
        </T>
        <T variant="caption" numberOfLines={1} style={{ fontFamily: fonts.bold, textAlign, fontSize: 12.5 }}>
          {label}
        </T>
        {sub ? (
          <T variant="caption" secondary numberOfLines={2} style={{ textAlign, fontSize: 11.5, lineHeight: 15 }}>
            {sub}
          </T>
        ) : null}
      </View>
      {progress !== undefined ? <ProgressBar value={progress} height={4} /> : null}
    </Pressable>
  );
}

/** The nearest unfinished surah or juz, with a ring and a one-tap way back in. */
export function MilestoneCard({
  eyebrow,
  title,
  subtitle,
  percentage,
  remainingLabel,
  onPress,
  isRTL,
}: {
  eyebrow: string;
  title: string;
  subtitle?: string;
  percentage: number;
  remainingLabel: string;
  onPress: () => void;
  isRTL: boolean;
}) {
  const p = usePalette();
  const textAlign = isRTL ? 'right' : 'left';
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${eyebrow}: ${title}`}
      style={({ pressed }) => [
        styles.tile,
        {
          backgroundColor: p.surface,
          borderColor: p.border,
          boxShadow: softShadow(p),
          alignItems: isRTL ? 'flex-end' : 'flex-start',
        },
        pressed && styles.pressed,
      ]}
    >
      <ProgressRing progress={percentage / 100} size={58} stroke={6} trackColor={p.surfaceMuted} fillColor={p.accent}>
        <T style={[numeric.base, { fontSize: 13, lineHeight: 16, color: p.text }]}>{formatPercent(percentage)}</T>
      </ProgressRing>
      <View style={{ gap: 1, alignSelf: 'stretch' }}>
        <T variant="eyebrow" color={p.accent} style={{ fontSize: 10, textAlign, textTransform: 'uppercase' }}>
          {eyebrow}
        </T>
        <T variant="label" numberOfLines={1} style={{ textAlign }}>
          {title}
        </T>
        {subtitle ? (
          <T variant="caption" secondary numberOfLines={1} style={{ textAlign, fontSize: 12 }}>
            {subtitle}
          </T>
        ) : null}
        <T
          variant="caption"
          color={p.primary}
          style={{
            textAlign,
            fontFamily: fonts.bold,
            fontSize: 12,
            marginTop: 4,
          }}
        >
          {remainingLabel}
        </T>
      </View>
    </Pressable>
  );
}

export type BreakdownFilter = 'all' | 'started' | 'completed';

export function FilterBar({
  value,
  onChange,
  isRTL,
  counts,
}: {
  value: BreakdownFilter;
  onChange: (next: BreakdownFilter) => void;
  isRTL: boolean;
  counts: Record<BreakdownFilter, number>;
}) {
  const t = useT();
  const p = usePalette();

  return (
    <View style={{ flexDirection: isRTL ? 'row-reverse' : 'row', gap: spacing.sm }}>
      {(
        [
          { key: 'all', label: 'progressFilterAll' },
          { key: 'started', label: 'progressInProgress' },
          { key: 'completed', label: 'progressFilterCompleted' },
        ] as const
      ).map((item) => {
        const selected = value === item.key;
        return (
          <Pressable
            key={item.key}
            onPress={() => onChange(item.key)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            style={({ pressed }) => [
              styles.filterChip,
              {
                flexDirection: isRTL ? 'row-reverse' : 'row',
                backgroundColor: selected ? p.primary : p.surface,
                borderColor: selected ? p.primary : p.border,
              },
              pressed && styles.pressed,
            ]}
          >
            <T variant="caption" color={selected ? p.onPrimary : p.text} style={{ fontFamily: fonts.bold }}>
              {t(item.label)}
            </T>
            <View
              style={[
                styles.countBubble,
                {
                  backgroundColor: selected ? 'rgba(255,255,255,0.18)' : p.surfaceMuted,
                },
              ]}
            >
              <T color={selected ? p.onPrimary : p.textSecondary} style={[numeric.base, { fontSize: 11, lineHeight: 14 }]}>
                {counts[item.key]}
              </T>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

export function SurahBreakdownRow({
  surah,
  reading,
  hifz,
  onPress,
  isRTL,
}: {
  surah: Surah;
  reading: SurahProgress;
  hifz?: SurahHifzProgress;
  onPress: () => void;
  isRTL: boolean;
}) {
  const t = useT();
  const p = usePalette();
  const rowDir = isRTL ? 'row-reverse' : 'row';
  const textAlign = isRTL ? 'right' : 'left';
  const endAlign = isRTL ? 'flex-start' : 'flex-end';
  const hasHifz = !!hifz && hifz.inPlan > 0;

  return (
    <Card
      onPress={onPress}
      accessibilityLabel={`${surah.nameSimple} ${formatPercent(reading.percentage)}`}
      style={{ gap: 10, paddingVertical: 14 }}
    >
      <View style={{ flexDirection: rowDir, alignItems: 'center', gap: 12 }}>
        <StarBadge label={surah.number} size={38} filled={reading.completed} />
        <View style={{ flex: 1, gap: 1 }}>
          <T variant="label" numberOfLines={1} style={{ textAlign }}>
            {surah.nameSimple}
          </T>
          <T variant="caption" secondary numberOfLines={1} style={{ textAlign, fontSize: 12 }}>
            {reading.readAyahs}/{reading.totalAyahs} {t('ayahs')}
            {hasHifz ? ` · ${t('hifz')} ${hifz.mastered}/${hifz.inPlan}` : ''}
          </T>
        </View>
        <View style={{ alignItems: endAlign, gap: 2 }}>
          <T
            style={{
              fontFamily: QURAN_FONT.family,
              fontSize: 19,
              lineHeight: 30,
              color: p.accent,
            }}
          >
            {surah.nameArabic}
          </T>
          {reading.completed ? (
            <View style={[styles.doneChip, { flexDirection: rowDir, backgroundImage: goldBackground }]}>
              <Ionicons name="checkmark" size={11} color={DARK_INK} />
              <T color={DARK_INK} style={[numeric.base, { fontSize: 10.5, lineHeight: 13 }]}>
                100%
              </T>
            </View>
          ) : (
            <T color={reading.started ? p.text : p.textSecondary} style={[numeric.base, { fontSize: 12, lineHeight: 15 }]}>
              {formatPercent(reading.percentage)}
            </T>
          )}
        </View>
      </View>
      <ProgressBar value={reading.percentage / 100} height={5} />
      {hasHifz ? <ProgressBar value={hifz.mastered / hifz.inPlan} fill={p.primary} height={3} /> : null}
    </Card>
  );
}

/** One square of the 30-juz map, filled from the bottom by how much of it has been read. */
export function JuzTile({ juz, onPress }: { juz: JuzProgress; onPress: () => void }) {
  const t = useT();
  const p = usePalette();
  const fill = Math.max(0, Math.min(100, juz.percentage));
  const done = juz.completed;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${t('progressJuzLabel')} ${juz.juz}: ${formatPercent(juz.percentage)}`}
      style={({ pressed }) => [
        styles.juzTile,
        done
          ? {
              backgroundImage: goldBackground,
              borderColor: 'transparent',
              boxShadow: '0px 6px 14px rgba(184, 138, 69, 0.30)',
            }
          : {
              backgroundColor: p.surface,
              borderColor: juz.started ? p.accent : p.border,
            },
        pressed && styles.pressed,
      ]}
    >
      {!done && fill > 0 ? (
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: `${Math.max(6, fill)}%`,
            backgroundColor: p.accent,
            opacity: 0.16,
          }}
        />
      ) : null}
      <T color={done ? DARK_INK : juz.started ? p.text : p.textSecondary} style={[numeric.base, { fontSize: 18, lineHeight: 22 }]}>
        {juz.juz}
      </T>
      <T
        color={done ? DARK_INK : juz.started ? p.accent : p.textSecondary}
        style={{
          fontFamily: fonts.bold,
          fontSize: 9.5,
          lineHeight: 12,
          opacity: juz.started || done ? 1 : 0.6,
        }}
      >
        {done ? '✓' : juz.started ? formatPercent(juz.percentage) : '·'}
      </T>
    </Pressable>
  );
}

export function JuzBreakdownRow({
  juz,
  surahs,
  onPress,
  isRTL,
}: {
  juz: JuzProgress;
  surahs: Surah[];
  onPress: () => void;
  isRTL: boolean;
}) {
  const t = useT();
  const p = usePalette();
  const start = JUZ_STARTS[juz.juz - 1]!;
  const startSurah = surahs[start.surah - 1];
  const rowDir = isRTL ? 'row-reverse' : 'row';
  const textAlign = isRTL ? 'right' : 'left';

  return (
    <Card onPress={onPress} style={{ gap: 10, paddingVertical: 14 }}>
      <View style={{ flexDirection: rowDir, alignItems: 'center', gap: 12 }}>
        <ProgressRing progress={juz.percentage / 100} size={44} stroke={4} trackColor={p.surfaceMuted} fillColor={p.accent}>
          <T style={[numeric.base, { fontSize: 14, lineHeight: 18, color: p.text }]}>{juz.juz}</T>
        </ProgressRing>
        <View style={{ flex: 1, gap: 1 }}>
          <T variant="label" style={{ textAlign }}>
            {t('progressJuzLabel')} {juz.juz}
          </T>
          <T variant="caption" secondary numberOfLines={1} style={{ textAlign, fontSize: 12 }}>
            {startSurah ? `${startSurah.nameSimple} ${start.surah}:${start.ayah} · ` : ''}
            {juz.readAyahs}/{juz.totalAyahs} {t('ayahs')}
          </T>
        </View>
        <T color={p.text} style={[numeric.base, { fontSize: 13, lineHeight: 16 }]}>
          {formatPercent(juz.percentage)}
        </T>
      </View>
    </Card>
  );
}

export function SegmentedTabs<TKey extends string>({
  items,
  value,
  onChange,
  isRTL,
}: {
  items: { key: TKey; label: string }[];
  value: TKey;
  onChange: (next: TKey) => void;
  isRTL: boolean;
}) {
  const p = usePalette();
  return (
    <View
      style={[
        styles.segment,
        {
          backgroundColor: p.surfaceMuted,
          borderColor: p.border,
          flexDirection: isRTL ? 'row-reverse' : 'row',
        },
      ]}
    >
      {items.map((item) => {
        const selected = value === item.key;
        return (
          <Pressable
            key={item.key}
            onPress={() => onChange(item.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            style={[
              styles.segmentItem,
              selected && {
                backgroundColor: p.surface,
                boxShadow: softShadow(p),
              },
            ]}
          >
            <T
              variant="label"
              numberOfLines={1}
              color={selected ? p.text : p.textSecondary}
              style={{
                fontSize: 13,
                fontFamily: selected ? fonts.extrabold : fonts.semibold,
              }}
            >
              {item.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Two-option pill switch, e.g. 7 / 14 days. */
export function PillSwitch<TKey extends string>({
  items,
  value,
  onChange,
  isRTL,
}: {
  items: { key: TKey; label: string }[];
  value: TKey;
  onChange: (next: TKey) => void;
  isRTL: boolean;
}) {
  const p = usePalette();
  return (
    <View
      style={[
        styles.pillSwitch,
        {
          backgroundColor: p.surfaceMuted,
          flexDirection: isRTL ? 'row-reverse' : 'row',
        },
      ]}
    >
      {items.map((item) => {
        const selected = value === item.key;
        return (
          <Pressable
            key={item.key}
            onPress={() => onChange(item.key)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            hitSlop={4}
            style={[styles.pillItem, selected && { backgroundColor: p.primary }]}
          >
            <T
              variant="caption"
              color={selected ? p.onPrimary : p.textSecondary}
              style={{ fontFamily: fonts.bold, fontSize: 11.5, lineHeight: 15 }}
            >
              {item.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.88, transform: [{ scale: 0.98 }] },
  adjusterWrap: {
    marginTop: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    gap: spacing.md,
    borderColor: 'rgba(229, 208, 172, 0.22)',
    backgroundColor: 'rgba(5, 25, 19, 0.28)',
  },
  stepBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(249, 244, 236, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(229, 208, 172, 0.22)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  weekDot: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyChart: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.lg,
    gap: spacing.sm,
  },
  emptyIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalTag: {
    position: 'absolute',
    top: -9,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  legendRow: {
    flexWrap: 'wrap',
    columnGap: spacing.md,
    rowGap: 6,
    justifyContent: 'center',
  },
  tile: {
    flexBasis: '46%',
    flexGrow: 1,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: 14,
    gap: 10,
  },
  tileIcon: {
    width: 36,
    height: 36,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
  filterChip: {
    alignItems: 'center',
    gap: 6,
    paddingLeft: 14,
    paddingRight: 8,
    paddingVertical: 7,
    borderRadius: radius.pill,
    borderWidth: 1,
  },
  countBubble: {
    minWidth: 22,
    paddingHorizontal: 5,
    paddingVertical: 1,
    borderRadius: radius.pill,
    alignItems: 'center',
  },
  doneChip: {
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: radius.pill,
  },
  juzTile: {
    flexBasis: '17%',
    flexGrow: 1,
    aspectRatio: 0.9,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    gap: 1,
  },
  segment: {
    borderRadius: radius.pill,
    padding: 4,
    gap: 4,
    borderWidth: 1,
  },
  segmentItem: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillSwitch: {
    borderRadius: radius.pill,
    padding: 3,
    gap: 2,
  },
  pillItem: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: radius.pill,
  },
});
