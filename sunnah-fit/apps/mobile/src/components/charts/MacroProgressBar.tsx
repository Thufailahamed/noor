import React, { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { nutritionColors } from '@sunnahfit/design-tokens';
import type { NutritionFacts } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { AppText } from '@/components/ui/AppText';

export interface MacroProgressBarProps {
  label: string;
  value: number;
  target: number;
  color: string;
  unit?: string;
  showValues?: boolean;
  compact?: boolean;
}

/** Animated macronutrient progress bar with value/target labels. */
export function MacroProgressBar({
  label,
  value,
  target,
  color,
  unit = 'g',
  showValues = true,
  compact = false,
}: MacroProgressBarProps) {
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
      accessibilityLabel={`${label}: ${Math.round(value)} of ${target} ${unit}`}
      accessibilityValue={{ min: 0, max: target, now: Math.round(value) }}
      style={{ gap: compact ? 4 : 6 }}
    >
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <AppText variant={compact ? 'caption' : 'label'} weight="semibold" tone="secondary">
          {label}
        </AppText>
        {showValues ? (
          <AppText variant={compact ? 'caption' : 'label'} weight="semibold">
            {Math.round(value)} / {target} {unit}
          </AppText>
        ) : null}
      </View>
      <View
        style={{
          height: compact ? 6 : 8,
          borderRadius: 999,
          backgroundColor: colors.surfaceSecondary,
          overflow: 'hidden',
        }}
      >
        <Animated.View style={[{ height: '100%', borderRadius: 999, backgroundColor: color }, fillStyle]} />
      </View>
    </View>
  );
}

export interface NutritionBreakdownProps {
  totals: NutritionFacts;
  targets: { proteinTargetG: number; carbTargetG: number; fatTargetG: number };
  showFiber?: boolean;
}

/** Balanced macro breakdown using the shared nutrition colour tokens. */
export function NutritionBreakdown({ totals, targets, showFiber = false }: NutritionBreakdownProps) {
  return (
    <View style={{ gap: 12 }}>
      <MacroProgressBar label="Protein" value={totals.proteinG} target={targets.proteinTargetG} color={nutritionColors.protein} />
      <MacroProgressBar label="Carbohydrates" value={totals.carbsG} target={targets.carbTargetG} color={nutritionColors.carbohydrates} />
      <MacroProgressBar label="Fat" value={totals.fatG} target={targets.fatTargetG} color={nutritionColors.fat} />
      {showFiber ? (
        <MacroProgressBar
          label="Fiber"
          value={totals.fiberG ?? 0}
          target={30}
          color={nutritionColors.fiber}
          compact
        />
      ) : null}
    </View>
  );
}
