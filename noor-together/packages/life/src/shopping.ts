/** Deterministic shopping classification and grocery aggregation. */

export const shoppingCategoryKeys = [
  'fruits', 'vegetables', 'meat_seafood', 'dairy', 'bakery', 'pantry', 'beverages', 'frozen',
  'household', 'personal_care', 'baby', 'pet', 'other',
] as const;
export type ShoppingCategoryKey = (typeof shoppingCategoryKeys)[number];

export const shoppingCategories: Record<ShoppingCategoryKey, { label: string; color: string; icon: string }> = {
  fruits: { label: 'Fruits', color: '#E9A23B', icon: 'nutrition-outline' },
  vegetables: { label: 'Vegetables', color: '#5E9F73', icon: 'leaf-outline' },
  meat_seafood: { label: 'Meat & seafood', color: '#C26868', icon: 'fish-outline' },
  dairy: { label: 'Dairy', color: '#7BA7D9', icon: 'water-outline' },
  bakery: { label: 'Bakery', color: '#C9A06C', icon: 'cafe-outline' },
  pantry: { label: 'Pantry', color: '#B58B5A', icon: 'basket-outline' },
  beverages: { label: 'Beverages', color: '#4FA6A0', icon: 'cafe-outline' },
  frozen: { label: 'Frozen food', color: '#76A9C7', icon: 'snow-outline' },
  household: { label: 'Household supplies', color: '#7C8FA6', icon: 'home-outline' },
  personal_care: { label: 'Personal care', color: '#C68AA8', icon: 'heart-outline' },
  baby: { label: 'Baby products', color: '#E7B7A1', icon: 'happy-outline' },
  pet: { label: 'Pet supplies', color: '#9E8C6C', icon: 'paw-outline' },
  other: { label: 'Other', color: '#8A9199', icon: 'ellipsis-horizontal-outline' },
};

export function normalizeItemName(name: string): string {
  return name.trim().toLowerCase().replace(/[^a-z0-9\u0600-\u06ff\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

interface DictEntry { category: ShoppingCategoryKey; keywords: string[] }

/** Deterministic household product dictionary. First matching keyword wins in declaration order. */
const dictionary: DictEntry[] = [
  { category: 'fruits', keywords: ['apple', 'banana', 'orange', 'mango', 'grapes', 'strawberr', 'blueberr', 'lemon', 'lime', 'avocado', 'watermelon', 'melon', 'peach', 'pear', 'pineapple', 'kiwi', 'papaya', 'pomegranate', 'dates', 'fig', 'cherry', 'fruit', 'berries'] },
  { category: 'vegetables', keywords: ['tomato', 'potato', 'onion', 'garlic', 'carrot', 'broccoli', 'spinach', 'cucumber', 'pepper', 'lettuce', 'cabbage', 'cauliflower', 'zucchini', 'aubergine', 'eggplant', 'mushroom', 'peas', 'corn', 'celery', 'ginger', 'chilli', 'chili', 'herb', 'parsley', 'coriander', 'mint', 'spring onion', 'leek', 'pumpkin', 'sweet potato', 'okra', 'beans', 'vegetable'] },
  { category: 'meat_seafood', keywords: ['chicken', 'beef', 'lamb', 'mutton', 'turkey', 'mince', 'steak', 'fish', 'salmon', 'tuna', 'shrimp', 'prawn', 'crab', 'sausage', 'meat', 'seafood', 'eggs', 'egg'] },
  { category: 'dairy', keywords: ['milk', 'cheese', 'yoghurt', 'yogurt', 'butter', 'cream', 'labneh', 'paneer', 'ghee', 'kefir', 'curd'] },
  { category: 'bakery', keywords: ['bread', 'bagel', 'croissant', 'pita', 'flatbread', 'bun', 'roll', 'cake', 'pastry', 'tortilla', 'naan', 'rusk', 'bakery'] },
  { category: 'frozen', keywords: ['frozen', 'ice cream', 'icecream', 'peas frozen', 'fish fingers', 'pizza frozen', 'frozen berries', 'frozen vegetables'] },
  { category: 'beverages', keywords: ['water', 'juice', 'tea', 'coffee', 'cola', 'soda', 'drink', 'squash', 'cordial', 'smoothie', 'lemonade', 'coconut water', 'sparkling'] },
  { category: 'pantry', keywords: ['rice', 'pasta', 'flour', 'sugar', 'salt', 'oil', 'olive oil', 'lentil', 'chickpea', 'bean', 'oats', 'cereal', 'spice', 'cumin', 'turmeric', 'cinnamon', 'honey', 'jam', 'sauce', 'passata', 'stock', 'couscous', 'bulgur', 'barley', 'nuts', 'almond', 'walnut', 'pistachio', 'sesame', 'cocoa', 'baking', 'vinegar', 'soy', 'canned', 'tin', 'tuna can', 'noodles', 'snack', 'biscuit', 'cracker', 'chocolate', 'coconut milk', 'tahini'] },
  { category: 'household', keywords: ['detergent', 'soap', 'tissue', 'paper towel', 'toilet paper', 'bin bag', 'trash bag', 'cleaning', 'bleach', 'sponge', 'dishwash', 'laundry', 'foil', 'cling film', 'batteries', 'light bulb', 'candle', 'air freshener'] },
  { category: 'personal_care', keywords: ['shampoo', 'conditioner', 'toothpaste', 'toothbrush', 'deodorant', 'razor', 'lotion', 'moisturiser', 'moisturizer', 'sunscreen', 'sanitary', 'cotton wool', 'vitamin', 'medicine', 'plaster', 'hand wash', 'body wash', 'face wash', 'perfume', 'comb', 'hair'] },
  { category: 'baby', keywords: ['nappy', 'diaper', 'baby', 'infant', 'formula', 'wipes', 'dummy', 'pacifier', 'baby food', 'bib'] },
  { category: 'pet', keywords: ['pet food', 'cat food', 'dog food', 'cat litter', 'bird seed', 'pet treat', 'cat', 'dog treat', 'fish food', 'pet'] },
];

/** Classifies a product name deterministically into a shopping category. */
export function classifyProduct(name: string): ShoppingCategoryKey {
  const normalized = normalizeItemName(name);
  if (!normalized) return 'other';
  for (const entry of dictionary) {
    for (const keyword of entry.keywords) {
      if (normalized === keyword) return entry.category;
      const pattern = new RegExp(`(^|\\s)${keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(s|es)?(\\s|$)`);
      if (pattern.test(normalized)) return entry.category;
    }
  }
  return 'other';
}

/** Exposes dictionary entries for seeding the product_dictionary table (deterministic order). */
export function productDictionaryEntries(): Array<{ id: string; term: string; category: ShoppingCategoryKey; position: number }> {
  const seen = new Set<string>();
  const out: Array<{ id: string; term: string; category: ShoppingCategoryKey; position: number }> = [];
  let position = 0;
  for (const entry of dictionary) {
    for (const keyword of entry.keywords) {
      if (seen.has(keyword)) continue;
      seen.add(keyword);
      out.push({ id: `dict:${keyword.replace(/\s+/g, '-')}`, term: keyword, category: entry.category, position: position++ });
    }
  }
  return out;
}

export interface IngredientLike {
  name: string;
  quantity?: number | null;
  unit?: string | null;
  category?: ShoppingCategoryKey | null;
}

export interface ShoppingDraftItem {
  name: string;
  quantity: number | null;
  unit: string | null;
  category: ShoppingCategoryKey;
  source: string;
}

/** Checks for an existing matching item; deterministic and case/unit aware. */
export function sameShoppingItem(a: Pick<ShoppingDraftItem, 'name' | 'unit'>, b: Pick<ShoppingDraftItem, 'name' | 'unit'>): boolean {
  return normalizeItemName(a.name) === normalizeItemName(b.name) && (a.unit ?? '').toLowerCase() === (b.unit ?? '').toLowerCase();
}

/** Generates a deduplicated, category-sorted shopping list from recipe ingredients. Quantities merge only with identical units. */
export function buildShoppingDraft(ingredients: IngredientLike[]): ShoppingDraftItem[] {
  const out: ShoppingDraftItem[] = [];
  for (const ing of ingredients) {
    if (!ing.name.trim()) continue;
    const unit = ing.unit?.trim().toLowerCase() || null;
    const existing = out.find((item) => sameShoppingItem(item, { name: ing.name, unit }));
    const qty = typeof ing.quantity === 'number' && Number.isFinite(ing.quantity) && ing.quantity > 0 ? ing.quantity : null;
    if (existing) {
      if (qty !== null) existing.quantity = (existing.quantity ?? 0) + qty;
    } else {
      out.push({
        name: ing.name.trim(), quantity: qty, unit,
        category: ing.category ?? classifyProduct(ing.name),
        source: 'recipe',
      });
    }
  }
  const order = new Map(shoppingCategoryKeys.map((k, i) => [k, i]));
  return out.sort((a, b) => (order.get(a.category)! - order.get(b.category)!) || normalizeItemName(a.name).localeCompare(normalizeItemName(b.name)));
}

/** Atomic shopping-mode mutation idempotency key. */
export function shoppingItemKey(listId: string, clientMutationId: string): string {
  return `${listId}:${clientMutationId}`;
}

/** Deterministic estimated total (minor units × quantity, rounded half away from zero per line). */
export function estimateShoppingTotal(items: Array<{ estimatedPriceMinor: number | null; quantity: number | null }>): number {
  let total = 0;
  for (const item of items) {
    if (item.estimatedPriceMinor === null) continue;
    const qty = item.quantity && item.quantity > 0 ? item.quantity : 1;
    total += Math.round(item.estimatedPriceMinor * qty);
  }
  return total;
}
