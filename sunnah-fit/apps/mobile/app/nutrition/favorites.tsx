import React, { useMemo } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import { Heart } from 'lucide-react-native';
import { useTheme } from '@/theme';
import { useFavorites, useFoods, useToggleFavorite, todayISO } from '@/hooks/queries';
import { useToast } from '@/providers/ToastProvider';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppHeader } from '@/components/ui/AppHeader';
import { AppText } from '@/components/ui/AppText';
import { IconButton } from '@/components/ui/AppButton';
import { FoodItem } from '@/components/cards/FoodItem';
import { EmptyState, LoadingSpinner } from '@/components/feedback';

export default function FavoriteFoodsScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const toast = useToast();
  const today = todayISO();
  const { data: foods, isLoading } = useFoods();
  const { data: favorites } = useFavorites();
  const toggleFavorite = useToggleFavorite();

  const list = useMemo(() => (foods ?? []).filter((food) => favorites?.includes(food.id)), [favorites, foods]);

  return (
    <AppScreen>
      <AppHeader back title="Favourite foods" subtitle="Quick access to meals you save" />
      {isLoading ? (
        <LoadingSpinner label="Loading favourites…" />
      ) : list.length === 0 ? (
        <EmptyState
          icon={Heart}
          title="No favourites yet"
          body="Tap the heart on a food to save it for quick logging."
          actionLabel="Search foods"
          onAction={() => router.push('/nutrition/food-search')}
        />
      ) : (
        <View>
          {list.map((food) => (
            <FoodItem
              key={food.id}
              food={food}
              onPress={() => router.push(`/nutrition/food/${food.id}?mealType=snack&date=${today}` as never)}
              rightElement={
                <IconButton
                  icon={Heart}
                  accessibilityLabel={`Remove ${food.name} from favourites`}
                  variant="ghost"
                  size={36}
                  iconSize={18}
                  onPress={() =>
                    toggleFavorite.mutate(food.id, {
                      onSuccess: () => toast.showToast(`${food.name} removed from favourites`, { variant: 'info' }),
                    })
                  }
                />
              }
            />
          ))}
          <AppText variant="caption" tone="muted" style={{ marginTop: 12, color: colors.textMuted }}>
            Favourites are stored locally on this device.
          </AppText>
        </View>
      )}
    </AppScreen>
  );
}
