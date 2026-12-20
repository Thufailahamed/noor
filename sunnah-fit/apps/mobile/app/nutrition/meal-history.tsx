import React, { useMemo } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { History } from 'lucide-react-native';
import {
  MEAL_TYPE_META,
  addDays,
  formatDateLong,
  relativeDayLabel,
  toISODate,
} from '@sunnahfit/shared';
import { sumMealItems } from '@sunnahfit/nutrition';
import { useTheme } from '@/theme';
import { useMealsInRange, todayISO } from '@/hooks/queries';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppCard } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { EmptyState, LoadingSpinner } from '@/components/feedback';

export default function MealHistoryScreen() {
  const router = useRouter();
  const { colors, spacing } = useTheme();
  const today = todayISO();
  const { data: meals, isLoading } = useMealsInRange(addDays(today, -30), today);

  const grouped = useMemo(() => {
    const map = new Map<string, typeof meals>();
    for (const meal of meals ?? []) {
      const list = map.get(meal.localDate) ?? [];
      list.push(meal);
      map.set(meal.localDate, list);
    }
    return Array.from(map.entries())
      .map(([date, list]) => ({ date, meals: list ?? [] }))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [meals]);

  return (
    <AppScreen>
      <AppHeader back title="Meal history" subtitle="Your local diary from the last 30 days" />
      {isLoading ? (
        <LoadingSpinner label="Loading meal history…" />
      ) : grouped.length === 0 ? (
        <EmptyState
          icon={History}
          title="No meal history yet"
          body="Your logged meals will be listed here by date."
          actionLabel="Log a meal"
          onAction={() => router.push('/nutrition/food-search')}
        />
      ) : (
        <View style={{ gap: spacing[3] }}>
          {grouped.map((group) => {
            const totals = sumMealItems(group.meals.flatMap((meal) => meal.items));
            return (
              <AppCard key={group.date} variant="default" padding={spacing[4]}>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing[3] }}>
                  <View>
                    <AppText variant="cardTitle" style={{ fontSize: 16 }}>
                      {relativeDayLabel(group.date, today)}
                    </AppText>
                    <AppText variant="caption" tone="secondary">
                      {formatDateLong(group.date)}
                    </AppText>
                  </View>
                  <Badge label={`${totals.calories} kcal`} tone="demo" />
                </View>
                <View style={{ gap: spacing[2] }}>
                  {group.meals.map((meal) =>
                    meal.items.map((item) => (
                      <View
                        key={item.id}
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: spacing[3],
                          paddingVertical: 6,
                          borderTopWidth: 1,
                          borderTopColor: colors.border,
                        }}
                      >
                        <AppText style={{ fontSize: 18, lineHeight: 22 }}>{MEAL_TYPE_META[meal.mealType].emoji}</AppText>
                        <View style={{ flex: 1 }}>
                          <AppText variant="supporting" weight="semibold" numberOfLines={1}>
                            {item.name}
                          </AppText>
                          <AppText variant="caption" tone="secondary">
                            {MEAL_TYPE_META[meal.mealType].label} · {item.servingLabel}
                          </AppText>
                        </View>
                        <AppText variant="label" weight="semibold">
                          {Math.round(item.nutrition.calories)} kcal
                        </AppText>
                      </View>
                    )),
                  )}
                </View>
              </AppCard>
            );
          })}
        </View>
      )}
    </AppScreen>
  );
}
