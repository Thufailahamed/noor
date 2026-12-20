import {
  clamp,
  roundTo,
  type Food,
  type FoodServing,
  type HydrationLog,
  type MealItem,
  type MealLog,
  type MealType,
  type NutritionFacts,
  type UserGoals,
  type WeightLog,
  type ISODate,
  addDays,
  diffCalendarDays,
} from '@sunnahfit/shared';

export interface ScaledFood {
  grams: number;
  nutrition: NutritionFacts;
}

/** Scales per-100g nutrition facts to an arbitrary gram amount. */
export function scaleNutrition(per100g: NutritionFacts, grams: number): NutritionFacts {
  const factor = Math.max(0, grams) / 100;
  const result: NutritionFacts = {
    calories: Math.round(per100g.calories * factor),
    proteinG: roundTo(per100g.proteinG * factor, 1),
    carbsG: roundTo(per100g.carbsG * factor, 1),
    fatG: roundTo(per100g.fatG * factor, 1),
  };
  if (per100g.fiberG != null) result.fiberG = roundTo(per100g.fiberG * factor, 1);
  if (per100g.sugarG != null) result.sugarG = roundTo(per100g.sugarG * factor, 1);
  if (per100g.sodiumMg != null) result.sodiumMg = Math.round(per100g.sodiumMg * factor);
  return result;
}

/** Scales a food by a serving option and quantity (e.g. 1.5 bowls). */
export function scaleFoodServing(food: Food, serving: FoodServing, quantity = 1): ScaledFood {
  const safeQuantity = Math.max(0, quantity);
  const grams = roundTo(serving.grams * safeQuantity, 1);
  return { grams, nutrition: scaleNutrition(food.per100g, grams) };
}

export function scaleFoodByGrams(food: Food, grams: number): ScaledFood {
  const safeGrams = Math.max(0, grams);
  return { grams: safeGrams, nutrition: scaleNutrition(food.per100g, safeGrams) };
}

export function sumNutrition(items: Array<{ nutrition: NutritionFacts }>): NutritionFacts {
  const total: Required<NutritionFacts> = {
    calories: 0,
    proteinG: 0,
    carbsG: 0,
    fatG: 0,
    fiberG: 0,
    sugarG: 0,
    sodiumMg: 0,
  };
  for (const item of items) {
    total.calories += item.nutrition.calories;
    total.proteinG += item.nutrition.proteinG;
    total.carbsG += item.nutrition.carbsG;
    total.fatG += item.nutrition.fatG;
    total.fiberG += item.nutrition.fiberG ?? 0;
    total.sugarG += item.nutrition.sugarG ?? 0;
    total.sodiumMg += item.nutrition.sodiumMg ?? 0;
  }
  return {
    calories: Math.round(total.calories),
    proteinG: roundTo(total.proteinG, 1),
    carbsG: roundTo(total.carbsG, 1),
    fatG: roundTo(total.fatG, 1),
    fiberG: roundTo(total.fiberG, 1),
    sugarG: roundTo(total.sugarG, 1),
    sodiumMg: Math.round(total.sodiumMg),
  };
}

export function sumMealItems(items: MealItem[]): NutritionFacts {
  return sumNutrition(items);
}

export interface MealAggregate {
  totals: NutritionFacts;
  byMealType: Record<MealType, NutritionFacts>;
  mealCount: number;
  itemCount: number;
}

const EMPTY_FACTS: NutritionFacts = {
  calories: 0,
  proteinG: 0,
  carbsG: 0,
  fatG: 0,
  fiberG: 0,
  sugarG: 0,
  sodiumMg: 0,
};

export function aggregateMeals(meals: MealLog[]): MealAggregate {
  const items = meals.flatMap((meal) => meal.items);
  const byMealType: Record<MealType, NutritionFacts> = {
    breakfast: { ...EMPTY_FACTS },
    lunch: { ...EMPTY_FACTS },
    dinner: { ...EMPTY_FACTS },
    snack: { ...EMPTY_FACTS },
    suhoor: { ...EMPTY_FACTS },
    iftar: { ...EMPTY_FACTS },
  };
  for (const meal of meals) {
    byMealType[meal.mealType] = sumMealItems(meal.items);
  }
  return {
    totals: sumMealItems(items),
    byMealType,
    mealCount: meals.length,
    itemCount: items.length,
  };
}

export interface DailyNutritionSummary {
  consumed: NutritionFacts;
  targets: Pick<UserGoals, 'dailyCalorieTarget' | 'proteinTargetG' | 'carbTargetG' | 'fatTargetG'>;
  remainingCalories: number;
  overCalories: number;
  progress: {
    calories: number;
    protein: number;
    carbs: number;
    fat: number;
  };
  byMealType: Record<MealType, NutritionFacts>;
  mealCount: number;
}

export function computeDailyNutrition(
  meals: MealLog[],
  targets: Pick<UserGoals, 'dailyCalorieTarget' | 'proteinTargetG' | 'carbTargetG' | 'fatTargetG'>,
): DailyNutritionSummary {
  const aggregate = aggregateMeals(meals);
  const consumed = aggregate.totals;
  const rawRemaining = targets.dailyCalorieTarget - consumed.calories;
  return {
    consumed,
    targets,
    remainingCalories: Math.max(0, rawRemaining),
    overCalories: Math.max(0, -rawRemaining),
    progress: {
      calories: clamp((consumed.calories / Math.max(1, targets.dailyCalorieTarget)) * 100, 0, 100),
      protein: clamp((consumed.proteinG / Math.max(1, targets.proteinTargetG)) * 100, 0, 100),
      carbs: clamp((consumed.carbsG / Math.max(1, targets.carbTargetG)) * 100, 0, 100),
      fat: clamp((consumed.fatG / Math.max(1, targets.fatTargetG)) * 100, 0, 100),
    },
    byMealType: aggregate.byMealType,
    mealCount: aggregate.mealCount,
  };
}

/** Macro energy shares (protein 4, carbs 4, fat 9 kcal/g). */
export function macroEnergyShares(totals: NutritionFacts): { protein: number; carbs: number; fat: number } {
  const protein = Math.max(0, totals.proteinG) * 4;
  const carbs = Math.max(0, totals.carbsG) * 4;
  const fat = Math.max(0, totals.fatG) * 9;
  const total = protein + carbs + fat;
  if (total <= 0) return { protein: 0, carbs: 0, fat: 0 };
  return {
    protein: Math.round((protein / total) * 100),
    carbs: Math.round((carbs / total) * 100),
    fat: Math.round((fat / total) * 100),
  };
}

export function getHydrationTotal(logs: HydrationLog[]): number {
  return logs.reduce((total, log) => total + Math.max(0, log.amountMl), 0);
}

export function hydrationProgress(currentMl: number, targetMl: number): number {
  if (targetMl <= 0) return 0;
  return clamp((currentMl / targetMl) * 100, 0, 100);
}

/**
 * Adds a hydration entry with idempotency by id. Re-submitting the same id
 * (e.g. an offline retry) does not duplicate the amount.
 */
export function appendHydrationLog(logs: HydrationLog[], entry: HydrationLog): HydrationLog[] {
  if (logs.some((log) => log.id === entry.id)) return logs;
  return [...logs, entry];
}

/**
 * Inserts or replaces the weight entry for a local calendar date.
 * Keeps logs ordered oldest → newest.
 */
export function upsertWeightLog(logs: WeightLog[], entry: WeightLog): WeightLog[] {
  const next = logs.filter((log) => log.localDate !== entry.localDate);
  next.push(entry);
  return next.sort((a, b) => a.localDate.localeCompare(b.localDate));
}

export function filterLogsByDays<T extends { localDate: ISODate }>(
  logs: T[],
  endDate: ISODate,
  days: number | 'all',
): T[] {
  if (days === 'all') return [...logs];
  const start = addDays(endDate, -(days - 1));
  return logs.filter((log) => log.localDate >= start && log.localDate <= endDate);
}

export interface WeightStats {
  currentKg: number;
  startKg: number;
  changeKg: number;
  changePercent: number;
  toGoalKg?: number;
  entries: number;
}

export function calculateWeightStats(logs: WeightLog[], targetKg?: number): WeightStats | null {
  if (logs.length === 0) return null;
  const sorted = [...logs].sort((a, b) => a.localDate.localeCompare(b.localDate));
  const start = sorted[0]!;
  const current = sorted[sorted.length - 1]!;
  const change = roundTo(current.weightKg - start.weightKg, 1);
  return {
    currentKg: current.weightKg,
    startKg: start.weightKg,
    changeKg: change,
    changePercent: roundTo((change / start.weightKg) * 100, 1),
    toGoalKg: targetKg != null ? roundTo(current.weightKg - targetKg, 1) : undefined,
    entries: sorted.length,
  };
}

/** Percentage of tracked days whose calories sit in a steady 80–115% target band. */
export function nutritionConsistencyPercent(
  days: Array<{ calories: number; hasData: boolean }>,
  targetCalories: number,
): number {
  const tracked = days.filter((day) => day.hasData && day.calories > 0);
  if (tracked.length === 0 || targetCalories <= 0) return 0;
  const steady = tracked.filter(
    (day) => day.calories >= targetCalories * 0.8 && day.calories <= targetCalories * 1.15,
  ).length;
  return Math.round((steady / tracked.length) * 100);
}

export function averageDailyCalories(
  days: Array<{ calories: number; hasData: boolean }>,
): number {
  const tracked = days.filter((day) => day.hasData && day.calories > 0);
  if (!tracked.length) return 0;
  return Math.round(tracked.reduce((total, day) => total + day.calories, 0) / tracked.length);
}

export function daysBetween(from: ISODate, to: ISODate): number {
  return diffCalendarDays(from, to);
}
