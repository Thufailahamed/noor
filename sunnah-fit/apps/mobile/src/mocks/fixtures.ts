import {
  ACHIEVEMENT_CATALOG,
  COACH_PERSONALITIES,
  FOOD_CATALOG,
  WORKOUT_BY_ID,
  addDays,
  parseISODate,
  roundTo,
  toISODate,
  type ActivityLog,
  type AiConversation,
  type FastingLog,
  type HydrationLog,
  type MealItem,
  type MealLog,
  type MealType,
  type NotificationItem,
  type SleepLog,
  type WeightLog,
  type WorkoutSession,
} from '@sunnahfit/shared';
import { scaleFoodServing } from '@sunnahfit/nutrition';
import {
  completeWorkoutSession,
  createWorkoutSession,
  parseRepTarget,
  sumWorkoutVolume,
} from '@sunnahfit/fitness';
import { DEMO_USER_ID, DEMO_USER_NAME } from '@/config';

export interface AchievementSeed {
  achievementId: string;
  progress: number;
  unlockedAt?: string;
}

export interface DemoDataset {
  meals: MealLog[];
  hydration: HydrationLog[];
  weights: WeightLog[];
  activity: ActivityLog[];
  sleep: SleepLog[];
  workoutSessions: WorkoutSession[];
  notifications: NotificationItem[];
  fastingLogs: FastingLog[];
  coachConversation: AiConversation;
  favorites: string[];
  achievements: AchievementSeed[];
  challengeProgress: Record<string, number>;
}

function localIso(date: Date, hour: number, minute = 0): string {
  const copy = new Date(date);
  copy.setHours(hour, minute, 0, 0);
  return copy.toISOString();
}

function makeMealItem(
  mealId: string,
  index: number,
  foodId: string,
  servingIndex: number,
  quantity: number,
): MealItem {
  const food = FOOD_CATALOG.find((candidate) => candidate.id === foodId);
  if (!food) throw new Error(`Missing fixture food ${foodId}`);
  const serving = food.servings[servingIndex] ?? food.servings[0]!;
  const scaled = scaleFoodServing(food, serving, quantity);
  return {
    id: `${mealId}_item_${index}`,
    mealLogId: mealId,
    foodId: food.id,
    name: food.name,
    servingLabel: serving.label,
    quantity,
    grams: scaled.grams,
    nutrition: scaled.nutrition,
    isEstimated: true,
    verificationStatus: food.verificationStatus,
    emoji: food.id === 'food_oats_dates' ? '🥣' : undefined,
  };
}

interface MealSpec {
  foodId: string;
  servingIndex?: number;
  quantity?: number;
}

function makeMeal(
  date: Date,
  mealType: MealType,
  hour: number,
  specs: MealSpec[],
  source: MealLog['source'] = 'demo',
): MealLog {
  const isoDate = toISODate(date);
  const id = `demo_meal_${isoDate}_${mealType}_${hour}`;
  const loggedAt = localIso(date, hour);
  return {
    id,
    userId: DEMO_USER_ID,
    localDate: isoDate,
    timezone: 'UTC',
    mealType,
    loggedAt,
    source,
    items: specs.map((spec, index) =>
      makeMealItem(id, index + 1, spec.foodId, spec.servingIndex ?? 0, spec.quantity ?? 1),
    ),
    createdAt: loggedAt,
    updatedAt: loggedAt,
  };
}

/** Deterministic, fictional demonstration dataset relative to `today`. */
export function buildDemoDataset(today: Date = new Date()): DemoDataset {
  const todayIso = toISODate(today);

  // Today: 340 + 130 + 600 + 270 = 1340 kcal, P 87 / C 158 / F 42.
  const meals: MealLog[] = [
    makeMeal(today, 'breakfast', 7, [
      { foodId: 'food_oats_dates' },
      { foodId: 'food_greek_yogurt' },
    ]),
    makeMeal(today, 'lunch', 13, [{ foodId: 'food_chicken_biryani' }]),
    makeMeal(today, 'snack', 16, [{ foodId: 'food_chicken_shawarma' }]),
  ];

  const history: Array<[number, MealType, number, MealSpec[]]> = [
    [-1, 'breakfast', 7, [{ foodId: 'food_eggs_avocado' }, { foodId: 'food_wholewheat_toast_egg' }]],
    [-1, 'lunch', 13, [{ foodId: 'food_chicken_mandi' }, { foodId: 'food_mixed_salad' }]],
    [-1, 'dinner', 19, [{ foodId: 'food_grilled_salmon' }, { foodId: 'food_rice_curry' }]],
    [-2, 'breakfast', 7, [{ foodId: 'food_oats_dates' }, { foodId: 'food_greek_yogurt' }]],
    [-2, 'lunch', 13, [{ foodId: 'food_kottu' }]],
    [-2, 'dinner', 19, [{ foodId: 'food_grilled_chicken' }, { foodId: 'food_rice_curry' }, { foodId: 'food_mixed_salad' }]],
    [-2, 'snack', 16, [{ foodId: 'food_dates' }]],
    [-3, 'breakfast', 7, [{ foodId: 'food_eggs_avocado' }, { foodId: 'food_wholewheat_toast_egg' }]],
    [-3, 'lunch', 13, [{ foodId: 'food_nasi_goreng' }]],
    [-3, 'dinner', 19, [{ foodId: 'food_chicken_shawarma' }, { foodId: 'food_lentil_soup' }]],
    [-3, 'snack', 16, [{ foodId: 'food_hummus_pita' }]],
    [-4, 'breakfast', 7, [{ foodId: 'food_oats_dates' }, { foodId: 'food_dates', servingIndex: 1 }]],
    [-4, 'lunch', 13, [{ foodId: 'food_chicken_biryani' }]],
    [-4, 'dinner', 19, [{ foodId: 'food_falafel_wrap' }, { foodId: 'food_mixed_salad' }]],
    [-4, 'snack', 16, [{ foodId: 'food_greek_yogurt', servingIndex: 1 }]],
    [-5, 'breakfast', 7, [{ foodId: 'food_eggs_avocado' }, { foodId: 'food_greek_yogurt' }]],
    [-5, 'lunch', 13, [{ foodId: 'food_chicken_mandi' }]],
    [-5, 'dinner', 19, [{ foodId: 'food_grilled_salmon' }, { foodId: 'food_mixed_salad' }]],
    [-5, 'snack', 16, [{ foodId: 'food_energy_balls' }]],
    [-6, 'breakfast', 7, [{ foodId: 'food_oats_dates' }, { foodId: 'food_greek_yogurt' }]],
    [-6, 'lunch', 13, [{ foodId: 'food_rice_curry' }, { foodId: 'food_grilled_chicken' }]],
    [-6, 'dinner', 19, [{ foodId: 'food_lentil_soup' }, { foodId: 'food_falafel_wrap' }]],
  ];
  for (const [offset, mealType, hour, specs] of history) {
    meals.push(makeMeal(parseISODate(addDays(todayIso, offset)), mealType, hour, specs));
  }

  const hydration: HydrationLog[] = [];
  const hydrationCounts = [5, 10, 8, 9, 7, 10, 8];
  hydrationCounts.forEach((count, dayIndex) => {
    const date = parseISODate(addDays(todayIso, -dayIndex));
    for (let glass = 0; glass < count; glass += 1) {
      const loggedAt = localIso(date, 8 + Math.floor((glass * 12) / Math.max(1, count)));
      hydration.push({
        id: `demo_hyd_${dayIndex}_${glass + 1}`,
        userId: DEMO_USER_ID,
        amountMl: 250,
        localDate: toISODate(date),
        timezone: 'UTC',
        loggedAt,
        source: 'demo',
        createdAt: loggedAt,
      });
    }
  });

  const weights: WeightLog[] = [];
  for (let index = 0; index < 30; index += 1) {
    const date = parseISODate(addDays(todayIso, -(29 - index)));
    const progress = index / 29;
    const noise = ((index * 7) % 3 - 1) * 0.05;
    const weightKg = index === 29 ? 78.4 : roundTo(80.0 - 1.6 * progress + noise, 1);
    const loggedAt = localIso(date, 6, 30);
    weights.push({
      id: `demo_weight_${index + 1}`,
      userId: DEMO_USER_ID,
      weightKg,
      localDate: toISODate(date),
      timezone: 'UTC',
      loggedAt,
      note: index === 0 ? 'Starting point' : undefined,
      createdAt: loggedAt,
    });
  }

  const activitySeed = [
    { steps: 7420, activeMinutes: 42, activeCalories: 320, distanceKm: 5.2 },
    { steps: 8640, activeMinutes: 51, activeCalories: 378, distanceKm: 6.1 },
    { steps: 6130, activeMinutes: 34, activeCalories: 262, distanceKm: 4.3 },
    { steps: 9210, activeMinutes: 58, activeCalories: 410, distanceKm: 6.5 },
    { steps: 5480, activeMinutes: 28, activeCalories: 214, distanceKm: 3.8 },
    { steps: 8030, activeMinutes: 46, activeCalories: 342, distanceKm: 5.7 },
    { steps: 6890, activeMinutes: 39, activeCalories: 296, distanceKm: 4.9 },
  ];
  const sleepSeed: Array<{ bedtime: string; wakeTime: string; durationMinutes: number; quality: SleepLog['quality'] }> = [
    { bedtime: '22:40', wakeTime: '05:20', durationMinutes: 400, quality: 4 },
    { bedtime: '22:25', wakeTime: '05:15', durationMinutes: 410, quality: 4 },
    { bedtime: '23:05', wakeTime: '05:25', durationMinutes: 380, quality: 3 },
    { bedtime: '22:35', wakeTime: '05:10', durationMinutes: 395, quality: 4 },
    { bedtime: '23:15', wakeTime: '05:30', durationMinutes: 375, quality: 3 },
    { bedtime: '22:30', wakeTime: '05:20', durationMinutes: 410, quality: 5 },
    { bedtime: '22:50', wakeTime: '05:25', durationMinutes: 395, quality: 4 },
  ];
  const activity: ActivityLog[] = [];
  const sleep: SleepLog[] = [];
  activitySeed.forEach((entry, index) => {
    const date = parseISODate(addDays(todayIso, -index));
    const createdAt = localIso(date, 21);
    activity.push({
      id: `demo_activity_${index + 1}`,
      userId: DEMO_USER_ID,
      localDate: toISODate(date),
      timezone: 'UTC',
      ...entry,
      source: 'demo',
      createdAt,
    });
    const sleepEntry = sleepSeed[index]!;
    sleep.push({
      id: `demo_sleep_${index + 1}`,
      userId: DEMO_USER_ID,
      localDate: toISODate(date),
      timezone: 'UTC',
      ...sleepEntry,
      createdAt,
    });
  });

  const workoutSessions: WorkoutSession[] = [];
  const sessionSeeds = [
    { offset: -1, workoutId: 'workout_full_body_foundation', hour: 7, durationSeconds: 1680 },
    { offset: -3, workoutId: 'workout_strength_a', hour: 7, durationSeconds: 2280 },
    { offset: -5, workoutId: 'workout_morning_mobility', hour: 6, durationSeconds: 720 },
  ];
  for (const seed of sessionSeeds) {
    const workout = WORKOUT_BY_ID[seed.workoutId];
    if (!workout) continue;
    const date = parseISODate(addDays(todayIso, seed.offset));
    const startedAt = new Date(date);
    startedAt.setHours(seed.hour, 0, 0, 0);
    const session = createWorkoutSession(workout, DEMO_USER_ID, toISODate(date), 'UTC', startedAt);
    const completedAt = new Date(startedAt.getTime() + seed.durationSeconds * 1000);
    const filled: WorkoutSession = {
      ...session,
      sets: session.sets.map((set, index) => ({
        ...set,
        reps: parseRepTarget(
          workout.exercises.find((exercise) => exercise.id === set.workoutExerciseId)?.reps ?? '10',
        ),
        weightKg:
          workout.exercises.find((exercise) => exercise.id === set.workoutExerciseId)?.targetWeightKg ?? 0,
        completed: true,
        completedAt: new Date(completedAt.getTime() - (session.sets.length - index) * 35_000).toISOString(),
      })),
    };
    const { session: completed } = completeWorkoutSession(
      filled,
      completedAt,
      completedAt.getTime(),
      0,
      78.4,
    );
    workoutSessions.push({
      ...completed,
      durationSeconds: seed.durationSeconds,
      totalVolumeKg: sumWorkoutVolume(completed.sets),
    });
  }

  const notifications: NotificationItem[] = [
    {
      id: 'demo_notif_1',
      title: 'Your Full Body Foundation session is ready',
      body: 'A 28-minute home session with no equipment needed.',
      category: 'workout',
      createdAt: new Date(today.getTime() - 3_600_000).toISOString(),
      isSample: true,
    },
    {
      id: 'demo_notif_2',
      title: 'Hydration check-in',
      body: 'You have 1.25 L to go today. A glass now keeps things steady.',
      category: 'hydration',
      createdAt: new Date(today.getTime() - 7_200_000).toISOString(),
      isSample: true,
    },
    {
      id: 'demo_notif_3',
      title: 'Sample prayer schedule',
      body: 'Asr is at 15:34 in your sample schedule. Confirm locally.',
      category: 'prayer',
      createdAt: new Date(today.getTime() - 86_400_000).toISOString(),
      readAt: new Date(today.getTime() - 80_000_000).toISOString(),
      isSample: true,
    },
    {
      id: 'demo_notif_4',
      title: 'Weekly demonstration summary',
      body: 'You completed 3 workouts and kept meals logged on 7 days.',
      category: 'system',
      createdAt: new Date(today.getTime() - 2 * 86_400_000).toISOString(),
      readAt: new Date(today.getTime() - 1.5 * 86_400_000).toISOString(),
      isSample: true,
    },
  ];

  const fastingLogs: FastingLog[] = [];
  for (let offset = -10; offset <= 0; offset += 1) {
    const date = addDays(todayIso, offset);
    const isRest = offset === -7;
    fastingLogs.push({
      id: `demo_fasting_${Math.abs(offset)}`,
      userId: DEMO_USER_ID,
      localDate: date,
      timezone: 'UTC',
      fastingType: 'ramadan',
      status: offset === 0 ? 'planned' : isRest ? 'not_fasted' : 'fasted',
      suhoorLogged: true,
      iftarLogged: offset !== 0,
      note: isRest ? 'Rest day — no penalty' : undefined,
    });
  }

  const maryam = COACH_PERSONALITIES.find((coach) => coach.id === 'maryam')!;
  const conversationId = 'demo_conversation';
  const coachConversation: AiConversation = {
    id: conversationId,
    userId: DEMO_USER_ID,
    title: 'Suhoor and weekly planning',
    personalityId: 'maryam',
    createdAt: new Date(today.getTime() - 86_400_000).toISOString(),
    updatedAt: new Date(today.getTime() - 3_600_000).toISOString(),
    messages: [
      {
        id: 'demo_msg_1',
        conversationId,
        role: 'assistant',
        content: `Salam ${DEMO_USER_NAME}. I’m ${maryam.name}, your ${maryam.tagline.toLowerCase()} coach in demonstration mode. Ask me about Suhoor, a short workout or your week.`,
        createdAt: new Date(today.getTime() - 86_400_000).toISOString(),
        isDemo: true,
      },
    ],
  };

  const unlockedDaysAgo: Record<string, number | undefined> = {
    ach_first_workout: 5,
    ach_first_meal: 6,
    ach_hydration_hero: 2,
    ach_personal_best: 3,
  };
  const progressValues: Record<string, number> = {
    ach_first_workout: 1,
    ach_first_meal: 1,
    ach_hydration_hero: 5,
    ach_consistency: 7,
    ach_seven_days: 6,
    ach_ramadan: 6,
    ach_personal_best: 1,
    ach_mindful_mover: 2,
  };
  const achievements: AchievementSeed[] = ACHIEVEMENT_CATALOG.map((achievement) => ({
    achievementId: achievement.id,
    progress: progressValues[achievement.id] ?? 0,
    unlockedAt: unlockedDaysAgo[achievement.id]
      ? new Date(today.getTime() - unlockedDaysAgo[achievement.id]! * 86_400_000).toISOString()
      : undefined,
  }));

  return {
    meals,
    hydration,
    weights,
    activity,
    sleep,
    workoutSessions,
    notifications,
    fastingLogs,
    coachConversation,
    favorites: ['food_oats_dates', 'food_chicken_biryani'],
    achievements,
    challengeProgress: {
      daily_move: 1,
      daily_hydrate: 1,
      daily_mindful_meal: 0,
      weekly_workouts: 3,
      weekly_logging: 5,
      weekly_hydration: 4,
      monthly_consistency: 12,
      monthly_strength: 3,
      ramadan_gentle_movement: 4,
      ramadan_hydration: 5,
      ramadan_suhoor: 6,
    },
  };
}

export function defaultOnboardingData() {
  return {
    name: DEMO_USER_NAME,
    age: 29,
    gender: 'male' as const,
    heightCm: 176,
    currentWeightKg: 78.4,
    goal: 'lose_fat' as const,
    targetWeightKg: 74,
    activityLevel: 'moderate' as const,
    experience: 'beginner' as const,
    equipment: ['none', 'mat', 'dumbbells'] as const,
    workoutLocation: 'home' as const,
    weeklyWorkoutFrequency: 4,
    workoutDurationMinutes: 30,
    dietaryPreferences: ['halal', 'high_protein'] as const,
    cuisines: ['South Asian', 'Middle Eastern'],
    fastingPreferences: ['ramadan', 'monday_thursday'] as const,
    prayerIntegration: true,
    prayerVisibility: true,
    units: 'metric' as const,
  };
}

export const FIXTURE_TODAY = (): string => toISODate(new Date());
export const FIXTURE_NOW = (): string => new Date().toISOString();
