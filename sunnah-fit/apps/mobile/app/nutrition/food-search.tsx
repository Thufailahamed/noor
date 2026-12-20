import React, { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { PlusSquare, SearchX } from 'lucide-react-native';
import {
  MEAL_TYPE_META,
  formatDateLong,
  toISODate,
  type MealType,
} from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { useFoods } from '@/hooks/queries';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton, IconButton } from '@/components/ui/AppButton';
import { Chip } from '@/components/ui/Badge';
import { SearchInput } from '@/components/forms';
import { FoodItem } from '@/components/cards/FoodItem';
import { EmptyState, ErrorState, LoadingSpinner } from '@/components/feedback';

const MEAL_TYPES: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack', 'suhoor', 'iftar'];

export default function FoodSearchScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ mealType?: string; date?: string }>();
  const mealType: MealType = MEAL_TYPES.includes(params.mealType as MealType) ? (params.mealType as MealType) : 'snack';
  const date = params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : toISODate(new Date());
  const { spacing } = useTheme();
  const { data: foods, isLoading, isError, refetch } = useFoods();
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('All');

  const categories = useMemo(() => {
    const set = new Set<string>();
    foods?.forEach((food) => set.add(food.category));
    return ['All', ...Array.from(set).sort()];
  }, [foods]);

  const results = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return (foods ?? []).filter((food) => {
      if (category !== 'All' && food.category !== category) return false;
      if (!needle) return true;
      return `${food.name} ${food.category} ${food.cuisine} ${food.tags.join(' ')}`.toLowerCase().includes(needle);
    });
  }, [category, foods, query]);

  return (
    <AppScreen
      edges={['top', 'left', 'right']}
      footer={
        <AppButton
          label="Create custom food"
          icon={PlusSquare}
          variant="secondary"
          onPress={() => router.push('/nutrition/create-food')}
        />
      }
    >
      <AppHeader
        back
        title={`Add to ${MEAL_TYPE_META[mealType].label}`}
        subtitle={`${formatDateLong(date)} · Demonstration nutrition values`}
        right={<IconButton icon={PlusSquare} accessibilityLabel="Create custom food" variant="surface" onPress={() => router.push('/nutrition/create-food')} />}
      />
      <View style={{ gap: spacing[3], marginBottom: spacing[4] }}>
        <SearchInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search biryani, oats, shawarma…"
          accessibilityLabel="Search foods"
        />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 8 }}>
          {categories.map((item) => (
            <Chip key={item} label={item} selected={category === item} onPress={() => setCategory(item)} />
          ))}
        </ScrollView>
      </View>
      {isLoading ? (
        <LoadingSpinner label="Loading foods…" />
      ) : isError ? (
        <ErrorState onRetry={() => void refetch()} />
      ) : results.length === 0 ? (
        <EmptyState
          icon={SearchX}
          title="No foods found"
          body="Try another name or create a custom food for your own meal."
          actionLabel="Create custom food"
          onAction={() => router.push('/nutrition/create-food')}
        />
      ) : (
        <View>
          <AppText variant="caption" tone="muted" style={{ marginBottom: spacing[2] }}>
            {results.length} food{results.length === 1 ? '' : 's'} · Estimated demo data unless marked verified
          </AppText>
          {results.map((food) => (
            <FoodItem
              key={food.id}
              food={food}
              onPress={() =>
                router.push(`/nutrition/food/${food.id}?mealType=${mealType}&date=${date}` as never)
              }
            />
          ))}
        </View>
      )}
    </AppScreen>
  );
}
