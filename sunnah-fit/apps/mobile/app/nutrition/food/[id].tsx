import React, { useEffect, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Heart, SearchX } from 'lucide-react-native';
import {
  FOOD_EMOJI,
  MEAL_TYPE_META,
  formatDateLong,
  toISODate,
  type MealType,
} from '@sunnahfit/shared';
import { scaleFoodServing } from '@sunnahfit/nutrition';
import { useTheme } from '@/theme';
import { useAddMeal, useFavorites, useFoods, useToggleFavorite } from '@/hooks/queries';
import { useToast } from '@/providers/ToastProvider';
import { useHaptics } from '@/hooks/useHaptics';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { AppButton, IconButton } from '@/components/ui/AppButton';
import { AppCard } from '@/components/ui/AppCard';
import { Badge, Chip } from '@/components/ui/Badge';
import { FoodPhoto } from '@/components/ui/Photo';
import { Stepper, DatePicker } from '@/components/forms';
import { EmptyState, LoadingSpinner } from '@/components/feedback';

const MEAL_TYPES: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack', 'suhoor', 'iftar'];

export default function FoodDetailScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ id: string; mealType?: string; date?: string }>();
  const { colors, spacing, radii, nutrition } = useTheme();
  const toast = useToast();
  const haptics = useHaptics();
  const { data: foods, isLoading } = useFoods();
  const { data: favorites } = useFavorites();
  const toggleFavorite = useToggleFavorite();
  const addMeal = useAddMeal();
  const food = foods?.find((item) => item.id === params.id);
  const initialMeal: MealType = MEAL_TYPES.includes(params.mealType as MealType) ? (params.mealType as MealType) : 'snack';
  const [mealType, setMealType] = useState<MealType>(initialMeal);
  const [date, setDate] = useState(params.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date) ? params.date : toISODate(new Date()));
  const [servingIndex, setServingIndex] = useState(0);
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    setServingIndex(0);
    setQuantity(1);
  }, [params.id]);

  const serving = food?.servings[servingIndex] ?? food?.servings[0];
  const scaled = useMemo(() => {
    if (!food || !serving) return null;
    return scaleFoodServing(food, serving, quantity);
  }, [food, quantity, serving]);

  if (isLoading) {
    return (
      <AppScreen>
        <AppHeader back title="Food details" />
        <LoadingSpinner label="Loading food…" />
      </AppScreen>
    );
  }

  if (!food || !serving || !scaled) {
    return (
      <AppScreen>
        <AppHeader back title="Food details" />
        <EmptyState
          icon={SearchX}
          title="Food not found"
          body="This item may have been removed from your local food list."
          actionLabel="Search foods"
          onAction={() => router.replace('/nutrition/food-search')}
        />
      </AppScreen>
    );
  }

  const favorite = Boolean(favorites?.includes(food.id));
  const emoji = FOOD_EMOJI[food.id] ?? '🍽️';

  const handleAdd = () => {
    addMeal.mutate(
      {
        localDate: date,
        mealType,
        source: 'manual',
        items: [
          {
            foodId: food.id,
            name: food.name,
            servingLabel: `${serving.label}${quantity !== 1 ? ` × ${quantity}` : ''}`,
            quantity,
            grams: scaled.grams,
            nutrition: scaled.nutrition,
            isEstimated: true,
            verificationStatus: food.verificationStatus,
            emoji,
          },
        ],
      },
      {
        onSuccess: () => {
          haptics.success();
          toast.showToast(`${food.name} added to ${MEAL_TYPE_META[mealType].label}`, { variant: 'success' });
          router.replace('/nutrition');
        },
        onError: (error) => {
          haptics.error();
          toast.showToast(error instanceof Error ? error.message : 'Could not add food.', { variant: 'error' });
        },
      },
    );
  };

  return (
    <AppScreen
      edges={['top', 'left', 'right']}
      footer={
        <AppButton
          label={`Add to ${MEAL_TYPE_META[mealType].label} · ${scaled.nutrition.calories} kcal`}
          onPress={handleAdd}
          loading={addMeal.isPending}
          size="lg"
        />
      }
    >
      <AppHeader
        back
        title={food.name}
        subtitle={food.cuisine}
        right={
          <IconButton
            icon={Heart}
            accessibilityLabel={favorite ? 'Remove from favourites' : 'Add to favourites'}
            variant={favorite ? 'primary' : 'surface'}
            onPress={() =>
              toggleFavorite.mutate(food.id, {
                onSuccess: () => {
                  haptics.selection();
                  toast.showToast(favorite ? 'Removed from favourites' : 'Saved to favourites', { variant: 'success' });
                },
              })
            }
          />
        }
      />

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[4] }}>
          <FoodPhoto foodId={food.id} size={112} radius={22} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
              <Badge label={food.verificationStatus === 'verified' ? 'Verified' : 'Demo estimate'} tone={food.verificationStatus === 'verified' ? 'success' : 'demo'} />
              <Badge label={food.halalStatus} tone="primary" />
            </View>
            <AppText variant="supporting" tone="secondary" style={{ fontSize: 13.5, lineHeight: 19 }}>
              {food.description ?? 'Demonstration nutrition record.'}
            </AppText>
          </View>
        </View>
      </AppCard>

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <AppText variant="cardTitle" style={{ marginBottom: spacing[3] }}>
          Select serving
        </AppText>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: spacing[4] }}>
          {food.servings.map((option, index) => (
            <Chip key={option.id} label={option.label} selected={servingIndex === index} onPress={() => setServingIndex(index)} />
          ))}
        </View>
        <Stepper label="Quantity" value={quantity} min={0.5} max={5} step={0.5} onChange={setQuantity} suffix="×" />
      </AppCard>

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[4] }}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginBottom: spacing[3] }}>
          <AppText variant="cardTitle">Nutrition estimate</AppText>
          <AppText variant="caption" tone="muted">
            {scaled.grams} g
          </AppText>
        </View>
        <View style={{ alignItems: 'center', paddingVertical: spacing[2] }}>
          <AppText variant="display" weight="extrabold">
            {scaled.nutrition.calories}
          </AppText>
          <AppText variant="supporting" tone="secondary">
            kcal · demonstration estimate
          </AppText>
        </View>
        <View style={{ flexDirection: 'row', gap: spacing[2], marginTop: spacing[3] }}>
          {[
            { label: 'Protein', value: `${scaled.nutrition.proteinG} g`, color: nutrition.protein },
            { label: 'Carbs', value: `${scaled.nutrition.carbsG} g`, color: nutrition.carbohydrates },
            { label: 'Fat', value: `${scaled.nutrition.fatG} g`, color: nutrition.fat },
            { label: 'Fiber', value: `${scaled.nutrition.fiberG ?? 0} g`, color: nutrition.fiber },
          ].map((macro) => (
            <View
              key={macro.label}
              style={{
                flex: 1,
                borderRadius: radii.md,
                backgroundColor: colors.surfaceSecondary,
                padding: spacing[2],
                alignItems: 'center',
                borderTopWidth: 3,
                borderTopColor: macro.color,
              }}
            >
              <AppText variant="dataLabel" weight="bold" color={macro.color} tabular>
                {macro.value}
              </AppText>
              <AppText variant="caption" tone="secondary">
                {macro.label}
              </AppText>
            </View>
          ))}
        </View>
      </AppCard>

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[6] }}>
        <AppText variant="cardTitle" style={{ marginBottom: spacing[3] }}>
          Add to meal
        </AppText>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingRight: 8, marginBottom: spacing[4] }}>
          {MEAL_TYPES.map((type) => (
            <Chip key={type} label={MEAL_TYPE_META[type].label} selected={mealType === type} onPress={() => setMealType(type)} />
          ))}
        </ScrollView>
        <DatePicker label="Log for date" value={date} onChange={setDate} />
        <AppText variant="caption" tone="muted" style={{ marginTop: spacing[3] }}>
          Logging for {formatDateLong(date)}. Values are stored locally and update your dashboard immediately.
        </AppText>
      </AppCard>
    </AppScreen>
  );
}
