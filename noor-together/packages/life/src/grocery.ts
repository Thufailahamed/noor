/**
 * Deterministic grocery quantity engine (Phase 8.1).
 *
 * Units are grouped into dimensions: mass (mg, g, kg), volume (ml, l, tsp, tbsp, cup),
 * count (piece, dozen) and user-defined custom units. Amounts only combine inside the same
 * dimension, or across mass/volume when a reliable ingredient-specific density is known.
 * Unknown or incompatible units are never silently merged.
 */

import { classifyProduct, normalizeItemName, type ShoppingCategoryKey } from './shopping';

export type UnitDimension = 'mass' | 'volume' | 'count' | 'custom';

export interface UnitDefinition {
  canonical: string;
  dimension: UnitDimension;
  /** Multiplier to the dimension base: g for mass, ml for volume, piece for count. */
  toBase: number;
  aliases: string[];
  label: string;
}

export const unitDefinitions: UnitDefinition[] = [
  { canonical: 'mg', dimension: 'mass', toBase: 0.001, aliases: ['mg', 'milligram', 'milligrams'], label: 'mg' },
  { canonical: 'g', dimension: 'mass', toBase: 1, aliases: ['g', 'gram', 'grams', 'gm', 'gms'], label: 'g' },
  { canonical: 'kg', dimension: 'mass', toBase: 1000, aliases: ['kg', 'kilogram', 'kilograms', 'kilo', 'kilos'], label: 'kg' },
  { canonical: 'ml', dimension: 'volume', toBase: 1, aliases: ['ml', 'millilitre', 'millilitres', 'milliliter', 'milliliters'], label: 'ml' },
  { canonical: 'l', dimension: 'volume', toBase: 1000, aliases: ['l', 'litre', 'litres', 'liter', 'liters'], label: 'L' },
  { canonical: 'tsp', dimension: 'volume', toBase: 5, aliases: ['tsp', 'teaspoon', 'teaspoons'], label: 'tsp' },
  { canonical: 'tbsp', dimension: 'volume', toBase: 15, aliases: ['tbsp', 'tbs', 'tablespoon', 'tablespoons'], label: 'tbsp' },
  { canonical: 'cup', dimension: 'volume', toBase: 240, aliases: ['cup', 'cups'], label: 'cup' },
  { canonical: 'piece', dimension: 'count', toBase: 1, aliases: ['piece', 'pieces', 'pc', 'pcs', 'count', 'unit', 'units', 'each', 'ea'], label: 'piece' },
  { canonical: 'dozen', dimension: 'count', toBase: 12, aliases: ['dozen', 'dozens'], label: 'dozen' },
];

const unitIndex = new Map<string, UnitDefinition>();
for (const def of unitDefinitions) for (const alias of def.aliases) unitIndex.set(alias, def);

function singularizeWord(word: string): string {
  if (word.length <= 3) return word;
  if (word.endsWith('ies') && word.length > 4) return `${word.slice(0, -3)}y`;
  if (word.endsWith('oes')) return word.slice(0, -2);
  if (word.endsWith('ses') || word.endsWith('xes') || word.endsWith('zes') || word.endsWith('ches') || word.endsWith('shes')) return word.slice(0, -2);
  if (word.endsWith('s') && !word.endsWith('ss') && !word.endsWith('us') && !word.endsWith('is')) return word.slice(0, -1);
  return word;
}

/** Normalized ingredient key with light plural handling for duplicate detection (onion/onions). */
export function ingredientKey(name: string): string {
  return normalizeItemName(name).split(' ').map(singularizeWord).join(' ');
}

/** Reliable ingredient-specific densities in grams per millilitre. Only these may bridge mass and volume. */
export const ingredientDensities: Record<string, number> = {
  water: 1, milk: 1.03, 'olive oil': 0.915, oil: 0.92, flour: 0.53, sugar: 0.85, honey: 1.42, 'tomato sauce': 1.05, yoghurt: 1.03, yogurt: 1.03,
};

export interface ResolvedUnit {
  canonical: string;
  dimension: UnitDimension;
  toBase: number;
  known: boolean;
}

export function resolveUnit(unit: string | null | undefined): ResolvedUnit | null {
  if (unit === null || unit === undefined) return null;
  const raw = unit.trim().toLowerCase();
  if (!raw) return null;
  if (raw.startsWith('custom:')) {
    const name = raw.slice('custom:'.length).trim();
    return name ? { canonical: `custom:${name}`, dimension: 'custom', toBase: 1, known: true } : null;
  }
  const found = unitIndex.get(raw);
  if (found) return { canonical: found.canonical, dimension: found.dimension, toBase: found.toBase, known: true };
  return { canonical: `custom:${raw}`, dimension: 'custom', toBase: 1, known: false };
}

export function unitLabel(unit: string): string {
  const resolved = resolveUnit(unit);
  if (!resolved) return unit;
  if (resolved.dimension === 'custom') return resolved.canonical.replace(/^custom:/, '');
  return unitDefinitions.find((d) => d.canonical === resolved.canonical)?.label ?? resolved.canonical;
}

function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/** Documented rounding rules: g/ml nearest whole; kg/L 2 decimals; cups/tbsp/tsp nearest 0.25; count nearest 0.5; custom 2 decimals. */
export function roundQuantity(quantity: number, unit: string | null | undefined): number {
  if (!Number.isFinite(quantity)) return 0;
  const resolved = resolveUnit(unit);
  if (!resolved) return roundTo(quantity, 2);
  if (resolved.canonical === 'kg' || resolved.canonical === 'l') return roundTo(quantity, 2);
  if (resolved.canonical === 'g' || resolved.canonical === 'ml' || resolved.canonical === 'mg') return Math.round(quantity);
  if (resolved.canonical === 'cup' || resolved.canonical === 'tbsp' || resolved.canonical === 'tsp') return roundTo(Math.round(quantity * 4) / 4, 2);
  if (resolved.dimension === 'count') return roundTo(Math.round(quantity * 2) / 2, 1);
  return roundTo(quantity, 2);
}

export interface QuantityConversion {
  ok: boolean;
  quantity: number | null;
  unit: string | null;
  dimension: UnitDimension | null;
  reason?: string;
  usedDensity?: number;
}

function densityFor(ingredientName?: string | null): { name: string; density: number } | null {
  if (!ingredientName) return null;
  const normalized = normalizeItemName(ingredientName).replace(/s$/, '');
  if (ingredientDensities[normalized]) return { name: normalized, density: ingredientDensities[normalized]! };
  // Check multi-word matches such as "olive oil" before single word.
  const keys = Object.keys(ingredientDensities).sort((a, b) => b.length - a.length);
  for (const key of keys) if (normalized.includes(key)) return { name: key, density: ingredientDensities[key]! };
  return null;
}

/**
 * Converts a quantity between units when the conversion is reliable.
 * Mass <-> volume requires `allowDensity: true` and a known ingredient density.
 * Count is never converted to mass or volume.
 */
export function convertQuantity(quantity: number, fromUnit: string | null | undefined, toUnit: string | null | undefined, ingredientName?: string | null, options: { allowDensity?: boolean } = {}): QuantityConversion {
  if (!Number.isFinite(quantity) || quantity < 0) return { ok: false, quantity: null, unit: null, dimension: null, reason: 'invalid_quantity' };
  const from = resolveUnit(fromUnit); const to = resolveUnit(toUnit);
  if (!from || !to) {
    // No unit on either side: only exact same (nullish) unit can merge quantities as "count-like unspecified".
    if (!from && !to) return { ok: true, quantity, unit: null, dimension: null };
    return { ok: false, quantity: null, unit: to?.canonical ?? from?.canonical ?? null, dimension: null, reason: 'missing_unit' };
  }
  if (from.canonical === to.canonical) return { ok: true, quantity, unit: to.canonical, dimension: to.dimension };
  if (from.dimension === 'custom' || to.dimension === 'custom') {
    return { ok: false, quantity: null, unit: to.canonical, dimension: to.dimension, reason: 'incompatible_custom_units' };
  }
  if (from.dimension === to.dimension) {
    const base = quantity * from.toBase;
    return { ok: true, quantity: roundTo(base / to.toBase, 6), unit: to.canonical, dimension: to.dimension };
  }
  const bridge = (from.dimension === 'mass' && to.dimension === 'volume') || (from.dimension === 'volume' && to.dimension === 'mass');
  if (bridge && options.allowDensity) {
    const density = densityFor(ingredientName);
    if (!density) return { ok: false, quantity: null, unit: to.canonical, dimension: to.dimension, reason: 'no_reliable_density' };
    const grams = from.dimension === 'mass' ? quantity * from.toBase : quantity * from.toBase * density.density;
    if (to.dimension === 'mass') return { ok: true, quantity: roundTo(grams / to.toBase, 6), unit: to.canonical, dimension: to.dimension, usedDensity: density.density };
    return { ok: true, quantity: roundTo(grams / density.density / to.toBase, 6), unit: to.canonical, dimension: to.dimension, usedDensity: density.density };
  }
  return { ok: false, quantity: null, unit: to.canonical, dimension: to.dimension, reason: 'incompatible_dimensions' };
}

export interface IngredientLine {
  name: string;
  quantity?: number | null;
  unit?: string | null;
  category?: string | null;
  note?: string | null;
  recipeId?: string | null;
  /** Optional estimated unit price in minor units (per whole unit). */
  estimatedPriceMinor?: number | null;
  currency?: string | null;
}

export interface AggregatedIngredient {
  name: string;
  normalizedName: string;
  quantity: number | null;
  unit: string | null;
  displayQuantity: string;
  category: ShoppingCategoryKey;
  notes: string[];
  sources: Array<{ recipeId: string | null; quantity: number | null; unit: string | null }>;
  conversions: Array<{ from: string; to: string; usedDensity?: number }>;
  estimatedPriceMinor: number | null;
  estimatedLineMinor: number | null;
}

export interface IncompatibleMerge {
  name: string;
  keptSeparate: Array<{ quantity: number | null; unit: string | null; reason: string }>;
}

/** Scales recipe ingredients for a target serving count. `quantity` is a decimal cooking amount, not money. */
export function scaleIngredientsForServings(ingredients: IngredientLine[], originalServings: number, targetServings: number): IngredientLine[] {
  if (!Number.isFinite(originalServings) || originalServings <= 0) throw new Error('Original servings must be positive');
  if (!Number.isFinite(targetServings) || targetServings <= 0 || targetServings > 100) throw new Error('Target servings must be between 1 and 100');
  const factor = targetServings / originalServings;
  return ingredients.map((ing) => ({
    ...ing,
    quantity: typeof ing.quantity === 'number' && Number.isFinite(ing.quantity)
      ? roundTo(ing.quantity * factor, 3)
      : ing.quantity ?? null,
  }));
}

/** Chooses a friendly unit for a total expressed in dimension base units. */
function friendlyUnit(dimension: UnitDimension, baseTotal: number): { quantity: number; unit: string } {
  if (dimension === 'mass') {
    if (baseTotal >= 1000) return { quantity: roundQuantity(baseTotal / 1000, 'kg'), unit: 'kg' };
    return { quantity: roundQuantity(baseTotal, 'g'), unit: 'g' };
  }
  if (dimension === 'volume') {
    if (baseTotal >= 1000) return { quantity: roundQuantity(baseTotal / 1000, 'l'), unit: 'l' };
    return { quantity: roundQuantity(baseTotal, 'ml'), unit: 'ml' };
  }
  if (dimension === 'count') {
    if (baseTotal >= 12 && baseTotal % 12 === 0) return { quantity: roundQuantity(baseTotal / 12, 'dozen'), unit: 'dozen' };
    return { quantity: roundQuantity(baseTotal, 'piece'), unit: 'piece' };
  }
  return { quantity: roundQuantity(baseTotal, null), unit: '' };
}

/**
 * Aggregates ingredient lines by normalized name. Compatible units are converted and summed;
 * incompatible units are kept as separate lines and reported in `incompatible`.
 */
export function aggregateIngredients(lines: IngredientLine[], options: { allowDensity?: boolean } = {}): { items: AggregatedIngredient[]; incompatible: IncompatibleMerge[] } {
  interface Bucket {
    name: string; normalizedName: string; category: ShoppingCategoryKey;
    entries: Array<{ quantity: number | null; unit: string | null; recipeId: string | null }>;
    notes: string[]; priceMinor: number | null; currency: string | null;
  }
  const buckets = new Map<string, Bucket>();
  for (const line of lines) {
    const name = line.name.trim();
    if (!name) continue;
    const key = ingredientKey(name);
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        name, normalizedName: key,
        category: (line.category && line.category in shoppingCategoryMap() ? line.category as ShoppingCategoryKey : classifyProduct(name)),
        entries: [], notes: [], priceMinor: line.estimatedPriceMinor ?? null, currency: line.currency ?? null,
      };
      buckets.set(key, bucket);
    }
    bucket.entries.push({ quantity: typeof line.quantity === 'number' && Number.isFinite(line.quantity) ? line.quantity : null, unit: line.unit ?? null, recipeId: line.recipeId ?? null });
    if (line.note && !bucket.notes.includes(line.note)) bucket.notes.push(line.note);
    if (line.estimatedPriceMinor && !bucket.priceMinor) bucket.priceMinor = line.estimatedPriceMinor;
  }
  const items: AggregatedIngredient[] = [];
  const incompatible: IncompatibleMerge[] = [];
  for (const bucket of [...buckets.values()].sort((a, b) => a.normalizedName.localeCompare(b.normalizedName))) {
    const numeric = bucket.entries.filter((e) => e.quantity !== null);
    const nonNumeric = bucket.entries.filter((e) => e.quantity === null);
    // Group numeric entries by resolved unit dimension. Custom/missing units stay separate unless identical canonical unit.
    const groups: Array<{ resolved: ResolvedUnit | null; entries: typeof numeric }> = [];
    for (const entry of numeric) {
      const resolved = resolveUnit(entry.unit);
      let group: (typeof groups)[number] | undefined;
      if (!resolved) group = groups.find((g) => g.resolved === null);
      else if (resolved.dimension === 'custom') group = groups.find((g) => g.resolved?.canonical === resolved.canonical);
      else group = groups.find((g) => g.resolved && g.resolved.dimension === resolved.dimension && (g.resolved.dimension !== 'volume' || g.resolved.canonical === resolved.canonical || true));
      if (!group) { group = { resolved, entries: [] }; groups.push(group); }
      group.entries.push(entry);
    }
    // Merge the primary group (largest dimension by mass/volume/count priority order of first group) and report others.
    if (!groups.length) {
      // Quantity-less ingredients (e.g. "salt to taste"): show as an item with null quantity.
      const first = nonNumeric[0] ?? bucket.entries[0];
      items.push({
        name: bucket.name, normalizedName: bucket.normalizedName, quantity: null, unit: first?.unit ?? null,
        displayQuantity: first?.unit ? `as needed (${first.unit})` : 'as needed',
        category: bucket.category, notes: bucket.notes,
        sources: bucket.entries.map((e) => ({ recipeId: e.recipeId, quantity: e.quantity, unit: e.unit })),
        conversions: [], estimatedPriceMinor: bucket.priceMinor, estimatedLineMinor: null,
      });
      continue;
    }
    // If multiple distinct custom units exist or incompatible dimensions can't bridge, keep first group and report others.
    const primary = groups[0]!;
    const others = groups.slice(1);
    const separated: IncompatibleMerge['keptSeparate'] = [];
    let totalInPrimaryBase = 0;
    const conversions: AggregatedIngredient['conversions'] = [];
    const primaryDimension = primary.resolved?.dimension ?? null;
    // Determine whether all groups can be bridged by density. If a group's dimension differs and no density exists, keep separate.
    const density = densityFor(bucket.name);
    let useDensity = false;
    if (groups.length > 1 && primary.resolved && others.every((o) => o.resolved && o.resolved.dimension !== 'custom' && o.resolved.dimension !== primary.resolved!.dimension)) {
      const dims = new Set(groups.map((g) => g.resolved?.dimension));
      const bridgeable = dims.size === 2 && ((dims.has('mass') && dims.has('volume'))) && density && options.allowDensity;
      if (bridgeable) useDensity = true;
    }
    const targetUnit = primary.resolved?.canonical ?? null;
    const addEntry = (entry: { quantity: number | null; unit: string | null }) => {
      if (entry.quantity === null) return;
      if (!primary.resolved) { totalInPrimaryBase += entry.quantity; return; }
      if (entry.unit && primary.resolved && resolveUnit(entry.unit)?.canonical === primary.resolved.canonical) {
        totalInPrimaryBase += entry.quantity * (primary.resolved.toBase || 1);
        return;
      }
      // Convert to primary canonical unit.
      const converted = convertQuantity(entry.quantity, entry.unit, primary.resolved!.canonical, bucket.name, { allowDensity: useDensity });
      if (converted.ok && converted.quantity !== null) {
        totalInPrimaryBase += converted.quantity * (primary.resolved!.toBase || 1) * (primary.resolved!.dimension === 'mass' || primary.resolved!.dimension === 'volume' || primary.resolved!.dimension === 'count' ? 1 : 1) / (1);
        // Note: convertQuantity returned in primary canonical units; multiply by toBase to store in dimension base.
        // Correct double-scaling: converted.quantity is already in canonical units, so toBase restores base units.
        conversions.push({ from: entry.unit ?? '', to: primary.resolved!.canonical, usedDensity: converted.usedDensity });
      }
    };
    for (const entry of primary.entries) addEntry(entry);
    for (const group of others) {
      for (const entry of group.entries) {
        const converted = convertQuantity(entry.quantity ?? 0, entry.unit, primary.resolved?.canonical ?? null, bucket.name, { allowDensity: useDensity });
        if (converted.ok && converted.quantity !== null && primary.resolved) {
          totalInPrimaryBase += converted.quantity * primary.resolved.toBase;
          conversions.push({ from: entry.unit ?? '', to: primary.resolved.canonical, usedDensity: converted.usedDensity });
        } else {
          separated.push({ quantity: entry.quantity, unit: entry.unit, reason: converted.reason ?? 'incompatible_units' });
        }
      }
    }
    if (primary.resolved) {
      let quantity: number; let unit: string;
      if (primary.resolved.dimension === 'custom') {
        unit = primary.resolved.canonical;
        quantity = roundQuantity(totalInPrimaryBase / (primary.resolved.toBase || 1), unit);
      } else {
        const friendly = friendlyUnit(primary.resolved.dimension, totalInPrimaryBase);
        quantity = friendly.quantity; unit = friendly.unit;
        // Keep a kitchen measure (tsp/tbsp/cup) only when every source already used that exact unit.
        const kitchenOnly = others.length === 0 && primary.entries.every((e) => resolveUnit(e.unit)?.canonical === primary.resolved!.canonical);
        if (primary.resolved.dimension === 'volume' && ['tsp', 'tbsp', 'cup'].includes(primary.resolved.canonical) && totalInPrimaryBase < 1000 && kitchenOnly) {
          quantity = roundQuantity(totalInPrimaryBase / primary.resolved.toBase, primary.resolved.canonical);
          unit = primary.resolved.canonical;
        }
      }
      const lineMinor = bucket.priceMinor !== null ? Math.round(bucket.priceMinor * (quantity || 1)) : null;
      items.push({
        name: bucket.name, normalizedName: bucket.normalizedName, quantity, unit,
        displayQuantity: `${formatQuantityForDisplay(quantity, unit)}${nonNumeric.length ? ' + as needed' : ''}`,
        category: bucket.category, notes: bucket.notes,
        sources: bucket.entries.map((e) => ({ recipeId: e.recipeId, quantity: e.quantity, unit: e.unit })),
        conversions, estimatedPriceMinor: bucket.priceMinor, estimatedLineMinor: lineMinor,
      });
      if (separated.length) incompatible.push({ name: bucket.name, keptSeparate: separated });
    } else {
      // No unit specified: sum as plain count-like quantity with null unit.
      const total = primary.entries.reduce((a, e) => a + (e.quantity ?? 0), 0);
      items.push({
        name: bucket.name, normalizedName: bucket.normalizedName, quantity: roundQuantity(total, null), unit: null,
        displayQuantity: formatQuantityForDisplay(roundQuantity(total, null), null),
        category: bucket.category, notes: bucket.notes,
        sources: bucket.entries.map((e) => ({ recipeId: e.recipeId, quantity: e.quantity, unit: e.unit })),
        conversions, estimatedPriceMinor: bucket.priceMinor, estimatedLineMinor: bucket.priceMinor !== null ? Math.round(bucket.priceMinor * (total || 1)) : null,
      });
      if (separated.length) incompatible.push({ name: bucket.name, keptSeparate: separated });
    }
  }
  return { items, incompatible };
}

function shoppingCategoryMap(): Record<string, true> {
  return { fruits: true, vegetables: true, meat_seafood: true, dairy: true, bakery: true, pantry: true, beverages: true, frozen: true, household: true, personal_care: true, baby: true, pet: true, other: true };
}

export function formatQuantityForDisplay(quantity: number | null, unit: string | null): string {
  if (quantity === null || !Number.isFinite(quantity)) return unit ? `as needed (${unitLabel(unit)})` : 'as needed';
  const rounded = roundQuantity(quantity, unit);
  const text = Math.abs(rounded - Math.round(rounded)) < 0.001 ? String(Math.round(rounded)) : String(Number(rounded.toFixed(2)));
  return unit ? `${text} ${unitLabel(unit)}` : text;
}

/* ---------------------------------------------------------------- Pantry deduction --------------------------- */

export interface PantryLike {
  id: string;
  name: string;
  quantity: number | null;
  unit: string | null;
  category?: string | null;
  minimumQuantity?: number | null;
  expiresOn?: string | null;
}

export interface PantryDeductionResult {
  adjustedItems: Array<AggregatedIngredient & { pantryDeducted?: boolean; pantryDeductedFrom?: string; shortfall?: string | null }>;
  deductions: Array<{ groceryName: string; pantryId: string; pantryName: string; deductedQuantity: number; unit: string; remainingPantry: number }>;
  skipped: Array<{ groceryName: string; pantryId?: string; reason: string }>;
  needsConfirmation: Array<{ pantryId: string; name: string; quantity: number | null; unit: string | null }>;
  lowStockSuggestions: Array<{ pantryId: string; name: string; remaining: number; unit: string | null; reason: string }>;
}

/**
 * Deducts pantry quantities from aggregated grocery items ONLY when the caller explicitly confirms
 * which pantry rows to use. Unconfirmed rows are returned in `needsConfirmation` for user review.
 */
export function applyPantryDeduction(items: AggregatedIngredient[], pantry: PantryLike[], confirmedPantryIds: string[]): PantryDeductionResult {
  const confirmed = new Set(confirmedPantryIds);
  const remaining = new Map<string, { qty: number; unit: string | null }>();
  for (const p of pantry) if (p.quantity !== null && Number.isFinite(p.quantity)) remaining.set(p.id, { qty: p.quantity, unit: p.unit });
  const needsConfirmation = pantry.filter((p) => p.quantity !== null && !confirmed.has(p.id)).map((p) => ({ pantryId: p.id, name: p.name, quantity: p.quantity, unit: p.unit }));
  const deductions: PantryDeductionResult['deductions'] = [];
  const skipped: PantryDeductionResult['skipped'] = [];
  const adjustedItems: PantryDeductionResult['adjustedItems'] = [];

  for (const item of items) {
    if (item.quantity === null) { adjustedItems.push({ ...item }); continue; }
    const pantryMatch = pantry.find((p) => ingredientKey(p.name) === item.normalizedName && p.quantity !== null);
    if (!pantryMatch) { adjustedItems.push({ ...item }); continue; }
    if (!confirmed.has(pantryMatch.id)) {
      skipped.push({ groceryName: item.name, pantryId: pantryMatch.id, reason: 'pantry_quantity_needs_confirmation' });
      adjustedItems.push({ ...item });
      continue;
    }
    const avail = remaining.get(pantryMatch.id);
    if (!avail || avail.qty <= 0) { skipped.push({ groceryName: item.name, pantryId: pantryMatch.id, reason: 'pantry_empty' }); adjustedItems.push({ ...item }); continue; }
    // Convert pantry quantity into the grocery item's unit.
    const conv = convertQuantity(avail.qty, avail.unit, item.unit, item.name, { allowDensity: true });
    if (!conv.ok || conv.quantity === null) {
      skipped.push({ groceryName: item.name, pantryId: pantryMatch.id, reason: conv.reason ?? 'incompatible_units' });
      adjustedItems.push({ ...item });
      continue;
    }
    const availableInItemUnit = conv.quantity;
    const used = Math.min(item.quantity, availableInItemUnit);
    const leftoverPantryInItemUnit = availableInItemUnit - used;
    const backToPantry = convertQuantity(leftoverPantryInItemUnit, item.unit, pantryMatch.unit, item.name, { allowDensity: true });
    // Update remaining in pantry's own unit.
    if (backToPantry.ok && backToPantry.quantity !== null) remaining.set(pantryMatch.id, { qty: backToPantry.quantity, unit: pantryMatch.unit });
    else remaining.set(pantryMatch.id, { qty: avail.qty - (used / Math.max(conv.quantity, 0.000001)) * avail.qty, unit: avail.unit });
    const newQty = roundQuantity(item.quantity - used, item.unit);
    const shortfallText = used < item.quantity ? `Pantry covers ${formatQuantityForDisplay(used, item.unit)}; buy ${formatQuantityForDisplay(newQty, item.unit)} more.` : null;
    deductions.push({
      groceryName: item.name, pantryId: pantryMatch.id, pantryName: pantryMatch.name,
      deductedQuantity: roundQuantity(used, item.unit), unit: item.unit ?? 'piece',
      remainingPantry: roundQuantity(remaining.get(pantryMatch.id)!.qty, pantryMatch.unit),
    });
    if (newQty <= 0.0001 && shortfallText === null) {
      // Fully covered by pantry: omit from shopping list but keep record in deductions.
      continue;
    }
    adjustedItems.push({
      ...item, quantity: newQty, displayQuantity: formatQuantityForDisplay(newQty, item.unit),
      pantryDeducted: true, pantryDeductedFrom: pantryMatch.name, shortfall: shortfallText,
      estimatedLineMinor: item.estimatedPriceMinor !== null ? Math.round(item.estimatedPriceMinor * (newQty || 1)) : null,
    });
  }
  const lowStockSuggestions: PantryDeductionResult['lowStockSuggestions'] = [];
  for (const p of pantry) {
    const rem = remaining.get(p.id);
    if (!rem) continue;
    const min = p.minimumQuantity ?? 0;
    if (min > 0 && rem.qty <= min) lowStockSuggestions.push({ pantryId: p.id, name: p.name, remaining: roundQuantity(rem.qty, p.unit), unit: p.unit, reason: `At or below your minimum (${min} ${unitLabel(p.unit ?? '')})` });
  }
  return { adjustedItems, deductions, skipped, needsConfirmation, lowStockSuggestions };
}

/* ---------------------------------------------------------------- List generation --------------------------- */

export interface ExistingShoppingLike { name: string; unit?: string | null; checked?: boolean }

export interface GroceryGenerationResult {
  items: Array<AggregatedIngredient & { pantryDeducted?: boolean; pantryDeductedFrom?: string; shortfall?: string | null }>;
  duplicatesSkipped: Array<{ name: string; reason: string; existingName: string }>;
  incompatible: IncompatibleMerge[];
  pantry: PantryDeductionResult;
  estimatedTotalMinor: number;
  currency: string | null;
  notices: string[];
}

/** Builds a deduplicated grocery draft from recipe-scaled ingredients with optional confirmed pantry deduction. */
export function buildGroceryList(input: {
  ingredients: IngredientLine[];
  existing?: ExistingShoppingLike[];
  pantry?: PantryLike[];
  confirmedPantryIds?: string[];
  currency?: string | null;
}): GroceryGenerationResult {
  const aggregated = aggregateIngredients(input.ingredients);
  const pantryResult = applyPantryDeduction(aggregated.items, input.pantry ?? [], input.confirmedPantryIds ?? []);
  const existing = input.existing ?? [];
  const duplicatesSkipped: GroceryGenerationResult['duplicatesSkipped'] = [];
  const finalItems: GroceryGenerationResult['items'] = [];
  for (const item of pantryResult.adjustedItems) {
    const duplicate = existing.find((e) => ingredientKey(e.name) === item.normalizedName);
    if (duplicate) {
      duplicatesSkipped.push({ name: item.name, existingName: duplicate.name, reason: 'already_on_list' });
      continue;
    }
    finalItems.push(item);
  }
  const estimatedTotalMinor = finalItems.reduce((a, i) => a + (i.estimatedLineMinor ?? 0), 0);
  const notices = [
    'Recipe ingredients are combined only when units are compatible. Incompatible units stay separate for you to check.',
    'Pantry quantities are deducted only for items you explicitly confirmed. Please verify stock before shopping.',
    'Allergen and dietary information is shown for reference only and is not a guarantee. Check packaging and suitability yourself.',
  ];
  if (pantryResult.needsConfirmation.length) notices.push('Some pantry items have quantities that were not confirmed, so they were not deducted.');
  return { items: finalItems, duplicatesSkipped, incompatible: aggregated.incompatible, pantry: pantryResult, estimatedTotalMinor, currency: input.currency ?? null, notices };
}

/** Budget estimate for a list using per-item price hints (minor units per unit). */
export function estimateGroceryBudget(items: Array<{ name: string; quantity: number | null; unit?: string | null }>, priceHints: Array<{ name: string; unitPriceMinor: number; unit?: string | null; currency?: string | null }>): { totalMinor: number; currency: string | null; lines: Array<{ name: string; quantity: number; unitPriceMinor: number; lineTotalMinor: number; matched: boolean }>; unmatched: string[] } {
  let total = 0; const lines: GroceryGenerationResult['items'] extends never ? never : Array<{ name: string; quantity: number; unitPriceMinor: number; lineTotalMinor: number; matched: boolean }> = [];
  const unmatched: string[] = [];
  for (const item of items) {
    const hint = priceHints.find((h) => normalizeItemName(h.name) === normalizeItemName(item.name));
    const qty = item.quantity && item.quantity > 0 ? item.quantity : 1;
    if (!hint) { unmatched.push(item.name); continue; }
    const lineTotalMinor = Math.round(hint.unitPriceMinor * qty);
    total += lineTotalMinor;
    lines.push({ name: item.name, quantity: qty, unitPriceMinor: hint.unitPriceMinor, lineTotalMinor, matched: true });
  }
  const currency = priceHints.find((h) => h.currency)?.currency ?? null;
  return { totalMinor: total, currency, lines, unmatched };
}

/** Parses simple ingredient text lines like "2 cups rice" or "1 1/2 tsp salt" into structured lines. */
export function parseIngredientLine(line: string): IngredientLine | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  const m = /^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)\s*([a-zA-Z]+)?\s+(.+)$/.exec(trimmed);
  let quantity: number | null = null; let unit: string | null = null; let name = trimmed;
  if (m) {
    const raw = m[1]!;
    const mixed = /^(\d+)\s+(\d+)\/(\d+)$/.exec(raw);
    if (mixed) quantity = Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
    else if (raw.includes('/')) { const [a, b] = raw.split('/').map(Number) as [number, number]; quantity = b ? a / b : null; }
    else quantity = Number(raw);
    const maybeUnit = (m[2] ?? '').toLowerCase();
    if (m[2] && resolveUnit(maybeUnit)?.known) {
      unit = maybeUnit; name = m[3]!.trim();
    } else if (m[2] && !['of', 'large', 'small', 'medium'].includes(maybeUnit)) {
      // Unknown token after number is likely part of the ingredient name.
      unit = maybeUnit; name = m[3]!.trim();
    } else name = `${m[2] ?? ''} ${m[3] ?? ''}`.trim();
  }
  return { name, quantity, unit, category: classifyProduct(name) };
}
