import type { Workout } from '@sunnahfit/shared';

/**
 * Local, bundled Phase 2 photography. Assets are optimized WebP files in
 * `apps/mobile/assets/images` and are documented in `assets/ASSET_MANIFEST.json`.
 * Never hotlink remote images at runtime.
 */
export const photos = {
  fitnessHero: require('../../assets/images/fitness/heroes/full-body-strength.webp'),
  fitnessToday: require('../../assets/images/fitness/heroes/todays-workout.webp'),
  fitnessPaywall: require('../../assets/images/fitness/heroes/woman-hijab-strength.webp'),
  workoutUpper: require('../../assets/images/fitness/strength/upper-body-power.webp'),
  workoutLower: require('../../assets/images/fitness/strength/lower-body-strength.webp'),
  workoutCore: require('../../assets/images/fitness/strength/core-builder.webp'),
  workoutMobility: require('../../assets/images/fitness/mobility/mobility-flow.webp'),
  workoutCardio: require('../../assets/images/fitness/cardio/trail-runner.webp'),
  workoutHome: require('../../assets/images/fitness/home/home-workout.webp'),
  workoutWomen: require('../../assets/images/fitness/women/core-plank.webp'),
  foodBiryani: require('../../assets/images/food/lunch/chicken-biryani.webp'),
  foodMandi: require('../../assets/images/food/lunch/chicken-mandi.webp'),
  foodRiceCurry: require('../../assets/images/food/regional/spiced-rice-bowl.webp'),
  foodOats: require('../../assets/images/food/breakfast/oats-dates.webp'),
  foodYogurt: require('../../assets/images/food/breakfast/greek-yogurt.webp'),
  foodEggs: require('../../assets/images/food/breakfast/eggs-avocado.webp'),
  foodDates: require('../../assets/images/food/snacks/dates-bowl.webp'),
  foodFruit: require('../../assets/images/food/snacks/fruit-bowl.webp'),
  foodSalmon: require('../../assets/images/food/dinner/grilled-salmon.webp'),
  foodGrilledChicken: require('../../assets/images/food/dinner/grilled-chicken.webp'),
  foodChickenSalad: require('../../assets/images/food/dinner/chicken-salad.webp'),
  foodShawarma: require('../../assets/images/food/regional/chicken-shawarma.webp'),
} as const;

export type PhotoKey = keyof typeof photos;

const FOOD_PHOTO_MAP: Record<string, PhotoKey> = {
  food_oats_dates: 'foodOats',
  food_greek_yogurt: 'foodYogurt',
  food_chicken_biryani: 'foodBiryani',
  food_chicken_shawarma: 'foodShawarma',
  food_chicken_mandi: 'foodMandi',
  food_grilled_chicken: 'foodGrilledChicken',
  food_rice_curry: 'foodRiceCurry',
  food_eggs_avocado: 'foodEggs',
  food_kottu: 'foodRiceCurry',
  food_nasi_goreng: 'foodRiceCurry',
  food_dates: 'foodDates',
  food_grilled_salmon: 'foodSalmon',
  food_cucumber_raita: 'foodYogurt',
  food_wholewheat_toast_egg: 'foodEggs',
  food_mixed_salad: 'foodChickenSalad',
  food_energy_balls: 'foodDates',
};

export function getFoodPhotoKey(foodId?: string | null): PhotoKey | null {
  if (!foodId) return null;
  return FOOD_PHOTO_MAP[foodId] ?? null;
}

export function getFoodPhoto(foodId?: string | null): number | null {
  const key = getFoodPhotoKey(foodId);
  return key ? photos[key] : null;
}

/** Maps a workout to the closest licensed editorial photograph. */
export function getWorkoutPhotoKey(workout?: Pick<Workout, 'id' | 'coverKey' | 'tags' | 'location' | 'isRamadan'> | null): PhotoKey {
  if (!workout) return 'fitnessHero';
  const tags = workout.tags ?? [];
  const cover = workout.coverKey;
  if (workout.isRamadan || cover === 'ramadan' || tags.includes('ramadan')) return 'workoutMobility';
  if (cover === 'mobility' || tags.includes('mobility') || tags.includes('low_impact')) return 'workoutMobility';
  if (cover === 'express' || tags.includes('express') || tags.includes('cardio')) return 'workoutCardio';
  if (cover === 'upper' || tags.includes('upper_body')) return 'workoutUpper';
  if (cover === 'lower' || tags.includes('lower_body')) return 'workoutLower';
  if (cover === 'strength' || tags.includes('strength')) return 'workoutLower';
  if (cover === 'bodyweight' || tags.includes('no_equipment')) return 'workoutCore';
  if (workout.id.includes('ramadan')) return 'workoutMobility';
  if (workout.location === 'outdoors') return 'workoutCardio';
  if (workout.id.includes('full_body_foundation')) return 'workoutHome';
  return 'workoutUpper';
}

export function getWorkoutPhoto(workout?: Pick<Workout, 'id' | 'coverKey' | 'tags' | 'location' | 'isRamadan'> | null): number {
  return photos[getWorkoutPhotoKey(workout)];
}

/** Deterministic fallback gradient pair for foods without a photograph yet. */
export function fallbackGradientForFood(foodId?: string | null): [string, string] {
  const palettes: Array<[string, string]> = [
    ['#E4F5EB', '#CFE9DA'],
    ['#F7E8BF', '#F0D9A0'],
    ['#E7E3FA', '#D6CFF5'],
    ['#FDE7D8', '#F8D2BA'],
    ['#DCEEF8', '#C5E1F2'],
  ];
  if (!foodId) return palettes[0]!;
  let hash = 0;
  for (let i = 0; i < foodId.length; i += 1) hash = (hash * 31 + foodId.charCodeAt(i)) >>> 0;
  return palettes[hash % palettes.length]!;
}
