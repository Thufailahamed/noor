/** Year-round meal planner, recipe library, serving scaling, cooking mode and shopping-list generation. */
import { buildShoppingDraft, classifyProduct, mealSlots, scaleIngredients, shoppingCategoryKeys, type ShoppingCategoryKey } from '@noor-together/life';
import {
  lifeCookSessionSchema, lifeMealGenerateShoppingSchema, lifeMealPlanEntryCreateSchema, lifeMealPlanEntryUpdateSchema,
  lifeMealPlanQuerySchema, lifeRecipeCreateSchema, lifeRecipeUpdateSchema,
} from '@noor-together/validation';
import type { Hono } from 'hono';
import { z } from 'zod';
import { requireUser } from '../auth/session';
import type { AppEnv, Env } from '../env';
import { publish, requireCouple } from '../lib/couple';
import { all, first, run, uid } from '../lib/db';
import { ApiError, notFound, readBody, validate } from '../lib/http';
import { ensureDefaultShoppingList, parseJson, todayFor } from '../lib/life';
import { emitLifeEvent } from '../lib/intelligent-life';
import { register } from '../lib/router';
import { addShoppingItemCore } from './life-shopping';

interface RecipeRow {
  id: string; couple_id: string | null; owner_id: string | null; key: string | null; title: string; description: string | null;
  cover_art_key: string | null; prep_minutes: number; cook_minutes: number; servings: number; cuisine: string | null;
  meal_slots: string; dietary_tags: string; allergens: string; source_attribution: string | null; visibility: string;
  status: string; version: number; created_by: string | null; deleted_at: number | null; created_at: number; updated_at: number;
}

function recipeAccess(row: Pick<RecipeRow, 'visibility' | 'couple_id' | 'owner_id'>, coupleId: string, userId: string): boolean {
  if (row.visibility === 'system') return true;
  if (row.visibility === 'private') return row.owner_id === userId;
  return row.couple_id === coupleId;
}

async function loadRecipe(env: Env, id: string, coupleId: string, userId: string): Promise<RecipeRow> {
  const row = await first<RecipeRow>(env, "SELECT * FROM recipes WHERE id=? AND deleted_at IS NULL AND status='published'", id);
  if (!row || !recipeAccess(row, coupleId, userId)) throw notFound();
  return row;
}

async function recipeDto(env: Env, row: RecipeRow, userId: string, detail = false) {
  const favorite = await first<{ ok: number }>(env, 'SELECT 1 AS ok FROM life_recipe_favorites WHERE user_id=? AND recipe_id=?', userId, row.id);
  const collections = await all<{ collection_key: string }>(env, 'SELECT collection_key FROM recipe_collection_items WHERE recipe_id=?', row.id);
  const dto: Record<string, unknown> = {
    id: row.id, key: row.key, title: row.title, description: row.description, coverArtKey: row.cover_art_key,
    prepMinutes: row.prep_minutes, cookMinutes: row.cook_minutes, servings: row.servings, cuisine: row.cuisine,
    mealSlots: parseJson<string[]>(row.meal_slots, []), dietaryTags: parseJson<string[]>(row.dietary_tags, []),
    allergens: parseJson<string[]>(row.allergens, []), sourceAttribution: row.source_attribution, visibility: row.visibility,
    userCreated: row.visibility !== 'system', favorite: Boolean(favorite?.ok), collections: collections.map((c) => c.collection_key),
  };
  if (detail) {
    const ingredients = await all<{ name: string; quantity_milli: number | null; unit: string | null; note: string | null; category: string | null }>(env,
      'SELECT name,quantity_milli,unit,note,category FROM recipe_ingredients WHERE recipe_id=? ORDER BY position', row.id);
    const steps = await all<{ position: number; instruction: string; timer_seconds: number | null }>(env, 'SELECT position,instruction,timer_seconds FROM recipe_steps WHERE recipe_id=? ORDER BY position', row.id);
    dto.ingredients = ingredients.map((i) => ({ name: i.name, quantity: i.quantity_milli === null ? null : i.quantity_milli / 1000, unit: i.unit, note: i.note, category: i.category }));
    dto.steps = steps.map((s) => ({ position: s.position, instruction: s.instruction, timerSeconds: s.timer_seconds }));
  }
  return dto;
}

async function replaceRecipeChildren(env: Env, recipeId: string, ingredientRows: Array<{ name: string; quantity?: number | null; unit?: string | null; note?: string | null; category?: string | null }>, stepRows: Array<{ instruction: string; timerSeconds?: number | null }>) {
  await run(env, 'DELETE FROM recipe_ingredients WHERE recipe_id=?', recipeId);
  for (const [i, ing] of ingredientRows.entries()) {
    await run(env, 'INSERT INTO recipe_ingredients (id,recipe_id,name,quantity_milli,unit,note,category,position) VALUES (?,?,?,?,?,?,?,?)',
      uid(), recipeId, ing.name, ing.quantity === null || ing.quantity === undefined ? null : Math.round(ing.quantity * 1000), ing.unit ?? null, ing.note ?? null, ing.category ?? null, i);
  }
  await run(env, 'DELETE FROM recipe_steps WHERE recipe_id=?', recipeId);
  for (const [i, step] of stepRows.entries()) {
    await run(env, 'INSERT INTO recipe_steps (id,recipe_id,position,instruction,timer_seconds) VALUES (?,?,?,?,?)', uid(), recipeId, i, step.instruction, step.timerSeconds ?? null);
  }
}

async function syncRecipeCollections(env: Env, recipeId: string, keys: string[] | undefined) {
  if (keys === undefined) return;
  await run(env, 'DELETE FROM recipe_collection_items WHERE recipe_id=?', recipeId);
  for (const [i, key] of keys.entries()) {
    const exists = await first<{ key: string }>(env, 'SELECT key FROM recipe_collections WHERE key=?', key);
    if (exists) await run(env, 'INSERT OR IGNORE INTO recipe_collection_items (collection_key,recipe_id,position) VALUES (?,?,?)', key, recipeId, i);
  }
}

interface MealRow {
  id: string; couple_id: string; day: string; meal: string; custom_meal: string | null; title: string; notes: string | null;
  recipe_key: string | null; recipe_id: string | null; servings: number; assigned_to: string | null; guest_count: number;
  created_by: string | null; created_at: number; updated_at: number; leftover_plan: string | null; prep_tasks: string;
  status: string; prepared_at: number | null; prepared_by: string | null; leftover_of_id: string | null; visibility: string;
  version: number; client_mutation_id: string | null;
}

function normalizePrepTasks(raw: string): Array<{ id: string; label: string; done: boolean }> {
  const parsed = parseJson<unknown[]>(raw, []);
  return parsed.map((item, i) => {
    if (typeof item === 'string') return { id: `prep-${i}`, label: item, done: false };
    const obj = item as { id?: string; label?: string; done?: boolean };
    return { id: obj.id ?? `prep-${i}`, label: String(obj.label ?? ''), done: Boolean(obj.done) };
  }).filter((item) => item.label);
}

function mealDto(r: MealRow) {
  return {
    id: r.id, day: r.day, meal: r.meal, customMeal: r.custom_meal, title: r.title, notes: r.notes, recipeId: r.recipe_id,
    servings: r.servings, assignedTo: r.assigned_to, guestCount: r.guest_count, leftoverPlan: r.leftover_plan,
    prepTasks: normalizePrepTasks(r.prep_tasks), status: r.status, preparedAt: r.prepared_at, leftoverOfId: r.leftover_of_id,
    version: r.version, createdAt: r.created_at, updatedAt: r.updated_at,
  };
}

async function loadMeal(env: Env, id: string, coupleId: string, userId: string): Promise<MealRow> {
  const row = await first<MealRow>(env, 'SELECT * FROM meal_plan_entries WHERE id=? AND couple_id=?', id, coupleId);
  if (!row || (row.visibility !== 'shared' && row.created_by !== userId)) throw notFound();
  return row;
}

export function lifeMealRoutes(app: Hono<AppEnv>) {
  /* ---------------------------------------------------------------- Recipes ------ */
  register(app, { method: 'get', path: '/life/recipe-collections', summary: 'Original recipe collections with counts', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const rows = await all<{ key: string; title: string; description: string; cover_key: string | null; count: number }>(c.env,
      `SELECT rc.key,rc.title,rc.description,rc.cover_key,(SELECT COUNT(*) FROM recipe_collection_items rci JOIN recipes r ON r.id=rci.recipe_id WHERE rci.collection_key=rc.key AND r.deleted_at IS NULL AND r.status='published' AND (r.visibility='system' OR (r.visibility='couple' AND r.couple_id=?) OR r.owner_id=?)) AS count
       FROM recipe_collections rc ORDER BY rc.position`, c.get('coupleId'), c.get('userId'));
    return c.json({ items: rows.map((r) => ({ key: r.key, title: r.title, description: r.description, coverKey: r.cover_key, count: r.count })) });
  });

  register(app, { method: 'get', path: '/life/recipes', summary: 'Recipe library with collection, search, meal slot and favourites filters', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(z.object({ collection: z.string().max(40).optional(), q: z.string().max(100).optional(), meal: z.string().max(30).optional(), favorite: z.enum(['1', '0']).optional(), limit: z.coerce.number().int().min(1).max(100).default(60) }), c.req.query());
    const where = ["r.deleted_at IS NULL", "r.status='published'", "(r.visibility='system' OR (r.visibility='couple' AND r.couple_id=?) OR r.owner_id=?)"];
    const args: unknown[] = [c.get('coupleId'), c.get('userId')];
    if (q.collection) { where.push('EXISTS (SELECT 1 FROM recipe_collection_items rci WHERE rci.recipe_id=r.id AND rci.collection_key=?)'); args.push(q.collection); }
    if (q.q) { where.push('(r.title LIKE ? OR COALESCE(r.description,\'\') LIKE ? OR COALESCE(r.cuisine,\'\') LIKE ?)'); args.push(`%${q.q}%`, `%${q.q}%`, `%${q.q}%`); }
    if (q.meal) { where.push("r.meal_slots LIKE ?"); args.push(`%\"${q.meal}\"%`); }
    if (q.favorite === '1') { where.push('EXISTS (SELECT 1 FROM life_recipe_favorites f WHERE f.recipe_id=r.id AND f.user_id=?)'); args.push(c.get('userId')); }
    const rows = await all<RecipeRow>(c.env, `SELECT r.* FROM recipes r WHERE ${where.join(' AND ')} ORDER BY CASE r.visibility WHEN 'system' THEN 0 ELSE 1 END, r.title LIMIT ?`, ...args, q.limit);
    return c.json({ items: await Promise.all(rows.map((r) => recipeDto(c.env, r, c.get('userId')))), collections: await all(c.env, 'SELECT key,title,description,cover_key FROM recipe_collections ORDER BY position') });
  });

  register(app, { method: 'get', path: '/life/recipes/:id', summary: 'One recipe with ingredients, steps, allergens, source attribution and favourite state', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await loadRecipe(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    return c.json({ recipe: await recipeDto(c.env, row, c.get('userId'), true) });
  });

  register(app, { method: 'post', path: '/life/recipes', summary: 'Create a household recipe', auth: 'couple', body: lifeRecipeCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeRecipeCreateSchema);
    const userId = c.get('userId'); const coupleId = c.get('coupleId');
    if (input.visibility === 'private' && !input.visibility) throw new ApiError(400, 'validation_failed', 'Invalid visibility');
    const id = uid(); const now = Date.now();
    await run(c.env, `INSERT INTO recipes (id,couple_id,owner_id,key,title,description,cover_art_key,prep_minutes,cook_minutes,servings,cuisine,meal_slots,dietary_tags,allergens,source_attribution,visibility,status,version,created_by,created_at,updated_at)
      VALUES (?,?,?,NULL,?,?,?,?,?,?,?,?,?,?,?,'couple','published',1,?,?,?)`,
      id, coupleId, userId, input.title, input.description ?? null, input.coverArtKey ?? null, input.prepMinutes ?? 0, input.cookMinutes ?? 0,
      input.servings ?? 2, input.cuisine ?? null, JSON.stringify(input.mealSlots ?? []), JSON.stringify(input.dietaryTags ?? []),
      JSON.stringify(input.allergens ?? []), 'Household recipe entered by you. Not nutritionally or medically verified.', userId, now, now);
    if (input.visibility === 'private') await run(c.env, "UPDATE recipes SET visibility='private' WHERE id=?", id);
    await replaceRecipeChildren(c.env, id, input.ingredients, input.steps);
    await syncRecipeCollections(c.env, id, input.collections);
    const row = await loadRecipe(c.env, id, coupleId, userId);
    await publish(c.env, coupleId, 'meal.recipe.updated', userId, { recipeId: id });
    return c.json({ recipe: await recipeDto(c.env, row, userId, true) }, 201);
  });

  register(app, { method: 'patch', path: '/life/recipes/:id', summary: 'Edit a household recipe you own', auth: 'couple', body: lifeRecipeUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeRecipeUpdateSchema);
    const row = await loadRecipe(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (row.visibility === 'system' || row.owner_id !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the household recipe owner can edit this recipe');
    await run(c.env, `UPDATE recipes SET title=?, description=?, cover_art_key=?, prep_minutes=?, cook_minutes=?, servings=?, cuisine=?, meal_slots=?, dietary_tags=?, allergens=?, visibility=?, updated_at=?, version=version+1 WHERE id=?`,
      input.title ?? row.title, input.description !== undefined ? input.description : row.description, input.coverArtKey !== undefined ? input.coverArtKey : row.cover_art_key,
      input.prepMinutes ?? row.prep_minutes, input.cookMinutes ?? row.cook_minutes, input.servings ?? row.servings, input.cuisine !== undefined ? input.cuisine : row.cuisine,
      input.mealSlots ? JSON.stringify(input.mealSlots) : row.meal_slots, input.dietaryTags ? JSON.stringify(input.dietaryTags) : row.dietary_tags,
      input.allergens ? JSON.stringify(input.allergens) : row.allergens, input.visibility ?? row.visibility, Date.now(), row.id);
    if (input.ingredients && input.steps) await replaceRecipeChildren(c.env, row.id, input.ingredients, input.steps);
    await syncRecipeCollections(c.env, row.id, input.collections);
    const fresh = await loadRecipe(c.env, row.id, c.get('coupleId'), c.get('userId'));
    await publish(c.env, c.get('coupleId'), 'meal.recipe.updated', c.get('userId'), { recipeId: row.id });
    return c.json({ recipe: await recipeDto(c.env, fresh, c.get('userId'), true) });
  });

  register(app, { method: 'delete', path: '/life/recipes/:id', summary: 'Archive a household recipe you own', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await loadRecipe(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    if (row.visibility === 'system' || row.owner_id !== c.get('userId')) throw new ApiError(403, 'forbidden', 'Only the household recipe owner can delete this recipe');
    await run(c.env, 'UPDATE recipes SET deleted_at=?, status=\'archived\', updated_at=?, version=version+1 WHERE id=?', Date.now(), Date.now(), row.id);
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/life/recipes/:id/favorite', summary: 'Save a recipe to your favourites', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await loadRecipe(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    await run(c.env, 'INSERT OR IGNORE INTO life_recipe_favorites (user_id,recipe_id,created_at) VALUES (?,?,?)', c.get('userId'), row.id, Date.now());
    return c.body(null, 204);
  });

  register(app, { method: 'delete', path: '/life/recipes/:id/favorite', summary: 'Remove a recipe from your favourites', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await loadRecipe(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    await run(c.env, 'DELETE FROM life_recipe_favorites WHERE user_id=? AND recipe_id=?', c.get('userId'), row.id);
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/life/recipes/:id/cook', summary: 'Cooking mode: scale servings, return step timers and optionally mark a linked meal prepared', auth: 'couple', body: lifeCookSessionSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeCookSessionSchema);
    const env = c.env; const userId = c.get('userId');
    const row = await loadRecipe(env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    const dto = await recipeDto(env, row, userId, true) as {
      ingredients: Array<{ name: string; quantity: number | null; unit: string | null; note: string | null; category: string | null }>;
      steps: Array<{ position: number; instruction: string; timerSeconds: number | null }>;
    };
    const targetServings = input.servings ?? row.servings;
    if (targetServings < 1 || targetServings > 100) throw new ApiError(400, 'validation_failed', 'Servings must be between 1 and 100');
    const scaled = scaleIngredients(dto.ingredients.map((i) => ({ name: i.name, quantity: i.quantity, unit: i.unit, note: i.note })), row.servings, targetServings);
    let prepared: string | null = null;
    if (input.markPrepared && input.mealEntryId) {
      const meal = await loadMeal(env, input.mealEntryId, c.get('coupleId'), userId);
      const now = Date.now();
      await run(env, "UPDATE meal_plan_entries SET status='prepared', prepared_at=?, prepared_by=?, updated_at=?, version=version+1 WHERE id=?", now, userId, now, meal.id);
      if (meal.visibility === 'shared') await publish(env, c.get('coupleId'), 'meal.plan.updated', userId, { mealId: meal.id });
      prepared = meal.id;
    }
    return c.json({
      recipeId: row.id, title: row.title, servings: targetServings, originalServings: row.servings,
      ingredients: dto.ingredients.map((ing, i) => ({ ...ing, quantity: scaled[i]?.quantity ?? ing.quantity })),
      steps: dto.steps, allergens: parseJson<string[]>(row.allergens, []), sourceAttribution: row.source_attribution,
      preparedMealEntryId: prepared, offlineHint: 'Cache this recipe payload while online; cooking mode works without network.',
    });
  });

  /* ---------------------------------------------------------------- Meal plan ------ */
  register(app, { method: 'get', path: '/life/meals/plan', summary: 'Meal plan entries for a day, week or bounded month range', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const q = validate(lifeMealPlanQuerySchema, c.req.query());
    const { date: today } = await todayFor(c.env, c.get('userId'));
    const from = q.from ?? q.day ?? today;
    const to = q.to ?? q.day ?? from;
    if (to < from) throw new ApiError(400, 'validation_failed', 'The end date must be after the start date');
    const days = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
    if (days > 62) throw new ApiError(400, 'range_too_large', 'Meal plan ranges are limited to 62 days');
    const rows = await all<MealRow>(c.env, "SELECT * FROM meal_plan_entries WHERE couple_id=? AND day>=? AND day<=? AND (visibility='shared' OR created_by=?) ORDER BY day, CASE meal WHEN 'breakfast' THEN 0 WHEN 'suhoor' THEN 1 WHEN 'lunch' THEN 2 WHEN 'dinner' THEN 3 WHEN 'iftar' THEN 4 ELSE 5 END, created_at", c.get('coupleId'), from, to, c.get('userId'));
    const byDay: Record<string, ReturnType<typeof mealDto>[]> = {};
    for (const row of rows) {
      const dto = mealDto(row);
      (byDay[row.day] ??= []).push(dto);
    }
    return c.json({ from, to, items: rows.map(mealDto), byDay, mealSlots });
  });

  register(app, { method: 'post', path: '/life/meals/plan', summary: 'Add a meal to the shared plan (breakfast, lunch, dinner, snack, suhoor, iftar or custom)', auth: 'couple', body: lifeMealPlanEntryCreateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeMealPlanEntryCreateSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    if (input.clientMutationId) {
      const dup = await first<MealRow>(env, 'SELECT * FROM meal_plan_entries WHERE couple_id=? AND client_mutation_id=?', coupleId, input.clientMutationId);
      if (dup) return c.json({ meal: mealDto(dup) }, 200);
    }
    if (input.recipeId) await loadRecipe(env, input.recipeId, coupleId, userId);
    if (input.assignedTo && input.assignedTo !== userId && input.assignedTo !== c.get('partnerId')) throw new ApiError(400, 'validation_failed', 'That person is not in your couple space');
    const now = Date.now(); const id = uid();
    const prep = JSON.stringify((input.prepTasks ?? []).map((label, i) => ({ id: `prep-${i}`, label, done: false })));
    await run(env, `INSERT INTO meal_plan_entries (id,couple_id,day,meal,custom_meal,title,notes,recipe_id,servings,assigned_to,guest_count,created_by,created_at,updated_at,leftover_plan,prep_tasks,status,leftover_of_id,visibility,version,client_mutation_id)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,1,?)`,
      id, coupleId, input.day, input.meal, input.customMeal ?? null, input.title, input.notes ?? null, input.recipeId ?? null,
      input.servings ?? 2, input.assignedTo ?? null, input.guestCount ?? 0, userId, now, now, input.leftoverPlan ?? null, prep,
      input.status ?? 'planned', input.leftOverOfId ?? null, input.visibility ?? 'shared', input.clientMutationId ?? null);
    const row = await first<MealRow>(env, 'SELECT * FROM meal_plan_entries WHERE id=?', id);
    if (row!.visibility === 'shared') await publish(env, coupleId, 'meal.plan.updated', userId, { mealId: id, day: input.day });
    const postIngredientCount = input.recipeId ? ((await first<{ n: number }>(env, 'SELECT COUNT(*) AS n FROM recipe_ingredients WHERE recipe_id=?', input.recipeId))?.n ?? 0) : 0;
    await emitLifeEvent(env, { type: 'meal.plan.updated', coupleId, aggregateType: 'meal_plan_entry', aggregateId: id, actorId: userId, ownerId: userId,
      scope: row!.visibility === 'shared' ? 'shared' : 'personal', visibility: row!.visibility === 'shared' ? 'shared' : 'private',
      payload: { mealEntryId: id, day: row!.day, meal: row!.meal, title: row!.title, recipeId: row!.recipe_id, servings: row!.servings, visibility: row!.visibility, ingredientCount: postIngredientCount } });
    return c.json({ meal: mealDto(row!) }, 201);
  });

  register(app, { method: 'patch', path: '/life/meals/plan/:id', summary: 'Update a planned meal, prep tasks, leftovers or prepared status', auth: 'couple', body: lifeMealPlanEntryUpdateSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeMealPlanEntryUpdateSchema);
    const env = c.env; const userId = c.get('userId');
    const row = await loadMeal(env, c.req.param('id')!, c.get('coupleId'), userId);
    if (input.baseVersion !== undefined && input.baseVersion !== row.version) throw new ApiError(409, 'version_conflict', 'This meal changed on another device');
    if (input.recipeId) await loadRecipe(env, input.recipeId, c.get('coupleId'), userId);
    const now = Date.now();
    const prep = input.prepTasks ? JSON.stringify(input.prepTasks.map((p, i) => (typeof p === 'string' ? { id: `prep-${i}`, label: p, done: false } : p))) : row.prep_tasks;
    const status = input.status ?? row.status;
    const becomingPrepared = status === 'prepared' && row.status !== 'prepared';
    await run(env, `UPDATE meal_plan_entries SET day=?, meal=?, custom_meal=?, title=?, notes=?, recipe_id=?, servings=?, assigned_to=?, guest_count=?, leftover_plan=?, prep_tasks=?, status=?, leftover_of_id=?, visibility=?, prepared_at=?, prepared_by=?, updated_at=?, version=version+1 WHERE id=?`,
      input.day ?? row.day, input.meal ?? row.meal, input.customMeal !== undefined ? input.customMeal : row.custom_meal, input.title ?? row.title,
      input.notes !== undefined ? input.notes : row.notes, input.recipeId !== undefined ? input.recipeId : row.recipe_id, input.servings ?? row.servings,
      input.assignedTo !== undefined ? input.assignedTo : row.assigned_to, input.guestCount ?? row.guest_count,
      input.leftoverPlan !== undefined ? input.leftoverPlan : row.leftover_plan, prep, status,
      input.leftOverOfId !== undefined ? input.leftOverOfId : row.leftover_of_id, input.visibility ?? row.visibility,
      becomingPrepared ? now : row.prepared_at, becomingPrepared ? userId : row.prepared_by, now, row.id);
    const fresh = await first<MealRow>(env, 'SELECT * FROM meal_plan_entries WHERE id=?', row.id);
    if (fresh!.visibility === 'shared' || row.visibility === 'shared') await publish(env, c.get('coupleId'), 'meal.plan.updated', userId, { mealId: row.id, day: fresh!.day });
    const patchIngredientCount = fresh!.recipe_id ? ((await first<{ n: number }>(env, 'SELECT COUNT(*) AS n FROM recipe_ingredients WHERE recipe_id=?', fresh!.recipe_id))?.n ?? 0) : 0;
    await emitLifeEvent(env, { type: 'meal.plan.updated', coupleId: c.get('coupleId'), aggregateType: 'meal_plan_entry', aggregateId: row.id, actorId: userId, ownerId: userId,
      scope: fresh!.visibility === 'shared' ? 'shared' : 'personal', visibility: fresh!.visibility === 'shared' ? 'shared' : 'private',
      payload: { mealEntryId: row.id, day: fresh!.day, meal: fresh!.meal, title: fresh!.title, recipeId: fresh!.recipe_id, servings: fresh!.servings, visibility: fresh!.visibility, ingredientCount: patchIngredientCount } });
    return c.json({ meal: mealDto(fresh!) });
  });

  register(app, { method: 'delete', path: '/life/meals/plan/:id', summary: 'Remove a meal from the plan', auth: 'couple' }, requireUser, requireCouple(), async (c) => {
    const row = await loadMeal(c.env, c.req.param('id')!, c.get('coupleId'), c.get('userId'));
    await run(c.env, 'DELETE FROM meal_plan_entries WHERE id=?', row.id);
    if (row.visibility === 'shared') await publish(c.env, c.get('coupleId'), 'meal.plan.updated', c.get('userId'), { mealId: row.id, deleted: true });
    return c.body(null, 204);
  });

  register(app, { method: 'post', path: '/life/meals/plan/generate-shopping', summary: 'Generate a categorized shopping list from linked recipes in the meal plan', auth: 'couple', body: lifeMealGenerateShoppingSchema }, requireUser, requireCouple(), async (c) => {
    const input = await readBody(c, lifeMealGenerateShoppingSchema);
    const env = c.env; const userId = c.get('userId'); const coupleId = c.get('coupleId');
    const days = Math.round((Date.parse(`${input.to}T00:00:00Z`) - Date.parse(`${input.from}T00:00:00Z`)) / 86_400_000);
    if (days < 0 || days > 62) throw new ApiError(400, 'validation_failed', 'Choose a range of up to 62 days');
    const meals = await all<MealRow>(env, "SELECT * FROM meal_plan_entries WHERE couple_id=? AND day>=? AND day<=? AND recipe_id IS NOT NULL AND status<>'skipped' AND (visibility='shared' OR created_by=?)", coupleId, input.from, input.to, userId);
    const ingredients: Array<{ name: string; quantity: number | null; unit: string | null; category: ShoppingCategoryKey | null }> = [];
    for (const meal of meals) {
      const recipe = await first<RecipeRow>(env, 'SELECT * FROM recipes WHERE id=? AND deleted_at IS NULL', meal.recipe_id!);
      if (!recipe || !recipeAccess(recipe, coupleId, userId)) continue;
      const rows = await all<{ name: string; quantity_milli: number | null; unit: string | null; category: string | null }>(env, 'SELECT name,quantity_milli,unit,category FROM recipe_ingredients WHERE recipe_id=? ORDER BY position', recipe.id);
      const scaled = scaleIngredients(rows.map((r) => ({ name: r.name, quantity: r.quantity_milli === null ? null : r.quantity_milli / 1000, unit: r.unit, category: r.category })), recipe.servings, meal.servings);
      for (const ing of scaled) ingredients.push({ name: ing.name, quantity: ing.quantity ?? null, unit: ing.unit ?? null, category: ing.category && (shoppingCategoryKeys as readonly string[]).includes(ing.category) ? ing.category as (typeof shoppingCategoryKeys)[number] : null });
    }
    const draft = buildShoppingDraft(ingredients);
    if (!draft.length) throw new ApiError(400, 'nothing_to_add', 'No linked recipes with ingredients were found in this meal plan range');
    let listId = input.listId;
    if (listId) {
      const list = await first<{ id: string }>(env, 'SELECT id FROM shopping_lists WHERE id=? AND couple_id=? AND deleted_at IS NULL', listId, coupleId);
      if (!list) throw notFound();
    } else {
      const { timeZone } = await todayFor(env, userId);
      const def = await ensureDefaultShoppingList(env, coupleId, timeZone);
      listId = def.id;
    }
    const listRow = (await first<Record<string, unknown>>(env, 'SELECT * FROM shopping_lists WHERE id=?', listId))!;
    const list = listRow as unknown as Parameters<typeof addShoppingItemCore>[1];
    const existing = await all<{ normalized_name: string; unit: string | null }>(env, 'SELECT normalized_name,unit FROM shopping_list_items WHERE list_id=? AND deleted_at IS NULL AND checked=0', listId);
    const have = new Set(existing.map((e) => `${e.normalized_name}|${(e.unit ?? '').toLowerCase()}`));
    let added = 0;
    for (const item of draft) {
      const normalized = item.name.trim().toLowerCase();
      const key = `${normalized}|${(item.unit ?? '').toLowerCase()}`;
      if (have.has(key)) continue;
      await addShoppingItemCore(env, list, userId, { name: item.name, quantity: item.quantity, unit: item.unit ?? undefined, category: item.category || classifyProduct(item.name), source: 'recipe' }, 'recipe');
      have.add(key); added++;
    }
    return c.json({ added, skipped: draft.length - added, listId, items: draft });
  });
}
