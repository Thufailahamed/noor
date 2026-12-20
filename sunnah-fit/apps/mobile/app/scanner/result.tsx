import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import {
  ArrowLeft,
  ChevronRight,
  Minus,
  Plus,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react-native';
import {
  FOOD_CATALOG,
  MEAL_TYPE_META,
  toISODate,
  type MealType,
} from '@sunnahfit/shared';
import { sumNutrition } from '@sunnahfit/nutrition';
import { useTheme } from '@/theme';
import { photos } from '@/assets/registry';
import { useAddMeal } from '@/hooks/queries';
import { useAppStore } from '@/stores/useAppStore';
import { useToast } from '@/providers/ToastProvider';
import { useHaptics } from '@/hooks/useHaptics';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import {
  buildScannerMealInput,
  buildScannerSampleResult,
  confidenceLabel,
  sampleMissingFoodItem,
  type ScannerSampleItem,
} from '@/services/scannerService';
import { AppScreen } from '@/components/ui/AppScreen';
import { AppText } from '@/components/ui/AppText';
import { AppButton } from '@/components/ui/AppButton';
import { Badge, Chip } from '@/components/ui/Badge';
import { AppIcon } from '@/components/ui/AppIcon';
import { AppImage } from '@/components/ui/AppImage';
import { FoodPhoto } from '@/components/ui/Photo';
import { PressableScale } from '@/components/ui/PressableScale';
import { BottomSheet } from '@/components/feedback/BottomSheet';
import { ScanBeam } from '@/components/animations';
import { FoodItem } from '@/components/cards/FoodItem';

const MEAL_TYPES: MealType[] = ['breakfast', 'lunch', 'dinner', 'snack', 'suhoor', 'iftar'];
const PHOTO_HEIGHT = 330;
const ANALYSIS_STEPS = ['Detecting foods…', 'Estimating portions…', 'Checking nutrition…'];

export default function ScannerResultScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ uri?: string; sample?: string; mode?: string; description?: string }>();
  const { colors, nutrition, spacing, radii } = useTheme();
  const toast = useToast();
  const haptics = useHaptics();
  const reducedMotion = useReducedMotion();
  const addMeal = useAddMeal();
  const ramadanMode = useAppStore((state) => state.preferences.ramadanModeEnabled);
  const [scanning, setScanning] = useState(true);
  const [analysisStep, setAnalysisStep] = useState(0);
  const [portion, setPortion] = useState(1);
  const [removedBaseIds, setRemovedBaseIds] = useState<string[]>([]);
  const [addedItems, setAddedItems] = useState<ScannerSampleItem[]>([]);
  const [mealType, setMealType] = useState<MealType>(ramadanMode ? 'suhoor' : 'lunch');
  const [sheetMode, setSheetMode] = useState<'ingredients' | 'missing' | null>(null);

  useEffect(() => {
    const total = reducedMotion ? 260 : 900;
    const stepTimers = reducedMotion
      ? []
      : [
          setTimeout(() => setAnalysisStep(1), 300),
          setTimeout(() => setAnalysisStep(2), 600),
        ];
    const timer = setTimeout(() => setScanning(false), total);
    return () => {
      clearTimeout(timer);
      stepTimers.forEach(clearTimeout);
    };
  }, [reducedMotion]);

  const items = useMemo(
    () => [
      ...buildScannerSampleResult(portion).items.filter((item) => !removedBaseIds.includes(item.id)),
      ...addedItems,
    ],
    [addedItems, portion, removedBaseIds],
  );

  const totals = useMemo(() => sumNutrition(items), [items]);
  const confidence = useMemo(() => {
    if (items.length === 0) return 0;
    return Math.round((items.reduce((sum, item) => sum + item.confidence, 0) / items.length) * 100) / 100;
  }, [items]);

  const primaryItem = items[0];
  const mealLabel = MEAL_TYPE_META[mealType].label;

  const changePortion = (next: number) => {
    const clamped = Math.min(2, Math.max(0.5, Math.round(next * 2) / 2));
    if (clamped === portion) return;
    haptics.light();
    setPortion(clamped);
  };

  const removeItem = (id: string) => {
    haptics.light();
    if (id.startsWith('added_')) {
      setAddedItems((current) => current.filter((item) => item.id !== id));
    } else {
      setRemovedBaseIds((current) => (current.includes(id) ? current : [...current, id]));
    }
  };

  const addMissingFood = (foodId: string) => {
    const item = sampleMissingFoodItem(foodId);
    if (!item) return;
    if (items.some((existing) => existing.foodId === item.foodId)) {
      toast.showToast('That food is already in the sample analysis.', { variant: 'info' });
      return;
    }
    setAddedItems((current) => [...current, item]);
    setSheetMode(null);
    haptics.selection();
  };

  const confirm = () => {
    if (items.length === 0) {
      toast.showToast('Add at least one food before confirming.', { variant: 'error' });
      return;
    }
    const date = toISODate(new Date());
    addMeal.mutate(buildScannerMealInput(items, mealType, date), {
      onSuccess: () => {
        haptics.success();
        toast.showToast('Sample meal added to your diary', { variant: 'success' });
        router.replace('/nutrition');
      },
      onError: (error) => {
        haptics.error();
        toast.showToast(error instanceof Error ? error.message : 'Could not save the sample meal.', { variant: 'error' });
      },
    });
  };

  const availableToAdd = FOOD_CATALOG.filter((food) => !items.some((item) => item.foodId === food.id));
  const photoSource = params.uri ? { uri: params.uri } : photos.foodBiryani;
  const modeLabel =
    params.mode === 'barcode'
      ? 'Barcode mode'
      : params.mode === 'label'
        ? 'Nutrition label mode'
        : params.mode === 'text'
          ? 'Text description mode'
          : 'Food mode';
  const portionServingLabel = primaryItem
    ? portion === 1
      ? `${primaryItem.servingLabel} (${primaryItem.grams} g)`
      : `${primaryItem.servingLabel} × ${portion} (${primaryItem.grams} g)`
    : 'No items';

  return (
    <AppScreen
      padded={false}
      edges={[]}
      scroll
      contentContainerStyle={{ paddingBottom: 24 }}
      footer={
        <View style={{ gap: 8 }}>
          <AppButton
            label={addMeal.isPending ? 'Saving meal…' : 'Save meal'}
            size="lg"
            onPress={confirm}
            loading={addMeal.isPending}
            disabled={scanning || items.length === 0}
            accessibilityLabel="Save meal"
          />
          <AppText variant="caption" tone="muted" align="center" style={{ fontSize: 11 }}>
            Adds sample foods to today’s local diary · {mealLabel}
          </AppText>
        </View>
      }
    >
      <View style={{ height: PHOTO_HEIGHT, width: '100%', backgroundColor: colors.featureDark }}>
        <AppImage
          source={photoSource}
          style={StyleSheet.absoluteFill}
          contentFit="cover"
          contentPosition="center"
          transition={200}
          priority="high"
          accessibilityLabel="Sample meal photograph of chicken biryani"
        />
        <LinearGradient
          colors={['rgba(3, 14, 10, 0.5)', 'rgba(3, 14, 10, 0.05)', 'rgba(3, 14, 10, 0.28)']}
          locations={[0, 0.35, 1]}
          style={StyleSheet.absoluteFill}
          pointerEvents="none"
        />

        <View
          style={{
            position: 'absolute',
            top: insets.top + 8,
            left: 16,
            right: 16,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <PressableScale
            onPress={() => {
              haptics.light();
              router.back();
            }}
            accessibilityRole="button"
            accessibilityLabel="Back"
            pressedScale={0.92}
            style={{
              width: 44,
              height: 44,
              borderRadius: 22,
              backgroundColor: 'rgba(255,255,255,0.94)',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <AppIcon icon={ArrowLeft} size={20} color="#101512" strokeWidth={2.2} />
          </PressableScale>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              paddingHorizontal: 10,
              paddingVertical: 6,
              borderRadius: 999,
              backgroundColor: 'rgba(4, 20, 15, 0.62)',
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.18)',
            }}
          >
            <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: colors.accent }} />
            <AppText variant="caption" weight="semibold" color="#F5F8F6" style={{ fontSize: 11 }}>
              Sample analysis
            </AppText>
          </View>
        </View>

        {scanning ? (
          <>
            <ScanBeam height={PHOTO_HEIGHT} />
            <View
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 54,
                alignItems: 'center',
              }}
            >
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 8,
                  backgroundColor: 'rgba(4, 20, 15, 0.82)',
                  paddingHorizontal: 14,
                  paddingVertical: 9,
                  borderRadius: 999,
                  borderWidth: 1,
                  borderColor: 'rgba(199,247,106,0.3)',
                }}
              >
                <Sparkles size={14} color={colors.accent} />
                <AppText variant="caption" weight="semibold" color="#F5F8F6">
                  {ANALYSIS_STEPS[analysisStep]}
                </AppText>
              </View>
            </View>
          </>
        ) : null}
      </View>

      <View
        style={{
          marginTop: -28,
          borderTopLeftRadius: 28,
          borderTopRightRadius: 28,
          backgroundColor: colors.background,
          paddingHorizontal: 20,
          paddingTop: 22,
          paddingBottom: 12,
          minHeight: 520,
        }}
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 2 }}>
          <AppText variant="screenTitle" weight="extrabold" style={{ fontSize: 29, lineHeight: 35, letterSpacing: -0.9 }}>
            Review meal
          </AppText>
          <AppText variant="caption" tone="muted">
            {modeLabel}
          </AppText>
        </View>

        {scanning ? (
          <View style={{ paddingTop: 22, gap: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary }} />
              </View>
              <AppText variant="cardTitle" weight="bold">
                {ANALYSIS_STEPS[analysisStep]}
              </AppText>
            </View>
            <View style={{ height: 1, backgroundColor: colors.border }} />
            <View style={{ gap: 12 }}>
              <View style={{ height: 16, width: '68%', borderRadius: 8, backgroundColor: colors.surfaceSecondary }} />
              <View style={{ height: 54, width: '100%', borderRadius: 16, backgroundColor: colors.surfaceSecondary }} />
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <View style={{ height: 64, flex: 1.3, borderRadius: 16, backgroundColor: colors.surfaceSecondary }} />
                <View style={{ height: 64, flex: 1, borderRadius: 16, backgroundColor: colors.surfaceSecondary }} />
                <View style={{ height: 64, flex: 1, borderRadius: 16, backgroundColor: colors.surfaceSecondary }} />
              </View>
              <View style={{ height: 52, width: '100%', borderRadius: 16, backgroundColor: colors.surfaceSecondary }} />
            </View>
            <AppText variant="caption" tone="muted" style={{ marginTop: 4 }}>
              Short sample analysis · no photo is uploaded or sent anywhere.
            </AppText>
          </View>
        ) : (
          <>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6, flexWrap: 'wrap' }}>
              <AppText variant="cardTitle" weight="bold" numberOfLines={1} style={{ flexShrink: 1, fontSize: 19, lineHeight: 24 }}>
                {primaryItem?.name ?? 'No items selected'}
              </AppText>
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 4,
                  backgroundColor: colors.accent,
                  paddingHorizontal: 9,
                  paddingVertical: 4,
                  borderRadius: 999,
                }}
              >
                <Sparkles size={12} color={colors.onAccent} />
                <AppText variant="caption" weight="bold" color={colors.onAccent} style={{ fontSize: 11, lineHeight: 14 }}>
                  Estimated
                </AppText>
              </View>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 5, marginBottom: 14, flexWrap: 'wrap' }}>
              <ShieldAlert size={13} color={colors.gold} />
              <AppText variant="caption" tone="secondary" style={{ fontSize: 11.5, lineHeight: 16 }}>
                Sample analysis — not real AI recognition · {confidenceLabel(confidence)} · no photo uploaded
              </AppText>
            </View>
            {params.description ? (
              <AppText variant="caption" tone="secondary" style={{ marginBottom: 10 }}>
                Your description: “{params.description}”
              </AppText>
            ) : null}

            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
                paddingVertical: 12,
                borderTopWidth: 1,
                borderBottomWidth: 1,
                borderColor: colors.border,
                marginBottom: 16,
              }}
            >
              <AppText variant="bodyLarge" weight="medium" style={{ fontSize: 15 }}>
                Portion
              </AppText>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <PressableScale
                  onPress={() => changePortion(portion - 0.5)}
                  disabled={portion <= 0.5}
                  accessibilityRole="button"
                  accessibilityLabel="Decrease portion"
                  accessibilityState={{ disabled: portion <= 0.5 }}
                  hitSlop={6}
                  pressedScale={0.9}
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 16,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: colors.surface,
                    alignItems: 'center',
                    justifyContent: 'center',
                    opacity: portion <= 0.5 ? 0.35 : 1,
                  }}
                >
                  <AppIcon icon={Minus} size={15} color={colors.textPrimary} strokeWidth={2.2} />
                </PressableScale>
                <AppText variant="dataLabel" weight="semibold" tabular style={{ minWidth: 118, textAlign: 'center', fontSize: 13.5 }}>
                  {portionServingLabel}
                </AppText>
                <PressableScale
                  onPress={() => changePortion(portion + 0.5)}
                  disabled={portion >= 2}
                  accessibilityRole="button"
                  accessibilityLabel="Increase portion"
                  accessibilityState={{ disabled: portion >= 2 }}
                  hitSlop={6}
                  pressedScale={0.9}
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: 16,
                    borderWidth: 1,
                    borderColor: colors.border,
                    backgroundColor: colors.surface,
                    alignItems: 'center',
                    justifyContent: 'center',
                    opacity: portion >= 2 ? 0.35 : 1,
                  }}
                >
                  <AppIcon icon={Plus} size={15} color={colors.textPrimary} strokeWidth={2.2} />
                </PressableScale>
              </View>
            </View>

            <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 16 }}>
              <View style={{ paddingRight: 14, minWidth: 104 }}>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 5 }}>
                  <AppText variant="display" weight="extrabold" tabular style={{ fontSize: 38, lineHeight: 43, letterSpacing: -1.4 }}>
                    {Math.round(totals.calories)}
                  </AppText>
                  <AppText variant="supporting" weight="medium" tone="secondary" style={{ fontSize: 13 }}>
                    kcal
                  </AppText>
                </View>
                <AppText variant="caption" tone="muted" style={{ fontSize: 11, marginTop: -2 }}>
                  total estimate
                </AppText>
              </View>
              <View style={{ width: 1, alignSelf: 'stretch', backgroundColor: colors.border, marginVertical: 4 }} />
              {[
                { label: 'Protein', value: totals.proteinG, color: nutrition.protein },
                { label: 'Carbs', value: totals.carbsG, color: nutrition.carbohydrates },
                { label: 'Fat', value: totals.fatG, color: nutrition.fat },
              ].map((macro, index) => (
                <View
                  key={macro.label}
                  style={{
                    flex: 1,
                    alignItems: 'center',
                    paddingLeft: 10,
                    borderLeftWidth: index === 0 ? 0 : 1,
                    borderLeftColor: colors.border,
                  }}
                >
                  <AppText variant="section" weight="extrabold" color={macro.color} tabular style={{ fontSize: 19, lineHeight: 24 }}>
                    {Math.round(macro.value)}g
                  </AppText>
                  <AppText variant="caption" weight="medium" tone="secondary" style={{ fontSize: 11.5, marginTop: 1 }}>
                    {macro.label}
                  </AppText>
                </View>
              ))}
            </View>

            <PressableScale
              onPress={() => {
                haptics.light();
                setSheetMode('ingredients');
              }}
              accessibilityRole="button"
              accessibilityLabel={`Edit ingredients, ${items.length} item${items.length === 1 ? '' : 's'}`}
              pressedScale={0.985}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
                minHeight: 52,
                paddingHorizontal: 14,
                borderRadius: 16,
                borderWidth: 1,
                borderColor: colors.border,
                backgroundColor: colors.surface,
                marginBottom: 12,
              }}
            >
              <Sparkles size={17} color={colors.primary} />
              <View style={{ flex: 1 }}>
                <AppText variant="bodyLarge" weight="semibold" style={{ fontSize: 15, lineHeight: 20 }}>
                  Edit ingredients
                </AppText>
                <AppText variant="caption" tone="secondary" style={{ fontSize: 11.5 }}>
                  {items.length === 0
                    ? 'No items yet · add a missing item'
                    : items.length === 1
                      ? primaryItem?.name
                      : `${items.length} items · ${items.map((item) => item.name).join(', ')}`}
                </AppText>
              </View>
              <AppIcon icon={ChevronRight} size={18} color={colors.textMuted} />
            </PressableScale>

            {items.length === 0 ? (
              <AppText variant="caption" tone="danger" align="center" style={{ marginBottom: 8 }}>
                All sample items were removed. Add a missing item to continue.
              </AppText>
            ) : null}

            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginTop: 2 }}>
              <AppText variant="caption" tone="muted" style={{ fontSize: 11.5 }}>
                Adding to {mealLabel} · {items.length} item{items.length === 1 ? '' : 's'} · portion ×{portion}
              </AppText>
              <PressableScale
                onPress={() => setSheetMode('ingredients')}
                accessibilityRole="button"
                accessibilityLabel="Change meal and ingredients"
                style={{ minHeight: 32, paddingHorizontal: 6, justifyContent: 'center' }}
              >
                <AppText variant="caption" weight="semibold" color={colors.primary}>
                  Change
                </AppText>
              </PressableScale>
            </View>
          </>
        )}
      </View>

      <BottomSheet
        visible={sheetMode !== null}
        onClose={() => setSheetMode(null)}
        title={sheetMode === 'missing' ? 'Add missing item' : 'Edit ingredients'}
        subtitle={
          sheetMode === 'missing'
            ? 'Choose a demonstration food to add to this sample analysis.'
            : 'Remove items, add missing foods and choose which meal to log.'
        }
        footer={
          sheetMode === 'ingredients' ? (
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <AppButton
                label="Add missing item"
                icon={Plus}
                variant="secondary"
                onPress={() => setSheetMode('missing')}
                style={{ flex: 1 }}
              />
              <AppButton label="Done" onPress={() => setSheetMode(null)} style={{ flex: 1 }} />
            </View>
          ) : undefined
        }
      >
        {sheetMode === 'missing' ? (
          <View style={{ paddingBottom: spacing[2] }}>
            {availableToAdd.length === 0 ? (
              <AppText variant="supporting" tone="secondary">
                All sample foods are already included.
              </AppText>
            ) : (
              availableToAdd.map((food) => (
                <FoodItem key={food.id} food={food} onPress={() => addMissingFood(food.id)} />
              ))
            )}
          </View>
        ) : (
          <View style={{ gap: 14, paddingBottom: spacing[2] }}>
            {items.length === 0 ? (
              <AppText variant="supporting" tone="secondary">
                No items in this analysis yet. Use Add missing item below.
              </AppText>
            ) : (
              items.map((item) => (
                <View key={item.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <FoodPhoto foodId={item.foodId} size={48} radius={13} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <AppText variant="bodyLarge" weight="semibold" numberOfLines={1} style={{ fontSize: 15 }}>
                      {item.name}
                    </AppText>
                    <AppText variant="caption" tone="secondary">
                      {item.servingLabel} · {item.grams} g · {Math.round(item.nutrition.calories)} kcal
                    </AppText>
                  </View>
                  <PressableScale
                    onPress={() => removeItem(item.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`Remove ${item.name}`}
                    style={{
                      width: 36,
                      height: 36,
                      borderRadius: 18,
                      backgroundColor: colors.surfaceSecondary,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <AppIcon icon={Trash2} size={16} color={colors.error} />
                  </PressableScale>
                </View>
              ))
            )}
            <View style={{ borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 14 }}>
              <AppText variant="dataLabel" weight="semibold" style={{ marginBottom: 8 }}>
                Add to meal
              </AppText>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {MEAL_TYPES.map((type) => (
                  <Chip
                    key={type}
                    label={MEAL_TYPE_META[type].label}
                    selected={mealType === type}
                    onPress={() => {
                      haptics.selection();
                      setMealType(type);
                    }}
                  />
                ))}
              </View>
            </View>
            {items.length > 0 ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Badge label={`${items.length} item${items.length === 1 ? '' : 's'}`} tone="demo" />
                <Badge label="Sample estimate" tone="demo" />
                <AppText variant="caption" tone="muted" style={{ fontSize: 11 }}>
                  {Math.round(totals.calories)} kcal total
                </AppText>
              </View>
            ) : null}
          </View>
        )}
      </BottomSheet>
    </AppScreen>
  );
}
