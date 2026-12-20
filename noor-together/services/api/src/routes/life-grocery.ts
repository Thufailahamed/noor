/** Phase 8.1 — Intelligent Grocery Assistant, ingredient quantity engine API, meal recommendations and leftover planning. */
import {
  aggregateIngredients, buildGroceryList, buildMealPrepPlan, classifyProduct, convertQuantity, ingredientKey, normalizeItemName,
  parseIngredientLine, recommendWeeklyMeals, replaceSuggestedMeal, roundQuantity, scaleIngredientsForServings, suggestIngredientReuse,
  unitDefinitions, ingredientDensities, addDaysIso, type IngredientLine, type MealRecommendationPreferences, type RecipeCandidate,
} from '@noor-together/life';
import {
  lifeGroceryGenerateSchema, lifeLeftoverCreateSchema, lifeLeftoverUpdateSchema, lifeMealAcceptSchema, lifeMealPreferencesSchema,
  lifeMealRecommendSchema, lifeMealReplaceSchema, lifeMealPlanEntryCreateSchema,
} from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { all, first, run, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { emitLifeEvent } from '../lib/intelligent-life';
import { ensureDefaultShoppingList, ensureFinancePrefs, parseJson, timeZoneOf, todayFor } from '../lib/life';
import { register } from '../lib/router';

interface RecipeFull {
  id: string; title: string; description: string | null; cover_art_key: string | null; prep_minutes: number; cook_minutes: number;
  servings: number; cuisine: string | null; meal_slots: string; dietary_tags: string; allergens: string; visibility: string;
  owner_id: string | null; couple_id: string | null; source_attribution: string | null;
}

function recipeVisible(r: { visibility: string; couple_id?: string | null; owner_id?: string | null }, coupleId: string, userId: string): boolean {
  if (r.visibility === 'system') return true;
  if (r.visibility === 'couple' && r.couple_id === coupleId) return true;
  return r.owner_id === userId && (r.couple_id === coupleId || r.couple_id === null);
}

async function loadVisibleRecipes(env: Env, coupleId: string, userId: string): Promise<Array<RecipeFull & { ingredients: Array<{ name: string; quantity: number | null; unit: string | null; category: string | null }> }>> {
  const rows = await all<RecipeFull>(env, "SELECT * FROM recipes WHERE deleted_at IS NULL AND status='published' AND (visibility='system' OR (visibility='couple' AND couple_id=?) OR owner_id=?) ORDER BY title LIMIT 300", coupleId, userId);
  const out = [];
  for (const r of rows) {
    if (!recipeVisible(r, coupleId, userId)) continue;
    const ings = await all<{ name: string; quantity_milli: number | null; unit: string | null; category: string | null }>(env, 'SELECT name,quantity_milli,unit,category FROM recipe_ingredients WHERE recipe_id=? ORDER BY position', r.id);
    out.push({ ...r, ingredients: ings.map((i) => ({ name: i.name, quantity: i.quantity_milli === null ? null : i.quantity_milli / 1000, unit: i.unit, category: i.category })) });
  }
  return out;
}

async function recipeFull(env: Env, id: string, coupleId: string, userId: string) {
  const r = await first<RecipeFull>(env, 'SELECT * FROM recipes WHERE id=? AND deleted_at IS NULL', id);
  if (!r || !recipeVisible(r, coupleId, userId) || r.visibility === 'private' && r.owner_id !== userId) return null;
  const ings = await all<{ name: string; quantity_milli: number | null; unit: string | null; category: string | null }>(env, 'SELECT name,quantity_milli,unit,category FROM recipe_ingredients WHERE recipe_id=? ORDER BY position', id);
  return { ...r, ingredients: ings.map((i) => ({ name: i.name, quantity: i.quantity_milli === null ? null : i.quantity_milli / 1000, unit: i.unit, category: i.category })) };
}

async function ensureMealPrefs(env: Env, userId: string, coupleId: string) {
  let row = await first<Record<string, unknown>>(env, 'SELECT * FROM meal_recommendation_preferences WHERE user_id=?', userId);
  if (row) return row;
  const now = Date.now();
  await run(env, `INSERT OR IGNORE INTO meal_recommendation_preferences (user_id,couple_id,servings,updated_at) VALUES (?,?,2,?)`, userId, coupleId, now);
  row = await first<Record<string, unknown>>(env, 'SELECT * FROM meal_recommendation_preferences WHERE user_id=?', userId);
  return row!;
}

function mealPrefsDto(row: Record<string, unknown>) {
  return {
    cuisines: parseJson<string[]>(row.cuisines as string, []), dietary: parseJson<string[]>(row.dietary as string, []),
    allergies: parseJson<string[]>(row.allergies as string, []), maxPrepMinutes: row.max_prep_minutes === null || row.max_prep_minutes === undefined ? null : Number(row.max_prep_minutes),
    maxCostPerServingMinor: row.max_cost_per_serving_minor === null || row.max_cost_per_serving_minor === undefined ? null : Number(row.max_cost_per_serving_minor),
    servings: Number(row.servings ?? 2), pantryPriority: Boolean(row.pantry_priority), strictDietary: Boolean(row.strict_dietary),
    ramadanMode: Boolean(row.ramadan_mode), varietyWindowDays: Number(row.variety_window_days ?? 7), slotPreferences: parseJson<string[]>(row.slot_preferences as string, []),
    updatedAt: row.updated_at,
  };
}

function preferencesFromDto(dto: ReturnType<typeof mealPrefsDto>): MealRecommendationPreferences {
  return {
    cuisines: dto.cuisines, dietary: dto.dietary, allergies: dto.allergies, maxPrepMinutes: dto.maxPrepMinutes,
    maxCostPerServingMinor: dto.maxCostPerServingMinor, servings: dto.servings, pantryNames: [], favoriteIds: [],
    recentlyPreparedIds: [], varietyWindowDays: dto.varietyWindowDays, strictDietary: dto.strictDietary,
    ramadanMode: dto.ramadanMode, mealSlots: dto.slotPreferences,
  };
}

async function candidateRecipes(env: Env, coupleId: string, userId: string, preferences: MealRecommendationPreferences, today: string): Promise<{ candidates: RecipeCandidate[]; preferences: MealRecommendationPreferences }> {
  const recipes = await loadVisibleRecipes(env, coupleId, userId);
  const favorites = await all<{ recipe_id: string }>(env, 'SELECT recipe_id FROM life_recipe_favorites WHERE user_id=?', userId);
  const favSet = new Set(favorites.map((f) => f.recipe_id));
  const prepared = await all<{ recipe_id: string | null; day: string }>(env, 'SELECT recipe_id,MAX(day) AS day FROM meal_plan_entries WHERE couple_id=? AND recipe_id IS NOT NULL AND (visibility=\'shared\' OR created_by=?) GROUP BY recipe_id', coupleId, userId);
  const lastPrepared = new Map(prepared.filter((p) => p.recipe_id).map((p) => [p.recipe_id!, p.day]));
  const pantry = await all<{ name: string }>(env, 'SELECT name FROM pantry_items WHERE couple_id=? AND deleted_at IS NULL LIMIT 200', coupleId);
  const candidates: RecipeCandidate[] = [];
  for (const r of recipes) {
    const last = lastPrepared.get(r.id);
    let daysAgo: number | null = null;
    if (last) daysAgo = Math.max(0, Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${last}T00:00:00Z`)) / 86_400_000));
    candidates.push({
      id: r.id, title: r.title, cuisine: r.cuisine, mealSlots: parseJson<string[]>(r.meal_slots, []), dietaryTags: parseJson<string[]>(r.dietary_tags, []),
      allergens: parseJson<string[]>(r.allergens, []), ingredients: r.ingredients.map((i) => ({ name: i.name, category: i.category })),
      prepMinutes: r.prep_minutes, cookMinutes: r.cook_minutes, servings: r.servings, favorite: favSet.has(r.id), lastPreparedDaysAgo: daysAgo,
    });
  }
  return {
    candidates,
    preferences: { ...preferences, pantryNames: pantry.map((p) => p.name), favoriteIds: [...favSet], recentlyPreparedIds: prepared.filter((p) => p.recipe_id && p.day >= addDaysIso(today, -preferences.varietyWindowDays)).map((p) => p.recipe_id!) },
  };
}

export function lifeGroceryRoutes(app: Hono<AppEnv>) {
  /* ---------------------------------------------------------------- Ingredient dictionary ------ */
  register(app, { method: 'get', path: '/life/ingredients', summary: 'Structured ingredient dictionary, unit dimensions and conversion metadata', auth: 'user' }, requireUser, async (c) => {
    const q = validate(z.object({ q: z.string().max(80).optional(), limit: z.coerce.number().int().min(1).max(200).default(100) }), c.req.query());
    const where = ["status='published'"]; const args: unknown[] = [];
    if (q.q) { where.push('(name LIKE ? OR normalized_name LIKE ?)'); args.push(`%${q.q.toLowerCase()}%`, `%${q.q.toLowerCase()}%`); }
    const rows = await all<Record<string, unknown>>(c.env, `SELECT id,name,normalized_name,category,default_unit,density_g_per_ml,aliases,notes FROM ingredient_dictionary WHERE ${where.join(' AND ')} ORDER BY name LIMIT ?`, ...args, q.limit);
    return c.json({
      items: rows.map((r) => ({ id: r.id, name: r.name, normalizedName: r.normalized_name, category: r.category, defaultUnit: r.default_unit, densityGPerMl: r.density_g_per_ml, aliases: parseJson(r.aliases as string, []), notes: r.notes })),
      units: unitDefinitions,
      conversions: await all(c.env, 'SELECT from_unit,to_unit,factor,dimension,ingredient_name,source,note FROM ingredient_unit_conversions ORDER BY dimension,from_unit LIMIT 200'),
      densityTable: Object.entries(ingredientDensities).map(([name, density]) => ({ name, densityGPerMl: density })),
      roundingRules: { 'g/ml': 'nearest whole', 'kg/L': '2 decimals', 'cup/tbsp/tsp': 'nearest 0.25', count: 'nearest 0.5', custom: '2 decimals' },
      notice: 'Only compatible units are combined. Mass and volume are bridged only for ingredients with a documented reliable density. Verify all allergen and dietary information yourself.',
    });
  });

  register(app, { method: 'post', path: '/life/ingredients/convert', summary: 'Convert a quantity between compatible units with documented rounding', auth: 'user', body: z.object({ quantity: z.number().min(0).max(100000), fromUnit: z.string().max(30), toUnit: z.string().max(30), ingredientName: z.string().max(100).optional(), allowDensity: z.boolean().optional() }) }, requireUser, async (c) => {
    const input = await readBody(c, z.object({ quantity: z.number().min(0).max(100000), fromUnit: z.string().max(30), toUnit: z.string().max(30), ingredientName: z.string().max(100).optional(), allowDensity: z.boolean().optional() }));
    const result = convertQuantity(input.quantity, input.fromUnit, input.toUnit, input.ingredientName, { allowDensity: input.allowDensity });
    return c.json({ ...result, rounded: result.ok && result.quantity !== null ? roundQuantity(result.quantity, result.unit) : null, display: result.ok && result.quantity !== null ? `${roundQuantity(result.quantity, result.unit)} ${result.unit ?? ''}`.trim() : null });
  });

  register(app, { method: 'post', path: '/life/ingredients/parse-lines', summary: 'Parse simple ingredient text lines deterministically', auth: 'user', body: z.object({ lines: z.array(z.string().max(300)).min(1).max(80) }) }, requireUser, async (c) => {
    const input = await readBody(c, z.object({ lines: z.array(z.string().max(300)).min(1).max(80) }));
    const parsed = input.lines.map(parseIngredientLine).filter((x): x is NonNullable<typeof x> => Boolean(x));
    const aggregated = aggregateIngredients(parsed);
    return c.json({ parsed, aggregated: aggregated.items, incompatible: aggregated.incompatible });
  });

  /* ---------------------------------------------------------------- Grocery assistant ------ */
  register(app, { method: 'post', path: '/life/grocery/generate', summary: 'Preview a deduplicated grocery list from planned recipes with unit aggregation and confirmed-only pantry deduction', auth: 'couple', body: lifeGroceryGenerateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeGroceryGenerateSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId'); const tz = await timeZoneOf(env, userId);
    const days = Math.round((Date.parse(`${input.to}T00:00:00Z`) - Date.parse(`${input.from}T00:00:00Z`)) / 86_400_000);
    if (days < 0 || days > 62) throw new ApiError(400, 'validation_failed', 'Choose a range of up to 62 days');
    const meals = await all<{ id: string; day: string; meal: string; title: string; recipe_id: string | null; servings: number; visibility: string; created_by: string | null }>(env,
      "SELECT id,day,meal,title,recipe_id,servings,visibility,created_by FROM meal_plan_entries WHERE couple_id=? AND day>=? AND day<=? AND status<>'skipped' AND (visibility='shared' OR created_by=?) ORDER BY day, meal", coupleId, input.from, input.to, userId);
    if (!meals.length) throw new ApiError(400, 'nothing_to_generate', 'No meals were planned in this range');
    const lines: IngredientLine[] = []; const recipeIds: string[] = []; const unscaledMeals: string[] = [];
    for (const meal of meals) {
      if (!meal.recipe_id) continue;
      const recipe = await recipeFull(env, meal.recipe_id, coupleId, userId);
      if (!recipe) continue;
      recipeIds.push(recipe.id);
      const scaled = scaleIngredientsForServings(recipe.ingredients.map((i) => ({ name: i.name, quantity: i.quantity, unit: i.unit, category: i.category, recipeId: recipe.id })), recipe.servings, meal.servings);
      lines.push(...scaled);
    }
    if (!lines.length) throw new ApiError(400, 'nothing_to_generate', 'The planned meals have no linked recipes with ingredients');
    let listId = input.listId;
    let list: { id: string; name: string } | null = null;
    if (listId) {
      list = await first<{ id: string; name: string }>(env, "SELECT id,name FROM shopping_lists WHERE id=? AND couple_id=? AND deleted_at IS NULL AND status='active' AND (kind='shared' OR owner_id=?)", listId, coupleId, userId);
      if (!list) throw new ApiError(404, 'not_found', 'That shopping list is not available');
    } else {
      list = await ensureDefaultShoppingList(env, coupleId, tz); listId = list.id;
    }
    const existingRows = await all<{ name: string; unit: string | null; checked: number }>(env, 'SELECT name,unit,checked FROM shopping_list_items WHERE list_id=? AND couple_id=? AND deleted_at IS NULL', listId, coupleId);
    const existing = existingRows.map((e) => ({ name: e.name, unit: e.unit, checked: Boolean(e.checked) }));
    const pantry = await all<{ id: string; name: string; quantity: number | null; unit: string | null; category: string | null; minimum_quantity: number | null; expires_on: string | null }>(env, 'SELECT id,name,quantity,unit,category,minimum_quantity,expires_on FROM pantry_items WHERE couple_id=? AND deleted_at IS NULL ORDER BY name', coupleId);
    const finance = await ensureFinancePrefs(env, userId);
    const currency = input.currency ?? finance.displayCurrency;
    const generation = buildGroceryList({
      ingredients: lines, existing, pantry: pantry.map((p) => ({ id: p.id, name: p.name, quantity: p.quantity, unit: p.unit, category: p.category, minimumQuantity: p.minimum_quantity, expiresOn: p.expires_on })),
      confirmedPantryIds: input.pantryConfirmedIds ?? [], currency,
    });
    const recordId = uid(); const now = Date.now();
    const draft = {
      ...generation, mealCount: meals.length, mealsWithRecipes: new Set(recipeIds).size, sourceMeals: meals.map((m) => ({ id: m.id, day: m.day, meal: m.meal, title: m.title, recipeId: m.recipe_id, servings: m.servings })),
      currency, generatedAt: now, notice: 'Review this preview before confirming. Nothing is purchased or added until you confirm.',
    };
    await run(env, `INSERT INTO grocery_generation_records (id,couple_id,user_id,source_meal_from,source_meal_to,source_recipe_ids,list_id,status,draft,pantry_confirmed_ids,duplicates_skipped,estimated_total_minor,currency,created_at)
      VALUES (?,?,?,?,?,?,?,'preview',?,?,?,?,?,?)`,
      recordId, coupleId, userId, input.from, input.to, JSON.stringify([...new Set(recipeIds)]), listId, JSON.stringify(draft),
      JSON.stringify(input.pantryConfirmedIds ?? []), generation.duplicatesSkipped.length, generation.estimatedTotalMinor, currency, now);
    return c.json({ ...draft, recordId, listId, listName: list.name, status: 'preview', pantryNeedsConfirmation: generation.pantry.needsConfirmation, requiresConfirmation: true }, 201);
  });

  register(app, { method: 'post', path: '/life/grocery/generate/:recordId/confirm', summary: 'Confirm a grocery preview and add verified items to the shopping list. Pantry deductions are applied only for confirmed pantry rows.', auth: 'couple', body: z.object({ items: z.array(z.object({ name: z.string().trim().min(1).max(160), quantity: z.number().min(0).max(100000).nullable().optional(), unit: z.string().trim().max(30).nullable().optional(), category: z.string().trim().max(40).optional(), estimatedPriceMinor: z.number().int().min(0).max(1_000_000_000_000).nullable().optional() })).max(200).optional() }).optional() }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, z.object({ items: z.array(z.object({ name: z.string().trim().min(1).max(160), quantity: z.number().min(0).max(100000).nullable().optional(), unit: z.string().trim().max(30).nullable().optional(), category: z.string().trim().max(40).optional(), estimatedPriceMinor: z.number().int().min(0).max(1_000_000_000_000).nullable().optional() })).max(200).optional() })).catch(() => ({ items: undefined }));
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const record = await first<Record<string, unknown>>(env, 'SELECT * FROM grocery_generation_records WHERE id=? AND couple_id=?', c.req.param('recordId')!, coupleId);
    if (!record) throw notFound();
    if (record.user_id !== userId && record.status === 'preview') throw new ApiError(403, 'forbidden', 'Only the person who generated this preview can confirm it');
    if (record.status === 'confirmed') return c.json({ duplicate: true, recordId: record.id, listId: record.list_id, added: 0, message: 'This grocery preview was already confirmed.' });
    if (record.status !== 'preview') throw new ApiError(409, 'invalid_state', 'This grocery preview is no longer open');
    const draft = parseJson<{ items: Array<Record<string, unknown>>; pantry?: { deductions?: Array<Record<string, unknown>> } }>(record.draft as string, { items: [], pantry: {} });
    const list = await first<{ id: string; name: string; kind: string; owner_id: string | null }>(env, 'SELECT id,name,kind,owner_id FROM shopping_lists WHERE id=? AND couple_id=? AND deleted_at IS NULL AND status=\'active\'', record.list_id, coupleId);
    if (!list) throw new ApiError(404, 'list_not_found', 'The target shopping list no longer exists');
    if (list.kind === 'personal' && list.owner_id !== userId) throw new ApiError(403, 'forbidden', 'Not your personal list');
    const existing = await all<{ name: string }>(env, 'SELECT name FROM shopping_list_items WHERE list_id=? AND couple_id=? AND deleted_at IS NULL', list.id, coupleId);
    const existingKeys = new Set(existing.map((e) => ingredientKey(e.name)));
    const sourceItems = input.items ?? draft.items.map((i) => ({ name: String(i.name), quantity: typeof i.quantity === 'number' ? i.quantity : null, unit: i.unit ? String(i.unit) : null, category: typeof i.category === 'string' ? i.category : undefined, estimatedPriceMinor: typeof i.estimatedPriceMinor === 'number' ? i.estimatedPriceMinor : null }));
    const created: Array<Record<string, unknown>> = []; const skipped: string[] = []; const now = Date.now();
    let maxPos = (await first<{ p: number | null }>(env, 'SELECT MAX(position) AS p FROM shopping_list_items WHERE list_id=?', list.id))?.p ?? -1;
    for (const item of sourceItems) {
      const key = ingredientKey(item.name);
      if (existingKeys.has(key)) { skipped.push(item.name); continue; }
      existingKeys.add(key);
      const id = uid();
      const category = item.category || classifyProduct(item.name);
      await run(env, `INSERT INTO shopping_list_items (id,list_id,couple_id,name,normalized_name,category,quantity,unit,estimated_price_minor,currency,position,source,source_ref,created_by,updated_by,created_at,updated_at,version)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,'recipe',?,?,?,?,?,1)`,
        id, list.id, coupleId, item.name.trim(), normalizeItemName(item.name), category, item.quantity ?? null, item.unit ?? null,
        item.estimatedPriceMinor ?? null, draft && typeof (record as Record<string, unknown>).currency === 'string' ? record.currency : null,
        ++maxPos, record.id, userId, userId, now, now);
      created.push({ id, name: item.name.trim(), quantity: item.quantity ?? null, unit: item.unit ?? null, category, estimatedPriceMinor: item.estimatedPriceMinor ?? null });
      await publish(env, coupleId, 'shopping.item.added', userId, { itemId: id, listId: list.id });
    }
    // Apply pantry deduction exactly once for explicitly confirmed pantry rows.
    let pantryUpdated = 0;
    for (const ded of draft.pantry?.deductions ?? []) {
      if (typeof ded.pantryId !== 'string' || typeof ded.remainingPantry !== 'number') continue;
      const res = await run(env, 'UPDATE pantry_items SET quantity=?, updated_by=?, updated_at=?, version=version+1 WHERE id=? AND couple_id=? AND deleted_at IS NULL', ded.remainingPantry, userId, now, ded.pantryId, coupleId);
      if (res.meta.changes) pantryUpdated++;
    }
    const estimatedTotal = created.reduce((a, i) => a + (typeof i.estimatedPriceMinor === 'number' ? i.estimatedPriceMinor : 0), 0);
    await run(env, "UPDATE grocery_generation_records SET status='confirmed', added_count=?, duplicates_skipped=?, confirmed_at=? WHERE id=?", created.length, skipped.length, now, record.id);
    await publish(env, coupleId, 'grocery.list.generated', userId, { recordId: String(record.id), listId: list.id, added: created.length });
    await publish(env, coupleId, 'shopping.list.updated', userId, { listId: list.id });
    return c.json({ recordId: record.id, listId: list.id, listName: list.name, added: created.length, items: created, skippedDuplicates: skipped, pantryUpdated, estimatedTotalMinor: estimatedTotal, status: 'confirmed' }, 201);
  });

  register(app, { method: 'get', path: '/life/grocery/records', summary: 'Grocery generation preview and confirmation history', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<Record<string, unknown>>(c.env, 'SELECT id,source_meal_from,source_meal_to,list_id,status,duplicates_skipped,added_count,estimated_total_minor,currency,created_at,confirmed_at FROM grocery_generation_records WHERE couple_id=? ORDER BY created_at DESC LIMIT 30', c.get('coupleId'));
    return c.json({ items: rows });
  });

  register(app, { method: 'get', path: '/life/grocery/records/:id', summary: 'One grocery generation preview', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await first<Record<string, unknown>>(c.env, 'SELECT * FROM grocery_generation_records WHERE id=? AND couple_id=?', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    if (row.status === 'preview' && row.user_id !== c.get('userId')) throw notFound();
    return c.json({ id: row.id, status: row.status, listId: row.list_id, draft: parseJson(row.draft as string, {}), createdAt: row.created_at, confirmedAt: row.confirmed_at });
  });

  /* ---------------------------------------------------------------- Meal recommendation engine ------ */
  register(app, { method: 'get', path: '/life/meal-preferences', summary: 'Your deterministic meal recommendation preferences', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    return c.json(mealPrefsDto(await ensureMealPrefs(c.env, c.get('userId'), c.get('coupleId'))));
  });

  register(app, { method: 'put', path: '/life/meal-preferences', summary: 'Update cuisines, dietary preferences, allergies, time, budget, servings and Ramadan mode', auth: 'couple', body: lifeMealPreferencesSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeMealPreferencesSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const current = await ensureMealPrefs(env, userId, coupleId);
    const dto = mealPrefsDto(current);
    await run(env, `UPDATE meal_recommendation_preferences SET cuisines=?, dietary=?, allergies=?, max_prep_minutes=?, max_cost_per_serving_minor=?, servings=?, pantry_priority=?, strict_dietary=?, ramadan_mode=?, variety_window_days=?, slot_preferences=?, updated_at=? WHERE user_id=?`,
      JSON.stringify(input.cuisines ?? dto.cuisines), JSON.stringify(input.dietary ?? dto.dietary), JSON.stringify(input.allergies ?? dto.allergies),
      input.maxPrepMinutes !== undefined ? input.maxPrepMinutes : dto.maxPrepMinutes, input.maxCostPerServingMinor !== undefined ? input.maxCostPerServingMinor : dto.maxCostPerServingMinor,
      input.servings ?? dto.servings, (input.pantryPriority ?? dto.pantryPriority) ? 1 : 0, (input.strictDietary ?? dto.strictDietary) ? 1 : 0,
      (input.ramadanMode ?? dto.ramadanMode) ? 1 : 0, input.varietyWindowDays ?? dto.varietyWindowDays, JSON.stringify(input.slotPreferences ?? dto.slotPreferences), Date.now(), userId);
    return c.json(mealPrefsDto(await ensureMealPrefs(env, userId, coupleId)));
  });

  register(app, { method: 'post', path: '/life/meals/recommendations', summary: 'Generate deterministic weekly meal suggestions from preferences, pantry, favourites, recent meals and variety. No LLM or medical claims.', auth: 'couple', body: lifeMealRecommendSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeMealRecommendSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const { date: today } = await todayFor(env, userId);
    const weekStart = input.weekStart ?? today;
    const stored = mealPrefsDto(await ensureMealPrefs(env, userId, coupleId));
    const override = input.preferencesOverride;
    const mergedPrefs = {
      ...preferencesFromDto(stored),
      ...(override?.cuisines ? { cuisines: override.cuisines } : {}), ...(override?.dietary ? { dietary: override.dietary } : {}),
      ...(override?.allergies ? { allergies: override.allergies } : {}), ...(override?.maxPrepMinutes !== undefined ? { maxPrepMinutes: override.maxPrepMinutes } : {}),
      ...(override?.maxCostPerServingMinor !== undefined ? { maxCostPerServingMinor: override.maxCostPerServingMinor } : {}),
      ...(override?.servings ? { servings: override.servings } : {}), ...(override?.varietyWindowDays !== undefined ? { varietyWindowDays: override.varietyWindowDays } : {}),
      ...(override?.strictDietary !== undefined ? { strictDietary: override.strictDietary } : {}), ...(override?.ramadanMode !== undefined ? { ramadanMode: override.ramadanMode } : {}),
      ...(override?.slotPreferences ? { mealSlots: override.slotPreferences } : {}),
    };
    const { candidates, preferences } = await candidateRecipes(env, coupleId, userId, mergedPrefs, today);
    if (!candidates.length) throw new ApiError(400, 'no_recipes', 'No recipes are available yet');
    const result = recommendWeeklyMeals({ weekStart, days: input.days ?? 7, recipes: candidates, preferences, seed: input.seed ?? 0, excludeRecipeIds: input.excludeRecipeIds });
    const runId = uid(); const now = Date.now();
    await run(env, `INSERT INTO meal_recommendation_runs (id,couple_id,user_id,week_start,status,suggestions,filtered,preferences_snapshot,created_at) VALUES (?,?,?,?,'suggested',?,?,?,?)`,
      runId, coupleId, userId, weekStart, JSON.stringify(result.suggestions), JSON.stringify(result.filtered), JSON.stringify(result.preferences), now);
    return c.json({ runId, ...result, prefsUsed: stored, note: 'Suggestions are not saved to your meal plan until you accept them individually.' }, 201);
  });

  register(app, { method: 'post', path: '/life/meals/recommendations/replace', summary: 'Replace a single suggested meal with the next best eligible recipe', auth: 'couple', body: lifeMealReplaceSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeMealReplaceSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const { date: today } = await todayFor(env, userId);
    const stored = mealPrefsDto(await ensureMealPrefs(env, userId, coupleId));
    const { candidates, preferences } = await candidateRecipes(env, coupleId, userId, preferencesFromDto(stored), today);
    const replacement = replaceSuggestedMeal({
      weekStart: today, day: input.day, slot: input.slot, replaceRecipeId: input.replaceRecipeId ?? null,
      currentSuggestions: input.currentSuggestions.map((s) => ({ ...s, warnings: s.warnings ?? [] })), recipes: candidates, preferences,
    });
    if (!replacement) throw new ApiError(404, 'no_alternative', 'No alternative recipe matched your current preferences');
    return c.json({ suggestion: replacement, disclaimer: 'Not medical or nutritional advice. Verify ingredients and allergens yourself.' });
  });

  register(app, { method: 'post', path: '/life/meals/recommendations/accept', summary: 'Add selected meal suggestions to the shared meal plan', auth: 'couple', body: lifeMealAcceptSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeMealAcceptSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const runRow = await first<{ id: string; status: string; suggestions: string }>(env, 'SELECT id,status,suggestions FROM meal_recommendation_runs WHERE id=? AND couple_id=?', input.runId, coupleId);
    if (!runRow) throw notFound();
    const now = Date.now(); const created: Array<Record<string, unknown>> = [];
    for (const suggestion of input.suggestions) {
      const recipe = await recipeFull(env, suggestion.recipeId, coupleId, userId);
      if (!recipe) throw new ApiError(400, 'invalid_recipe', 'One of the selected recipes is not available');
      const id = uid(); const servings = suggestion.servings ?? recipe.servings;
      await run(env, `INSERT INTO meal_plan_entries (id,couple_id,day,meal,custom_meal,title,notes,recipe_id,servings,assigned_to,guest_count,created_by,created_at,updated_at,leftover_plan,prep_tasks,status,visibility,version)
        VALUES (?,?,?,?,NULL,?,NULL,?,?,NULL,0,?,?,?,NULL,'[]','planned','shared',1)`,
        id, coupleId, suggestion.day, suggestion.meal, recipe.title, recipe.id, servings, userId, now, now);
      created.push({ mealEntryId: id, day: suggestion.day, meal: suggestion.meal, recipeId: recipe.id, title: recipe.title, servings });
      await publish(env, coupleId, 'meal.plan.updated', userId, { mealId: id, day: suggestion.day });
      await emitLifeEvent(env, { type: 'meal.plan.updated', coupleId, aggregateType: 'meal_plan_entry', aggregateId: id, actorId: userId, ownerId: userId, scope: 'shared', visibility: 'shared', payload: { mealEntryId: id, day: suggestion.day, meal: suggestion.meal, title: recipe.title, recipeId: recipe.id, servings, visibility: 'shared', ingredientCount: recipe.ingredients.length } });
    }
    const totalSuggestions = parseJson<unknown[]>(runRow.suggestions, []).length;
    const status = input.suggestions.length >= totalSuggestions ? 'accepted' : 'partially_accepted';
    await run(env, 'UPDATE meal_recommendation_runs SET status=? WHERE id=?', status, runRow.id);
    await publish(env, coupleId, 'meal.suggestion.accepted', userId, { runId: runRow.id, accepted: created.length });
    return c.json({ runId: runRow.id, status, createdMeals: created }, 201);
  });

  /* ---------------------------------------------------------------- Leftover & meal prep planner ------ */
  register(app, { method: 'get', path: '/life/leftovers', summary: 'Leftovers and freezer inventory you recorded manually', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ status: z.string().max(20).optional(), location: z.enum(['fridge', 'freezer', 'pantry', 'other']).optional() }), c.req.query());
    const where = ['couple_id=?', 'deleted_at IS NULL', "(visibility='shared' OR owner_id=?)"]; const args: unknown[] = [c.get('coupleId'), c.get('userId')];
    if (q.status) { where.push('status=?'); args.push(q.status); }
    if (q.location) { where.push('storage_location=?'); args.push(q.location); }
    const rows = await all<Record<string, unknown>>(c.env, `SELECT * FROM leftover_items WHERE ${where.join(' AND ')} ORDER BY COALESCE(use_by,'9999-12-31') LIMIT 100`, ...args);
    return c.json({ items: rows.map(leftoverDto), notice: 'Storage and use-by dates are entered by you. NOOR Together does not verify food safety or shelf life.' });
  });

  register(app, { method: 'post', path: '/life/leftovers', summary: 'Record a leftover or freezer portion manually (optionally linked to a planned meal)', auth: 'couple', body: lifeLeftoverCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeLeftoverCreateSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    if (input.mealEntryId) {
      const meal = await first<{ id: string }>(env, "SELECT id FROM meal_plan_entries WHERE id=? AND couple_id=? AND (visibility='shared' OR created_by=?)", input.mealEntryId, coupleId, userId);
      if (!meal) throw new ApiError(400, 'validation_failed', 'That meal is not available');
    }
    const id = uid(); const now = Date.now();
    await run(env, `INSERT INTO leftover_items (id,couple_id,owner_id,meal_entry_id,title,quantity,unit,stored_on,storage_location,is_frozen,use_by,notes,status,visibility,version,created_at,updated_at)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,'available',?,1,?,?)`,
      id, coupleId, userId, input.mealEntryId ?? null, input.title, input.quantity ?? null, input.unit ?? null,
      input.storedOn ?? localIsoDate(now), input.storageLocation ?? 'fridge', (input.storageLocation === 'freezer') ? 1 : 0,
      input.useBy ?? null, input.notes ?? null, input.visibility ?? 'shared', now, now);
    return c.json(leftoverDto((await first<Record<string, unknown>>(env, 'SELECT * FROM leftover_items WHERE id=?', id))!), 201);
  });

  register(app, { method: 'patch', path: '/life/leftovers/:id', summary: 'Update a leftover item, mark it used/discarded or moved to freezer', auth: 'couple', body: lifeLeftoverUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeLeftoverUpdateSchema);
    const row = await first<Record<string, unknown>>(c.env, "SELECT * FROM leftover_items WHERE id=? AND couple_id=? AND deleted_at IS NULL AND (visibility='shared' OR owner_id=?)", c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (!row) throw notFound();
    if (row.visibility === 'private' && row.owner_id !== c.get('userId')) throw notFound();
    await run(c.env, 'UPDATE leftover_items SET title=?, quantity=?, unit=?, storage_location=?, is_frozen=?, use_by=?, notes=?, status=?, visibility=?, updated_at=?, version=version+1 WHERE id=?',
      input.title ?? row.title, input.quantity !== undefined ? input.quantity : row.quantity, input.unit !== undefined ? input.unit : row.unit,
      input.storageLocation ?? row.storage_location, input.isFrozen === undefined ? row.is_frozen : input.isFrozen ? 1 : 0,
      input.useBy !== undefined ? input.useBy : row.use_by, input.notes !== undefined ? input.notes : row.notes, input.status ?? row.status,
      input.visibility ?? row.visibility, Date.now(), row.id);
    return c.json(leftoverDto((await first<Record<string, unknown>>(c.env, 'SELECT * FROM leftover_items WHERE id=?', row.id))!));
  });

  register(app, { method: 'delete', path: '/life/leftovers/:id', summary: 'Remove a leftover record you own', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await first<{ owner_id: string | null }>(c.env, 'SELECT owner_id FROM leftover_items WHERE id=? AND couple_id=? AND deleted_at IS NULL', c.req.param('id')!, c.get('coupleId'));
    if (!row) throw notFound();
    if (row.owner_id !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the person who recorded this leftover can remove it');
    await run(c.env, 'UPDATE leftover_items SET deleted_at=?, updated_at=? WHERE id=?', Date.now(), Date.now(), c.req.param('id')!);
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/life/meals/prep-plan', summary: 'Optional weekly meal preparation and ingredient-reuse plan built from your planned meals', auth: 'couple', body: z.object({ weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), days: z.number().int().min(1).max(14).optional() }).optional() }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, z.object({ weekStart: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(), days: z.number().int().min(1).max(14).optional() })).catch(() => ({ weekStart: undefined, days: undefined }));
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const { date: today } = await todayFor(env, userId);
    const weekStart = input.weekStart ?? today; const end = addDaysIso(weekStart, (input.days ?? 7) - 1);
    const meals = await all<{ day: string; meal: string; title: string; recipe_id: string | null; servings: number }>(env, "SELECT day,meal,title,recipe_id,servings FROM meal_plan_entries WHERE couple_id=? AND day>=? AND day<=? AND status<>'skipped' AND (visibility='shared' OR created_by=?) ORDER BY day, meal", coupleId, weekStart, end, userId);
    const recipes = await loadVisibleRecipes(env, coupleId, userId);
    const recipeCandidates: RecipeCandidate[] = recipes.map((r) => ({ id: r.id, title: r.title, cuisine: r.cuisine, mealSlots: parseJson(r.meal_slots, []), dietaryTags: parseJson(r.dietary_tags, []), allergens: parseJson(r.allergens, []), ingredients: r.ingredients.map((i) => ({ name: i.name, category: i.category })), prepMinutes: r.prep_minutes, cookMinutes: r.cook_minutes, servings: r.servings }));
    const suggestions = meals.map((m) => ({ day: m.day, meal: m.meal, recipeId: m.recipe_id, title: m.title, reasons: [], score: 0, warnings: [] }));
    const prep = buildMealPrepPlan({ suggestions, recipes: recipeCandidates, defaultServings: storedServings(meals) });
    return c.json({ weekStart, ...prep, plannedMeals: meals.length, notice: prep.notice });
  });

  register(app, { method: 'post', path: '/life/meals/reuse-suggestions', summary: 'Suggest recipes that reuse recorded leftover or pantry ingredients', auth: 'couple', body: z.object({ ingredients: z.array(z.string().trim().min(1).max(80)).max(50).optional(), includeLeftovers: z.boolean().optional(), slot: z.string().max(30).optional() }).optional() }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, z.object({ ingredients: z.array(z.string().trim().min(1).max(80)).max(50).optional(), includeLeftovers: z.boolean().optional(), slot: z.string().max(30).optional() })).catch(() => ({ ingredients: undefined, includeLeftovers: true, slot: undefined }));
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const { date: today } = await todayFor(env, userId);
    const ingredients = [...(input.ingredients ?? [])];
    if (input.includeLeftovers !== false) {
      const leftovers = await all<{ title: string }>(env, "SELECT title FROM leftover_items WHERE couple_id=? AND deleted_at IS NULL AND status IN ('available','frozen') AND (visibility='shared' OR owner_id=?) LIMIT 30", coupleId, userId);
      const pantry = await all<{ name: string }>(env, 'SELECT name FROM pantry_items WHERE couple_id=? AND deleted_at IS NULL AND quantity IS NOT NULL AND quantity>0 LIMIT 50', coupleId);
      ingredients.push(...leftovers.map((l) => l.title), ...pantry.map((p) => p.name));
    }
    const stored = mealPrefsDto(await ensureMealPrefs(env, userId, coupleId));
    const { candidates, preferences } = await candidateRecipes(env, coupleId, userId, preferencesFromDto(stored), today);
    const suggestions = suggestIngredientReuse({ leftoverIngredients: ingredients, recipes: candidates, preferences, slot: input.slot, limit: 8 });
    return c.json({ suggestions: suggestions.map((s) => ({ recipeId: s.recipe.id, title: s.recipe.title, matchedIngredients: s.matchedIngredients, score: s.score, reasons: [`Reuses ${s.matchedIngredients.length} ingredient${s.matchedIngredients.length === 1 ? '' : 's'} you have`] })), notice: 'Suggestions only. Check freshness and suitableness of leftovers yourself.' });
  });
}

function storedServings(meals: Array<{ servings: number }>): number {
  return meals.length ? Math.round(meals.reduce((a, m) => a + m.servings, 0) / meals.length) : 2;
}

function localIsoDate(now: number): string {
  return new Date(now).toISOString().slice(0, 10);
}

function leftoverDto(r: Record<string, unknown>) {
  return {
    id: r.id, mealEntryId: r.meal_entry_id, title: r.title, quantity: r.quantity, unit: r.unit, storedOn: r.stored_on,
    storageLocation: r.storage_location, isFrozen: Boolean(r.is_frozen), useBy: r.use_by, notes: r.notes, status: r.status,
    visibility: r.visibility, version: r.version, createdAt: r.created_at, updatedAt: r.updated_at,
  };
}
void lifeMealPlanEntryCreateSchema;
