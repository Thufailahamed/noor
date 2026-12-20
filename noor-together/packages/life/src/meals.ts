/** Recipe helpers: serving adjustment without float drift. */

export const mealSlots = ['breakfast', 'lunch', 'dinner', 'snack', 'suhoor', 'iftar', 'custom'] as const;
export type MealSlot = (typeof mealSlots)[number];

export interface Ingredient {
  name: string;
  quantity?: number | null;
  unit?: string | null;
  note?: string | null;
  category?: string | null;
}

export function parseQuantity(value: string): number | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  // Mixed fraction e.g. "1 1/2"
  const mixed = /^(\d+)\s+(\d+)\/(\d+)$/.exec(trimmed);
  if (mixed && Number(mixed[3]) !== 0) return Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]);
  const frac = /^(\d+)\/(\d+)$/.exec(trimmed);
  if (frac && Number(frac[2]) !== 0) return Number(frac[1]) / Number(frac[2]);
  const num = Number(trimmed);
  return Number.isFinite(num) && num >= 0 ? num : null;
}

export function formatQuantity(value: number): string {
  if (!Number.isFinite(value) || value < 0) return '';
  if (Math.abs(value - Math.round(value)) < 0.005) return String(Math.round(value));
  // Common kitchen fractions for readability.
  const whole = Math.floor(value);
  const frac = value - whole;
  const fractions: Array<[number, string]> = [[0.25, '1/4'], [1 / 3, '1/3'], [0.5, '1/2'], [2 / 3, '2/3'], [0.75, '3/4']];
  for (const [v, label] of fractions) {
    if (Math.abs(frac - v) < 0.03) return whole > 0 ? `${whole} ${label}` : label;
  }
  return (Math.round(value * 100) / 100).toString();
}

/** Scales a recipe's ingredients for a new serving count. Non-numeric quantities are preserved unchanged. */
export function scaleIngredients(ingredients: Ingredient[], originalServings: number, targetServings: number): Ingredient[] {
  if (!Number.isFinite(originalServings) || originalServings <= 0) throw new Error('Original servings must be positive');
  if (!Number.isFinite(targetServings) || targetServings <= 0 || targetServings > 100) throw new Error('Target servings must be between 1 and 100');
  const factor = targetServings / originalServings;
  return ingredients.map((ing) => ({
    ...ing,
    quantity: typeof ing.quantity === 'number' && Number.isFinite(ing.quantity) ? Math.round(ing.quantity * factor * 1000) / 1000 : ing.quantity ?? null,
  }));
}

/** Scales free-text ingredient lines like "1 1/2 cups rice". */
export function scaleIngredientLine(line: string, factor: number): string {
  const trimmed = line.trim();
  if (!trimmed || !Number.isFinite(factor) || factor <= 0) return trimmed;
  const match = /^(\d+\s+\d+\/\d+|\d+\/\d+|\d+(?:\.\d+)?)\s*(.*)$/.exec(trimmed);
  if (!match) return trimmed;
  const qty = parseQuantity(match[1]!);
  if (qty === null) return trimmed;
  const rest = match[2] ?? '';
  const unitWord = /^(g|kg|ml|l|oz|lb|cup|cups|tbsp|tsp|clove|cloves|can|cans|slice|slices|piece|pieces)\b/i.exec(rest)?.[1];
  const scaled = qty * factor;
  // Avoid awkward tiny decimals for grams/millilitres by rounding to whole numbers.
  const rounded = unitWord && /^(g|kg|ml|l)$/i.test(unitWord) ? Math.round(scaled) : Math.round(scaled * 100) / 100;
  return `${formatQuantity(rounded)} ${rest}`.trim();
}
