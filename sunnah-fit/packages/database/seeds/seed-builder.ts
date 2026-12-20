import {
  ACHIEVEMENT_CATALOG,
  DEFAULT_DASHBOARD_LAYOUT,
  DEFAULT_NOTIFICATION_PREFS,
  DEFAULT_PRIVACY_PREFS,
  DEMO_NUTRITION_TARGETS,
  EXERCISE_CATALOG,
  FOOD_CATALOG,
  MUSCLE_GROUPS,
  RAMADAN_MEAL_PLAN,
  WORKOUT_CATALOG,
  WORKOUT_PROGRAM_CATALOG,
  addDays,
  roundTo,
  toISODate,
  type ISODate,
  type NutritionFacts,
} from '@sunnahfit/shared';
import { scaleFoodServing } from '@sunnahfit/nutrition';

const DEMO_USER_EMAIL = 'demo@sunnahfit.example';
const DEMO_USER_ID = '11111111-1111-4111-8111-111111111111';
const DEMO_USER_NAME = 'Thufail';
const DEFAULT_PRAYER_VISIBILITY = { fajr: true, dhuhr: true, asr: true, maghrib: true, isha: true };
const DEFAULT_FASTING_PREFS = {
  preferredFastingDays: ['ramadan', 'monday_thursday'],
};
const DEFAULT_PREFERENCES = {
  theme: 'system',
  units: 'metric',
  language: 'en',
  weekStartsOn: 0,
  reducedMotion: false,
  hapticsEnabled: true,
  soundEnabled: true,
  notificationsEnabled: false,
  ramadanModeEnabled: false,
  hijriDateEnabled: true,
};
const DEFAULT_GOALS = {
  ...DEMO_NUTRITION_TARGETS,
  targetWeightKg: 74,
};

const TIMEZONE = 'Asia/Colombo';
const DEMO_PROFILE_ID = '22222222-2222-4222-8222-222222222222';
const DEMO_GOAL_ID = '33333333-3333-4333-8333-333333333333';
const DEMO_SUBSCRIPTION_ID = '44444444-4444-4444-8444-444444444444';

function sqlValue(value: unknown): string {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'NULL';
  if (typeof value === 'boolean') return value ? '1' : '0';
  if (typeof value === 'object') return sqlValue(JSON.stringify(value));
  return `'${String(value).replace(/'/g, "''")}'`;
}

function insert(table: string, columns: string[], rows: unknown[][]): string {
  if (rows.length === 0) return '';
  const values = rows.map((row) => `  (${row.map(sqlValue).join(', ')})`).join(',\n');
  return `INSERT OR IGNORE INTO ${table} (${columns.join(', ')}) VALUES\n${values};`;
}

function localTimestamp(date: ISODate, hour: number, minute = 0): number {
  return new Date(`${date}T${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00`).getTime();
}

function mealItemRow(
  itemId: string,
  mealId: string,
  foodId: string,
  servingIndex: number,
  quantity: number,
  createdAt: number,
): unknown[] {
  const food = FOOD_CATALOG.find((candidate) => candidate.id === foodId);
  if (!food) throw new Error(`Unknown seed food ${foodId}`);
  const serving = food.servings[servingIndex] ?? food.servings[0]!;
  const scaled = scaleFoodServing(food, serving, quantity);
  return [
    itemId,
    mealId,
    foodId,
    null,
    null,
    food.name,
    serving.label,
    quantity,
    scaled.grams,
    scaled.nutrition.calories,
    scaled.nutrition.proteinG,
    scaled.nutrition.carbsG,
    scaled.nutrition.fatG,
    scaled.nutrition.fiberG ?? null,
    scaled.nutrition.sugarG ?? null,
    scaled.nutrition.sodiumMg ?? null,
    food.tags.includes('suhoor') ? '🥣' : '🍽️',
    1,
    food.verificationStatus,
    createdAt,
    createdAt,
  ];
}

function sumFacts(items: Array<{ nutrition: NutritionFacts }>): NutritionFacts {
  return {
    calories: items.reduce((total, item) => total + item.nutrition.calories, 0),
    proteinG: roundTo(items.reduce((total, item) => total + item.nutrition.proteinG, 0), 1),
    carbsG: roundTo(items.reduce((total, item) => total + item.nutrition.carbsG, 0), 1),
    fatG: roundTo(items.reduce((total, item) => total + item.nutrition.fatG, 0), 1),
  };
}

/**
 * Builds deterministic, fictional development seed SQL. Dates are relative to
 * `now` so the dashboard always has "today" records after seeding.
 */
export function buildSeedSql(now: Date = new Date()): string {
  const today = toISODate(now);
  const nowMs = now.getTime();
  const statements: string[] = ['-- Generated development seed data. Fictional users only. Do not use in production.'];

  // ── Reference: muscle groups, exercises, programs, workouts ────────────────
  statements.push(
    insert(
      'muscle_groups',
      ['id', 'slug', 'name', 'body_region', 'created_at'],
      MUSCLE_GROUPS.map((group) => [group.id, group.slug, group.name, group.bodyRegion, nowMs]),
    ),
  );
  statements.push(
    insert(
      'exercises',
      [
        'id',
        'slug',
        'name',
        'description',
        'primary_muscle_group',
        'secondary_muscle_groups',
        'equipment',
        'difficulty',
        'instructions',
        'tips',
        'media_key',
        'is_seed',
        'created_at',
        'updated_at',
      ],
      EXERCISE_CATALOG.map((exercise) => [
        exercise.id,
        exercise.slug,
        exercise.name,
        exercise.description,
        exercise.primaryMuscleGroup,
        exercise.secondaryMuscleGroups,
        exercise.equipment,
        exercise.difficulty,
        exercise.instructions,
        exercise.tips,
        exercise.mediaKey ?? null,
        1,
        nowMs,
        nowMs,
      ]),
    ),
  );
  statements.push(
    insert(
      'workout_programs',
      [
        'id',
        'slug',
        'title',
        'description',
        'goal',
        'level',
        'location',
        'duration_weeks',
        'sessions_per_week',
        'is_ramadan',
        'cover_key',
        'created_at',
        'updated_at',
      ],
      WORKOUT_PROGRAM_CATALOG.map((program) => [
        program.id,
        program.slug,
        program.title,
        program.description,
        program.goal,
        program.level,
        program.location,
        program.durationWeeks,
        program.sessionsPerWeek,
        program.isRamadan,
        program.coverKey,
        nowMs,
        nowMs,
      ]),
    ),
  );
  statements.push(
    insert(
      'workouts',
      [
        'id',
        'program_id',
        'slug',
        'title',
        'description',
        'level',
        'location',
        'estimated_minutes',
        'equipment',
        'tags',
        'cover_key',
        'is_ramadan',
        'created_at',
        'updated_at',
      ],
      WORKOUT_CATALOG.map((workout) => [
        workout.id,
        workout.programId ?? null,
        workout.slug,
        workout.title,
        workout.description,
        workout.level,
        workout.location,
        workout.estimatedMinutes,
        workout.equipment,
        workout.tags,
        workout.coverKey,
        workout.isRamadan,
        nowMs,
        nowMs,
      ]),
    ),
  );
  const workoutExerciseRows: unknown[][] = [];
  for (const workout of WORKOUT_CATALOG) {
    workout.exercises.forEach((exercise, index) => {
      workoutExerciseRows.push([
        exercise.id,
        workout.id,
        exercise.exerciseId,
        index,
        exercise.sets,
        exercise.reps,
        exercise.restSeconds,
        exercise.targetWeightKg ?? null,
        exercise.notes ?? null,
        nowMs,
        nowMs,
      ]);
    });
  }
  statements.push(
    insert(
      'workout_exercises',
      [
        'id',
        'workout_id',
        'exercise_id',
        'position',
        'sets',
        'reps',
        'rest_seconds',
        'target_weight_kg',
        'notes',
        'created_at',
        'updated_at',
      ],
      workoutExerciseRows,
    ),
  );

  // ── Reference: foods, servings, recipes, meal plans, achievements ──────────
  statements.push(
    insert(
      'foods',
      [
        'id',
        'name',
        'description',
        'category',
        'cuisine',
        'halal_status',
        'verification_status',
        'serving_label',
        'serving_grams',
        'calories_per_100g',
        'protein_per_100g',
        'carbs_per_100g',
        'fat_per_100g',
        'fiber_per_100g',
        'sugar_per_100g',
        'sodium_mg_per_100g',
        'emoji',
        'tags',
        'is_seed',
        'created_at',
        'updated_at',
      ],
      FOOD_CATALOG.map((food) => [
        food.id,
        food.name,
        food.description ?? null,
        food.category,
        food.cuisine,
        food.halalStatus,
        food.verificationStatus,
        food.servingLabel,
        food.servingGrams,
        food.per100g.calories,
        food.per100g.proteinG,
        food.per100g.carbsG,
        food.per100g.fatG,
        food.per100g.fiberG ?? null,
        food.per100g.sugarG ?? null,
        food.per100g.sodiumMg ?? null,
        food.id === 'food_oats_dates' ? '🥣' : '🍽️',
        food.tags,
        1,
        nowMs,
        nowMs,
      ]),
    ),
  );
  const servingRows: unknown[][] = [];
  for (const food of FOOD_CATALOG) {
    food.servings.forEach((serving, index) => {
      servingRows.push([serving.id, food.id, serving.label, serving.grams, serving.isDefault, index, nowMs, nowMs]);
    });
  }
  statements.push(
    insert(
      'food_servings',
      ['id', 'food_id', 'label', 'grams', 'is_default', 'sort_order', 'created_at', 'updated_at'],
      servingRows,
    ),
  );

  const recipeSeeds = [
    {
      id: 'recipe_seed_biryani',
      name: 'Chicken biryani',
      description: 'Spiced basmati rice with chicken and whole spices.',
      servings: 4,
      instructions: [
        'Marinate chicken with yogurt and spices for 30 minutes.',
        'Partially cook soaked basmati rice with whole spices.',
        'Layer chicken and rice, cover and steam on low heat until tender.',
      ],
      perServing: { calories: 600, proteinG: 38, carbsG: 73, fatG: 20 },
      ingredients: [
        ['food_chicken_biryani', 'Chicken biryani portion', 4, 'plate', 1400, 2400],
        ['food_cucumber_raita', 'Cucumber raita', 4, 'bowl', 480, 360],
      ],
    },
    {
      id: 'recipe_seed_oats',
      name: 'Oats & dates bowl',
      description: 'Warm oats with medjool dates and cinnamon.',
      servings: 2,
      instructions: ['Simmer oats with milk or water until creamy.', 'Fold in chopped dates and cinnamon.'],
      perServing: { calories: 340, proteinG: 10, carbsG: 55, fatG: 9 },
      ingredients: [['food_oats_dates', 'Oats & dates bowl', 2, 'bowl', 560, 680]],
    },
    {
      id: 'recipe_seed_lentil_soup',
      name: 'Lentil shorba',
      description: 'Comforting red lentil soup with cumin and lemon.',
      servings: 4,
      instructions: ['Sauté onion and carrot, add rinsed lentils and water.', 'Simmer until soft, blend lightly and finish with lemon.'],
      perServing: { calories: 210, proteinG: 12, carbsG: 32, fatG: 4 },
      ingredients: [['food_lentil_soup', 'Lentil shorba bowl', 4, 'bowl', 1200, 840]],
    },
  ];
  statements.push(
    insert(
      'recipes',
      [
        'id',
        'user_id',
        'name',
        'description',
        'servings',
        'instructions',
        'calories_per_serving',
        'protein_per_serving',
        'carbs_per_serving',
        'fat_per_serving',
        'is_public',
        'verification_status',
        'created_at',
        'updated_at',
      ],
      recipeSeeds.map((recipe) => [
        recipe.id,
        null,
        recipe.name,
        recipe.description,
        recipe.servings,
        recipe.instructions,
        recipe.perServing.calories,
        recipe.perServing.proteinG,
        recipe.perServing.carbsG,
        recipe.perServing.fatG,
        1,
        'demonstration',
        nowMs,
        nowMs,
      ]),
    ),
  );
  const recipeIngredientRows: unknown[][] = [];
  for (const recipe of recipeSeeds) {
    recipe.ingredients.forEach((ingredient, index) => {
      const [foodId, name, quantity, unit, grams, calories] = ingredient;
      recipeIngredientRows.push([
        `ri_${recipe.id}_${index + 1}`,
        recipe.id,
        foodId,
        name,
        quantity,
        unit,
        grams,
        calories,
        nowMs,
      ]);
    });
  }
  statements.push(
    insert(
      'recipe_ingredients',
      ['id', 'recipe_id', 'food_id', 'name_snapshot', 'quantity', 'unit', 'grams', 'calories', 'created_at'],
      recipeIngredientRows,
    ),
  );
  statements.push(
    insert(
      'meal_plans',
      ['id', 'user_id', 'name', 'description', 'plan_type', 'meals_json', 'start_date', 'end_date', 'is_template', 'created_at', 'updated_at'],
      [
        [
          'plan_seed_ramadan',
          null,
          'Ramadan 7-day framework',
          'A gentle seven-day suhoor and iftar structure. Demonstration content only.',
          'ramadan',
          RAMADAN_MEAL_PLAN,
          today,
          addDays(today, 6),
          1,
          nowMs,
          nowMs,
        ],
        [
          'plan_seed_weekly',
          null,
          'Balanced halal week',
          'A practical weekly meal framework using familiar halal meals. Demonstration content only.',
          'weekly',
          RAMADAN_MEAL_PLAN.map((day) => ({
            day: day.day,
            breakfast: day.suhoor,
            dinner: day.iftar,
          })),
          today,
          addDays(today, 6),
          1,
          nowMs,
          nowMs,
        ],
      ],
    ),
  );
  statements.push(
    insert(
      'achievements',
      ['id', 'slug', 'title', 'description', 'icon', 'category', 'threshold', 'created_at'],
      ACHIEVEMENT_CATALOG.map((achievement) => [
        achievement.id,
        achievement.slug,
        achievement.title,
        achievement.description,
        achievement.icon,
        achievement.category,
        achievement.threshold,
        nowMs,
      ]),
    ),
  );

  // ── Demo user + core rows ──────────────────────────────────────────────────
  statements.push(
    insert(
      'users',
      ['id', 'email', 'email_verified', 'password_hash', 'name', 'status', 'created_at', 'updated_at'],
      [[DEMO_USER_ID, DEMO_USER_EMAIL, 1, null, DEMO_USER_NAME, 'active', nowMs, nowMs]],
    ),
  );
  statements.push(
    insert(
      'user_profiles',
      ['id', 'user_id', 'display_name', 'avatar_url', 'avatar_color', 'gender', 'age', 'height_cm', 'timezone', 'locale', 'hijri_offset_days', 'created_at', 'updated_at'],
      [[DEMO_PROFILE_ID, DEMO_USER_ID, DEMO_USER_NAME, null, '#10B981', 'male', 29, 176, TIMEZONE, 'en', 0, nowMs, nowMs]],
    ),
  );
  statements.push(
    insert(
      'user_preferences',
      ['user_id', 'theme', 'units', 'language', 'week_starts_on', 'reduced_motion', 'haptics_enabled', 'sound_enabled', 'notifications_enabled', 'ramadan_mode_enabled', 'hijri_date_enabled', 'dashboard_layout', 'notification_prefs', 'privacy_prefs', 'created_at', 'updated_at'],
      [[
        DEMO_USER_ID,
        DEFAULT_PREFERENCES.theme,
        DEFAULT_PREFERENCES.units,
        DEFAULT_PREFERENCES.language,
        DEFAULT_PREFERENCES.weekStartsOn,
        DEFAULT_PREFERENCES.reducedMotion,
        DEFAULT_PREFERENCES.hapticsEnabled,
        DEFAULT_PREFERENCES.soundEnabled,
        DEFAULT_PREFERENCES.notificationsEnabled,
        DEFAULT_PREFERENCES.ramadanModeEnabled,
        DEFAULT_PREFERENCES.hijriDateEnabled,
        DEFAULT_DASHBOARD_LAYOUT,
        DEFAULT_NOTIFICATION_PREFS,
        DEFAULT_PRIVACY_PREFS,
        nowMs,
        nowMs,
      ]],
    ),
  );
  statements.push(
    insert(
      'onboarding_progress',
      ['user_id', 'current_step', 'completed', 'data', 'completed_at', 'created_at', 'updated_at'],
      [[
        DEMO_USER_ID,
        25,
        1,
        {
          name: DEMO_USER_NAME,
          age: 29,
          gender: 'male',
          heightCm: 176,
          currentWeightKg: 78.4,
          goal: 'lose_fat',
          targetWeightKg: 74,
          activityLevel: 'moderate',
          experience: 'beginner',
          equipment: ['none', 'mat', 'dumbbells'],
          workoutLocation: 'home',
          weeklyWorkoutFrequency: 4,
          workoutDurationMinutes: 30,
          dietaryPreferences: ['halal', 'high_protein'],
          allergies: [],
          cuisines: ['South Asian', 'Middle Eastern'],
          foodBudget: 'balanced',
          fastingPreferences: ['ramadan', 'monday_thursday'],
          prayerIntegration: true,
          prayerVisibility: true,
          sleepBedtime: '22:30',
          sleepWakeTime: '05:20',
          units: 'metric',
        },
        nowMs - 6 * 86_400_000,
        nowMs - 6 * 86_400_000,
        nowMs,
      ]],
    ),
  );
  statements.push(
    insert(
      'user_goals',
      ['id', 'user_id', 'objective', 'target_weight_kg', 'weekly_workout_target', 'daily_calorie_target', 'protein_target_g', 'carb_target_g', 'fat_target_g', 'water_target_ml', 'is_demo_targets', 'is_active', 'created_at', 'updated_at'],
      [[
        DEMO_GOAL_ID,
        DEMO_USER_ID,
        'lose_fat',
        DEFAULT_GOALS.targetWeightKg,
        DEFAULT_GOALS.weeklyWorkoutTarget,
        DEFAULT_GOALS.dailyCalorieTarget,
        DEFAULT_GOALS.proteinTargetG,
        DEFAULT_GOALS.carbTargetG,
        DEFAULT_GOALS.fatTargetG,
        DEFAULT_GOALS.waterTargetMl,
        1,
        1,
        nowMs,
        nowMs,
      ]],
    ),
  );
  statements.push(
    insert(
      'user_consents',
      ['id', 'user_id', 'consent_type', 'granted', 'version', 'granted_at', 'revoked_at', 'created_at'],
      [
        ['consent_seed_terms', DEMO_USER_ID, 'terms', 1, 'phase1-demo', nowMs, null, nowMs],
        ['consent_seed_privacy', DEMO_USER_ID, 'privacy', 1, 'phase1-demo', nowMs, null, nowMs],
      ],
    ),
  );
  statements.push(
    insert(
      'prayer_preferences',
      ['user_id', 'calculation_method', 'asr_method', 'location_name', 'latitude', 'longitude', 'timezone', 'hijri_offset_days', 'prayer_visibility', 'created_at', 'updated_at'],
      [[
        DEMO_USER_ID,
        'muslim_world_league',
        'standard',
        'Colombo (sample)',
        null,
        null,
        TIMEZONE,
        0,
        DEFAULT_PRAYER_VISIBILITY,
        nowMs,
        nowMs,
      ]],
    ),
  );
  statements.push(
    insert(
      'fasting_preferences',
      ['user_id', 'ramadan_mode_enabled', 'preferred_fasting_days', 'show_non_fasting_days', 'show_suhoor_reminder', 'show_iftar_reminder', 'created_at', 'updated_at'],
      [[
        DEMO_USER_ID,
        0,
        DEFAULT_FASTING_PREFS.preferredFastingDays,
        1,
        1,
        1,
        nowMs,
        nowMs,
      ]],
    ),
  );
  const ramadanDay = 12;
  statements.push(
    insert(
      'ramadan_preferences',
      ['user_id', 'year', 'ramadan_day', 'total_days', 'start_date', 'suhoor_end_time', 'iftar_time', 'timezone', 'created_at', 'updated_at'],
      [[
        DEMO_USER_ID,
        now.getFullYear(),
        ramadanDay,
        30,
        addDays(today, -(ramadanDay - 1)),
        '05:10',
        '18:12',
        TIMEZONE,
        nowMs,
        nowMs,
      ]],
    ),
  );
  statements.push(
    insert(
      'subscriptions',
      ['id', 'user_id', 'plan', 'status', 'provider', 'provider_subscription_id', 'current_period_start', 'current_period_end', 'auto_renew', 'price_cents', 'currency', 'created_at', 'updated_at'],
      [[DEMO_SUBSCRIPTION_ID, DEMO_USER_ID, 'free', 'active', 'demo', null, nowMs, null, 0, 0, 'USD', nowMs, nowMs]],
    ),
  );

  // ── 7 days of meals (today matches the dashboard example exactly) ──────────
  const mealLogRows: unknown[][] = [];
  const mealItemRows: unknown[][] = [];
  let mealCounter = 0;
  const addMeal = (
    date: ISODate,
    mealType: string,
    hour: number,
    items: Array<{ foodId: string; servingIndex: number; quantity: number }>,
  ) => {
    mealCounter += 1;
    const mealId = `meal_seed_${mealCounter}`;
    const loggedAt = localTimestamp(date, hour);
    mealLogRows.push([
      mealId,
      DEMO_USER_ID,
      date,
      TIMEZONE,
      mealType,
      loggedAt,
      'demo',
      null,
      loggedAt,
      loggedAt,
    ]);
    items.forEach((item, index) => {
      mealItemRows.push(
        mealItemRow(`mi_seed_${mealCounter}_${index + 1}`, mealId, item.foodId, item.servingIndex, item.quantity, loggedAt),
      );
    });
  };

  // Today: 340 + 130 + 600 + 270 = 1340 kcal, P 87 / C 158 / F 42
  addMeal(today, 'breakfast', 7, [
    { foodId: 'food_oats_dates', servingIndex: 0, quantity: 1 },
    { foodId: 'food_greek_yogurt', servingIndex: 0, quantity: 1 },
  ]);
  addMeal(today, 'lunch', 13, [{ foodId: 'food_chicken_biryani', servingIndex: 0, quantity: 1 }]);
  addMeal(today, 'snack', 16, [{ foodId: 'food_chicken_shawarma', servingIndex: 0, quantity: 1 }]);

  const historyMeals: Array<[number, string, number, Array<{ foodId: string; servingIndex: number; quantity: number }>]> = [
    [-1, 'breakfast', 7, [{ foodId: 'food_eggs_avocado', servingIndex: 0, quantity: 1 }, { foodId: 'food_wholewheat_toast_egg', servingIndex: 0, quantity: 1 }]],
    [-1, 'lunch', 13, [{ foodId: 'food_chicken_mandi', servingIndex: 0, quantity: 1 }, { foodId: 'food_mixed_salad', servingIndex: 0, quantity: 1 }]],
    [-1, 'dinner', 19, [{ foodId: 'food_grilled_salmon', servingIndex: 0, quantity: 1 }, { foodId: 'food_rice_curry', servingIndex: 0, quantity: 1 }]],
    [-2, 'breakfast', 7, [{ foodId: 'food_oats_dates', servingIndex: 0, quantity: 1 }, { foodId: 'food_greek_yogurt', servingIndex: 0, quantity: 1 }]],
    [-2, 'lunch', 13, [{ foodId: 'food_kottu', servingIndex: 0, quantity: 1 }]],
    [-2, 'dinner', 19, [{ foodId: 'food_grilled_chicken', servingIndex: 0, quantity: 1 }, { foodId: 'food_rice_curry', servingIndex: 0, quantity: 1 }, { foodId: 'food_mixed_salad', servingIndex: 0, quantity: 1 }]],
    [-2, 'snack', 16, [{ foodId: 'food_dates', servingIndex: 0, quantity: 1 }]],
    [-3, 'breakfast', 7, [{ foodId: 'food_eggs_avocado', servingIndex: 0, quantity: 1 }, { foodId: 'food_wholewheat_toast_egg', servingIndex: 0, quantity: 1 }]],
    [-3, 'lunch', 13, [{ foodId: 'food_nasi_goreng', servingIndex: 0, quantity: 1 }]],
    [-3, 'dinner', 19, [{ foodId: 'food_chicken_shawarma', servingIndex: 0, quantity: 1 }, { foodId: 'food_lentil_soup', servingIndex: 0, quantity: 1 }]],
    [-3, 'snack', 16, [{ foodId: 'food_hummus_pita', servingIndex: 0, quantity: 1 }]],
    [-4, 'breakfast', 7, [{ foodId: 'food_oats_dates', servingIndex: 0, quantity: 1 }, { foodId: 'food_dates', servingIndex: 1, quantity: 1 }]],
    [-4, 'lunch', 13, [{ foodId: 'food_chicken_biryani', servingIndex: 0, quantity: 1 }]],
    [-4, 'dinner', 19, [{ foodId: 'food_falafel_wrap', servingIndex: 0, quantity: 1 }, { foodId: 'food_mixed_salad', servingIndex: 0, quantity: 1 }]],
    [-4, 'snack', 16, [{ foodId: 'food_greek_yogurt', servingIndex: 1, quantity: 1 }]],
    [-5, 'breakfast', 7, [{ foodId: 'food_eggs_avocado', servingIndex: 0, quantity: 1 }, { foodId: 'food_greek_yogurt', servingIndex: 0, quantity: 1 }]],
    [-5, 'lunch', 13, [{ foodId: 'food_chicken_mandi', servingIndex: 0, quantity: 1 }]],
    [-5, 'dinner', 19, [{ foodId: 'food_grilled_salmon', servingIndex: 0, quantity: 1 }, { foodId: 'food_mixed_salad', servingIndex: 0, quantity: 1 }]],
    [-5, 'snack', 16, [{ foodId: 'food_energy_balls', servingIndex: 0, quantity: 1 }]],
    [-6, 'breakfast', 7, [{ foodId: 'food_oats_dates', servingIndex: 0, quantity: 1 }, { foodId: 'food_greek_yogurt', servingIndex: 0, quantity: 1 }]],
    [-6, 'lunch', 13, [{ foodId: 'food_rice_curry', servingIndex: 0, quantity: 1 }, { foodId: 'food_grilled_chicken', servingIndex: 0, quantity: 1 }]],
    [-6, 'dinner', 19, [{ foodId: 'food_lentil_soup', servingIndex: 0, quantity: 1 }, { foodId: 'food_falafel_wrap', servingIndex: 0, quantity: 1 }]],
  ];
  for (const [offset, mealType, hour, items] of historyMeals) {
    addMeal(addDays(today, offset), mealType, hour, items);
  }
  statements.push(
    insert(
      'meal_logs',
      ['id', 'user_id', 'local_date', 'timezone', 'meal_type', 'logged_at', 'source', 'notes', 'created_at', 'updated_at'],
      mealLogRows,
    ),
  );
  statements.push(
    insert(
      'meal_items',
      [
        'id',
        'meal_log_id',
        'food_id',
        'custom_food_id',
        'recipe_id',
        'name_snapshot',
        'serving_label',
        'quantity',
        'grams',
        'calories',
        'protein_g',
        'carbs_g',
        'fat_g',
        'fiber_g',
        'sugar_g',
        'sodium_mg',
        'emoji',
        'is_estimated',
        'verification_status',
        'created_at',
        'updated_at',
      ],
      mealItemRows,
    ),
  );

  // ── Hydration (7 days, today 1250 ml) ──────────────────────────────────────
  const hydrationRows: unknown[][] = [];
  const hydrationCounts = [5, 10, 8, 9, 7, 10, 8]; // today first
  hydrationCounts.forEach((count, dayIndex) => {
    const date = addDays(today, -dayIndex);
    for (let glass = 0; glass < count; glass += 1) {
      const loggedAt = localTimestamp(date, 8 + Math.floor((glass * 12) / Math.max(1, count)));
      hydrationRows.push([
        `hyd_seed_${dayIndex}_${glass + 1}`,
        DEMO_USER_ID,
        250,
        date,
        TIMEZONE,
        loggedAt,
        'demo',
        loggedAt,
        loggedAt,
      ]);
    }
  });
  statements.push(
    insert(
      'hydration_logs',
      ['id', 'user_id', 'amount_ml', 'local_date', 'timezone', 'logged_at', 'source', 'created_at', 'updated_at'],
      hydrationRows,
    ),
  );

  // ── Weight (30 days, gently trending down to 78.4 kg today) ────────────────
  const weightRows: unknown[][] = [];
  for (let index = 0; index < 30; index += 1) {
    const date = addDays(today, -(29 - index));
    const progress = index / 29;
    const noise = ((index * 7) % 3 - 1) * 0.05;
    const weightKg = index === 29 ? 78.4 : roundTo(80.0 - 1.6 * progress + noise, 1);
    const loggedAt = localTimestamp(date, 6, 30);
    weightRows.push([
      `weight_seed_${String(index + 1).padStart(2, '0')}`,
      DEMO_USER_ID,
      weightKg,
      date,
      TIMEZONE,
      loggedAt,
      index === 0 ? 'Starting point' : null,
      loggedAt,
      loggedAt,
    ]);
  }
  statements.push(
    insert(
      'weight_logs',
      ['id', 'user_id', 'weight_kg', 'local_date', 'timezone', 'logged_at', 'note', 'created_at', 'updated_at'],
      weightRows,
    ),
  );

  // ── Activity + sleep (7 days) ──────────────────────────────────────────────
  const activitySeed = [
    { steps: 7420, activeMinutes: 42, activeCalories: 320, distanceKm: 5.2 },
    { steps: 8640, activeMinutes: 51, activeCalories: 378, distanceKm: 6.1 },
    { steps: 6130, activeMinutes: 34, activeCalories: 262, distanceKm: 4.3 },
    { steps: 9210, activeMinutes: 58, activeCalories: 410, distanceKm: 6.5 },
    { steps: 5480, activeMinutes: 28, activeCalories: 214, distanceKm: 3.8 },
    { steps: 8030, activeMinutes: 46, activeCalories: 342, distanceKm: 5.7 },
    { steps: 6890, activeMinutes: 39, activeCalories: 296, distanceKm: 4.9 },
  ];
  const activityRows: unknown[][] = [];
  const sleepRows: unknown[][] = [];
  const sleepSeed = [
    { bedtime: '22:40', wakeTime: '05:20', durationMinutes: 400, quality: 4 },
    { bedtime: '22:25', wakeTime: '05:15', durationMinutes: 410, quality: 4 },
    { bedtime: '23:05', wakeTime: '05:25', durationMinutes: 380, quality: 3 },
    { bedtime: '22:35', wakeTime: '05:10', durationMinutes: 395, quality: 4 },
    { bedtime: '23:15', wakeTime: '05:30', durationMinutes: 375, quality: 3 },
    { bedtime: '22:30', wakeTime: '05:20', durationMinutes: 410, quality: 5 },
    { bedtime: '22:50', wakeTime: '05:25', durationMinutes: 395, quality: 4 },
  ];
  activitySeed.forEach((entry, index) => {
    const date = addDays(today, -index);
    const created = localTimestamp(date, 21);
    activityRows.push([
      `activity_seed_${index + 1}`,
      DEMO_USER_ID,
      date,
      TIMEZONE,
      entry.steps,
      entry.activeMinutes,
      entry.activeCalories,
      entry.distanceKm,
      'demo',
      created,
      created,
    ]);
    const sleep = sleepSeed[index]!;
    sleepRows.push([
      `sleep_seed_${index + 1}`,
      DEMO_USER_ID,
      date,
      TIMEZONE,
      sleep.bedtime,
      sleep.wakeTime,
      sleep.durationMinutes,
      sleep.quality,
      created,
      created,
    ]);
  });
  statements.push(
    insert(
      'activity_logs',
      ['id', 'user_id', 'local_date', 'timezone', 'steps', 'active_minutes', 'active_calories', 'distance_km', 'source', 'created_at', 'updated_at'],
      activityRows,
    ),
  );
  statements.push(
    insert(
      'sleep_logs',
      ['id', 'user_id', 'local_date', 'timezone', 'bedtime', 'wake_time', 'duration_minutes', 'quality', 'created_at', 'updated_at'],
      sleepRows,
    ),
  );

  // ── Workout history + personal records ─────────────────────────────────────
  const sessionSeeds = [
    { offset: -1, workoutId: 'workout_full_body_foundation', hour: 7, durationSeconds: 1680 },
    { offset: -3, workoutId: 'workout_strength_a', hour: 7, durationSeconds: 2280 },
    { offset: -5, workoutId: 'workout_morning_mobility', hour: 6, durationSeconds: 720 },
  ];
  const sessionRows: unknown[][] = [];
  const setRows: unknown[][] = [];
  const prRows: unknown[][] = [];
  for (const seed of sessionSeeds) {
    const workout = WORKOUT_CATALOG.find((candidate) => candidate.id === seed.workoutId)!;
    const date = addDays(today, seed.offset);
    const sessionId = `session_seed_${workout.slug}`;
    const startedAt = localTimestamp(date, seed.hour);
    const completedAt = startedAt + seed.durationSeconds * 1000;
    let volume = 0;
    const bestByExercise = new Map<string, { name: string; weight: number; exerciseId: string }>();
    workout.exercises.forEach((exercise) => {
      for (let setNumber = 1; setNumber <= exercise.sets; setNumber += 1) {
        const weight = exercise.targetWeightKg ?? 0;
        const reps = Number(/\d+/.exec(exercise.reps)?.[0] ?? 10);
        const setVolume = weight * reps;
        volume += setVolume;
        if (weight > 0) {
          const current = bestByExercise.get(exercise.exerciseId);
          if (!current || weight > current.weight) {
            bestByExercise.set(exercise.exerciseId, {
              name: exercise.exerciseName,
              weight,
              exerciseId: exercise.exerciseId,
            });
          }
        }
        setRows.push([
          `set_${sessionId}_${exercise.id}_${setNumber}`,
          sessionId,
          exercise.id,
          exercise.exerciseId,
          exercise.exerciseName,
          setNumber,
          reps,
          weight,
          1,
          completedAt - (exercise.sets - setNumber) * 45_000,
          0,
          completedAt,
          completedAt,
        ]);
      }
    });
    sessionRows.push([
      sessionId,
      DEMO_USER_ID,
      workout.id,
      workout.title,
      'completed',
      startedAt,
      completedAt,
      seed.durationSeconds,
      roundTo(volume, 2),
      Math.round((4.5 * 78.4 * seed.durationSeconds) / 3600),
      date,
      TIMEZONE,
      null,
      completedAt,
      completedAt,
    ]);
    for (const record of bestByExercise.values()) {
      prRows.push([
        `pr_seed_${record.exerciseId}`,
        DEMO_USER_ID,
        record.exerciseId,
        'max_weight',
        record.weight,
        'kg',
        completedAt,
        sessionId,
        completedAt,
        completedAt,
      ]);
    }
  }
  statements.push(
    insert(
      'workout_sessions',
      ['id', 'user_id', 'workout_id', 'workout_title_snapshot', 'status', 'started_at', 'completed_at', 'duration_seconds', 'total_volume_kg', 'calories_burned_estimated', 'local_date', 'timezone', 'notes', 'created_at', 'updated_at'],
      sessionRows,
    ),
  );
  statements.push(
    insert(
      'workout_sets',
      ['id', 'session_id', 'workout_exercise_id', 'exercise_id', 'exercise_name_snapshot', 'set_number', 'reps', 'weight_kg', 'completed', 'completed_at', 'is_pr', 'created_at', 'updated_at'],
      setRows,
    ),
  );
  statements.push(
    insert(
      'personal_records',
      ['id', 'user_id', 'exercise_id', 'record_type', 'value', 'unit', 'achieved_at', 'session_id', 'created_at', 'updated_at'],
      prRows,
    ),
  );

  // ── Fasting history ────────────────────────────────────────────────────────
  const fastingRows: unknown[][] = [];
  for (let offset = -10; offset <= 0; offset += 1) {
    const date = addDays(today, offset);
    const isRest = offset === -7;
    const created = localTimestamp(date, 20);
    fastingRows.push([
      `fasting_seed_${Math.abs(offset)}`,
      DEMO_USER_ID,
      date,
      TIMEZONE,
      'ramadan',
      offset === 0 ? 'planned' : isRest ? 'not_fasted' : 'fasted',
      1,
      offset === 0 ? 0 : 1,
      null,
      created,
      created,
    ]);
  }
  statements.push(
    insert(
      'fasting_logs',
      ['id', 'user_id', 'local_date', 'timezone', 'fasting_type', 'status', 'suhoor_logged', 'iftar_logged', 'note', 'created_at', 'updated_at'],
      fastingRows,
    ),
  );

  // ── Achievements, notifications, AI conversation, usage ────────────────────
  statements.push(
    insert(
      'user_achievements',
      ['id', 'user_id', 'achievement_id', 'progress', 'unlocked_at', 'created_at', 'updated_at'],
      [
        ['ua_seed_first_workout', DEMO_USER_ID, 'ach_first_workout', 1, nowMs - 5 * 86_400_000, nowMs, nowMs],
        ['ua_seed_first_meal', DEMO_USER_ID, 'ach_first_meal', 1, nowMs - 6 * 86_400_000, nowMs, nowMs],
        ['ua_seed_hydration', DEMO_USER_ID, 'ach_hydration_hero', 5, nowMs - 2 * 86_400_000, nowMs, nowMs],
        ['ua_seed_consistency', DEMO_USER_ID, 'ach_consistency', 7, null, nowMs, nowMs],
        ['ua_seed_seven_days', DEMO_USER_ID, 'ach_seven_days', 6, null, nowMs, nowMs],
        ['ua_seed_ramadan', DEMO_USER_ID, 'ach_ramadan', 6, null, nowMs, nowMs],
        ['ua_seed_pr', DEMO_USER_ID, 'ach_personal_best', 1, nowMs - 3 * 86_400_000, nowMs, nowMs],
      ],
    ),
  );
  statements.push(
    insert(
      'notifications',
      ['id', 'user_id', 'title', 'body', 'category', 'scheduled_for', 'read_at', 'created_at'],
      [
        ['notif_seed_1', DEMO_USER_ID, 'Your Full Body Foundation session is ready', 'A 28-minute home session with no equipment needed.', 'workout', null, null, nowMs - 3600_000],
        ['notif_seed_2', DEMO_USER_ID, 'Hydration check-in', 'You have 1.25 L to go today. A glass now keeps things steady.', 'hydration', null, null, nowMs - 7200_000],
        ['notif_seed_3', DEMO_USER_ID, 'Sample prayer schedule', 'Asr is at 15:34 in your sample schedule. Confirm locally.', 'prayer', null, nowMs - 86_400_000, nowMs - 86_400_000],
        ['notif_seed_4', DEMO_USER_ID, 'Weekly demonstration summary', 'You completed 3 workouts and kept meals logged on 7 days.', 'system', null, nowMs - 2 * 86_400_000, nowMs - 2 * 86_400_000],
      ],
    ),
  );
  const conversationId = 'conv_seed_demo';
  statements.push(
    insert(
      'ai_conversations',
      ['id', 'user_id', 'title', 'personality_id', 'created_at', 'updated_at'],
      [[conversationId, DEMO_USER_ID, 'Suhoor and weekly planning', 'maryam', nowMs - 86_400_000, nowMs - 3600_000]],
    ),
  );
  statements.push(
    insert(
      'ai_messages',
      ['id', 'conversation_id', 'role', 'content', 'structured_payload', 'provider', 'model', 'is_demonstration', 'created_at'],
      [
        [
          'msg_seed_1',
          conversationId,
          'user',
          'What should I eat for Suhoor?',
          null,
          null,
          null,
          1,
          nowMs - 86_400_000,
        ],
        [
          'msg_seed_2',
          conversationId,
          'assistant',
          'A balanced Suhoor pairs slow-release carbohydrates, protein and fluids. Here is a demonstration idea:',
          {
            kind: 'meal_recommendation',
            title: 'Suhoor idea: oats, dates & yogurt',
            summary: 'Slow-release energy with protein and fluids. Sample suggestion only.',
            items: [
              { name: 'Oats & dates', portion: '1 bowl (280 g)', calories: 340, proteinG: 10 },
              { name: 'Greek yogurt', portion: '1 cup (200 g)', calories: 130, proteinG: 12 },
              { name: 'Water', portion: '1–2 glasses', calories: 0, proteinG: 0 },
            ],
            totalCalories: 470,
            actionLabel: 'Log as Suhoor',
            actionHref: '/ramadan/suhoor',
          },
          'mock',
          'mock-coach-v1',
          1,
          nowMs - 86_400_000 + 1500,
        ],
      ],
    ),
  );
  statements.push(
    insert(
      'ai_usage',
      ['id', 'user_id', 'feature', 'provider', 'model', 'input_tokens', 'output_tokens', 'image_count', 'estimated_cost_micros', 'latency_ms', 'request_status', 'request_id', 'created_at'],
      [
        ['usage_seed_1', DEMO_USER_ID, 'coach_chat', 'mock', 'mock-coach-v1', 148, 62, 0, 0, 42, 'success', 'req_seed_1', nowMs - 86_400_000],
        ['usage_seed_2', DEMO_USER_ID, 'food_recognition', 'mock', 'mock-coach-v1', 120, 160, 1, 0, 48, 'success', 'req_seed_2', nowMs - 43_200_000],
      ],
    ),
  );

  return `${statements.filter(Boolean).join('\n\n')}\n`;
}

/** Deterministic list of seeded daily totals, exported for tests/debugging. */
export function describeTodaySeed(now: Date = new Date()): { date: ISODate; calories: number; proteinG: number; carbsG: number; fatG: number } {
  const today = toISODate(now);
  const todayItems = [
    { foodId: 'food_oats_dates', servingIndex: 0, quantity: 1 },
    { foodId: 'food_greek_yogurt', servingIndex: 0, quantity: 1 },
    { foodId: 'food_chicken_biryani', servingIndex: 0, quantity: 1 },
    { foodId: 'food_chicken_shawarma', servingIndex: 0, quantity: 1 },
  ].map(({ foodId, servingIndex, quantity }) => {
    const food = FOOD_CATALOG.find((candidate) => candidate.id === foodId)!;
    const serving = food.servings[servingIndex] ?? food.servings[0]!;
    return scaleFoodServing(food, serving, quantity);
  });
  return { date: today, ...sumFacts(todayItems) };
}
