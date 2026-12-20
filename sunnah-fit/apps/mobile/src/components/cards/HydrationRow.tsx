import React, { useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Droplets, Plus } from 'lucide-react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { formatVolume, type ISODate } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { useAppStore } from '@/stores/useAppStore';
import { useAddHydration, useDeleteHydration } from '@/hooks/queries';
import { useHaptics } from '@/hooks/useHaptics';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { useToast } from '@/providers/ToastProvider';
import { AppCard } from '@/components/ui/AppCard';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { PressableScale } from '@/components/ui/PressableScale';

export interface HydrationRowProps {
  date: ISODate;
  currentMl: number;
  targetMl: number;
  style?: StyleProp<ViewStyle>;
}

function WaterGlass({ fill }: { fill: number }) {
  const { colors, nutrition } = useTheme();
  const reducedMotion = useReducedMotion();
  const level = useSharedValue(fill);

  useEffect(() => {
    level.value = reducedMotion ? fill : withTiming(fill, { duration: 420 });
  }, [fill, level, reducedMotion]);

  const fillStyle = useAnimatedStyle(() => ({
    height: `${Math.max(0, Math.min(1, level.value)) * 100}%`,
  }));

  return (
    <View
      style={[
        styles.glass,
        {
          borderColor: fill > 0 ? colors.primary : colors.borderStrong,
          backgroundColor: colors.surface,
        },
      ]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View style={[styles.water, { backgroundColor: nutrition.water }, fillStyle]} />
    </View>
  );
}

/**
 * Compact hydration row with five animated glasses, quick +250 ml add and undo.
 * Current/target values are supplied by the same dashboard hydration state.
 */
export function HydrationRow({ date, currentMl, targetMl, style }: HydrationRowProps) {
  const { colors, spacing, radii, nutrition } = useTheme();
  const units = useAppStore((state) => state.preferences.units);
  const addHydration = useAddHydration();
  const deleteHydration = useDeleteHydration();
  const haptics = useHaptics();
  const toast = useToast();

  const glassCount = 5;
  const perGlass = targetMl > 0 ? targetMl / glassCount : 500;
  const progress = targetMl > 0 ? currentMl / targetMl : 0;

  const handleAdd = () => {
    if (addHydration.isPending) return;
    haptics.light();
    addHydration.mutate(
      { amountMl: 250, localDate: date },
      {
        onSuccess: (log) => {
          haptics.light();
          toast.showToast(`+250 ml water logged`, {
            variant: 'success',
            actionLabel: 'Undo',
            onAction: () => {
              deleteHydration.mutate(log.id, {
                onSuccess: () => toast.showToast('Water entry removed', { variant: 'info' }),
              });
            },
          });
        },
        onError: (error) =>
          toast.showToast(error instanceof Error ? error.message : 'Could not log water.', { variant: 'error' }),
      },
    );
  };

  const body = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: 14,
          backgroundColor: colors.surfaceSecondary,
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <AppIcon icon={Droplets} size={20} color={nutrition.water} strokeWidth={2} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText variant="caption" weight="medium" tone="secondary">
          Water
        </AppText>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4, flexWrap: 'wrap' }}>
          <AppText variant="cardTitle" weight="bold" tabular style={{ fontSize: 17, lineHeight: 22 }}>
            {formatVolume(currentMl, units)}
          </AppText>
          <AppText variant="supporting" tone="secondary" numberOfLines={1}>
            / {formatVolume(targetMl, units)}
          </AppText>
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4 }} accessible accessibilityLabel={`Hydration ${Math.round(Math.min(1, Math.max(0, progress)) * 100)} percent, ${formatVolume(currentMl, units)} of ${formatVolume(targetMl, units)}`}>
        {Array.from({ length: glassCount }).map((_, index) => (
          <WaterGlass key={index} fill={Math.min(1, Math.max(0, (currentMl - index * perGlass) / perGlass))} />
        ))}
      </View>
      <PressableScale
        onPress={handleAdd}
        disabled={addHydration.isPending}
        accessibilityRole="button"
        accessibilityLabel="Add 250 ml water"
        pressedScale={0.92}
        style={[
          styles.plus,
          {
            backgroundColor: colors.accent,
            borderRadius: radii.pill,
            opacity: addHydration.isPending ? 0.6 : 1,
          },
        ]}
      >
        <AppIcon icon={Plus} size={20} color={colors.onAccent} strokeWidth={2.4} />
      </PressableScale>
    </View>
  );

  return (
    <AppCard variant="default" padding={spacing[4]} style={style}>
      {body}
    </AppCard>
  );
}

const styles = StyleSheet.create({
  glass: {
    width: 15,
    height: 24,
    borderRadius: 4,
    borderWidth: 1.5,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  water: { width: '100%', borderRadius: 2 },
  plus: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
});
