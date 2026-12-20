import { Hono } from 'hono';
import { and, asc, desc, eq, gte, inArray, like, lte, or, sql } from 'drizzle-orm';
import {
  customFoods,
  foodServings,
  foods,
  hydrationLogs,
  mealItems,
  mealLogs,
  mealPlans,
  recipeIngredients,
  recipes,
  type SunnahDatabase,
} from '@sunnahfit/database';
import {
  getRecentDates,
  roundTo,
  toISODate,
  type Food,
  type NutritionFacts,
} from '@sunnahfit/shared';
import { computeDailyNutrition } from '@sunnahfit/nutrition';
import {
  createMealSchema,
  customFoodSchema,
  dateQuerySchema,
  foodQuerySchema,
  hydrationCreateSchema,
} from '@sunnahfit/validation';
import { ApiError, created, isoDateOrToday, ok, paginationMeta, parseJson, parseQuery } from '../http';
import type { AppEnv } from '../env';
import { getDb, requireAuth } from '../auth';
import {
  rowToFood,
  rowToHydrationLog,
  rowToMealLog,
} from '../mappers';
import {
  loadGoals,
  loadHydrationForDate,
  loadMealsForDate,
  loadProfile,
} from '../services/dashboard';

export const foodsRoute = new Hono<AppEnv>();
foodsRoute.use('*', requireAuth);

foodsRoute.get('/', async (c) => {
  const query = parseQuery(c, foodQuerySchema);
  const db = getDb(c.env);
  const conditions = [];
  if (query.q) {
    const pattern = `%${query.q}%`;
    conditions.push(or(like(foods.name, pattern), like(foods.cuisine, pattern), like(foods.category, pattern)));
  }
  if (query.category) conditions.push(eq(foods.category, query.category));
  if (query.cuisine) conditions.push(eq(foods.cuisine, query.cuisine));
  const whereClause = conditions.length ? and(...conditions) : undefined;
  const [rows, countRows] = await Promise.all([
    db.select().from(foods).where(whereClause).orderBy(asc(foods.name)).limit(query.limit).offset(query.offset).all(),
    db.select({ count: sql<number>`count(*)` }).from(foods).where(whereClause).all(),
  ]);
  const ids = rows.map((row) => row.id);
  const servings = ids.length ? await db.select().from(foodServings).where(inArray(foodServings.foodId, ids)).all() : [];
  const byFood = new Map<string, typeof servings>();
  for (const serving of servings) {
    const list = byFood.get(serving.foodId) ?? [];
    list.push(serving);
    byFood.set(serving.foodId, list);
  }
  return ok(
    c,
    rows.map((row) => rowToFood(row, byFood.get(row.id) ?? [])),
    paginationMeta(Number(countRows[0]?.count ?? 0), query.limit, query.offset),
  );
});

foodsRoute.post('/custom', async (c) => {
  const input = await parseJson(c, customFoodSchema);
  const db = getDb(c.env);
  const userId = c.get('userId');
  const now = Date.now();
  const id = crypto.randomUUID();
  await db
    .insert(customFoods)
    .values({
      id,
      userId,
      name: input.name,
      servingLabel: input.servingLabel,
      servingGrams: input.servingGrams,
      calories: input.perServing.calories,
      proteinG: input.perServing.proteinG,
      carbsG: input.perServing.carbsG,
      fatG: input.perServing.fatG,
      fiberG: input.perServing.fiberG ?? null,
      category: input.category ?? 'Custom',
      cuisine: input.cuisine ?? 'Custom',
      createdAt: now,
      updatedAt: now,
    })
    .run();
  const factor = 100 / input.servingGrams;
  const per100g: NutritionFacts = {
    calories: roundTo(input.perServing.calories * factor, 4),
    proteinG: roundTo(input.perServing.proteinG * factor, 4),
    carbsG: roundTo(input.perServing.carbsG * factor, 4),
    fatG: roundTo(input.perServing.fatG * factor, 4),
    ...(input.perServing.fiberG != null ? { fiberG: roundTo(input.perServing.fiberG * factor, 4) } : {}),
  };
  const food: Food = {
    id,
    name: input.name,
    category: input.category ?? 'Custom',
    cuisine: input.cuisine ?? 'Custom',
    halalStatus: 'halal',
    verificationStatus: 'estimated',
    servingLabel: input.servingLabel,
    servingGrams: input.servingGrams,
    per100g,
    servings: [{ id: `${id}_srv_1`, label: input.servingLabel, grams: input.servingGrams, isDefault: true }],
    tags: ['custom'],
    isCustom: true,
  };
  return created(c, food);
});

foodsRoute.get('/:id', async (c) => {
  const db = getDb(c.env);
  const rows = await db.select().from(foods).where(eq(foods.id, c.req.param('id'))).limit(1).all();
  const row = rows[0];
  if (!row) throw new ApiError(404, 'FOOD_NOT_FOUND', 'Food not found.');
  const servings = await db.select().from(foodServings).where(eq(foodServings.foodId, row.id)).all();
  return ok(c, rowToFood(row, servings));
});

async function loadMealById(db: SunnahDatabase, userId: string, mealId: string) {
  const logs = await db
    .select()
    .from(mealLogs)
    .where(and(eq(mealLogs.id, mealId), eq(mealLogs.userId, userId)))
    .limit(1)
    .all();
  const log = logs[0];
  if (!log) return null;
  const items = await db.select().from(mealItems).where(eq(mealItems.mealLogId, log.id)).all();
  return rowToMealLog(log, items);
}

export const mealsRoute = new Hono<AppEnv>();
mealsRoute.use('*', requireAuth);

mealsRoute.get('/', async (c) => {
  const query = parseQuery(c, dateQuerySchema);
  const date = isoDateOrToday(query.localDate);
  return ok(c, await loadMealsForDate(getDb(c.env), c.get('userId'), date));
});

mealsRoute.post('/', async (c) => {
  const input = await parseJson(c, createMealSchema);
  const db = getDb(c.env);
  const userId = c.get('userId');
  const profile = await loadProfile(db, userId);
  const now = Date.now();
  const mealId = crypto.randomUUID();
  const loggedAt = input.loggedAt ? new Date(input.loggedAt).getTime() : now;
  const timezone = input.timezone ?? profile?.timezone ?? 'UTC';
  const safeLoggedAt = Number.isFinite(loggedAt) ? loggedAt : now;
  await db
    .insert(mealLogs)
    .values({
      id: mealId,
      userId,
      localDate: input.localDate,
      timezone,
      mealType: input.mealType,
      loggedAt: safeLoggedAt,
      source: input.source ?? 'manual',
      notes: null,
      createdAt: now,
      updatedAt: now,
    })
    .run();
  const itemValues = input.items.map((item) => ({
    id: crypto.randomUUID(),
    mealLogId: mealId,
    foodId: item.foodId ?? null,
    customFoodId: null,
    recipeId: null,
    nameSnapshot: item.name,
    servingLabel: item.servingLabel,
    quantity: item.quantity,
    grams: item.grams,
    calories: item.nutrition.calories,
    proteinG: item.nutrition.proteinG,
    carbsG: item.nutrition.carbsG,
    fatG: item.nutrition.fatG,
    fiberG: item.nutrition.fiberG ?? null,
    sugarG: item.nutrition.sugarG ?? null,
    sodiumMg: item.nutrition.sodiumMg ?? null,
    emoji: item.emoji ?? null,
    isEstimated: item.isEstimated ?? item.verificationStatus !== 'verified',
    verificationStatus: item.verificationStatus ?? 'demonstration',
    createdAt: now,
    updatedAt: now,
  }));
  // D1 allows at most 100 bound parameters per statement; 21 columns × 4 rows = 84.
  for (let index = 0; index < itemValues.length; index += 4) {
    await db.insert(mealItems).values(itemValues.slice(index, index + 4)).run();
  }
  const meal = await loadMealById(db, userId, mealId);
  return created(c, meal);
});

mealsRoute.delete('/:id', async (c) => {
  const db = getDb(c.env);
  const userId = c.get('userId');
  const mealId = c.req.param('id');
  const existing = await db
    .select({ id: mealLogs.id })
    .from(mealLogs)
    .where(and(eq(mealLogs.id, mealId), eq(mealLogs.userId, userId)))
    .limit(1)
    .all();
  if (!existing[0]) throw new ApiError(404, 'MEAL_NOT_FOUND', 'Meal not found.');
  await db.delete(mealLogs).where(and(eq(mealLogs.id, mealId), eq(mealLogs.userId, userId))).run();
  return ok(c, { deleted: true });
});

export const nutritionRoute = new Hono<AppEnv>();
nutritionRoute.use('*', requireAuth);

nutritionRoute.get('/', async (c) => {
  const query = parseQuery(c, dateQuerySchema);
  const date = isoDateOrToday(query.localDate);
  const db = getDb(c.env);
  const [meals, goals] = await Promise.all([
    loadMealsForDate(db, c.get('userId'), date),
    loadGoals(db, c.get('userId')),
  ]);
  const summary = computeDailyNutrition(meals, goals);
  return ok(c, { date, ...summary });
});

nutritionRoute.get('/report', async (c) => {
  const db = getDb(c.env);
  const userId = c.get('userId');
  const today = toISODate(new Date());
  const days = Math.min(90, Math.max(1, Number(c.req.query('days') ?? 7) || 7));
  const dates = getRecentDates(today, days);
  const [goals, logs] = await Promise.all([
    loadGoals(db, userId),
    db
      .select()
      .from(mealLogs)
      .where(and(eq(mealLogs.userId, userId), gte(mealLogs.localDate, dates[0]!), lte(mealLogs.localDate, today)))
      .all(),
  ]);
  const ids = logs.map((log) => log.id);
  const items = ids.length ? await db.select().from(mealItems).where(inArray(mealItems.mealLogId, ids)).all() : [];
  const itemsByMeal = new Map<string, typeof items>();
  for (const item of items) {
    const list = itemsByMeal.get(item.mealLogId) ?? [];
    list.push(item);
    itemsByMeal.set(item.mealLogId, list);
  }
  const report = dates.map((date) => {
    const dayMeals = logs
      .filter((log) => log.localDate === date)
      .map((log) => rowToMealLog(log, itemsByMeal.get(log.id) ?? []));
    const summary = computeDailyNutrition(dayMeals, goals);
    return {
      date,
      hasData: dayMeals.length > 0,
      consumed: summary.consumed,
      targets: summary.targets,
      remainingCalories: summary.remainingCalories,
    };
  });
  return ok(c, report);
});

export const hydrationRoute = new Hono<AppEnv>();
hydrationRoute.use('*', requireAuth);

hydrationRoute.get('/', async (c) => {
  const query = parseQuery(c, dateQuerySchema);
  return ok(c, await loadHydrationForDate(getDb(c.env), c.get('userId'), isoDateOrToday(query.localDate)));
});

hydrationRoute.post('/', async (c) => {
  const input = await parseJson(c, hydrationCreateSchema);
  const db = getDb(c.env);
  const userId = c.get('userId');
  const profile = await loadProfile(db, userId);
  const now = Date.now();
  const loggedAt = input.loggedAt ? new Date(input.loggedAt).getTime() : now;
  const id = crypto.randomUUID();
  await db
    .insert(hydrationLogs)
    .values({
      id,
      userId,
      amountMl: input.amountMl,
      localDate: input.localDate,
      timezone: input.timezone ?? profile?.timezone ?? 'UTC',
      loggedAt: Number.isFinite(loggedAt) ? loggedAt : now,
      source: input.source ?? 'quick_add',
      createdAt: now,
      updatedAt: now,
    })
    .run();
  const rows = await db.select().from(hydrationLogs).where(eq(hydrationLogs.id, id)).limit(1).all();
  return created(c, rowToHydrationLog(rows[0]!));
});

hydrationRoute.delete('/:id', async (c) => {
  const db = getDb(c.env);
  const userId = c.get('userId');
  const id = c.req.param('id');
  const existing = await db
    .select({ id: hydrationLogs.id })
    .from(hydrationLogs)
    .where(and(eq(hydrationLogs.id, id), eq(hydrationLogs.userId, userId)))
    .limit(1)
    .all();
  if (!existing[0]) throw new ApiError(404, 'HYDRATION_LOG_NOT_FOUND', 'Hydration entry not found.');
  await db.delete(hydrationLogs).where(and(eq(hydrationLogs.id, id), eq(hydrationLogs.userId, userId))).run();
  return ok(c, { deleted: true });
});

export const recipesRoute = new Hono<AppEnv>();
recipesRoute.use('*', requireAuth);

recipesRoute.get('/', async (c) => {
  const db = getDb(c.env);
  const rows = await db.select().from(recipes).orderBy(asc(recipes.name)).all();
  const ids = rows.map((row) => row.id);
  const ingredients = ids.length ? await db.select().from(recipeIngredients).where(inArray(recipeIngredients.recipeId, ids)).all() : [];
  const byRecipe = new Map<string, typeof ingredients>();
  for (const ingredient of ingredients) {
    const list = byRecipe.get(ingredient.recipeId) ?? [];
    list.push(ingredient);
    byRecipe.set(ingredient.recipeId, list);
  }
  return ok(
    c,
    rows.map((row) => ({
      ...row,
      createdAt: new Date(row.createdAt).toISOString(),
      updatedAt: new Date(row.updatedAt).toISOString(),
      ingredients: byRecipe.get(row.id) ?? [],
    })),
  );
});

export const mealPlansRoute = new Hono<AppEnv>();
mealPlansRoute.use('*', requireAuth);

mealPlansRoute.get('/', async (c) => {
  const db = getDb(c.env);
  const rows = await db
    .select()
    .from(mealPlans)
    .where(eq(mealPlans.isTemplate, true))
    .orderBy(desc(mealPlans.createdAt))
    .all();
  return ok(
    c,
    rows.map((row) => ({
      ...row,
      createdAt: new Date(row.createdAt).toISOString(),
      updatedAt: new Date(row.updatedAt).toISOString(),
    })),
  );
});
