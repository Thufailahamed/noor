import React from 'react';
import { StyleSheet, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import type { Food } from '@sunnahfit/shared';
import { scaleNutrition } from '@sunnahfit/nutrition';
import { useTheme } from '@/theme';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { Badge } from '@/components/ui/Badge';
import { PressableScale } from '@/components/ui/PressableScale';
import { FoodPhoto } from '@/components/ui/Photo';

export interface FoodItemProps {
  food: Food;
  onPress?: () => void;
  selected?: boolean;
  rightElement?: React.ReactNode;
  showServing?: boolean;
}

/** Editorial food row with local photograph, serving and calories. */
export function FoodItem({ food, onPress, selected = false, rightElement, showServing = true }: FoodItemProps) {
  const { colors, spacing, radii } = useTheme();
  const perServing = scaleNutrition(food.per100g, food.servingGrams);

  return (
    <PressableScale
      onPress={onPress}
      disabled={!onPress && !rightElement}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      accessibilityLabel={`${food.name}, ${food.servingLabel}, ${perServing.calories} calories`}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        gap: spacing[3],
        paddingVertical: 9,
        paddingHorizontal: 2,
        borderRadius: radii.lg,
        backgroundColor: selected ? colors.primarySoft : 'transparent',
        minHeight: 74,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: colors.border,
      }}
    >
      <FoodPhoto foodId={food.id} size={54} radius={15} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <AppText variant="bodyLarge" weight="semibold" numberOfLines={1} style={{ fontSize: 15, lineHeight: 20 }}>
          {food.name}
        </AppText>
        <AppText variant="supporting" tone="secondary" numberOfLines={1} style={{ fontSize: 12.5, lineHeight: 17, marginTop: 1 }}>
          {showServing ? `${food.servingLabel} · ` : ''}
          {perServing.calories} kcal · P {perServing.proteinG} · C {perServing.carbsG} · F {perServing.fatG}
        </AppText>
        <View style={{ flexDirection: 'row', gap: 6, marginTop: 4 }}>
          <Badge
            label={food.verificationStatus === 'verified' ? 'Verified' : 'Demo estimate'}
            tone={food.verificationStatus === 'verified' ? 'success' : 'demo'}
          />
          {food.isCustom ? <Badge label="Custom" tone="info" /> : null}
        </View>
      </View>
      {rightElement ?? (onPress ? <AppIcon icon={ChevronRight} size={18} color={colors.textMuted} /> : null)}
    </PressableScale>
  );
}
