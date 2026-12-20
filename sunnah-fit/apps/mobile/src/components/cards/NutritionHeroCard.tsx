import React, { useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { ArrowUpRight, Flame } from 'lucide-react-native';
import Svg, { Path } from 'react-native-svg';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useTheme } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { PressableScale } from '@/components/ui/PressableScale';
import { AnimatedCalorieRing } from '@/components/charts/AnimatedCalorieRing';
import { AnimatedNumber } from '@/components/charts/AnimatedNumber';
import { useReducedMotion } from '@/hooks/useReducedMotion';

export interface NutritionHeroCardProps {
  consumed: number;
  target: number;
  remaining: number;
  proteinG: number;
  proteinTargetG: number;
  carbsG: number;
  carbTargetG: number;
  fatG: number;
  fatTargetG: number;
  onPress?: () => void;
  title?: string;
  subtitle?: string;
  style?: StyleProp<ViewStyle>;
}

function MacroMiniBar({
  label,
  value,
  target,
  color,
}: {
  label: string;
  value: number;
  target: number;
  color: string;
}) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const percent = target > 0 ? Math.min(100, Math.max(0, (value / target) * 100)) : 0;
  const animated = useSharedValue(0);

  useEffect(() => {
    animated.value = reducedMotion ? percent : withTiming(percent, { duration: 550 });
  }, [animated, percent, reducedMotion]);

  const fillStyle = useAnimatedStyle(() => ({ width: `${animated.value}%` }));

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={`${label}: ${Math.round(value)} of ${Math.round(target)} grams`}
      accessibilityValue={{ min: 0, max: Math.max(1, Math.round(target)), now: Math.round(value) }}
      style={{ flex: 1, gap: 5 }}
    >
      <AppText variant="caption" weight="medium" color={colors.onFeatureMuted}>{label}</AppText>
      <AppText variant="cardTitle" weight="bold" color={colors.onFeature} numberOfLines={1} adjustsFontSizeToFit>
        {Math.round(value)}
        <AppText variant="caption" color={colors.onFeatureMuted}> / {Math.round(target)}g</AppText>
      </AppText>
      <View style={[styles.track, { backgroundColor: colors.onFeature + '25' }]}>
        <Animated.View style={[{ height: '100%', borderRadius: 999, backgroundColor: color }, fillStyle]} />
      </View>
    </View>
  );
}

/**
 * Signature dark-emerald nutrition card. Ring progress, remaining energy and
 * macro bars are all derived from the same totals passed by the screen.
 */
export function NutritionHeroCard({
  consumed,
  target,
  remaining,
  proteinG,
  proteinTargetG,
  carbsG,
  carbTargetG,
  fatG,
  fatTargetG,
  onPress,
  title = 'Nutrition',
  subtitle,
  style,
}: NutritionHeroCardProps) {
  const { colors, nutrition, spacing, radii, isDark } = useTheme();
  const { width } = useWindowDimensions();
  const over = remaining < 0;
  const ringColor = over ? nutrition.carbohydrates : colors.accent;
  const percent = target > 0 ? Math.round((consumed / target) * 100) : 0;
  const ringSize = width < 370 ? 98 : 120;
  const cardContent = (
    <LinearGradient
      colors={[isDark ? colors.featureDark : colors.primaryDark, colors.deepEmerald, colors.onAccent]}
      locations={[0, 0.46, 1]}
      start={{ x: 1, y: 0 }}
      end={{ x: 0, y: 0.85 }}
      style={{ padding: spacing[5], borderRadius: radii.feature, overflow: 'hidden' }}
    >
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Svg width="100%" height="100%" viewBox="0 0 360 260" preserveAspectRatio="none">
          {Array.from({ length: 26 }, (_, i) => (
            <Path key={i} d={`M ${100 + i * 6} -10 C 245 35 155 ${137 - i * 4} 370 ${165 - i * 4}`}
              stroke={colors.accent} strokeOpacity={0.12} strokeWidth={0.7} fill="none" />
          ))}
        </Svg>
      </View>
      <View style={styles.row}>
        <AppText variant="cardTitle" weight="bold" color={colors.onFeature} style={{ flex: 1 }}>{title}</AppText>
        {subtitle ? <AppText variant="caption" color={colors.onFeatureMuted}>{subtitle}</AppText> : null}
        <AppIcon icon={ArrowUpRight} color={colors.onFeature} size={19} />
      </View>
      <View style={[styles.row, { marginVertical: spacing[4] }]}>
        <View style={{ flex: 1 }}>
          <AppText variant="supporting" color={colors.onFeatureMuted} weight="medium">
            {over ? 'Calories over' : 'Calories left'}
          </AppText>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
            <AnimatedNumber value={Math.abs(Math.round(remaining))} variant="display" weight="extrabold"
              numberOfLines={1} adjustsFontSizeToFit color={colors.onFeature} style={styles.total} />
            <AppText variant="supporting" weight="medium" color={colors.onFeatureMuted}>kcal</AppText>
          </View>
          <AppText variant="caption" color={colors.onFeatureMuted}>
            {Math.round(consumed).toLocaleString()} of {Math.round(target).toLocaleString()} eaten
          </AppText>
        </View>
        <AnimatedCalorieRing consumed={consumed} target={target} size={ringSize} strokeWidth={10}
          color={ringColor} trackColor={colors.onFeature + '23'}>
          <AppIcon icon={Flame} size={21} color={ringColor} />
          <AppText variant="title" weight="extrabold" numberOfLines={1} adjustsFontSizeToFit color={colors.onFeature}>
            {percent}%
          </AppText>
        </AnimatedCalorieRing>
      </View>
      <View style={[styles.macros, { borderTopColor: colors.onFeature + '26' }]}>
          <MacroMiniBar label="Protein" value={proteinG} target={proteinTargetG} color={nutrition.protein} />
          <MacroMiniBar label="Carbs" value={carbsG} target={carbTargetG} color={nutrition.carbohydrates} />
          <MacroMiniBar label="Fat" value={fatG} target={fatTargetG} color={nutrition.fat} />
      </View>
    </LinearGradient>
  );

  if (!onPress) {
    return <View style={style}>{cardContent}</View>;
  }

  return (
    <PressableScale
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`Open nutrition. ${Math.round(consumed)} calories consumed of ${Math.round(target)}, ${Math.abs(Math.round(remaining))} ${over ? 'over target' : 'remaining'}. Protein ${Math.round(proteinG)} of ${Math.round(proteinTargetG)} grams.`}
      pressedScale={0.985}
      style={[{ borderRadius: radii.feature }, style]}
    >
      {cardContent}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  total: { fontSize: 50, lineHeight: 60, letterSpacing: -2, flexShrink: 1 },
  macros: { flexDirection: 'row', gap: 18, borderTopWidth: 1, paddingTop: 14 },
  track: { height: 5, borderRadius: 999, overflow: 'hidden', marginTop: 3 },
});
