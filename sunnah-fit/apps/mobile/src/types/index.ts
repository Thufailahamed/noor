import type { MealType } from '@sunnahfit/shared';

export type RootHref =
  | '/home'
  | '/nutrition'
  | '/fitness'
  | '/progress'
  | '/scanner'
  | '/coach'
  | '/ramadan'
  | '/challenges'
  | '/profile'
  | '/settings'
  | '/subscription'
  | '/notifications';

export interface FoodSearchParams {
  mealType?: MealType;
  date?: string;
}

export interface ActiveWorkoutParams {
  workoutId: string;
}

export interface ChallengeProgressMap {
  [id: string]: number;
}
