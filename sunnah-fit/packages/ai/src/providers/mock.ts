import {
  AI_DISCLAIMER,
  COACH_PERSONALITIES,
  FOOD_BY_ID,
  RAMADAN_MEAL_PLAN,
  SCANNER_SAMPLE_FOODS,
  SHOPPING_LIST_PREVIEW,
  WORKOUT_BY_ID,
  type AiCard,
} from '@sunnahfit/shared';
import { scaleFoodServing, sumNutrition } from '@sunnahfit/nutrition';
import type {
  AIProvider,
  AiCompletionRequest,
  AiCompletionResult,
  CoachingProvider,
  CoachingReply,
  CoachingRequest,
  FoodAnalysisItem,
  FoodAnalysisResult,
  FoodRecognitionInput,
  FoodRecognitionProvider,
  FoodRecognitionResult,
  MealPlan,
  MealPlanRequest,
  MealPlanningProvider,
  NutritionAnalysisInput,
  NutritionAnalysisProvider,
  NutritionAnalysisResult,
  SafetyEvaluation,
  WorkoutPlan,
  WorkoutPlanRequest,
  WorkoutPlanningProvider,
} from '../types';
import { evaluateSafety } from '../safety';

const MOCK_MODEL = 'mock-coach-v1';

function approximateTokens(text: string): number {
  return Math.max(1, Math.ceil(text.length / 4));
}

function demoUsage(inputTokens: number, outputTokens: number) {
  return {
    feature: 'coach_chat' as const,
    provider: 'mock',
    model: MOCK_MODEL,
    inputTokens,
    outputTokens,
    imageCount: 0,
    latencyMs: 42,
    status: 'success' as const,
  };
}

export function buildDemoFoodAnalysis(): FoodAnalysisResult {
  const items: FoodAnalysisItem[] = SCANNER_SAMPLE_FOODS.flatMap((sample) => {
    const food = FOOD_BY_ID[sample.foodId];
    if (!food) return [];
    const serving = food.servings[0]!;
    const scaled = scaleFoodServing(food, { ...serving, grams: sample.grams }, sample.quantity);
    return [
      {
        foodId: food.id,
        name: food.name,
        servingLabel: sample.servingLabel,
        grams: scaled.grams,
        quantity: sample.quantity,
        calories: scaled.nutrition.calories,
        proteinG: scaled.nutrition.proteinG,
        carbsG: scaled.nutrition.carbsG,
        fatG: scaled.nutrition.fatG,
        confidence: sample.confidence,
      },
    ];
  });
  const averageConfidence =
    items.length > 0 ? items.reduce((sum, item) => sum + item.confidence, 0) / items.length : 0;
  return {
    isDemo: true,
    provider: 'mock',
    confidence: Math.round(averageConfidence * 100) / 100,
    items,
    note: 'Sample analysis — not real AI recognition. No photo was uploaded or sent to an external service.',
  };
}

function buildCoachCard(request: CoachingRequest): { content: string; card?: AiCard } {
  const message = request.message.toLowerCase();
  const { context } = request;

  if (/(suhoor|sehri|pre[- ]?dawn)/.test(message)) {
    return {
      content:
        'A balanced Suhoor pairs slow-release carbohydrates, protein and fluids so you feel steadier through the day. Here is a simple demonstration idea:',
      card: {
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
    };
  }

  if (/(20[- ]?minute|home workout|workout|train|exercise)/.test(message) && !/(adjust|schedule|reschedule)/.test(message)) {
    return {
      content:
        'Here is a 20-minute home session that needs no equipment. Move at a controlled pace and rest as needed. This is a demonstration plan, not a personalised programme.',
      card: {
        kind: 'workout_recommendation',
        title: '20-minute home workout',
        summary: 'Full body · Beginner friendly · No equipment',
        durationMinutes: 20,
        level: 'Beginner',
        exercises: [
          { name: 'Bodyweight squat', prescription: '3 × 12' },
          { name: 'Incline push-up', prescription: '3 × 10' },
          { name: 'Glute bridge', prescription: '3 × 12' },
          { name: 'Reverse lunge', prescription: '2 × 8 / leg' },
          { name: 'Dead bug', prescription: '2 × 10 / side' },
          { name: 'Plank', prescription: '3 × 20 sec' },
        ],
        actionLabel: 'Open exercise library',
        actionHref: '/fitness/exercises',
      },
    };
  }

  if (/(review my nutrition|nutrition today|calories|macros)/.test(message)) {
    const remaining = Math.max(0, context.calorieTarget - context.caloriesConsumed);
    return {
      content: `Here is today’s demonstration nutrition snapshot. You have ${remaining} kcal remaining in the example target. Focus on steady meals and hydration rather than chasing perfection.`,
      card: {
        kind: 'nutrition_summary',
        title: 'Today’s nutrition snapshot',
        caloriesConsumed: context.caloriesConsumed,
        calorieTarget: context.calorieTarget,
        proteinG: context.proteinG,
        proteinTargetG: context.proteinTargetG,
        carbsG: context.carbsG,
        carbsTargetG: context.carbsTargetG,
        fatG: context.fatG,
        fatTargetG: context.fatTargetG,
        note: 'Based on local diary entries and demonstration targets. Not a medical assessment.',
      },
    };
  }

  if (/(adjust|schedule|move my|reschedule)/.test(message)) {
    return {
      content:
        'Here is a preview of a gentler training week. Nothing changes until you confirm, and you can keep your current schedule.',
      card: {
        kind: 'confirmation_request',
        title: 'Adjust workout schedule?',
        message:
          'Move Thursday’s session to Saturday morning and keep three sessions this week: Monday, Wednesday and Saturday.',
        confirmLabel: 'Apply preview',
        dismissLabel: 'Keep current',
        action: 'apply_schedule_preview',
      },
    };
  }

  if (/(shopping|grocery|groceries)/.test(message)) {
    return {
      content: 'Here is a starter grocery list based on the demonstration meal plan. Adjust quantities for your household.',
      card: {
        kind: 'shopping_list',
        title: 'Starter grocery list',
        sections: SHOPPING_LIST_PREVIEW,
      },
    };
  }

  if (/(plan my meals|meal plan|meals for|weekly meals)/.test(message)) {
    return {
      content:
        'Here is a simple seven-day structure built around familiar halal meals. It is a demonstration framework, not a personalised nutrition prescription.',
      card: {
        kind: 'suggested_schedule',
        title: 'Seven-day meal rhythm',
        days: RAMADAN_MEAL_PLAN.map((day) => ({
          day: `Day ${day.day}`,
          focus: `Suhoor: ${day.suhoor.slice(0, 2).join(', ')} · Iftar: ${day.iftar.slice(0, 2).join(', ')}`,
          durationMinutes: 0,
        })),
      },
    };
  }

  if (/(weekly progress|week|progress|how am i doing)/.test(message)) {
    const consistency = context.weeklyNutritionConsistencyPercent ?? 0;
    return {
      content:
        'Here is your weekly demonstration summary from local records. Consistency is built one manageable choice at a time.',
      card: {
        kind: 'weekly_report',
        title: 'Weekly progress snapshot',
        workoutsCompleted: context.workoutsCompletedThisWeek,
        workoutsTarget: context.workoutTarget,
        hydrationAverageMl: context.weeklyHydrationAverageMl ?? context.hydrationMl,
        nutritionConsistencyPercent: consistency,
        weightChangeKg: context.weightChangeKg ?? 0,
        highlights: [
          `${context.workoutsCompletedThisWeek} of ${context.workoutTarget} workouts completed`,
          `${Math.round((context.hydrationMl / Math.max(1, context.hydrationTargetMl)) * 100)}% of today’s hydration target`,
          context.nextPrayer ? `Next sample prayer: ${context.nextPrayer}` : 'Prayer schedule hidden',
        ],
      },
    };
  }

  const personality = COACH_PERSONALITIES.find((item) => item.id === request.personalityId);
  return {
    content: `Salam ${context.displayName}. I’m ${personality?.name ?? 'your coach'} in demonstration mode. I can help with Suhoor ideas, a short home workout, a nutrition review, meal planning or your weekly progress. ${AI_DISCLAIMER}`,
  };
}

/**
 * Phase 1 provider. It never calls an external service and always marks
 * output as demonstration data. Swap it for a real provider behind the same
 * interfaces when API keys and safety review are ready.
 */
export class MockAIProvider
  implements
    AIProvider,
    FoodRecognitionProvider,
    NutritionAnalysisProvider,
    MealPlanningProvider,
    WorkoutPlanningProvider,
    CoachingProvider
{
  readonly id = 'mock';
  readonly name = 'Sunnah Fit Demo Provider';
  readonly isDemo = true;
  readonly models = [MOCK_MODEL];

  async complete(request: AiCompletionRequest): Promise<AiCompletionResult> {
    const text = `Demonstration response for ${request.structuredSchemaName ?? 'coach'}: ${request.userPrompt.slice(0, 180)}`;
    return {
      text,
      provider: this.id,
      model: request.model ?? MOCK_MODEL,
      inputTokens: approximateTokens(`${request.systemPrompt}\n${request.userPrompt}`),
      outputTokens: approximateTokens(text),
      latencyMs: 35,
      isDemo: true,
    };
  }

  async recognizeFood(input: FoodRecognitionInput): Promise<FoodRecognitionResult> {
    const analysis = buildDemoFoodAnalysis();
    return {
      provider: this.id,
      isDemo: true,
      requiresConfirmation: true,
      recognizedMeals: [
        {
          name: input.mode === 'text' && input.description ? input.description : 'Sample mixed plate',
          mealType: 'lunch',
          confidence: analysis.confidence,
          notes: 'Demonstration recognition result. Edit items and portions before logging.',
          ingredients: analysis.items.map((item) => ({
            name: item.name,
            portionLabel: item.servingLabel,
            grams: item.grams,
            confidence: item.confidence,
          })),
        },
      ],
      note: analysis.note,
    };
  }

  async analyzeNutrition(input: NutritionAnalysisInput): Promise<NutritionAnalysisResult> {
    const estimate = sumNutrition(
      input.ingredients.map((ingredient) => ({
        nutrition: {
          calories: Math.round(ingredient.grams * 1.5),
          proteinG: ingredient.grams * 0.08,
          carbsG: ingredient.grams * 0.18,
          fatG: ingredient.grams * 0.06,
        },
      })),
    );
    return {
      provider: this.id,
      isDemo: true,
      estimate: {
        ...estimate,
        confidence: 0.6,
        basis: 'Demonstration heuristic — not a verified nutrition calculation.',
      },
      breakdown: input.ingredients.map((ingredient) => ({
        name: ingredient.name,
        grams: ingredient.grams,
        calories: Math.round(ingredient.grams * 1.5),
        proteinG: Math.round(ingredient.grams * 0.08 * 10) / 10,
      })),
    };
  }

  async createMealPlan(input: MealPlanRequest): Promise<MealPlan> {
    const days = Math.min(Math.max(1, input.days), 7);
    return {
      title: input.ramadan ? 'Demonstration Ramadan meal framework' : 'Demonstration balanced meal framework',
      isDemo: true,
      provider: this.id,
      disclaimer: 'Demonstration plan only. Not personalised nutrition advice.',
      days: Array.from({ length: days }, (_, index) => {
        const template = RAMADAN_MEAL_PLAN[index % RAMADAN_MEAL_PLAN.length]!;
        return {
          day: index + 1,
          meals: [
            {
              mealType: input.ramadan ? ('suhoor' as const) : ('breakfast' as const),
              title: template.suhoor.join(' + '),
              description: 'A balanced start with protein, fibre and fluids.',
              estimatedCalories: 470,
              items: template.suhoor,
            },
            {
              mealType: input.ramadan ? ('iftar' as const) : ('dinner' as const),
              title: template.iftar.join(' + '),
              description: 'A satisfying meal with vegetables, protein and carbohydrates.',
              estimatedCalories: 690,
              items: template.iftar,
            },
          ],
        };
      }),
    };
  }

  async createWorkoutPlan(input: WorkoutPlanRequest): Promise<WorkoutPlan> {
    const catalog =
      input.ramadan || input.level === 'beginner'
        ? [
            WORKOUT_BY_ID['workout_ramadan_mobility'],
            WORKOUT_BY_ID['workout_full_body_foundation'],
            WORKOUT_BY_ID['workout_morning_mobility'],
          ]
        : [WORKOUT_BY_ID['workout_strength_a'], WORKOUT_BY_ID['workout_strength_b'], WORKOUT_BY_ID['workout_express_15']];
    const days = Array.from({ length: Math.min(7, Math.max(1, input.daysPerWeek)) }, (_, index) => {
      const workout = catalog[index % catalog.length]!;
      return {
        day: `Day ${index + 1}`,
        focus: workout.title,
        durationMinutes: Math.min(input.sessionMinutes, workout.estimatedMinutes),
        exercises: workout.exercises.slice(0, 6).map((exercise) => ({
          name: exercise.exerciseName,
          sets: exercise.sets,
          reps: exercise.reps,
          restSeconds: exercise.restSeconds,
        })),
      };
    });
    return {
      title: input.ramadan ? 'Demonstration Ramadan movement plan' : 'Demonstration workout plan',
      days,
      isDemo: true,
      provider: this.id,
      disclaimer: 'Demonstration plan only. Stop if you feel unwell and seek professional advice when needed.',
    };
  }

  async reply(request: CoachingRequest): Promise<CoachingReply> {
    const safety: SafetyEvaluation = evaluateSafety(request.message);
    const { content, card } = buildCoachCard(request);
    return {
      content,
      card,
      isDemo: true,
      provider: this.id,
      model: MOCK_MODEL,
      safety,
      suggestedActions: card?.kind === 'confirmation_request'
        ? [
            {
              id: 'action_apply_schedule',
              label: card.confirmLabel,
              tool: 'adjust_schedule_preview',
              arguments: { preview: true },
              requiresConfirmation: true,
              risk: 'low',
            },
          ]
        : undefined,
      usage: demoUsage(
        approximateTokens(`${request.message} ${JSON.stringify(request.context)}`),
        approximateTokens(content),
      ),
    };
  }
}

export function createMockAIProvider(): MockAIProvider {
  return new MockAIProvider();
}
