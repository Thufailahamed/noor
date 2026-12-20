import { AI_DISCLAIMER, FOOD_BY_ID, SCANNER_SAMPLE_FOODS, type AiCard, type CoachPersonalityId } from '@sunnahfit/shared';
import { scaleFoodServing } from '@sunnahfit/nutrition';
import { createMockAIProvider } from '../providers/mock';
import { evaluateSafety } from '../safety';
import { createUsageRecord, InMemoryUsageMeter } from '../usage';
import type {
  AiFeature,
  AiUsageMeter,
  AiUsageRecord,
  AiUsageSummary,
  CoachingReply,
  CoachingRequest,
  FoodAnalysisResult,
  FoodRecognitionInput,
  FoodRecognitionResult,
  MealPlan,
  MealPlanRequest,
  NutritionAnalysisInput,
  NutritionAnalysisResult,
  WorkoutPlan,
  WorkoutPlanRequest,
} from '../types';

export interface AiServiceOptions {
  provider?: ReturnType<typeof createMockAIProvider>;
  usageMeter?: AiUsageMeter;
  requestId?: string;
}

/**
 * Server-side orchestration boundary. Mobile clients only see typed results
 * from the API and never hold provider keys or call providers directly.
 */
export class AiService {
  readonly provider: ReturnType<typeof createMockAIProvider>;
  readonly usageMeter: AiUsageMeter;
  private readonly requestId?: string;

  constructor(options: AiServiceOptions = {}) {
    this.provider = options.provider ?? createMockAIProvider();
    this.usageMeter = options.usageMeter ?? new InMemoryUsageMeter();
    this.requestId = options.requestId;
  }

  private async record(
    userId: string,
    feature: AiFeature,
    input: {
      inputTokens: number;
      outputTokens: number;
      imageCount?: number;
      latencyMs?: number;
      status?: AiUsageRecord['status'];
    },
  ): Promise<void> {
    await this.usageMeter.record(
      createUsageRecord({
        userId,
        feature,
        provider: this.provider.id,
        model: this.provider.models[0] ?? 'mock-coach-v1',
        inputTokens: input.inputTokens,
        outputTokens: input.outputTokens,
        imageCount: input.imageCount ?? 0,
        latencyMs: input.latencyMs ?? 40,
        status: input.status ?? 'success',
        requestId: this.requestId,
      }),
    );
  }

  async coach(
    request: CoachingRequest,
    _requestId?: string,
  ): Promise<CoachingReply & { rateLimited?: boolean }> {
    const started = Date.now();
    const safety = evaluateSafety(request.message);
    if (!safety.allowed) {
      await this.record(request.userId, 'coach_chat', {
        inputTokens: 0,
        outputTokens: 0,
        status: 'blocked',
        latencyMs: Date.now() - started,
      });
      return {
        content: safety.safeResponse ?? 'I can’t help with that request.',
        isDemo: true,
        provider: 'safety_guardrail',
        model: 'rules-v1',
        safety,
      };
    }
    const limit = await this.usageMeter.checkLimit(request.userId, 'coach_chat');
    if (!limit.allowed) {
      return {
        content: 'You’ve reached the demonstration coaching limit for now. Please try again later.',
        isDemo: true,
        provider: 'rate_limiter',
        model: 'rules-v1',
        safety,
        rateLimited: true,
      };
    }
    const reply = await this.provider.reply(request);
    await this.record(request.userId, 'coach_chat', {
      inputTokens: reply.usage?.inputTokens ?? 0,
      outputTokens: reply.usage?.outputTokens ?? 0,
      latencyMs: Date.now() - started,
      status: 'success',
    });
    return reply;
  }

  async recognizeFood(
    input: FoodRecognitionInput,
    userId = 'anonymous',
  ): Promise<FoodRecognitionResult> {
    const started = Date.now();
    const result = await this.provider.recognizeFood(input);
    await this.record(userId, 'food_recognition', {
      inputTokens: 120,
      outputTokens: 180,
      imageCount: input.mode === 'text' ? 0 : 1,
      latencyMs: Date.now() - started,
    });
    return result;
  }

  async analyzeFoodSample(
    input: { mode: 'food' | 'barcode' | 'label' | 'text'; description?: string; hasImage?: boolean },
    userId = 'anonymous',
  ): Promise<FoodAnalysisResult> {
    const started = Date.now();
    const result = buildSampleAnalysis();
    await this.record(userId, 'food_recognition', {
      inputTokens: 120,
      outputTokens: 160,
      imageCount: input.hasImage ? 1 : 0,
      latencyMs: Date.now() - started,
    });
    return result;
  }

  async analyzeNutrition(input: NutritionAnalysisInput, userId = 'anonymous'): Promise<NutritionAnalysisResult> {
    const result = await this.provider.analyzeNutrition(input);
    await this.record(userId, 'nutrition_analysis', { inputTokens: 100, outputTokens: 120 });
    return result;
  }

  async createMealPlan(input: MealPlanRequest, userId = input.userId): Promise<MealPlan> {
    const result = await this.provider.createMealPlan(input);
    await this.record(userId, 'meal_planning', { inputTokens: 180, outputTokens: 420 });
    return result;
  }

  async createWorkoutPlan(input: WorkoutPlanRequest, userId = input.userId): Promise<WorkoutPlan> {
    const result = await this.provider.createWorkoutPlan(input);
    await this.record(userId, 'workout_planning', { inputTokens: 160, outputTokens: 380 });
    return result;
  }

  async getUsageSummary(): Promise<AiUsageSummary> {
    if (this.usageMeter instanceof InMemoryUsageMeter) {
      const records = this.usageMeter.list();
      return summarize(records);
    }
    return { requests: 0, inputTokens: 0, outputTokens: 0, imageCount: 0, estimatedCostMicros: 0, averageLatencyMs: 0 };
  }
}

function summarize(records: AiUsageRecord[]): AiUsageSummary {
  if (records.length === 0) {
    return { requests: 0, inputTokens: 0, outputTokens: 0, imageCount: 0, estimatedCostMicros: 0, averageLatencyMs: 0 };
  }
  return {
    requests: records.length,
    inputTokens: records.reduce((sum, record) => sum + record.inputTokens, 0),
    outputTokens: records.reduce((sum, record) => sum + record.outputTokens, 0),
    imageCount: records.reduce((sum, record) => sum + record.imageCount, 0),
    estimatedCostMicros: records.reduce((sum, record) => sum + record.estimatedCostMicros, 0),
    averageLatencyMs: Math.round(records.reduce((sum, record) => sum + record.latencyMs, 0) / records.length),
  };
}

/** Builds the clearly-marked sample result used by the scanner demo flow. */
export function buildSampleAnalysis(): FoodAnalysisResult {
  const items = SCANNER_SAMPLE_FOODS.flatMap((sample) => {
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
  const confidence =
    items.length > 0 ? items.reduce((total, item) => total + item.confidence, 0) / items.length : 0;
  return {
    isDemo: true,
    provider: 'mock',
    confidence: Math.round(confidence * 100) / 100,
    items,
    note: 'Sample analysis — not real AI recognition. No photo was uploaded or sent to an external service.',
  };
}

/** Builds the deterministic suggested prompts surfaced in the mobile coach. */
export const SUGGESTED_COACH_QUESTIONS: Array<{ id: string; text: string; personality: CoachPersonalityId }> = [
  { id: 'q_suhoor', text: 'What should I eat for Suhoor?', personality: 'maryam' },
  { id: 'q_review', text: 'Review my nutrition today', personality: 'maryam' },
  { id: 'q_workout', text: 'Create a 20-minute home workout', personality: 'zayd' },
  { id: 'q_meals', text: 'Help me plan my meals', personality: 'maryam' },
  { id: 'q_schedule', text: 'Adjust my workout schedule', personality: 'rayyan' },
  { id: 'q_weekly', text: 'How is my weekly progress?', personality: 'amina' },
  { id: 'q_shopping', text: 'Make a shopping list', personality: 'maryam' },
];

export const COACH_DISCLAIMER = AI_DISCLAIMER;

export type { AiCard };
