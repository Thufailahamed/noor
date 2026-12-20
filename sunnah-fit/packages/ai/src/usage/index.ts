import type { AiFeature, AiUsageMeter, AiUsageRecord, AiUsageSummary, ModelSelection } from '../types';

/** Demo per-1K-token prices in micro-USD. Replace with provider price table in production. */
export const DEMO_MODEL_PRICES: Record<string, { inputPer1kMicros: number; outputPer1kMicros: number; imageMicros: number }> = {
  'mock-coach-v1': { inputPer1kMicros: 0, outputPer1kMicros: 0, imageMicros: 0 },
  'gemini-flash-placeholder': { inputPer1kMicros: 75, outputPer1kMicros: 300, imageMicros: 120 },
  'claude-haiku-placeholder': { inputPer1kMicros: 800, outputPer1kMicros: 4000, imageMicros: 0 },
};

export function estimateCostMicros(input: {
  model: string;
  inputTokens: number;
  outputTokens: number;
  imageCount: number;
}): number {
  const price = DEMO_MODEL_PRICES[input.model] ?? DEMO_MODEL_PRICES['mock-coach-v1']!;
  return Math.round(
    (input.inputTokens / 1000) * price.inputPer1kMicros +
      (input.outputTokens / 1000) * price.outputPer1kMicros +
      input.imageCount * price.imageMicros,
  );
}

export function createUsageRecord(
  input: Omit<AiUsageRecord, 'estimatedCostMicros' | 'createdAt'> & { createdAt?: string },
): AiUsageRecord {
  return {
    ...input,
    estimatedCostMicros: estimateCostMicros({
      model: input.model,
      inputTokens: input.inputTokens,
      outputTokens: input.outputTokens,
      imageCount: input.imageCount,
    }),
    createdAt: input.createdAt ?? new Date().toISOString(),
  };
}

export function summarizeUsage(records: AiUsageRecord[]): AiUsageSummary {
  if (records.length === 0) {
    return { requests: 0, inputTokens: 0, outputTokens: 0, imageCount: 0, estimatedCostMicros: 0, averageLatencyMs: 0 };
  }
  return {
    requests: records.length,
    inputTokens: records.reduce((sum, record) => sum + record.inputTokens, 0),
    outputTokens: records.reduce((sum, record) => sum + record.outputTokens, 0),
    imageCount: records.reduce((sum, record) => sum + record.imageCount, 0),
    estimatedCostMicros: records.reduce((sum, record) => sum + record.estimatedCostMicros, 0),
    averageLatencyMs: Math.round(
      records.reduce((sum, record) => sum + record.latencyMs, 0) / records.length,
    ),
  };
}

/** In-memory metering + fixed-window rate limiting for local/dev and tests. */
export class InMemoryUsageMeter implements AiUsageMeter {
  private readonly records: AiUsageRecord[] = [];
  private readonly counters = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly limits: Partial<Record<AiFeature, { limit: number; windowSeconds: number }>> = {},
  ) {}

  async record(usage: AiUsageRecord): Promise<void> {
    this.records.push(usage);
  }

  async checkLimit(
    userId: string,
    feature: AiFeature,
  ): Promise<{ allowed: boolean; remaining: number; resetAt: string }> {
    const config = this.limits[feature] ?? { limit: 30, windowSeconds: 3600 };
    const key = `${userId}:${feature}`;
    const now = Date.now();
    const current = this.counters.get(key);
    if (!current || current.resetAt <= now) {
      const resetAt = now + config.windowSeconds * 1000;
      this.counters.set(key, { count: 1, resetAt });
      return { allowed: true, remaining: config.limit - 1, resetAt: new Date(resetAt).toISOString() };
    }
    if (current.count >= config.limit) {
      return { allowed: false, remaining: 0, resetAt: new Date(current.resetAt).toISOString() };
    }
    current.count += 1;
    return {
      allowed: true,
      remaining: config.limit - current.count,
      resetAt: new Date(current.resetAt).toISOString(),
    };
  }

  list(): AiUsageRecord[] {
    return [...this.records];
  }
}

export function selectModel(input: {
  feature: AiFeature;
  hasImages: boolean;
  preferredProvider?: string;
  configuredProvider?: string;
  configuredModel?: string;
}): ModelSelection {
  if (!input.configuredProvider || input.configuredProvider === 'mock') {
    return { provider: 'mock', model: input.configuredModel ?? 'mock-coach-v1', reason: 'Phase 1 mock provider' };
  }
  if (input.feature === 'food_recognition' || input.hasImages) {
    return {
      provider: input.configuredProvider,
      model: input.configuredModel ?? 'gemini-flash-placeholder',
      reason: 'Multimodal model selected for image input',
    };
  }
  return {
    provider: input.configuredProvider,
    model: input.configuredModel ?? 'mock-coach-v1',
    reason: 'Configured default model',
  };
}
