import { z } from 'zod';

export const confidenceSchema = z.number().min(0).max(1);

export const recognizedIngredientSchema = z.object({
  name: z.string().min(1).max(120),
  portionLabel: z.string().min(1).max(80),
  grams: z.number().positive().max(5000),
  confidence: confidenceSchema,
});

export const recognizedMealSchema = z.object({
  name: z.string().min(1).max(120),
  mealType: z.enum(['breakfast', 'lunch', 'dinner', 'snack', 'suhoor', 'iftar']).optional(),
  ingredients: z.array(recognizedIngredientSchema).min(1).max(20),
  confidence: confidenceSchema,
  notes: z.string().max(500).optional(),
});

export const nutritionEstimateSchema = z.object({
  calories: z.number().min(0).max(20_000),
  proteinG: z.number().min(0).max(1000),
  carbsG: z.number().min(0).max(2000),
  fatG: z.number().min(0).max(1000),
  fiberG: z.number().min(0).max(500).optional(),
  confidence: confidenceSchema,
  basis: z.string().min(1).max(300),
});

export const recognizedMealListSchema = z.object({
  meals: z.array(recognizedMealSchema).min(1).max(10),
  requiresConfirmation: z.literal(true),
});

export const nutritionAnalysisResultSchema = z.object({
  estimate: nutritionEstimateSchema,
  breakdown: z.array(
    z.object({
      name: z.string(),
      grams: z.number().nonnegative(),
      calories: z.number().nonnegative(),
      proteinG: z.number().nonnegative(),
    }),
  ),
});

export const mealPlanSchema = z.object({
  title: z.string().min(1).max(160),
  days: z
    .array(
      z.object({
        day: z.number().int().min(1).max(31),
        meals: z
          .array(
            z.object({
              mealType: z.enum(['breakfast', 'lunch', 'dinner', 'snack', 'suhoor', 'iftar']),
              title: z.string().min(1).max(120),
              description: z.string().max(400),
              estimatedCalories: z.number().int().min(0).max(5000),
              items: z.array(z.string().min(1).max(120)).max(20),
            }),
          )
          .min(1)
          .max(6),
      }),
    )
    .min(1)
    .max(14),
});

export const workoutPlanSchema = z.object({
  title: z.string().min(1).max(160),
  days: z
    .array(
      z.object({
        day: z.string().min(1).max(30),
        focus: z.string().min(1).max(80),
        durationMinutes: z.number().int().min(5).max(180),
        exercises: z
          .array(
            z.object({
              name: z.string().min(1).max(120),
              sets: z.number().int().min(1).max(10),
              reps: z.string().min(1).max(30),
              restSeconds: z.number().int().min(0).max(600),
            }),
          )
          .min(1)
          .max(20),
      }),
    )
    .min(1)
    .max(14),
});

export const coachingMessageSchema = z.object({
  content: z.string().min(1).max(6000),
  recommendedActions: z
    .array(
      z.object({
        id: z.string().min(1),
        label: z.string().min(1).max(80),
        tool: z.string().min(1).max(80),
        arguments: z.record(z.string(), z.unknown()),
        requiresConfirmation: z.boolean(),
        risk: z.enum(['low', 'medium', 'high']),
      }),
    )
    .max(5)
    .optional(),
});

export const recommendedActionSchema = z.object({
  id: z.string(),
  label: z.string(),
  tool: z.string(),
  arguments: z.record(z.string(), z.unknown()),
  requiresConfirmation: z.boolean(),
  risk: z.enum(['low', 'medium', 'high']),
});

export type RecognizedMealSchema = z.infer<typeof recognizedMealSchema>;
export type NutritionEstimateSchema = z.infer<typeof nutritionEstimateSchema>;
export type MealPlanSchema = z.infer<typeof mealPlanSchema>;
export type WorkoutPlanSchema = z.infer<typeof workoutPlanSchema>;
