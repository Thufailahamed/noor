import React, { useMemo } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { History } from 'lucide-react-native';
import { addDays, toISODate } from '@sunnahfit/shared';
import { useFoods, useMealsInRange, todayISO } from '@/hooks/queries';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { FoodItem } from '@/components/cards/FoodItem';
import { EmptyState, LoadingSpinner } from '@/components/feedback';

export default function RecentFoodsScreen() {
  const router = useRouter();
  const today = todayISO();
  const { data: meals, isLoading } = useMealsInRange(addDays(today, -30), today);
  const { data: foods } = useFoods();

  const recentFoods = useMemo(() => {
    if (!meals || !foods) return [];
    const seen = new Set<string>();
    const orderedIds: string[] = [];
    const sortedMeals = [...meals].sort((a, b) => b.loggedAt.localeCompare(a.loggedAt));
    for (const meal of sortedMeals) {
      for (const item of meal.items) {
        if (item.foodId && !seen.has(item.foodId)) {
          seen.add(item.foodId);
          orderedIds.push(item.foodId);
        }
      }
    }
    return orderedIds
      .map((id) => foods.find((food) => food.id === id))
      .filter((food): food is NonNullable<typeof food> => Boolean(food));
  }, [foods, meals]);

  return (
    <AppScreen>
      <AppHeader back title="Recent foods" subtitle="Foods you’ve logged in the last 30 days" />
      {isLoading ? (
        <LoadingSpinner label="Loading recent foods…" />
      ) : recentFoods.length === 0 ? (
        <EmptyState
          icon={History}
          title="No recent foods yet"
          body="Foods you log will appear here for faster entry."
          actionLabel="Search foods"
          onAction={() => router.push('/nutrition/food-search')}
        />
      ) : (
        <View>
          {recentFoods.map((food) => (
            <FoodItem
              key={food.id}
              food={food}
              onPress={() => router.push(`/nutrition/food/${food.id}?mealType=snack&date=${today}` as never)}
            />
          ))}
          <AppText variant="caption" tone="muted" style={{ marginTop: 12 }}>
            Tap a food to choose a serving and meal.
          </AppText>
        </View>
      )}
    </AppScreen>
  );
}
