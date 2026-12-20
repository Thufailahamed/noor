import {
  ACHIEVEMENT_CATALOG,
  EXERCISE_CATALOG,
  FOOD_CATALOG,
  MUSCLE_GROUPS,
  RAMADAN_MEAL_PLAN,
  SUBSCRIPTION_PLANS,
  WORKOUT_CATALOG,
  WORKOUT_PROGRAM_CATALOG,
  formatCurrency,
} from '@sunnahfit/shared';

export {
  ADMIN_DEMO_AI_USAGE,
  ADMIN_DEMO_AUDIT_LOGS,
  ADMIN_DEMO_GROWTH,
  ADMIN_DEMO_METRICS,
  ADMIN_DEMO_SUBSCRIPTIONS,
  ADMIN_DEMO_SUPPORT_TICKETS,
  ADMIN_DEMO_USERS,
} from '@sunnahfit/shared/demo';

export const ADMIN_DEMO_FOODS = FOOD_CATALOG.map((food) => {
  const serving = food.servings[0]!;
  return {
    id: food.id,
    name: food.name,
    category: food.category,
    cuisine: food.cuisine,
    serving: food.servingLabel,
    calories: Math.round((food.per100g.calories * serving.grams) / 100),
    proteinG: Math.round((food.per100g.proteinG * serving.grams) / 100),
    halal: food.halalStatus,
    status: food.verificationStatus,
    tags: food.tags.join(', '),
  };
});

export const ADMIN_DEMO_RECIPES = [
  { id: 'recipe_seed_biryani', name: 'Chicken biryani', servings: 4, calories: 600, proteinG: 38, status: 'demonstration', owner: 'Seed content' },
  { id: 'recipe_seed_oats', name: 'Oats & dates bowl', servings: 2, calories: 340, proteinG: 10, status: 'demonstration', owner: 'Seed content' },
  { id: 'recipe_seed_lentil_soup', name: 'Lentil shorba', servings: 4, calories: 210, proteinG: 12, status: 'demonstration', owner: 'Seed content' },
  { id: 'recipe_user_demo', name: 'Custom oats bowl', servings: 1, calories: 340, proteinG: 10, status: 'estimated', owner: 'Demo user content' },
];

export const ADMIN_DEMO_EXERCISES = EXERCISE_CATALOG.map((exercise) => ({
  id: exercise.id,
  name: exercise.name,
  muscleGroup: exercise.primaryMuscleGroup.replace(/_/g, ' '),
  equipment: exercise.equipment.replace(/_/g, ' '),
  difficulty: exercise.difficulty,
  secondary: exercise.secondaryMuscleGroups.join(', '),
}));

export const ADMIN_DEMO_PROGRAMS = WORKOUT_PROGRAM_CATALOG.map((program) => ({
  id: program.id,
  title: program.title,
  level: program.level,
  location: program.location,
  weeks: program.durationWeeks,
  sessions: program.sessionsPerWeek,
  sessionsCount: program.workoutIds.length,
  ramadan: program.isRamadan ? 'Yes' : 'No',
  goal: program.goal.replace(/_/g, ' '),
}));

export const ADMIN_DEMO_WORKOUTS = WORKOUT_CATALOG.map((workout) => ({
  id: workout.id,
  title: workout.title,
  program: workout.programId?.replace('prog_', '').replace(/_/g, ' ') ?? 'Standalone',
  level: workout.level,
  location: workout.location,
  minutes: workout.estimatedMinutes,
  exercises: workout.exercises.length,
  ramadan: workout.isRamadan ? 'Yes' : 'No',
}));

export const ADMIN_DEMO_MEAL_PROGRAMS = [
  { id: 'plan_seed_ramadan', name: 'Ramadan 7-day framework', type: 'Ramadan', days: RAMADAN_MEAL_PLAN.length, status: 'Demonstration template', owner: 'Seed content' },
  { id: 'plan_seed_weekly', name: 'Balanced halal week', type: 'Weekly', days: RAMADAN_MEAL_PLAN.length, status: 'Demonstration template', owner: 'Seed content' },
  { id: 'plan_future_high_protein', name: 'High-protein halal week', type: 'Weekly', days: 7, status: 'Planned · Phase 2', owner: 'Not created yet' },
];

export const ADMIN_DEMO_RAMADAN_CONTENT = [
  { id: 'ramadan_mobility', title: 'Ramadan Gentle Mobility', type: 'Workout', duration: '15 min', status: 'Demonstration', note: 'Low-impact, no equipment needed' },
  { id: 'ramadan_strength', title: 'Ramadan Light Strength', type: 'Workout', duration: '20 min', status: 'Demonstration', note: 'Optional light dumbbells, generous rest' },
  { id: 'ramadan_meal_plan', title: '7-day Suhoor & Iftar framework', type: 'Meal plan', duration: '7 days', status: 'Demonstration', note: 'Sample meals, not personalised nutrition' },
  { id: 'ramadan_suhoor_ideas', title: 'Suhoor ideas', type: 'Article', duration: '3 min read', status: 'Planned · Phase 2', note: 'Awaiting content review' },
  { id: 'ramadan_eid_summary', title: 'Private Eid summary', type: 'Experience', duration: 'In-app', status: 'Demo screen live', note: 'No public sharing or rankings' },
];

export const ADMIN_DEMO_CHALLENGES = [
  { id: 'daily_move', title: 'Mindful movement', cadence: 'Daily', target: '1 gentle session', category: 'Fitness', status: 'Active demo', reward: 'No points for worship' },
  { id: 'daily_hydrate', title: 'Hydration check-in', cadence: 'Daily', target: 'Log water with meals', category: 'Hydration', status: 'Active demo', reward: 'Badge progress only' },
  { id: 'weekly_workouts', title: 'Move gently 4 days', cadence: 'Weekly', target: '4 days', category: 'Fitness', status: 'Active demo', reward: 'Badge progress only' },
  { id: 'weekly_logging', title: 'Log meals on 5 days', cadence: 'Weekly', target: '5 days', category: 'Nutrition', status: 'Active demo', reward: 'Badge progress only' },
  { id: 'monthly_consistency', title: '20 days of logging', cadence: 'Monthly', target: '20 days', category: 'Consistency', status: 'Active demo', reward: 'Badge progress only' },
  { id: 'ramadan_gentle_movement', title: '7 gentle movement sessions', cadence: 'Ramadan', target: '7 sessions', category: 'Ramadan', status: 'Seasonal demo', reward: 'No worship points' },
  { id: 'ramadan_hydration', title: '7 hydrated evenings', cadence: 'Ramadan', target: '7 evenings', category: 'Ramadan', status: 'Seasonal demo', reward: 'No worship points' },
];

export const ADMIN_DEMO_ACHIEVEMENTS = ACHIEVEMENT_CATALOG.map((achievement) => ({
  id: achievement.id,
  title: achievement.title,
  category: achievement.category,
  threshold: achievement.threshold,
  description: achievement.description,
}));

export const ADMIN_DEMO_NOTIFICATIONS = [
  { id: 'notif_seed_1', title: 'Your Full Body Foundation session is ready', category: 'Workout', audience: 'Demo user', status: 'Unread', channel: 'Local sample' },
  { id: 'notif_seed_2', title: 'Hydration check-in', category: 'Hydration', audience: 'Demo user', status: 'Unread', channel: 'Local sample' },
  { id: 'notif_seed_3', title: 'Sample prayer schedule', category: 'Prayer', audience: 'Demo user', status: 'Read', channel: 'Local sample' },
  { id: 'notif_seed_4', title: 'Weekly demonstration summary', category: 'System', audience: 'Demo user', status: 'Read', channel: 'Local sample' },
];

export const ADMIN_DEMO_NOTIFICATION_TEMPLATES = [
  { id: 'tpl_suhoor', name: 'Suhoor reminder', trigger: 'Pre-dawn sample window', status: 'Planned · Phase 2', channel: 'Push / local' },
  { id: 'tpl_iftar', name: 'Iftar countdown', trigger: 'Sample iftar time', status: 'Planned · Phase 2', channel: 'Push / local' },
  { id: 'tpl_weekly', name: 'Weekly private recap', trigger: 'Weekly', status: 'Preference stored', channel: 'Local sample' },
  { id: 'tpl_inactive', name: 'Gentle re-engagement', trigger: 'No activity for 5 days', status: 'Draft · needs review', channel: 'Push' },
];

export const ADMIN_PLAN_SUMMARY = SUBSCRIPTION_PLANS.map((plan) => ({
  id: plan.id,
  name: plan.name,
  price: plan.priceCents === 0 ? 'Free' : formatCurrency(plan.priceCents, plan.currency),
  interval: plan.interval === 'one_time' ? 'one-time' : plan.interval === 'none' ? '—' : `per ${plan.interval}`,
  features: plan.features.length,
  note: 'Demonstration price',
}));

export const ADMIN_MUSCLE_GROUPS = MUSCLE_GROUPS;
