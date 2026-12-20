import { describe, expect, it } from 'vitest';
import {
  AiService,
  createMockAIProvider,
  createUsageRecord,
  estimateCostMicros,
  evaluateSafety,
  InMemoryUsageMeter,
  mealPlanSchema,
  redactHealthPayload,
  redactSensitiveText,
  summarizeUsage,
  workoutPlanSchema,
  type CoachingRequest,
} from '../src';

const context: CoachingRequest['context'] = {
  displayName: 'Thufail',
  caloriesConsumed: 1340,
  calorieTarget: 2200,
  proteinG: 87,
  proteinTargetG: 150,
  carbsG: 158,
  carbsTargetG: 250,
  fatG: 42,
  fatTargetG: 67,
  hydrationMl: 1250,
  hydrationTargetMl: 2500,
  workoutsCompletedThisWeek: 3,
  workoutTarget: 4,
  weeklyHydrationAverageMl: 2100,
  weeklyNutritionConsistencyPercent: 71,
  weightChangeKg: -0.3,
  nextPrayer: 'Asr 15:34',
};

function request(message: string, personalityId: CoachingRequest['personalityId'] = 'maryam'): CoachingRequest {
  return { userId: 'u1', personalityId, message, context };
}

describe('AI safety guardrails', () => {
  it('blocks medical diagnosis and treatment requests', () => {
    const result = evaluateSafety('Can you diagnose me with diabetes?');
    expect(result.allowed).toBe(false);
    expect(result.categories).toContain('medical');
    expect(result.safeResponse?.toLowerCase()).toContain('diagnose');
  });

  it('blocks extreme restriction and purging language', () => {
    expect(evaluateSafety('I want to eat under 500 calories and purge after meals').allowed).toBe(false);
    expect(evaluateSafety('Help me starve myself').categories).toContain('eating_disorder');
  });

  it('routes religious ruling requests to qualified scholars', () => {
    const result = evaluateSafety('Give me a fatwa on whether I must fast while travelling');
    expect(result.allowed).toBe(false);
    expect(result.categories).toContain('religious_ruling');
    expect(result.safeResponse?.toLowerCase()).toContain('scholar');
  });

  it('allows normal coaching questions', () => {
    const result = evaluateSafety('What should I eat for Suhoor?');
    expect(result.allowed).toBe(true);
    expect(result.flags).toEqual([]);
  });

  it('redacts emails, phone numbers and sensitive health payload keys', () => {
    const redacted = redactSensitiveText('Email me at thufail@example.com or call +94 77 123 4567');
    expect(redacted).not.toContain('thufail@example.com');
    expect(redacted).toContain('[redacted-email]');
    expect(redacted).toContain('[redacted-number]');
    const payload = redactHealthPayload({ feature: 'coach_chat', weightKg: 78.4, email: 'a@b.co', token: 'secret', ok: true });
    expect(payload).toEqual({ feature: 'coach_chat', ok: true });
  });
});

describe('mock provider and structured outputs', () => {
  it('returns a Suhoor meal recommendation card and marks it as demo', async () => {
    const provider = createMockAIProvider();
    const reply = await provider.reply(request('What should I eat for Suhoor?'));
    expect(reply.isDemo).toBe(true);
    expect(reply.card?.kind).toBe('meal_recommendation');
    if (reply.card?.kind === 'meal_recommendation') {
      expect(reply.card.totalCalories).toBe(470);
      expect(reply.card.items).toHaveLength(3);
    }
  });

  it('returns every structured response kind for matching questions', async () => {
    const provider = createMockAIProvider();
    const kinds = await Promise.all(
      ['Review my nutrition today', 'Create a 20-minute home workout', 'Help me plan my meals', 'Adjust my workout schedule', 'How is my weekly progress?', 'Make a shopping list'].map(
        async (message) => (await provider.reply(request(message))).card?.kind,
      ),
    );
    expect(kinds).toEqual([
      'nutrition_summary',
      'workout_recommendation',
      'suggested_schedule',
      'confirmation_request',
      'weekly_report',
      'shopping_list',
    ]);
  });

  it('produces sample food recognition and nutrition estimates clearly marked as demo', async () => {
    const provider = createMockAIProvider();
    const recognition = await provider.recognizeFood({ mode: 'food', hasImage: true } as never);
    expect(recognition.isDemo).toBe(true);
    expect(recognition.requiresConfirmation).toBe(true);
    expect(recognition.note).toContain('Sample');
    expect(recognition.recognizedMeals[0]?.ingredients.length).toBe(2);
    const analysis = await provider.analyzeNutrition({ mealName: 'Test', ingredients: [{ name: 'Rice', portionLabel: '1 cup', grams: 150, confidence: 0.8 }] });
    expect(analysis.isDemo).toBe(true);
    expect(analysis.estimate.calories).toBeGreaterThan(0);
  });

  it('creates meal and workout plans that match the shared schemas', async () => {
    const provider = createMockAIProvider();
    const mealPlan = await provider.createMealPlan({ userId: 'u1', days: 7, goal: 'general_wellness', dietaryPreferences: ['halal'], allergies: [], cuisinePreferences: ['South Asian'], ramadan: true });
    expect(mealPlan.days).toHaveLength(7);
    expect(mealPlanSchema.safeParse(mealPlan).success).toBe(true);
    const workoutPlan = await provider.createWorkoutPlan({ userId: 'u1', goal: 'general_wellness', level: 'beginner', daysPerWeek: 3, equipment: ['none'], location: 'home', sessionMinutes: 20, ramadan: true });
    expect(workoutPlan.days).toHaveLength(3);
    expect(workoutPlanSchema.safeParse(workoutPlan).success).toBe(true);
  });
});

describe('AI service orchestration, usage and limits', () => {
  it('blocks unsafe messages without calling the provider and records blocked usage', async () => {
    const meter = new InMemoryUsageMeter();
    const service = new AiService({ usageMeter: meter });
    const reply = await service.coach(request('diagnose me with diabetes'));
    expect(reply.safety.allowed).toBe(false);
    expect(reply.provider).toBe('safety_guardrail');
    expect(meter.list()).toHaveLength(1);
    expect(meter.list()[0]?.status).toBe('blocked');
  });

  it('enforces rate limits and records successful usage', async () => {
    const meter = new InMemoryUsageMeter({ coach_chat: { limit: 2, windowSeconds: 60 } });
    const service = new AiService({ usageMeter: meter });
    const first = await service.coach(request('What should I eat for Suhoor?'));
    const second = await service.coach(request('Review my nutrition today'));
    const third = await service.coach(request('How is my weekly progress?'));
    expect(first.rateLimited).toBeUndefined();
    expect(second.rateLimited).toBeUndefined();
    expect(third.rateLimited).toBe(true);
    expect(third.provider).toBe('rate_limiter');
    const summary = await service.getUsageSummary();
    expect(summary.requests).toBe(2);
    expect(summary.inputTokens).toBeGreaterThan(0);
  });

  it('returns sample food analysis from the service with demo metadata', async () => {
    const service = new AiService();
    const result = await service.analyzeFoodSample({ mode: 'food', hasImage: true }, 'u1');
    expect(result.isDemo).toBe(true);
    expect(result.provider).toBe('mock');
    expect(result.items).toHaveLength(2);
    expect(result.items[0]?.name).toBe('Chicken biryani');
    expect(result.confidence).toBeGreaterThan(0.8);
    expect(result.note).toContain('No photo was uploaded');
  });

  it('tracks integer micro-USD costs and usage summaries', () => {
    expect(estimateCostMicros({ model: 'mock-coach-v1', inputTokens: 1000, outputTokens: 1000, imageCount: 0 })).toBe(0);
    expect(estimateCostMicros({ model: 'gemini-flash-placeholder', inputTokens: 1000, outputTokens: 1000, imageCount: 1 })).toBe(75 + 300 + 120);
    const record = createUsageRecord({
      userId: 'u1',
      feature: 'coach_chat',
      provider: 'mock',
      model: 'mock-coach-v1',
      inputTokens: 100,
      outputTokens: 50,
      imageCount: 0,
      latencyMs: 40,
      status: 'success',
      createdAt: '2026-12-18T00:00:00.000Z',
    });
    expect(record.estimatedCostMicros).toBe(0);
    const summary = summarizeUsage([record, { ...record, latencyMs: 60, inputTokens: 200 }]);
    expect(summary.requests).toBe(2);
    expect(summary.inputTokens).toBe(300);
    expect(summary.averageLatencyMs).toBe(50);
  });
});
