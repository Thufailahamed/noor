import React from 'react';
import { View } from 'react-native';
import { Plus, Trash2 } from 'lucide-react-native';
import { MEAL_TYPE_META, type MealItem, type MealLog, type MealType } from '@sunnahfit/shared';
import { sumMealItems } from '@sunnahfit/nutrition';
import { useTheme } from '@/theme';
import { AppCard } from '@/components/ui/AppCard';
import { AppText } from '@/components/ui/AppText';
import { AppIcon } from '@/components/ui/AppIcon';
import { Badge } from '@/components/ui/Badge';
import { IconButton } from '@/components/ui/AppButton';
import { PressableScale } from '@/components/ui/PressableScale';

export interface MealCardProps {
  mealType: MealType;
  logs: MealLog[];
  onAdd: () => void;
  onDeleteMeal?: (mealId: string, itemId: string) => void;
  onItemPress?: (item: MealItem) => void;
}

/** Meal timeline card with calorie totals, demo estimates and add/remove actions. */
export function MealCard({ mealType, logs, onAdd, onDeleteMeal, onItemPress }: MealCardProps) {
  const { colors, spacing, radii } = useTheme();
  const meta = MEAL_TYPE_META[mealType];
  const allItems = logs.flatMap((log) => log.items);
  const totals = sumMealItems(allItems);

  return (
    <AppCard variant="default" padding={spacing[4]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
        <View
          style={{
            width: 42,
            height: 42,
            borderRadius: radii.md,
            backgroundColor: colors.surfaceSecondary,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <AppText style={{ fontSize: 20, lineHeight: 24 }}>{meta.emoji}</AppText>
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="cardTitle">{meta.label}</AppText>
          <AppText variant="caption" tone="secondary">
            {allItems.length > 0 ? `${Math.round(totals.calories)} kcal · ${totals.proteinG} g protein` : meta.timeHint}
          </AppText>
        </View>
        <IconButton icon={Plus} accessibilityLabel={`Add food to ${meta.label}`} variant="primary" size={40} iconSize={18} onPress={onAdd} />
      </View>

      {allItems.length === 0 ? (
        <PressableScale
          onPress={onAdd}
          accessibilityLabel={`Add food to ${meta.label}`}
          style={{
            marginTop: spacing[3],
            borderWidth: 1,
            borderStyle: 'dashed',
            borderColor: colors.borderStrong,
            borderRadius: radii.lg,
            paddingVertical: spacing[3],
            paddingHorizontal: spacing[4],
            alignItems: 'center',
            minHeight: 48,
            justifyContent: 'center',
          }}
        >
          <AppText variant="supporting" tone="muted">
            Nothing logged — tap to add food
          </AppText>
        </PressableScale>
      ) : (
        <View style={{ marginTop: spacing[3], gap: spacing[2] }}>
          {logs.map((log) => (
            <View key={log.id} style={{ gap: 6 }}>
              {log.items.map((item) => (
                <PressableScale
                  key={item.id}
                  onPress={() => onItemPress?.(item)}
                  disabled={!onItemPress}
                  accessibilityLabel={`${item.name}, ${item.servingLabel}, ${Math.round(item.nutrition.calories)} calories`}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: spacing[2],
                    minHeight: 44,
                    paddingVertical: 4,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <AppText variant="body" weight="medium" numberOfLines={1}>
                      {item.name}
                    </AppText>
                    <AppText variant="caption" tone="secondary" numberOfLines={1}>
                      {item.servingLabel} · {Math.round(item.nutrition.calories)} kcal · P {item.nutrition.proteinG} g
                    </AppText>
                  </View>
                  {item.verificationStatus !== 'verified' ? <Badge label="Demo estimate" tone="demo" /> : null}
                  {onDeleteMeal ? (
                    <IconButton
                      icon={Trash2}
                      accessibilityLabel={`Remove ${item.name}`}
                      variant="ghost"
                      size={34}
                      iconSize={16}
                      onPress={() => onDeleteMeal(log.id, item.id)}
                    />
                  ) : null}
                </PressableScale>
              ))}
            </View>
          ))}
        </View>
      )}
    </AppCard>
  );
}
