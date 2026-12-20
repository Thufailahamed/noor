import { describe, expect, it } from 'vitest';
import {
  FOOD_BY_ID,
  type HydrationLog,
  type MealLog,
  type WeightLog,
} from '@sunnahfit/shared';
import {
  aggregateMeals,
  appendHydrationLog,
  calculateWeightStats,
  computeDailyNutrition,
  getHydrationTotal,
  hydrationProgress,
  macroEnergyShares,
  nutritionConsistencyPercent,
  scaleFoodServing,
  scaleNutrition,
  sumNutrition,
  upsertWeightLog,
} from '../src';

const biryani = FOOD_BY_ID['food_chicken_biryani']!;

function meal(localDate: string, mealType: MealLog['mealType'], foodId: string, index = 0): MealLog {
  const food = FOOD_BY_ID[foodId]!;
  const serving = food.servings[0]!;
  const scaled = scaleFoodServing(food, serving, 1);
  return {
    id: `meal_${localDate}_${mealType}_${index}`,
    userId: 'u1',
    localDate,
    timezone: 'UTC',
    mealType,
    loggedAt: `${localDate}T08:00:00.000Z`,
    source: 'demo',
    items: [
      {
        id: `item_${localDate}_${mealType}_${index}`,
        name: food.name,
        servingLabel: serving.label,
        quantity: 1,
        grams: scaled.grams,
        nutrition: scaled.nutrition,
        isEstimated: true,
        verificationStatus: 'demonstration',
      },
    ],
    createdAt: `${localDate}T08:00:00.000Z`,
    updatedAt: `${localDate}T08:00:00.000Z`,
  };
}

describe('serving and nutrition calculations', () => {
  it('scales per-100g values to a serving size', () => {
    const scaled = scaleNutrition({ calories: 200, proteinG: 10, carbsG: 20, fatG: 8, fiberG: 4 }, 250);
    expect(scaled.calories).toBe(500);
    expect(scaled.proteinG).toBe(25);
    expect(scaled.carbsG).toBe(50);
    expect(scaled.fatG).toBe(20);
    expect(scaled.fiberG).toBe(10);
  });

  it('scales a serving by quantity', () => {
    const one = scaleFoodServing(biryani, biryani.servings[0]!, 1);
    const half = scaleFoodServing(biryani, biryani.servings[0]!, 0.5);
    expect(one.nutrition.calories).toBe(600);
    expect(one.nutrition.proteinG).toBe(38);
    expect(half.grams).toBe(175);
    expect(half.nutrition.calories).toBe(300);
    expect(half.nutrition.proteinG).toBe(19);
  });

  it('sums nutrition across items and omits optional fields when absent', () => {
    const totals = sumNutrition([
      { nutrition: { calories: 100, proteinG: 10, carbsG: 5, fatG: 2 } },
      { nutrition: { calories: 250, proteinG: 20, carbsG: 30, fatG: 8, fiberG: 4 } },
    ]);
    expect(totals.calories).toBe(350);
    expect(totals.proteinG).toBe(30);
    expect(totals.carbsG).toBe(35);
    expect(totals.fatG).toBe(10);
    expect(totals.fiberG).toBe(4);
  });

  it('aggregates meals by meal type and totals', () => {
    const meals = [meal('2026-12-18', 'breakfast', 'food_oats_dates'), meal('2026-12-18', 'lunch', 'food_chicken_biryani')];
    const aggregate = aggregateMeals(meals);
    expect(aggregate.totals.calories).toBe(940);
    expect(aggregate.byMealType.breakfast.calories).toBe(340);
    expect(aggregate.byMealType.lunch.proteinG).toBe(38);
    expect(aggregate.byMealType.dinner.calories).toBe(0);
    expect(aggregate.mealCount).toBe(2);
    expect(aggregate.itemCount).toBe(2);
  });

  it('computes the seeded dashboard day exactly: 1340 consumed, 860 remaining, P87 C158 F42', () => {
    const meals = [
      meal('2026-12-18', 'breakfast', 'food_oats_dates', 1),
      meal('2026-12-18', 'breakfast', 'food_greek_yogurt', 2),
      meal('2026-12-18', 'lunch', 'food_chicken_biryani', 3),
      meal('2026-12-18', 'snack', 'food_chicken_shawarma', 4),
    ];
    const summary = computeDailyNutrition(meals, {
      dailyCalorieTarget: 2200,
      proteinTargetG: 150,
      carbTargetG: 250,
      fatTargetG: 67,
    });
    expect(summary.consumed.calories).toBe(1340);
    expect(summary.remainingCalories).toBe(860);
    expect(summary.overCalories).toBe(0);
    expect(summary.consumed.proteinG).toBe(87);
    expect(summary.consumed.carbsG).toBe(158);
    expect(summary.consumed.fatG).toBe(42);
    expect(summary.mealCount).toBe(4);
    expect(summary.progress.calories).toBeCloseTo(60.9, 1);
    expect(summary.progress.protein).toBeCloseTo(58, 1);
  });

  it('reports over-target calories without clamping remaining to negative', () => {
    const summary = computeDailyNutrition(
      [meal('2026-12-18', 'lunch', 'food_chicken_biryani'), meal('2026-12-18', 'dinner', 'food_chicken_mandi'), meal('2026-12-18', 'dinner', 'food_kottu', 2), meal('2026-12-18', 'snack', 'food_chicken_shawarma', 3)],
      { dailyCalorieTarget: 2000, proteinTargetG: 150, carbTargetG: 250, fatTargetG: 67 },
    );
    expect(summary.remainingCalories).toBe(0);
    expect(summary.overCalories).toBe(summary.consumed.calories - 2000);
  });

  it('calculates macro energy shares (4/4/9)', () => {
    const shares = macroEnergyShares({ calories: 0, proteinG: 100, carbsG: 100, fatG: 50 });
    expect(shares.protein + shares.carbs + shares.fat).toBe(100);
    expect(shares.protein).toBe(32);
    expect(shares.carbs).toBe(32);
    expect(shares.fat).toBe(36);
    expect(macroEnergyShares({ calories: 0, proteinG: 0, carbsG: 0, fatG: 0 })).toEqual({ protein: 0, carbs: 0, fat: 0 });
  });
});

describe('hydration and weight helpers', () => {
  it('sums hydration and computes progress with clamping', () => {
    const logs: HydrationLog[] = [
      { id: '1', userId: 'u1', amountMl: 250, localDate: '2026-12-18', timezone: 'UTC', loggedAt: '', source: 'quick_add', createdAt: '' },
      { id: '2', userId: 'u1', amountMl: 500, localDate: '2026-12-18', timezone: 'UTC', loggedAt: '', source: 'quick_add', createdAt: '' },
    ];
    expect(getHydrationTotal(logs)).toBe(750);
    expect(hydrationProgress(750, 2500)).toBe(30);
    expect(hydrationProgress(3000, 2500)).toBe(100);
    expect(hydrationProgress(0, 0)).toBe(0);
  });

  it('prevents duplicate hydration entries on retry by id', () => {
    const entry: HydrationLog = { id: 'same-id', userId: 'u1', amountMl: 250, localDate: '2026-12-18', timezone: 'UTC', loggedAt: '', source: 'quick_add', createdAt: '' };
    const once = appendHydrationLog([], entry);
    const twice = appendHydrationLog(once, entry);
    expect(once).toHaveLength(1);
    expect(twice).toHaveLength(1);
    expect(getHydrationTotal(twice)).toBe(250);
  });

  it('upserts weight per local date and keeps chronological order', () => {
    const make = (localDate: string, weightKg: number): WeightLog => ({
      id: `id_${localDate}`,
      userId: 'u1',
      weightKg,
      localDate,
      timezone: 'UTC',
      loggedAt: `${localDate}T07:00:00.000Z`,
      createdAt: `${localDate}T07:00:00.000Z`,
    });
    let logs = upsertWeightLog([], make('2026-12-16', 79.0));
    logs = upsertWeightLog(logs, make('2026-12-18', 78.4));
    logs = upsertWeightLog(logs, make('2026-12-17', 78.8));
    expect(logs.map((log) => log.localDate)).toEqual(['2026-12-16', '2026-12-17', '2026-12-18']);
    logs = upsertWeightLog(logs, make('2026-12-18', 78.1));
    expect(logs).toHaveLength(3);
    expect(logs.find((log) => log.localDate === '2026-12-18')?.weightKg).toBe(78.1);
  });

  it('calculates weight stats and target distance', () => {
    const logs: WeightLog[] = [
      { id: '1', userId: 'u1', weightKg: 80.0, localDate: '2026-11-19', timezone: 'UTC', loggedAt: '', source: undefined as never, createdAt: '' } as WeightLog,
      { id: '2', userId: 'u1', weightKg: 78.4, localDate: '2026-12-18', timezone: 'UTC', loggedAt: '', createdAt: '' },
    ];
    const stats = calculateWeightStats(logs, 74);
    expect(stats?.currentKg).toBe(78.4);
    expect(stats?.startKg).toBe(80.0);
    expect(stats?.changeKg).toBe(-1.6);
    expect(stats?.toGoalKg).toBe(4.4);
    expect(calculateWeightStats([])).toBeNull();
  });
});

describe('consistency', () => {
  it('counts tracked days in a steady 80–115% band and ignores untracked days', () => {
    const days = [
      { calories: 2000, hasData: true },
      { calories: 2200, hasData: true },
      { calories: 2500, hasData: true },
      { calories: 1000, hasData: true },
      { calories: 0, hasData: false },
    ];
    expect(nutritionConsistencyPercent(days, 2200)).toBe(75);
    expect(nutritionConsistencyPercent([{ calories: 0, hasData: false }], 2200)).toBe(0);
  });
});
