import {
  FOOD_BY_ID,
  SCANNER_SAMPLE_FOODS,
  type CreateMealInput,
  type ISODate,
  type MealType,
  type NutritionFacts,
} from '@sunnahfit/shared';
import { scaleFoodServing, sumNutrition } from '@sunnahfit/nutrition';

export interface ScannerSampleItem {
  id: string;
  foodId: string;
  name: string;
  servingLabel: string;
  grams: number;
  quantity: number;
  nutrition: NutritionFacts;
  confidence: number;
  emoji?: string;
}

export interface ScannerSampleResult {
  items: ScannerSampleItem[];
  confidence: number;
  totals: NutritionFacts;
  note: string;
  isDemo: true;
}

/** Local-only sample recognition. No image is uploaded or processed in this phase. */
export function buildScannerSampleResult(portionMultiplier = 1): ScannerSampleResult {
  const safeMultiplier = Math.max(0.25, Math.min(4, portionMultiplier));
  const items: ScannerSampleItem[] = SCANNER_SAMPLE_FOODS.flatMap((sample, index) => {
    const food = FOOD_BY_ID[sample.foodId];
    if (!food) return [];
    const serving = food.servings[0]!;
    const grams = Math.round(serving.grams * sample.quantity * safeMultiplier);
    const scaled = scaleFoodServing(food, { ...serving, grams }, 1);
    return [
      {
        id: `sample_${index + 1}_${food.id}`,
        foodId: food.id,
        name: food.name,
        servingLabel: sample.servingLabel,
        grams,
        quantity: Math.round(sample.quantity * safeMultiplier * 100) / 100,
        nutrition: scaled.nutrition,
        confidence: sample.confidence,
        emoji: food.id === 'food_chicken_biryani' ? '🍛' : '🥗',
      },
    ];
  });
  const confidence = items.length
    ? Math.round((items.reduce((sum, item) => sum + item.confidence, 0) / items.length) * 100) / 100
    : 0;
  return {
    items,
    confidence,
    totals: sumNutrition(items),
    note: 'Sample analysis — not real AI recognition. No photo was uploaded or sent to an external service.',
    isDemo: true,
  };
}

export function confidenceLabel(confidence: number): string {
  if (confidence >= 0.85) return 'High (sample)';
  if (confidence >= 0.65) return 'Medium (sample)';
  return 'Low (sample)';
}

export function buildScannerMealInput(
  items: ScannerSampleItem[],
  mealType: MealType,
  localDate: ISODate,
): CreateMealInput {
  return {
    localDate,
    mealType,
    source: 'scanner',
    items: items.map((item) => ({
      foodId: item.foodId,
      name: item.name,
      servingLabel: `${item.servingLabel} (sample portion)`,
      quantity: item.quantity,
      grams: item.grams,
      nutrition: item.nutrition,
      isEstimated: true,
      verificationStatus: 'demonstration',
      emoji: item.emoji,
    })),
  };
}

export function sampleMissingFoodItem(foodId: string): ScannerSampleItem | null {
  const food = FOOD_BY_ID[foodId];
  if (!food) return null;
  const serving = food.servings[0]!;
  const scaled = scaleFoodServing(food, serving, 1);
  return {
    id: `added_${food.id}`,
    foodId: food.id,
    name: food.name,
    servingLabel: serving.label,
    grams: scaled.grams,
    quantity: 1,
    nutrition: scaled.nutrition,
    confidence: 0.5,
    emoji: food.id === 'food_dates' ? '🌴' : '🍽️',
  };
}
