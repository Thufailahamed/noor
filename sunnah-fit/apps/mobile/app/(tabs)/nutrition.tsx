import React, { useMemo, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useRouter } from 'expo-router';
import {
  Bookmark,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ChefHat,
  Clock3,
  FileText,
  Heart,
  History,
  Plus,
  PlusSquare,
  ScanBarcode,
  ScanLine,
  ScanText,
  Search,
  ShoppingBasket,
  Sparkles,
  Utensils,
  type LucideIcon,
} from 'lucide-react-native';
import {
  MEAL_SUGGESTIONS,
  MEAL_TYPE_META,
  formatDateLong,
  formatDateShort,
  formatNumber,
  toISODate,
  type MealItem,
  type MealType,
} from '@sunnahfit/shared';
import { useTheme } from '@/theme';
import { useAppStore } from '@/stores/useAppStore';
import { useTranslation } from '@/hooks/useTranslation';
import {
  useAddMeal,
  useDashboard,
  useMeals,
  useRemoveMealItem,
  useToggleFavorite,
  useUpdateMealItemQuantity,
  todayISO,
} from '@/hooks/queries';
import { useHaptics } from '@/hooks/useHaptics';
import { useToast } from '@/providers/ToastProvider';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { AppCard, SectionHeader } from '@/components/ui/AppCard';
import { Badge } from '@/components/ui/Badge';
import { PressableScale } from '@/components/ui/PressableScale';
import { AppIcon } from '@/components/ui/AppIcon';
import { FoodPhoto } from '@/components/ui/Photo';
import { BrandHeader } from '@/components/navigation/BrandHeader';
import { CoachQuickButton } from '@/components/navigation';
import { DateStrip } from '@/components/cards/DateStrip';
import { FastingCountdownCard } from '@/components/cards/FastingCountdownCard';
import { HydrationControls } from '@/features/hydration/HydrationControls';
import { NutritionMealRow } from '@/components/nutrition';
import { BottomSheet } from '@/components/feedback/BottomSheet';
import { ErrorState, OfflineBanner, SkeletonLoader } from '@/components/feedback';

const TOOLS: Array<{ label: string; href: string; icon: LucideIcon }> = [
  { label: 'Food search', href: '/nutrition/food-search', icon: Search },
  { label: 'Recent foods', href: '/nutrition/recent', icon: Clock3 },
  { label: 'Favourite foods', href: '/nutrition/favorites', icon: Heart },
  { label: 'Barcode scanner', href: '/scanner?mode=barcode', icon: ScanBarcode },
  { label: 'Nutrition label', href: '/scanner?mode=label', icon: ScanText },
  { label: 'Create custom food', href: '/nutrition/create-food', icon: PlusSquare },
  { label: 'Create recipe', href: '/nutrition/create-recipe', icon: ChefHat },
  { label: 'Saved meals', href: '/nutrition/saved-meals', icon: Bookmark },
  { label: 'Meal history', href: '/nutrition/meal-history', icon: History },
  { label: 'Nutrition report', href: '/nutrition/report', icon: FileText },
  { label: 'Meal planner', href: '/nutrition/meal-planner', icon: Utensils },
  { label: 'Shopping list', href: '/nutrition/shopping-list', icon: ShoppingBasket },
];

function nextMealType(): MealType {
  const hour = new Date().getHours();
  if (hour < 11) return 'breakfast';
  if (hour < 15) return 'lunch';
  if (hour < 20) return 'dinner';
  return 'snack';
}

function MacroSplitBar({ proteinG, carbsG, fatG }: { proteinG: number; carbsG: number; fatG: number }) {
  const { colors, nutrition } = useTheme();
  const p = Math.max(0, proteinG * 4);
  const c = Math.max(0, carbsG * 4);
  const f = Math.max(0, fatG * 9);
  const total = p + c + f;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`Macro split: protein ${Math.round(proteinG)} grams, carbohydrates ${Math.round(carbsG)} grams, fat ${Math.round(fatG)} grams`}
      style={{ height: 10, borderRadius: 999, backgroundColor: colors.surfaceSecondary, overflow: 'hidden', flexDirection: 'row', gap: 3 }}
    >
      {total > 0 ? (
        <>
          <View style={{ flex: p, backgroundColor: nutrition.protein, borderRadius: 999 }} />
          <View style={{ flex: c, backgroundColor: nutrition.carbohydrates, borderRadius: 999 }} />
          <View style={{ flex: f, backgroundColor: nutrition.fat, borderRadius: 999 }} />
        </>
      ) : null}
    </View>
  );
}

export default function NutritionScreen() {
  const router = useRouter();
  const { colors, nutrition, spacing, radii, isDark, isRamadan } = useTheme();
  const { t, localeTag } = useTranslation();
  const toast = useToast();
  const haptics = useHaptics();
  const today = todayISO();
  const [selectedDate, setSelectedDate] = useState(today);
  const [dateSheetOpen, setDateSheetOpen] = useState(false);
  const [addSheetOpen, setAddSheetOpen] = useState(false);
  const [addMealType, setAddMealType] = useState<MealType>(nextMealType());
  const [actionItem, setActionItem] = useState<{ mealId: string; item: MealItem; mealType: MealType } | null>(null);
  const preferences = useAppStore((state) => state.preferences);
  const ramadanMode = preferences.ramadanModeEnabled;
  const { data: dashboard, isLoading: dashboardLoading, isError, refetch, isRefetching } = useDashboard(selectedDate);
  const { data: meals, isLoading: mealsLoading } = useMeals(selectedDate);
  const removeMealItem = useRemoveMealItem();
  const updateQuantity = useUpdateMealItemQuantity();
  const addMeal = useAddMeal();
  const toggleFavorite = useToggleFavorite();

  const completionByDate = useMemo(() => {
    const map: Record<string, boolean> = {};
    dashboard?.weekly.forEach((day) => {
      map[day.date] = day.completed;
    });
    return map;
  }, [dashboard?.weekly]);

  if ((dashboardLoading || mealsLoading) && !dashboard) {
    return (
      <AppScreen withTabBar>
        <View style={{ gap: spacing[4], paddingTop: spacing[2] }}>
          <SkeletonLoader width={140} height={28} radius={8} />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <SkeletonLoader width={150} height={38} radius={10} />
            <SkeletonLoader width={92} height={40} radius={20} />
          </View>
          <SkeletonLoader height={10} radius={6} />
          <SkeletonLoader width="85%" height={56} radius={12} />
          <SkeletonLoader width="100%" height={1} radius={1} />
          {[0, 1, 2].map((index) => (
            <View key={index} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <SkeletonLoader width={62} height={62} radius={16} />
              <View style={{ flex: 1, gap: 8 }}>
                <SkeletonLoader width="70%" height={18} />
                <SkeletonLoader width="45%" height={14} />
                <SkeletonLoader width="35%" height={14} />
              </View>
              <SkeletonLoader width={92} height={40} radius={20} />
            </View>
          ))}
        </View>
      </AppScreen>
    );
  }

  if (isError || !dashboard) {
    return (
      <AppScreen withTabBar>
        <ErrorState onRetry={() => void refetch()} />
      </AppScreen>
    );
  }

  const mealTypes: MealType[] = ramadanMode ? ['suhoor', 'iftar', 'snack'] : ['breakfast', 'lunch', 'dinner', 'snack'];
  const allMeals = meals ?? dashboard.meals;
  const targets = dashboard.targets;
  const consumed = dashboard.nutrition.calories;
  const remaining = dashboard.remainingCalories;
  const over = remaining < 0;
  const dateLabel = selectedDate === today ? 'Today' : formatDateShort(selectedDate, localeTag);

  const openAddSheet = (mealType: MealType) => {
    haptics.light();
    setAddMealType(mealType);
    setAddSheetOpen(true);
  };

  const handleRemove = (mealId: string, item: MealItem, mealType: MealType) => {
    removeMealItem.mutate(
      { mealId, itemId: item.id },
      {
        onSuccess: () => {
          haptics.light();
          toast.showToast(`${item.name} removed`, {
            variant: 'info',
            actionLabel: 'Undo',
            onAction: () => {
              addMeal.mutate(
                {
                  localDate: selectedDate,
                  mealType,
                  source: 'manual',
                  items: [
                    {
                      foodId: item.foodId,
                      name: item.name,
                      servingLabel: item.servingLabel,
                      quantity: item.quantity,
                      grams: item.grams,
                      nutrition: item.nutrition,
                      isEstimated: item.isEstimated,
                      verificationStatus: item.verificationStatus,
                      emoji: item.emoji,
                    },
                  ],
                },
                {
                  onSuccess: () => toast.showToast(`${item.name} restored`, { variant: 'success' }),
                },
              );
            },
          });
        },
        onError: (error) =>
          toast.showToast(error instanceof Error ? error.message : 'Could not remove entry.', { variant: 'error' }),
      },
    );
  };

  const duplicateItem = (item: MealItem, mealType: MealType) => {
    addMeal.mutate(
      {
        localDate: selectedDate,
        mealType,
        source: 'manual',
        items: [
          {
            foodId: item.foodId,
            name: item.name,
            servingLabel: item.servingLabel,
            quantity: item.quantity,
            grams: item.grams,
            nutrition: item.nutrition,
            isEstimated: item.isEstimated,
            verificationStatus: item.verificationStatus,
            emoji: item.emoji,
          },
        ],
      },
      {
        onSuccess: () => toast.showToast(`${item.name} duplicated`, { variant: 'success' }),
        onError: (error) => toast.showToast(error instanceof Error ? error.message : 'Could not duplicate.', { variant: 'error' }),
      },
    );
  };

  const moveItem = (source: { mealId: string; item: MealItem; mealType: MealType }, targetType: MealType) => {
    addMeal.mutate(
      {
        localDate: selectedDate,
        mealType: targetType,
        source: 'manual',
        items: [
          {
            foodId: source.item.foodId,
            name: source.item.name,
            servingLabel: source.item.servingLabel,
            quantity: source.item.quantity,
            grams: source.item.grams,
            nutrition: source.item.nutrition,
            isEstimated: source.item.isEstimated,
            verificationStatus: source.item.verificationStatus,
            emoji: source.item.emoji,
          },
        ],
      },
      {
        onSuccess: () => {
          removeMealItem.mutate({ mealId: source.mealId, itemId: source.item.id });
          toast.showToast(`${source.item.name} moved to ${MEAL_TYPE_META[targetType].label}`, { variant: 'success' });
        },
        onError: (error) => toast.showToast(error instanceof Error ? error.message : 'Could not move item.', { variant: 'error' }),
      },
    );
  };

  const addOptions: Array<{ label: string; description: string; icon: LucideIcon; onPress: () => void; featured?: boolean }> = [
    {
      label: 'Scan food',
      description: 'Camera or sample photo · demo analysis',
      icon: ScanLine,
      featured: true,
      onPress: () => router.push('/scanner'),
    },
    {
      label: 'Search food',
      description: `Add to ${MEAL_TYPE_META[addMealType].label}`,
      icon: Search,
      onPress: () => router.push(`/nutrition/food-search?mealType=${addMealType}&date=${selectedDate}` as never),
    },
    {
      label: 'Recent meals',
      description: 'Log something you ate before',
      icon: History,
      onPress: () => router.push('/nutrition/recent'),
    },
    {
      label: 'Saved meals',
      description: 'Your saved combinations',
      icon: Bookmark,
      onPress: () => router.push('/nutrition/saved-meals'),
    },
    {
      label: 'Barcode',
      description: 'Sample barcode flow',
      icon: ScanBarcode,
      onPress: () => router.push('/scanner?mode=barcode' as never),
    },
    {
      label: 'Create custom food',
      description: 'Add your own recipe or packaged item',
      icon: PlusSquare,
      onPress: () => router.push('/nutrition/create-food'),
    },
  ];

  return (
    <AppScreen
      withTabBar
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => void refetch()} tintColor={colors.primary} />}
    >
      <OfflineBanner />
      <BrandHeader unread={dashboard.unreadNotifications} right={<CoachQuickButton />} />

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginBottom: spacing[4] }}>
        <AppText variant="screenTitle" weight="extrabold" style={{ fontSize: 32, lineHeight: 38, letterSpacing: -1.1 }}>
          Nutrition
        </AppText>
        <PressableScale
          onPress={() => {
            haptics.light();
            setDateSheetOpen(true);
          }}
          accessibilityRole="button"
          accessibilityLabel={`Select date, currently ${dateLabel}`}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 6,
            minHeight: 42,
            paddingHorizontal: 12,
            borderRadius: radii.pill,
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
          }}
        >
          <AppIcon icon={CalendarDays} size={15} color={colors.textSecondary} />
          <AppText variant="dataLabel" weight="semibold">
            {dateLabel}
          </AppText>
          <AppIcon icon={ChevronDown} size={15} color={colors.textSecondary} />
        </PressableScale>
      </View>

      {ramadanMode && dashboard.ramadanOverview ? (
        <PressableScale
          onPress={() => router.push('/ramadan')}
          accessibilityLabel="Open Ramadan hub"
          style={{ marginBottom: spacing[4] }}
        >
          <FastingCountdownCard
            suhoorEndTime={dashboard.ramadanOverview.preferences.suhoorEndTime}
            iftarTime={dashboard.ramadanOverview.preferences.iftarTime}
            compact
          />
        </PressableScale>
      ) : null}

      <View style={{ marginBottom: spacing[4] }}>
        <MacroSplitBar proteinG={dashboard.nutrition.proteinG} carbsG={dashboard.nutrition.carbsG} fatG={dashboard.nutrition.fatG} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: spacing[3], flexWrap: 'wrap' }}>
          {[
            { label: 'Protein', value: dashboard.nutrition.proteinG, color: nutrition.protein },
            { label: 'Carbs', value: dashboard.nutrition.carbsG, color: nutrition.carbohydrates },
            { label: 'Fat', value: dashboard.nutrition.fatG, color: nutrition.fat },
          ].map((macro) => (
            <View key={macro.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: macro.color }} />
              <AppText variant="caption" tone="secondary" weight="medium">
                {macro.label}
              </AppText>
              <AppText variant="dataLabel" weight="bold" tabular>
                {Math.round(macro.value)} g
              </AppText>
            </View>
          ))}
        </View>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: 10, marginBottom: spacing[5] }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, flexWrap: 'wrap' }}>
            <AppText variant="display" weight="extrabold" tabular style={{ fontSize: 40, lineHeight: 46, letterSpacing: -1.5 }}>
              {formatNumber(consumed, localeTag)}
            </AppText>
            <AppText variant="title" weight="semibold" tone="muted" tabular style={{ fontSize: 25, lineHeight: 32, letterSpacing: -0.6 }}>
              / {formatNumber(targets.dailyCalorieTarget, localeTag)}
            </AppText>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 22, marginTop: 2 }}>
            <AppText variant="caption" tone="secondary">
              kcal eaten
            </AppText>
            <AppText variant="caption" tone="secondary">
              kcal target
            </AppText>
          </View>
        </View>
        <View
          accessible
          accessibilityLabel={`${Math.abs(remaining)} calories ${over ? 'over target' : 'left'}`}
          style={{
            backgroundColor: over ? colors.softGold : colors.accent,
            borderRadius: 16,
            paddingHorizontal: 12,
            paddingVertical: 8,
            maxWidth: 96,
          }}
        >
          <AppText variant="dataLabel" weight="bold" color={colors.onAccent} tabular align="center" style={{ fontSize: 13, lineHeight: 17 }}>
            {Math.abs(remaining)}
          </AppText>
          <AppText variant="caption" weight="semibold" color={colors.onAccent} align="center" style={{ fontSize: 11, lineHeight: 14 }}>
            kcal {over ? 'over' : 'left'}
          </AppText>
        </View>
      </View>
      <AppText variant="caption" tone="muted" style={{ marginTop: -spacing[3], marginBottom: spacing[4], fontSize: 11.5 }}>
        Demonstration targets · estimated values unless marked verified.
      </AppText>

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: spacing[2] }}>
        <AppText variant="section" weight="bold">
          Meals
        </AppText>
        <PressableScale
          onPress={() => openAddSheet(addMealType)}
          accessibilityRole="button"
          accessibilityLabel="Add food"
          pressedScale={0.9}
          style={{
            width: 40,
            height: 40,
            borderRadius: 20,
            backgroundColor: colors.surface,
            borderWidth: 1,
            borderColor: colors.border,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <AppIcon icon={Plus} size={19} color={colors.primary} strokeWidth={2.2} />
        </PressableScale>
      </View>

      <View style={{ marginBottom: spacing[5] }}>
        {mealTypes.map((mealType) => {
          const logs = allMeals.filter((meal) => meal.mealType === mealType);
          const items = logs.flatMap((log) => log.items.map((item) => ({ log, item })));
          const mealCalories = items.reduce((sum, entry) => sum + entry.item.nutrition.calories, 0);
          return (
            <View key={mealType} style={{ marginTop: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
                  <AppText variant="cardTitle" weight="bold" style={{ fontSize: 16, lineHeight: 21 }}>
                    {MEAL_TYPE_META[mealType].label}
                  </AppText>
                  <AppText variant="caption" tone="muted" tabular>
                    {items.length > 0 ? `${Math.round(mealCalories)} kcal` : 'Nothing logged'}
                  </AppText>
                </View>
                <PressableScale
                  onPress={() => openAddSheet(mealType)}
                  accessibilityRole="button"
                  accessibilityLabel={`Add food to ${MEAL_TYPE_META[mealType].label}`}
                  hitSlop={8}
                  style={{ minHeight: 32, minWidth: 32, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 4 }}
                >
                  <AppIcon icon={Plus} size={15} color={colors.primary} strokeWidth={2.2} />
                  <AppText variant="caption" weight="semibold" color={colors.primary} style={{ fontSize: 11.5 }}>
                    Add
                  </AppText>
                </PressableScale>
              </View>

              {items.length === 0 ? (
                <PressableScale
                  onPress={() => openAddSheet(mealType)}
                  accessibilityRole="button"
                  accessibilityLabel={`Add food to ${MEAL_TYPE_META[mealType].label}`}
                  style={{
                    minHeight: 48,
                    borderRadius: 14,
                    borderWidth: 1,
                    borderStyle: 'dashed',
                    borderColor: colors.borderStrong,
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexDirection: 'row',
                    gap: 6,
                    marginTop: 4,
                  }}
                >
                  <AppIcon icon={Plus} size={14} color={colors.textMuted} />
                  <AppText variant="supporting" tone="muted" style={{ fontSize: 13 }}>
                    Nothing logged — add food
                  </AppText>
                </PressableScale>
              ) : (
                <View>
                  {items.map(({ log, item }) => (
                    <NutritionMealRow
                      key={item.id}
                      item={item}
                      disabled={updateQuantity.isPending || removeMealItem.isPending}
                      onPress={() => {
                        if (item.foodId) {
                          router.push(`/nutrition/food/${item.foodId}?mealType=${mealType}&date=${selectedDate}` as never);
                        }
                      }}
                      onLongPress={() => setActionItem({ mealId: log.id, item, mealType })}
                      onChangeQuantity={(next) =>
                        updateQuantity.mutate(
                          { mealId: log.id, itemId: item.id, quantity: next },
                          {
                            onError: (error) =>
                              toast.showToast(error instanceof Error ? error.message : 'Could not update quantity.', {
                                variant: 'error',
                              }),
                          },
                        )
                      }
                      onRemove={() => handleRemove(log.id, item, mealType)}
                    />
                  ))}
                </View>
              )}
            </View>
          );
        })}
      </View>

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[5] }}>
        <SectionHeader title={t('nutrition.waterTitle')} subtitle="Demo target · spread through the day" style={{ marginBottom: spacing[3] }} />
        <HydrationControls date={selectedDate} currentMl={dashboard.hydrationMl} targetMl={dashboard.hydrationTargetMl} compact />
      </AppCard>

      <SectionHeader
        title={t('nutrition.suggestionsTitle')}
        subtitle={t('nutrition.suggestionsDemo')}
        style={{ marginBottom: spacing[3] }}
      />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 12, paddingRight: 8 }}
        style={{ marginHorizontal: -spacing[5], paddingLeft: spacing[5], marginBottom: spacing[5] }}
      >
        {MEAL_SUGGESTIONS.map((suggestion) => (
          <View
            key={suggestion.id}
            style={{
              width: 228,
              borderRadius: radii.card,
              overflow: 'hidden',
              backgroundColor: colors.surface,
              borderWidth: 1,
              borderColor: colors.border,
            }}
          >
            <FoodPhoto foodId={suggestion.foodIds[0]} width="100%" height={108} radius={0} />
            <View style={{ padding: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 }}>
                <Badge label={suggestion.tag} tone="demo" />
                <Badge label="Sample" tone="demo" />
              </View>
              <AppText variant="cardTitle" weight="bold" numberOfLines={2} style={{ fontSize: 15, lineHeight: 20 }}>
                {suggestion.title}
              </AppText>
              <AppText variant="caption" tone="secondary" numberOfLines={2} style={{ marginTop: 3, minHeight: 34 }}>
                {suggestion.description}
              </AppText>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
                <AppText variant="dataLabel" weight="semibold" tabular>
                  ~{suggestion.estimatedCalories} kcal
                </AppText>
                <PressableScale
                  onPress={() => router.push('/nutrition/meal-planner')}
                  accessibilityLabel={`View meal idea: ${suggestion.title}`}
                  style={{ minHeight: 32, paddingHorizontal: 10, borderRadius: radii.pill, backgroundColor: colors.primarySoft, justifyContent: 'center' }}
                >
                  <AppText variant="caption" weight="semibold" color={colors.primaryDark}>
                    View idea
                  </AppText>
                </PressableScale>
              </View>
            </View>
          </View>
        ))}
      </ScrollView>

      <AppCard variant="default" padding={spacing[4]} style={{ marginBottom: spacing[5] }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing[3] }}>
          <FoodPhoto foodId="food_grilled_chicken" size={78} radius={18} />
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 3 }}>
              <AppText variant="cardTitle" weight="bold" style={{ fontSize: 16 }}>
                {t('nutrition.mealPlanTitle')}
              </AppText>
              <Badge label="Preview" tone="demo" />
            </View>
            <AppText variant="supporting" tone="secondary" numberOfLines={3} style={{ fontSize: 13, lineHeight: 18 }}>
              {t('nutrition.mealPlanBody')}
            </AppText>
          </View>
        </View>
        <View style={{ flexDirection: 'row', gap: spacing[2], marginTop: spacing[4] }}>
          <AppButton label={t('nutrition.openMealPlan')} size="sm" onPress={() => router.push('/nutrition/meal-planner')} style={{ flex: 1.3 }} />
          <AppButton label="Shopping list" size="sm" variant="outline" icon={ShoppingBasket} onPress={() => router.push('/nutrition/shopping-list')} style={{ flex: 1 }} />
        </View>
      </AppCard>

      <SectionHeader title={t('nutrition.quickLinks')} style={{ marginBottom: spacing[3] }} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: spacing[6] }}>
        {TOOLS.map((tool) => (
          <PressableScale
            key={tool.label}
            onPress={() => router.push(tool.href as never)}
            accessibilityRole="button"
            accessibilityLabel={tool.label}
            style={{
              width: '47.8%',
              flexGrow: 1,
              minHeight: 60,
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              paddingHorizontal: 10,
              paddingVertical: 8,
              borderRadius: 16,
              borderWidth: 1,
              borderColor: colors.border,
              backgroundColor: colors.surface,
            }}
          >
            <View
              style={{
                width: 32,
                height: 32,
                borderRadius: 11,
                backgroundColor: colors.surfaceSecondary,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <AppIcon icon={tool.icon} size={16} color={colors.primary} />
            </View>
            <AppText variant="label" weight="semibold" style={{ flex: 1, fontSize: 12.5, lineHeight: 17 }} numberOfLines={2}>
              {tool.label}
            </AppText>
          </PressableScale>
        ))}
      </View>

      <AppText variant="caption" tone="muted" align="center" style={{ marginBottom: spacing[4] }}>
        Nutrition values are demonstration estimates unless verified. Not medical advice.
      </AppText>

      <BottomSheet
        visible={dateSheetOpen}
        onClose={() => setDateSheetOpen(false)}
        title="Select date"
        subtitle="View your diary for another day"
        scroll={false}
      >
        <View style={{ paddingBottom: spacing[3] }}>
          <DateStrip
            selectedDate={selectedDate}
            onSelectDate={(date) => {
              setSelectedDate(date);
              setDateSheetOpen(false);
            }}
            weekStartsOn={preferences.weekStartsOn}
            completionByDate={completionByDate}
          />
        </View>
      </BottomSheet>

      <BottomSheet
        visible={addSheetOpen}
        onClose={() => setAddSheetOpen(false)}
        title="Add food"
        subtitle={`Log for ${MEAL_TYPE_META[addMealType].label} · ${selectedDate === today ? 'Today' : formatDateLong(selectedDate, localeTag)}`}
      >
        <View style={{ gap: 8, paddingBottom: spacing[3] }}>
          {addOptions.map((option) => {
            const Icon = option.icon;
            if (option.featured) {
              return (
                <PressableScale
                  key={option.label}
                  onPress={() => {
                    setAddSheetOpen(false);
                    option.onPress();
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={option.label}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 12,
                    padding: 14,
                    borderRadius: 20,
                    backgroundColor: isDark && !isRamadan ? colors.primary : colors.deepEmerald,
                  }}
                >
                  <View
                    style={{
                      width: 42,
                      height: 42,
                      borderRadius: 14,
                      backgroundColor: 'rgba(255,255,255,0.12)',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <AppIcon icon={Icon} size={21} color={colors.accent} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <AppText variant="cardTitle" weight="bold" color={colors.onFeature} style={{ fontSize: 16 }}>
                      {option.label}
                    </AppText>
                    <AppText variant="caption" color={colors.onFeatureMuted}>
                      {option.description}
                    </AppText>
                  </View>
                  <AppIcon icon={ChevronRight} size={18} color={colors.accent} />
                </PressableScale>
              );
            }
            return (
              <PressableScale
                key={option.label}
                onPress={() => {
                  setAddSheetOpen(false);
                  option.onPress();
                }}
                accessibilityRole="button"
                accessibilityLabel={option.label}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  minHeight: 58,
                  paddingHorizontal: 4,
                  paddingVertical: 8,
                  borderBottomWidth: 1,
                  borderBottomColor: colors.border,
                }}
              >
                <View
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: 13,
                    backgroundColor: colors.surfaceSecondary,
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <AppIcon icon={Icon} size={18} color={colors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <AppText variant="bodyLarge" weight="semibold" style={{ fontSize: 15, lineHeight: 20 }}>
                    {option.label}
                  </AppText>
                  <AppText variant="caption" tone="secondary">
                    {option.description}
                  </AppText>
                </View>
                <AppIcon icon={ChevronRight} size={17} color={colors.textMuted} />
              </PressableScale>
            );
          })}
        </View>
      </BottomSheet>

      <BottomSheet
        visible={Boolean(actionItem)}
        onClose={() => setActionItem(null)}
        title={actionItem?.item.name ?? 'Meal item'}
        subtitle={actionItem ? `${actionItem.item.servingLabel} · ${Math.round(actionItem.item.nutrition.calories)} kcal` : undefined}
      >
        {actionItem ? (
          <View style={{ gap: 10, paddingBottom: spacing[3] }}>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <AppButton
                label="Edit serving"
                variant="secondary"
                size="sm"
                onPress={() => {
                  const foodId = actionItem.item.foodId;
                  const mealType = actionItem.mealType;
                  setActionItem(null);
                  if (foodId) router.push(`/nutrition/food/${foodId}?mealType=${mealType}&date=${selectedDate}` as never);
                }}
                style={{ flex: 1 }}
              />
              <AppButton
                label="Duplicate"
                variant="secondary"
                size="sm"
                onPress={() => {
                  const current = actionItem;
                  setActionItem(null);
                  duplicateItem(current.item, current.mealType);
                }}
                style={{ flex: 1 }}
              />
            </View>
            <View>
              <AppText variant="dataLabel" tone="secondary" style={{ marginBottom: 8 }}>
                Move to another meal
              </AppText>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {(['breakfast', 'lunch', 'dinner', 'snack', 'suhoor', 'iftar'] as MealType[])
                  .filter((type) => type !== actionItem.mealType)
                  .map((type) => (
                    <PressableScale
                      key={type}
                      onPress={() => {
                        const current = actionItem;
                        setActionItem(null);
                        moveItem(current, type);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`Move to ${MEAL_TYPE_META[type].label}`}
                      style={{
                        minHeight: 38,
                        paddingHorizontal: 12,
                        borderRadius: radii.pill,
                        backgroundColor: colors.surfaceSecondary,
                        justifyContent: 'center',
                      }}
                    >
                      <AppText variant="label" weight="semibold">
                        {MEAL_TYPE_META[type].label}
                      </AppText>
                    </PressableScale>
                  ))}
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <AppButton
                label="Favourite"
                icon={Heart}
                variant="outline"
                size="sm"
                onPress={() => {
                  if (!actionItem.item.foodId) {
                    toast.showToast('Custom items cannot be favourited yet.', { variant: 'info' });
                    return;
                  }
                  toggleFavorite.mutate(actionItem.item.foodId, {
                    onSuccess: (favorites) =>
                      toast.showToast(
                        favorites.includes(actionItem.item.foodId!) ? 'Added to favourites' : 'Removed from favourites',
                        { variant: 'success' },
                      ),
                  });
                  setActionItem(null);
                }}
                style={{ flex: 1 }}
              />
              <AppButton
                label="Remove"
                variant="danger"
                size="sm"
                onPress={() => {
                  const current = actionItem;
                  setActionItem(null);
                  handleRemove(current.mealId, current.item, current.mealType);
                }}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        ) : null}
      </BottomSheet>
    </AppScreen>
  );
}
