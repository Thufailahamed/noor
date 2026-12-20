import React from 'react';
import { StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { Trash2 } from 'lucide-react-native';
import type { MealItem } from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { FoodPhoto } from '@/components/ui/Photo';
import { PressableScale } from '@/components/ui/PressableScale';
import { useHaptics } from '@/hooks/useHaptics';
import { QuantityStepper } from './QuantityStepper';

export interface NutritionMealRowProps {
  item: MealItem;
  onPress?: () => void;
  onLongPress?: () => void;
  onChangeQuantity: (next: number) => void;
  onRemove: () => void;
  disabled?: boolean;
}

/** Flat food diary row: photo, name, serving, calories and quantity stepper. Swipe left to remove. */
export function NutritionMealRow({
  item,
  onPress,
  onLongPress,
  onChangeQuantity,
  onRemove,
  disabled = false,
}: NutritionMealRowProps) {
  const { colors, spacing, nutrition } = useTheme();
  const haptics = useHaptics();
  const translateX = useSharedValue(0);
  const maxSwipe = 92;

  const pan = Gesture.Pan()
    .enabled(!disabled)
    .activeOffsetX([-16, 16])
    .failOffsetY([-14, 14])
    .onUpdate((event) => {
      translateX.value = Math.max(-maxSwipe, Math.min(0, event.translationX));
    })
    .onEnd((event) => {
      if (event.translationX < -72) {
        runOnJS(onRemove)();
        translateX.value = withTiming(0, { duration: 160 });
      } else {
        translateX.value = withTiming(0, { duration: 180 });
      }
    });

  const rowStyle = useAnimatedStyle(() => ({ transform: [{ translateX: translateX.value }] }));

  return (
    <View style={{ overflow: 'hidden' }}>
      <View
        style={[
          styles.deleteBackdrop,
          { backgroundColor: colors.surface, borderRadius: 16, right: 0, width: maxSwipe + 4 },
        ]}
        pointerEvents="none"
      >
        <View style={{ alignItems: 'center', gap: 3, paddingRight: 8 }}>
          <AppIcon icon={Trash2} size={18} color={colors.error} />
          <AppText variant="caption" weight="semibold" color={colors.error} style={{ fontSize: 11 }}>
            Remove
          </AppText>
        </View>
      </View>

      <GestureDetector gesture={pan}>
        <Animated.View style={rowStyle}>
          <PressableScale
            onPress={onPress}
            onLongPress={
              onLongPress
                ? () => {
                    haptics.medium();
                    onLongPress();
                  }
                : undefined
            }
            accessibilityRole="button"
            accessibilityLabel={`${item.name}, ${item.servingLabel}, ${Math.round(item.nutrition.calories)} calories. ${onLongPress ? 'Long press for meal actions.' : ''}`}
            pressedScale={0.99}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 11,
              paddingVertical: 10,
              paddingRight: 2,
              backgroundColor: colors.background,
              borderBottomWidth: StyleSheet.hairlineWidth,
              borderBottomColor: colors.border,
            }}
          >
            <FoodPhoto foodId={item.foodId} size={62} radius={16} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <AppText variant="cardTitle" weight="bold" numberOfLines={1} style={{ fontSize: 16, lineHeight: 21 }}>
                {item.name}
              </AppText>
              <AppText variant="supporting" tone="secondary" numberOfLines={1} style={{ fontSize: 12.5, lineHeight: 17, marginTop: 1 }}>
                {item.servingLabel}
              </AppText>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6, marginTop: 3, flexWrap: 'wrap' }}>
                <AppText variant="dataLabel" weight="bold" tabular style={{ fontSize: 14 }}>
                  {Math.round(item.nutrition.calories)} kcal
                </AppText>
                <AppText variant="caption" tone="muted" numberOfLines={1} style={{ fontSize: 10.5 }}>
                  P {Math.round(item.nutrition.proteinG)} · C {Math.round(item.nutrition.carbsG)} · F {Math.round(item.nutrition.fatG)}
                </AppText>
              </View>
            </View>
            <QuantityStepper
              value={item.quantity}
              onChange={(next) => {
                haptics.light();
                onChangeQuantity(next);
              }}
              label={item.name}
              disabled={disabled}
            />
          </PressableScale>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  deleteBackdrop: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
});
