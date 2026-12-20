/**
 * Deterministic weekly meal recommendation engine (Phase 8.1). No LLM inference.
 *
 * Filters out recipes containing user-entered allergens (best-effort string matching — never a
 * guarantee of allergen-free or halal certification), respects preparation time, cuisine and
 * dietary preferences, serving count, budget range, pantry overlap, favourites, recent meals and
 * variety. Explanations state why a suggestion was made. Recommendations are suggestions only.
 */

import { normalizeItemName } from './shopping';

export interface RecipeCandidate {
  id: string;
  title: string;
  cuisine?: string | null;
  mealSlots: string[];
  dietaryTags: string[];
  allergens: string[];
  ingredients: Array<{ name: string; category?: string | null }>;
  prepMinutes: number;
  cookMinutes: number;
  servings: number;
  /** Optional estimated cost per serving in minor units. */
  estimatedCostPerServingMinor?: number | null;
  favorite?: boolean;
  /** Days since last prepared; null/undefined = never/unknown. */
  lastPreparedDaysAgo?: number | null;
}

export interface MealRecommendationPreferences {
  cuisines: string[];
  dietary: string[];
  allergies: string[];
  maxPrepMinutes?: number | null;
  /** Max estimated cost per serving in minor units. */
  maxCostPerServingMinor?: number | null;
  servings: number;
  pantryNames: string[];
  favoriteIds: string[];
  recentlyPreparedIds: string[];
  varietyWindowDays: number;
  /** When true, recipes must match at least one selected dietary tag. Default false (preference boost only). */
  strictDietary?: boolean;
  ramadanMode?: boolean;
  mealSlots?: string[];
}

export interface MealSuggestion {
  day: string;
  meal: string;
  recipeId: string | null;
  title: string;
  reasons: string[];
  score: number;
  warnings: string[];
}

export interface WeeklyRecommendationResult {
  weekStart: string;
  preferences: MealRecommendationPreferences;
  suggestions: MealSuggestion[];
  filtered: Array<{ recipeId: string; reason: string }>;
  disclaimer: string;
  generatedAt: number;
}

function fnv1a(input: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

function normalizedList(values: string[]): string[] {
  return values.map((v) => normalizeItemName(v)).filter(Boolean);
}

function recipeAllergenText(recipe: RecipeCandidate): string {
  return [...recipe.allergens, ...recipe.ingredients.map((i) => i.name)].map((x) => normalizeItemName(x)).join(' ');
}

/** Deterministic allergen check (word/prefix matching on entered names). Not a safety guarantee. */
export function recipeContainsAllergen(recipe: RecipeCandidate, allergies: string[]): string | null {
  const haystack = recipeAllergenText(recipe);
  for (const allergy of normalizedList(allergies)) {
    if (!allergy) continue;
    const stem = allergy.replace(/s$/, '');
    if (haystack.includes(allergy) || (stem.length >= 3 && haystack.includes(stem))) return allergy;
  }
  return null;
}

export function filterRecipeCandidates(recipes: RecipeCandidate[], prefs: MealRecommendationPreferences, slot: string): { eligible: RecipeCandidate[]; filtered: Array<{ recipeId: string; reason: string }> } {
  const eligible: RecipeCandidate[] = [];
  const filtered: Array<{ recipeId: string; reason: string }> = [];
  const dietary = normalizedList(prefs.dietary);
  for (const recipe of recipes) {
    if (recipe.mealSlots.length && !recipe.mealSlots.includes(slot) && !(prefs.ramadanMode && ['suhoor', 'iftar'].includes(slot))) {
      filtered.push({ recipeId: recipe.id, reason: `not_for_${slot}` }); continue;
    }
    const allergen = recipeContainsAllergen(recipe, prefs.allergies);
    if (allergen) { filtered.push({ recipeId: recipe.id, reason: `allergen:${allergen}` }); continue; }
    if (prefs.maxPrepMinutes && recipe.prepMinutes + recipe.cookMinutes > prefs.maxPrepMinutes) {
      filtered.push({ recipeId: recipe.id, reason: 'over_time_limit' }); continue;
    }
    if (prefs.maxCostPerServingMinor && recipe.estimatedCostPerServingMinor && recipe.estimatedCostPerServingMinor > prefs.maxCostPerServingMinor) {
      filtered.push({ recipeId: recipe.id, reason: 'over_budget' }); continue;
    }
    if (prefs.strictDietary && dietary.length) {
      const tags = normalizedList(recipe.dietaryTags);
      if (!dietary.some((d) => tags.some((t) => t.includes(d) || d.includes(t)))) {
        filtered.push({ recipeId: recipe.id, reason: 'dietary_preference' }); continue;
      }
    }
    eligible.push(recipe);
  }
  return { eligible, filtered };
}

function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Scores one recipe for one slot/day. Deterministic; score range approximately 0–200. */
export function scoreRecipe(recipe: RecipeCandidate, prefs: MealRecommendationPreferences, context: {
  day: string; slot: string; usedIds: Set<string>; usedCuisines: Map<string, number>; usedMainIngredients: Map<string, number>; seed?: number;
}): { score: number; reasons: string[]; warnings: string[] } {
  const reasons: string[] = []; const warnings: string[] = [];
  let score = 50;
  const cuisines = normalizedList(prefs.cuisines);
  const cuisine = normalizeItemName(recipe.cuisine ?? '');
  if (cuisine && cuisines.some((c) => cuisine === c || cuisine.includes(c))) { score += 22; reasons.push(`Matches your ${recipe.cuisine} cuisine preference`); }
  const dietary = normalizedList(prefs.dietary);
  const tags = normalizedList(recipe.dietaryTags);
  if (dietary.length) {
    const matches = dietary.filter((d) => tags.some((t) => t.includes(d) || d.includes(t)));
    if (matches.length) { score += 16; reasons.push(`Matches your dietary preference: ${matches.join(', ')}`); }
  }
  const totalMinutes = recipe.prepMinutes + recipe.cookMinutes;
  if (totalMinutes <= 20) { score += 10; reasons.push(`Ready in about ${totalMinutes} minutes`); }
  else if (totalMinutes <= 35) score += 5;
  if (recipe.favorite || prefs.favoriteIds.includes(recipe.id)) { score += 14; reasons.push('One of your favourites'); }
  if (prefs.recentlyPreparedIds.includes(recipe.id) || (recipe.lastPreparedDaysAgo !== null && recipe.lastPreparedDaysAgo !== undefined && recipe.lastPreparedDaysAgo < prefs.varietyWindowDays)) {
    score -= 40; warnings.push(`Prepared recently (within ${prefs.varietyWindowDays} days)`);
  }
  const pantry = new Set(normalizedList(prefs.pantryNames));
  if (pantry.size) {
    const ingredientNames = recipe.ingredients.map((i) => normalizeItemName(i.name));
    const overlap = ingredientNames.filter((n) => [...pantry].some((p) => n.includes(p) || p.includes(n))).length;
    if (overlap > 0) {
      score += Math.min(20, overlap * 5);
      reasons.push(`Uses ${overlap} ingredient${overlap === 1 ? '' : 's'} already in your pantry`);
    }
  }
  if (prefs.maxCostPerServingMinor && recipe.estimatedCostPerServingMinor) {
    const ratio = recipe.estimatedCostPerServingMinor / prefs.maxCostPerServingMinor;
    if (ratio <= 0.6) { score += 8; reasons.push('Comfortably within your budget range'); }
    else if (ratio <= 1) score += 3;
  }
  if (prefs.ramadanMode) {
    if (['suhoor', 'iftar'].includes(context.slot)) { score += 8; }
    const ramadanTags = tags.filter((t) => ['hydrating', 'slow energy', 'slow_energy', 'light', 'make ahead', 'make_ahead', 'freezer friendly', 'freezer_friendly'].some((k) => t.includes(k)));
    if (ramadanTags.length) { score += 10; reasons.push('Fits your Ramadan meal preferences'); }
    if (totalMinutes > 60) { score -= 10; warnings.push('Longer preparation time — consider batch cooking'); }
  }
  // Variety penalties.
  const sameCuisine = context.usedCuisines.get(cuisine) ?? 0;
  if (cuisine && sameCuisine > 0) score -= sameCuisine * 9;
  const mainIngredient = normalizeItemName(recipe.ingredients[0]?.name ?? '');
  const sameMain = mainIngredient ? context.usedMainIngredients.get(mainIngredient) ?? 0 : 0;
  if (sameMain > 0) score -= sameMain * 6;
  if (context.usedIds.has(recipe.id)) score -= 60;
  // Deterministic tie-breaker rotation by day/slot so suggestions rotate over time but stay reproducible.
  const jitter = fnv1a(`${context.day}:${context.slot}:${recipe.id}:${context.seed ?? 0}`) % 9;
  score += jitter;
  if (!reasons.length) reasons.push('A good fit for your preferences this week');
  return { score, reasons, warnings };
}

/**
 * Generates a weekly plan of `days` days starting at `weekStart`. Slots default to
 * breakfast/lunch/dinner, or suhoor/iftar when Ramadan mode is enabled.
 */
export function recommendWeeklyMeals(input: {
  weekStart: string;
  days?: number;
  recipes: RecipeCandidate[];
  preferences: MealRecommendationPreferences;
  seed?: number;
  excludeRecipeIds?: string[];
}): WeeklyRecommendationResult {
  const days = Math.min(Math.max(input.days ?? 7, 1), 14);
  const prefs = { ...input.preferences };
  const slots = prefs.mealSlots?.length ? prefs.mealSlots : prefs.ramadanMode ? ['suhoor', 'iftar'] : ['breakfast', 'lunch', 'dinner'];
  const excluded = new Set(input.excludeRecipeIds ?? []);
  const usedIds = new Set<string>(); const usedCuisines = new Map<string, number>(); const usedMain = new Map<string, number>();
  const suggestions: MealSuggestion[] = []; const allFiltered = new Map<string, string>();
  // Reroll at most once if no candidate remains for a slot after all recipes are used.
  for (let d = 0; d < days; d++) {
    const day = addDays(input.weekStart, d);
    for (const slot of slots) {
      const { eligible, filtered } = filterRecipeCandidates(input.recipes.filter((r) => !excluded.has(r.id)), prefs, slot);
      for (const f of filtered) allFiltered.set(f.recipeId, f.reason);
      if (!eligible.length) {
        suggestions.push({ day, meal: slot, recipeId: null, title: 'No matching recipe', reasons: ['No recipe matched your filters. Adjust preferences or add a recipe.'], score: 0, warnings: [] });
        continue;
      }
      let pool = eligible.filter((r) => !usedIds.has(r.id));
      if (!pool.length) { pool = eligible; usedIds.clear(); usedCuisines.clear(); usedMain.clear(); }
      const scored = pool.map((recipe) => {
        const s = scoreRecipe(recipe, prefs, { day, slot, usedIds, usedCuisines, usedMainIngredients: usedMain, seed: input.seed });
        return { recipe, ...s };
      }).sort((a, b) => b.score - a.score || a.recipe.id.localeCompare(b.recipe.id));
      const chosen = scored[0]!;
      usedIds.add(chosen.recipe.id);
      const cuisine = normalizeItemName(chosen.recipe.cuisine ?? '');
      if (cuisine) usedCuisines.set(cuisine, (usedCuisines.get(cuisine) ?? 0) + 1);
      const mainIng = normalizeItemName(chosen.recipe.ingredients[0]?.name ?? '');
      if (mainIng) usedMain.set(mainIng, (usedMain.get(mainIng) ?? 0) + 1);
      const warnings = [...chosen.warnings];
      if (prefs.allergies.length) warnings.push('Always check packaging and ingredients yourself; recommendations are not a guarantee of being allergen-free.');
      suggestions.push({
        day, meal: slot, recipeId: chosen.recipe.id, title: chosen.recipe.title,
        reasons: chosen.reasons, score: Math.round(chosen.score), warnings,
      });
    }
  }
  return {
    weekStart: input.weekStart, preferences: prefs, suggestions,
    filtered: [...allFiltered.entries()].map(([recipeId, reason]) => ({ recipeId, reason })),
    disclaimer: 'Suggestions are based only on the preferences you entered. They are not medical or nutritional advice, and do not guarantee that a recipe is allergen-free or halal-certified. Verify ingredients and suitability yourself.',
    generatedAt: Date.now(),
  };
}

/** Replaces one suggested meal with the next best eligible recipe, preserving variety against other suggestions. */
export function replaceSuggestedMeal(input: {
  weekStart: string; day: string; slot: string; replaceRecipeId: string | null;
  currentSuggestions: MealSuggestion[]; recipes: RecipeCandidate[]; preferences: MealRecommendationPreferences;
}): MealSuggestion | null {
  const used = new Set(input.currentSuggestions.filter((s) => !(s.day === input.day && s.meal === input.slot)).map((s) => s.recipeId).filter(Boolean) as string[]);
  if (input.replaceRecipeId) used.add(input.replaceRecipeId);
  const { eligible } = filterRecipeCandidates(input.recipes, input.preferences, input.slot);
  let pool = eligible.filter((r) => !used.has(r.id));
  if (!pool.length) pool = eligible.filter((r) => r.id !== input.replaceRecipeId);
  if (!pool.length) return null;
  const usedCuisines = new Map<string, number>();
  const usedMain = new Map<string, number>();
  for (const s of input.currentSuggestions) {
    if (s.day === input.day && s.meal === input.slot) continue;
    const recipe = input.recipes.find((r) => r.id === s.recipeId);
    if (!recipe) continue;
    const cuisine = normalizeItemName(recipe.cuisine ?? '');
    if (cuisine) usedCuisines.set(cuisine, (usedCuisines.get(cuisine) ?? 0) + 1);
  }
  const scored = pool.map((recipe) => ({ recipe, ...scoreRecipe(recipe, input.preferences, { day: input.day, slot: input.slot, usedIds: used, usedCuisines, usedMainIngredients: usedMain }) }))
    .sort((a, b) => b.score - a.score || a.recipe.id.localeCompare(b.recipe.id));
  const chosen = scored[0]!;
  return {
    day: input.day, meal: input.slot, recipeId: chosen.recipe.id, title: chosen.recipe.title,
    reasons: chosen.reasons, score: Math.round(chosen.score), warnings: chosen.warnings,
  };
}

/** Suggests meals that reuse ingredients from planned/leftover meals (leftover & prep planner). */
export function suggestIngredientReuse(input: {
  leftoverIngredients: string[];
  recipes: RecipeCandidate[];
  preferences: MealRecommendationPreferences;
  slot?: string;
  limit?: number;
}): Array<{ recipe: RecipeCandidate; matchedIngredients: string[]; score: number }> {
  const leftovers = normalizedList(input.leftoverIngredients);
  const { eligible } = filterRecipeCandidates(input.recipes, input.preferences, input.slot ?? 'dinner');
  return eligible.map((recipe) => {
    const matched = recipe.ingredients.map((i) => normalizeItemName(i.name)).filter((name) => leftovers.some((l) => name.includes(l) || l.includes(name)));
    return { recipe, matchedIngredients: matched, score: matched.length * 10 + (recipe.favorite || input.preferences.favoriteIds.includes(recipe.id) ? 5 : 0) };
  }).filter((x) => x.matchedIngredients.length > 0)
    .sort((a, b) => b.score - a.score || a.recipe.id.localeCompare(b.recipe.id))
    .slice(0, input.limit ?? 5);
}

/** Weekly preparation plan: groups suggestions to cook once and reuse ingredients. Deterministic. */
export function buildMealPrepPlan(input: { suggestions: MealSuggestion[]; recipes: RecipeCandidate[]; defaultServings?: number }): {
  batches: Array<{ day: string; meal: string; title: string; recipeId: string; servings: number; prepMinutes: number; reusesIngredients: string[] }>;
  sharedIngredients: Array<{ ingredient: string; usedIn: string[] }>;
  notice: string;
} {
  const recipeById = new Map(input.recipes.map((r) => [r.id, r]));
  const batches = input.suggestions.filter((s) => s.recipeId && recipeById.has(s.recipeId)).map((s) => {
    const r = recipeById.get(s.recipeId!)!;
    return { day: s.day, meal: s.meal, title: r.title, recipeId: r.id, servings: input.defaultServings ?? r.servings, prepMinutes: r.prepMinutes + r.cookMinutes, reusesIngredients: [] as string[] };
  });
  const ingredientMap = new Map<string, string[]>();
  for (const b of batches) {
    const r = recipeById.get(b.recipeId)!;
    for (const ing of r.ingredients) {
      const key = normalizeItemName(ing.name);
      const list = ingredientMap.get(key) ?? [];
      if (!list.includes(b.title)) list.push(b.title);
      ingredientMap.set(key, list);
    }
  }
  const sharedIngredients = [...ingredientMap.entries()].filter(([, usedIn]) => usedIn.length > 1).map(([ingredient, usedIn]) => ({ ingredient, usedIn }));
  for (const b of batches) {
    const r = recipeById.get(b.recipeId)!;
    const names = new Set(r.ingredients.map((i) => normalizeItemName(i.name)));
    b.reusesIngredients = sharedIngredients.filter((s) => names.has(s.ingredient)).map((s) => s.ingredient);
  }
  return {
    batches, sharedIngredients,
    notice: 'Preparation and storage suggestions are optional planning helpers. Follow safe food handling and storage guidance; NOOR Together does not verify food safety or guarantee shelf life.',
  };
}
