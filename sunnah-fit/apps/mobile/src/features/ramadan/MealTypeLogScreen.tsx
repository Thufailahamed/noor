import React from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Plus, Trash2 } from 'lucide-react-native';
import {
  FOOD_CATALOG,
  MEAL_TYPE_META,
  formatDateLong,
  type MealType,
} from '@sunnahfit/shared';
import { sumMealItems } from '@sunnahfit/nutrition';
import { useTheme } from '@/theme';
import { useMeals, useRemoveMealItem, todayISO } from '@/hooks/queries';
import { useToast } from '@/providers/ToastProvider';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton, IconButton } from '@/components/ui/AppButton';
import { AppCard, SectionHeader } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { FoodItem } from '@/components/cards/FoodItem';
import { LoadingSpinner } from '@/components/feedback';

export function MealTypeLogScreen({
  mealType,
  subtitle,
}: {
  mealType: Extract<MealType, 'suhoor' | 'iftar'>;
  subtitle: string;
}) {
  const router = useRouter();
  const { colors, spacing } = useTheme();
  const toast = useToast();
  const today = todayISO();
  const { data: meals, isLoading } = useMeals(today);
  const removeMealItem = useRemoveMealItem();
  const meta = MEAL_TYPE_META[mealType];
  const logs = (meals ?? []).filter((meal) => meal.mealType === mealType);
  const items = logs.flatMap((log) => log.items);
  const totals = sumMealItems(items);
  const suggestions = FOOD_CATALOG.filter((food) => food.tags.includes(mealType)).slice(0, 6);

  return (
    <AppScreen>
      <AppHeader back title={meta.label} subtitle={subtitle} />
      <AppCard variant="ramadan" padding={spacing[5]} style={{ marginBottom: spacing[4] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View>
            <AppText variant="caption" color="#9AB2A7" weight="semibold" style={{ textTransform: 'uppercase', letterSpacing: 0.7 }}>
              Today · {meta.label}
            </AppText>
            <AppText variant="title" color="#F7F4EA" style={{ marginTop: 4 }}>
              {totals.calories} kcal
            </AppText>
            <AppText variant="supporting" color="#B9CEC4">
              P {totals.proteinG} g · C {totals.carbsG} g · F {totals.fatG} g
            </AppText>
          </View>
          <Badge label="Sample" tone="premium" />
        </View>
        <AppText variant="caption" color="#9AB2A7" style={{ marginTop: spacing[3] }}>
          {formatDateLong(today)} · Demonstration meal logging stored locally.
        </AppText>
      </AppCard>

      <SectionHeader title={`Logged ${meta.label.toLowerCase()}`} style={{ marginBottom: spacing[3] }} />
      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[5] }}>
        {isLoading ? (
          <LoadingSpinner />
        ) : logs.length === 0 ? (
          <View style={{ alignItems: 'center', paddingVertical: spacing[4], gap: spacing[2] }}>
            <AppText variant="body" weight="semibold">
              Nothing logged yet
            </AppText>
            <AppText variant="supporting" tone="secondary" align="center">
              Choose a suggestion below or open food search to log your {meta.label.toLowerCase()}.
            </AppText>
            <AppButton
              label={`Search foods for ${meta.label}`}
              icon={Plus}
              size="sm"
              fullWidth={false}
              onPress={() => router.push(`/nutrition/food-search?mealType=${mealType}&date=${today}` as never)}
            />
          </View>
        ) : (
          logs.map((log) =>
            log.items.map((item, index) => (
              <View
                key={item.id}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: spacing[3],
                  paddingVertical: spacing[3],
                  borderTopWidth: index === 0 && log.id === logs[0]?.id ? 0 : 1,
                  borderTopColor: colors.border,
                }}
              >
                <View style={{ flex: 1 }}>
                  <AppText variant="body" weight="semibold">
                    {item.name}
                  </AppText>
                  <AppText variant="caption" tone="secondary">
                    {item.servingLabel} · {item.nutrition.calories} kcal
                  </AppText>
                </View>
                <IconButton
                  icon={Trash2}
                  accessibilityLabel={`Remove ${item.name}`}
                  variant="ghost"
                  size={36}
                  iconSize={16}
                  onPress={() =>
                    removeMealItem.mutate(
                      { mealId: log.id, itemId: item.id },
                      {
                        onSuccess: () => toast.showToast(`${item.name} removed`, { variant: 'info' }),
                        onError: (error) =>
                          toast.showToast(error instanceof Error ? error.message : 'Could not remove item.', { variant: 'error' }),
                      },
                    )
                  }
                />
              </View>
            )),
          )
        )}
      </AppCard>

      <SectionHeader title={`${meta.label} ideas`} subtitle="Demonstration foods tagged for this meal" style={{ marginBottom: spacing[2] }} />
      <AppCard variant="default" padding={spacing[3]} style={{ marginBottom: spacing[5] }}>
        {suggestions.map((food) => (
          <FoodItem
            key={food.id}
            food={food}
            onPress={() => router.push(`/nutrition/food/${food.id}?mealType=${mealType}&date=${today}` as never)}
          />
        ))}
      </AppCard>

      <AppButton
        label={`Open full food search`}
        variant="secondary"
        onPress={() => router.push(`/nutrition/food-search?mealType=${mealType}&date=${today}` as never)}
      />
      <AppText variant="caption" tone="muted" style={{ marginTop: spacing[3], marginBottom: spacing[6] }}>
        Nutrition values are estimated demonstration data. Religious dates and times are sample information — confirm locally.
      </AppText>
    </AppScreen>
  );
}
