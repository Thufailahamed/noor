import { index, integer, primaryKey, real, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { users } from './core';

const createdAt = () => integer('created_at', { mode: 'number' }).notNull();
const updatedAt = () => integer('updated_at', { mode: 'number' }).notNull();

export const foods = sqliteTable(
  'foods',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    description: text('description'),
    category: text('category').notNull(),
    cuisine: text('cuisine').notNull(),
    halalStatus: text('halal_status', { enum: ['halal', 'vegetarian', 'vegan', 'contains_pork', 'unknown'] })
      .notNull()
      .default('halal'),
    verificationStatus: text('verification_status', { enum: ['verified', 'estimated', 'demonstration'] })
      .notNull()
      .default('demonstration'),
    servingLabel: text('serving_label').notNull(),
    servingGrams: real('serving_grams').notNull(),
    caloriesPer100g: real('calories_per_100g').notNull(),
    proteinPer100g: real('protein_per_100g').notNull(),
    carbsPer100g: real('carbs_per_100g').notNull(),
    fatPer100g: real('fat_per_100g').notNull(),
    fiberPer100g: real('fiber_per_100g'),
    sugarPer100g: real('sugar_per_100g'),
    sodiumMgPer100g: real('sodium_mg_per_100g'),
    emoji: text('emoji'),
    tags: text('tags', { mode: 'json' }).$type<string[]>().notNull(),
    isSeed: integer('is_seed', { mode: 'boolean' }).notNull().default(true),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('foods_name_idx').on(table.name),
    index('foods_category_idx').on(table.category),
    index('foods_cuisine_idx').on(table.cuisine),
  ],
);

export const foodServings = sqliteTable(
  'food_servings',
  {
    id: text('id').primaryKey(),
    foodId: text('food_id')
      .notNull()
      .references(() => foods.id, { onDelete: 'cascade' }),
    label: text('label').notNull(),
    grams: real('grams').notNull(),
    isDefault: integer('is_default', { mode: 'boolean' }).notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index('food_servings_food_idx').on(table.foodId)],
);

export const foodNutrients = sqliteTable(
  'food_nutrients',
  {
    id: text('id').primaryKey(),
    foodId: text('food_id')
      .notNull()
      .references(() => foods.id, { onDelete: 'cascade' }),
    nutrientKey: text('nutrient_key').notNull(),
    amountPer100g: real('amount_per_100g').notNull(),
    unit: text('unit').notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [uniqueIndex('food_nutrients_food_key_unique').on(table.foodId, table.nutrientKey)],
);

export const customFoods = sqliteTable(
  'custom_foods',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    servingLabel: text('serving_label').notNull(),
    servingGrams: real('serving_grams').notNull(),
    calories: real('calories').notNull(),
    proteinG: real('protein_g').notNull(),
    carbsG: real('carbs_g').notNull(),
    fatG: real('fat_g').notNull(),
    fiberG: real('fiber_g'),
    category: text('category'),
    cuisine: text('cuisine'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index('custom_foods_user_idx').on(table.userId)],
);

export const recipes = sqliteTable(
  'recipes',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').references(() => users.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    description: text('description'),
    servings: integer('servings').notNull().default(2),
    instructions: text('instructions', { mode: 'json' }).$type<string[]>().notNull(),
    caloriesPerServing: real('calories_per_serving').notNull(),
    proteinPerServing: real('protein_per_serving').notNull(),
    carbsPerServing: real('carbs_per_serving').notNull(),
    fatPerServing: real('fat_per_serving').notNull(),
    isPublic: integer('is_public', { mode: 'boolean' }).notNull().default(false),
    verificationStatus: text('verification_status', { enum: ['verified', 'estimated', 'demonstration'] })
      .notNull()
      .default('demonstration'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index('recipes_user_idx').on(table.userId), index('recipes_name_idx').on(table.name)],
);

export const recipeIngredients = sqliteTable(
  'recipe_ingredients',
  {
    id: text('id').primaryKey(),
    recipeId: text('recipe_id')
      .notNull()
      .references(() => recipes.id, { onDelete: 'cascade' }),
    foodId: text('food_id').references(() => foods.id, { onDelete: 'set null' }),
    nameSnapshot: text('name_snapshot').notNull(),
    quantity: real('quantity').notNull(),
    unit: text('unit').notNull(),
    grams: real('grams').notNull(),
    calories: real('calories').notNull().default(0),
    createdAt: createdAt(),
  },
  (table) => [index('recipe_ingredients_recipe_idx').on(table.recipeId)],
);

export const mealLogs = sqliteTable(
  'meal_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    localDate: text('local_date').notNull(),
    timezone: text('timezone').notNull().default('UTC'),
    mealType: text('meal_type', { enum: ['breakfast', 'lunch', 'dinner', 'snack', 'suhoor', 'iftar'] }).notNull(),
    loggedAt: integer('logged_at', { mode: 'number' }).notNull(),
    source: text('source', { enum: ['manual', 'scanner', 'recipe', 'plan', 'demo'] }).notNull().default('manual'),
    notes: text('notes'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index('meal_logs_user_date_idx').on(table.userId, table.localDate),
    index('meal_logs_user_logged_idx').on(table.userId, table.loggedAt),
  ],
);

export const mealItems = sqliteTable(
  'meal_items',
  {
    id: text('id').primaryKey(),
    mealLogId: text('meal_log_id')
      .notNull()
      .references(() => mealLogs.id, { onDelete: 'cascade' }),
    foodId: text('food_id').references(() => foods.id, { onDelete: 'set null' }),
    customFoodId: text('custom_food_id').references(() => customFoods.id, { onDelete: 'set null' }),
    recipeId: text('recipe_id').references(() => recipes.id, { onDelete: 'set null' }),
    nameSnapshot: text('name_snapshot').notNull(),
    servingLabel: text('serving_label').notNull(),
    quantity: real('quantity').notNull().default(1),
    grams: real('grams').notNull(),
    calories: real('calories').notNull(),
    proteinG: real('protein_g').notNull(),
    carbsG: real('carbs_g').notNull(),
    fatG: real('fat_g').notNull(),
    fiberG: real('fiber_g'),
    sugarG: real('sugar_g'),
    sodiumMg: real('sodium_mg'),
    emoji: text('emoji'),
    isEstimated: integer('is_estimated', { mode: 'boolean' }).notNull().default(false),
    verificationStatus: text('verification_status', { enum: ['verified', 'estimated', 'demonstration'] })
      .notNull()
      .default('demonstration'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index('meal_items_log_idx').on(table.mealLogId), index('meal_items_food_idx').on(table.foodId)],
);

export const mealPlans = sqliteTable(
  'meal_plans',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').references(() => users.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    description: text('description'),
    planType: text('plan_type', { enum: ['weekly', 'ramadan', 'custom'] }).notNull().default('weekly'),
    mealsJson: text('meals_json', { mode: 'json' }).$type<unknown>().notNull(),
    startDate: text('start_date'),
    endDate: text('end_date'),
    isTemplate: integer('is_template', { mode: 'boolean' }).notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index('meal_plans_user_idx').on(table.userId)],
);

export const favoriteFoods = sqliteTable(
  'favorite_foods',
  {
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    foodId: text('food_id')
      .notNull()
      .references(() => foods.id, { onDelete: 'cascade' }),
    createdAt: createdAt(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.foodId] })],
);

export const hydrationLogs = sqliteTable(
  'hydration_logs',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    amountMl: integer('amount_ml').notNull(),
    localDate: text('local_date').notNull(),
    timezone: text('timezone').notNull().default('UTC'),
    loggedAt: integer('logged_at', { mode: 'number' }).notNull(),
    source: text('source', { enum: ['quick_add', 'custom', 'demo'] }).notNull().default('quick_add'),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [index('hydration_user_date_idx').on(table.userId, table.localDate)],
);
