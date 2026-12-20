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
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { PressableScale } from '@/components/ui/PressableScale';

export interface RamadanHydrationCardProps {
  date: ISODate;
  currentMl: number;
  targetMl: number;
  style?: StyleProp<ViewStyle>;
}

/** Dark-surface evening hydration card with lime progress bar and +250 ml undo. */
export function RamadanHydrationCard({ date, currentMl, targetMl, style }: RamadanHydrationCardProps) {
  const { colors, spacing, radii, nutrition } = useTheme();
  const units = useAppStore((state) => state.preferences.units);
  const addHydration = useAddHydration();
  const deleteHydration = useDeleteHydration();
  const haptics = useHaptics();
  const toast = useToast();
  const reducedMotion = useReducedMotion();
  const percent = targetMl > 0 ? Math.min(100, Math.max(0, (currentMl / targetMl) * 100)) : 0;
  const progress = useSharedValue(0);

  useEffect(() => {
    progress.value = reducedMotion ? percent : withTiming(percent, { duration: 550 });
  }, [percent, progress, reducedMotion]);

  const barStyle = useAnimatedStyle(() => ({ width: `${progress.value}%` }));
  const lime = colors.accent;

  const handleAdd = () => {
    if (addHydration.isPending) return;
    haptics.light();
    addHydration.mutate(
      { amountMl: 250, localDate: date },
      {
        onSuccess: (log) => {
          toast.showToast('+250 ml water logged', {
            variant: 'success',
            actionLabel: 'Undo',
            onAction: () =>
              deleteHydration.mutate(log.id, {
                onSuccess: () => toast.showToast('Water entry removed', { variant: 'info' }),
              }),
          });
        },
        onError: (error) =>
          toast.showToast(error instanceof Error ? error.message : 'Could not log water.', { variant: 'error' }),
      },
    );
  };

  return (
    <View
      style={[
        {
          backgroundColor: colors.surface,
          borderColor: colors.border,
          borderWidth: 1,
          borderRadius: radii.card,
          padding: spacing[4],
          gap: spacing[3],
        },
        style,
      ]}
    >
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
          <AppIcon icon={Droplets} size={20} color={lime} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <AppText variant="cardTitle" weight="bold" color={colors.onFeature} style={{ fontSize: 16, lineHeight: 21 }}>
            Evening hydration
          </AppText>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 4, flexWrap: 'wrap' }}>
            <AppText variant="supporting" weight="semibold" color={colors.onFeature} tabular>
              {formatVolume(currentMl, units)}
            </AppText>
            <AppText variant="caption" color={colors.onFeatureMuted}>
              / {formatVolume(targetMl, units)}
            </AppText>
          </View>
        </View>
        <AppText variant="section" weight="bold" color={lime} tabular style={{ fontSize: 20 }}>
          {Math.round(percent)}%
        </AppText>
        <PressableScale
          onPress={handleAdd}
          disabled={addHydration.isPending}
          accessibilityRole="button"
          accessibilityLabel="Add 250 ml water"
          pressedScale={0.92}
          style={{
            width: 36,
            height: 36,
            borderRadius: radii.pill,
            backgroundColor: lime,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: addHydration.isPending ? 0.6 : 1,
          }}
        >
          <AppIcon icon={Plus} size={19} color={colors.onAccent} strokeWidth={2.4} />
        </PressableScale>
      </View>
      <View style={{ height: 7, borderRadius: 999, backgroundColor: 'rgba(208,250,115,0.16)', overflow: 'hidden' }}>
        <Animated.View style={[{ height: '100%', borderRadius: 999, backgroundColor: lime }, barStyle]} />
      </View>
      <AppText variant="caption" color={colors.onFeatureMuted} style={{ fontSize: 11 }}>
        Spread fluids between iftar and suhoor · sample target
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({});
