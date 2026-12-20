import type { Env } from '../env';

export interface RecommendationSettings {
  interests: string[];
  stage: string | null;
  sensitivityPreference: 'general' | 'reflective' | 'sensitive' | 'religious';
  avoidCategories: string[];
  pacing: 'gentle' | 'balanced' | 'curious';
  coupleTimeZone?: string | null;
  dailyMode?: 'quick' | 'meaningful' | 'deep' | 'playful' | 'long_distance' | 'faith';
  revealStyle?: 'envelopes' | 'pages' | 'scrapbook' | 'cards' | 'bloom' | 'memory';
  preferredDuration?: 'short' | 'medium' | 'long' | null;
  activityMix?: string[];
  feedbackResetAt?: number | null;
}

export const defaultRecommendationSettings: RecommendationSettings = {
  interests: [],
  stage: null,
  sensitivityPreference: 'reflective',
  avoidCategories: [],
  pacing: 'balanced',
  coupleTimeZone: null,
  dailyMode: 'meaningful',
  revealStyle: 'envelopes',
  preferredDuration: null,
  activityMix: [],
  feedbackResetAt: null,
};

export interface ScorableQuestion {
  id: string;
  category: string;
  subcategory: string;
  emotional_depth: number;
  sensitivity: string;
  stages: string[];
  activity_type?: string;
  estimated_seconds?: number;
  modes?: string[];
}

export interface RecommendationContext {
  completedCategories: Record<string, number>;
  savedCategories: Record<string, number>;
  skippedCategories: Record<string, number>;
  recentCategories: string[];
  recentTypes?: string[];
}

export interface RecommendationFeedback {
  more: { questions: string[]; categories: string[]; types: string[] };
  less: { questions: string[]; categories: string[]; types: string[] };
  hide: { questions: string[]; categories: string[]; types: string[] };
}

const sensitivityOrder = ['general', 'reflective', 'sensitive', 'religious'];
export function sensitivityAllowed(questionSensitivity: string, preference: string): boolean {
  const q = sensitivityOrder.indexOf(questionSensitivity);
  const p = sensitivityOrder.indexOf(preference);
  return q >= 0 && p >= 0 && q <= p;
}

/**
 * Deterministic, explainable weighted recommendation. No LLM, no analysis of private answers.
 * Weights are configurable constants so the content team can tune them without touching routes.
 */
export const recommendationWeights = {
  interestMatch: 6,
  subcategoryInterestMatch: 4,
  stageMatch: 3,
  savedCategory: 2,
  diversityPenaltyPerRecent: 3,
  completedCategory: 1.5,
  skippedCategoryPenalty: 4,
  avoidCategoryPenalty: 100,
  gentleDepthBonus: 1.5,
  curiousDepthBonus: 1.5,
  repeatPenalty: 50,
  feedbackQuestion: 30,
  feedbackCategory: 4,
  feedbackType: 3,
  recentTypePenalty: 2,
};

export function scoreQuestion(q: ScorableQuestion, settings: RecommendationSettings, context: RecommendationContext, seen: Set<string>, seed: number, feedback?: RecommendationFeedback): number {
  if (seen.has(q.id)) return -recommendationWeights.repeatPenalty;
  if (!sensitivityAllowed(q.sensitivity, settings.sensitivityPreference)) return -recommendationWeights.repeatPenalty;
  let score = 0;
  if (settings.interests.includes(q.category)) score += recommendationWeights.interestMatch;
  if (settings.interests.includes(q.subcategory) || settings.interests.includes(`${q.category}:${q.subcategory}`)) score += recommendationWeights.subcategoryInterestMatch;
  if (settings.stage && q.stages.includes(settings.stage)) score += recommendationWeights.stageMatch;
  score += Math.min(3, context.savedCategories[q.category] ?? 0) * recommendationWeights.savedCategory;
  score -= Math.min(3, context.recentCategories.filter((c) => c === q.category).length) * recommendationWeights.diversityPenaltyPerRecent;
  score += (context.completedCategories[q.category] ?? 0) > 0 ? recommendationWeights.completedCategory : 1;
  score -= Math.min(2, context.skippedCategories[q.category] ?? 0) * recommendationWeights.skippedCategoryPenalty;
  if (settings.avoidCategories.includes(q.category)) score -= recommendationWeights.avoidCategoryPenalty;
  if (settings.pacing === 'gentle' && q.emotional_depth <= 2) score += recommendationWeights.gentleDepthBonus;
  if (settings.pacing === 'curious' && q.emotional_depth >= 3) score += recommendationWeights.curiousDepthBonus;
  if (q.activity_type && (context.recentTypes ?? []).includes(q.activity_type)) score -= recommendationWeights.recentTypePenalty;
  if (q.activity_type && settings.activityMix?.length) score += settings.activityMix.includes(q.activity_type) ? 2 : -1;
  if (feedback) {
    if (feedback.hide.questions.includes(q.id)) score -= recommendationWeights.avoidCategoryPenalty;
    if (feedback.hide.categories.includes(q.category)) score -= recommendationWeights.avoidCategoryPenalty;
    if (feedback.hide.types.includes(q.activity_type ?? '')) score -= recommendationWeights.avoidCategoryPenalty;
    if (feedback.more.questions.includes(q.id)) score += recommendationWeights.feedbackQuestion;
    if (feedback.less.questions.includes(q.id)) score -= recommendationWeights.feedbackQuestion;
    if (feedback.more.categories.includes(q.category)) score += recommendationWeights.feedbackCategory;
    if (feedback.less.categories.includes(q.category)) score -= recommendationWeights.feedbackCategory;
    if (q.activity_type && feedback.more.types.includes(q.activity_type)) score += recommendationWeights.feedbackType;
    if (q.activity_type && feedback.less.types.includes(q.activity_type)) score -= recommendationWeights.feedbackType;
  }
  // Small deterministic jitter so couples do not all receive identical ordering.
  const jitter = (Math.sin(seed + q.id.split('').reduce((a, c) => a + c.charCodeAt(0), 0)) + 1) * 0.05;
  return score + jitter;
}

export function pickRecommended<T extends ScorableQuestion>(questions: T[], settings: RecommendationSettings, context: RecommendationContext, seen: Set<string>, seed: number, feedback?: RecommendationFeedback): T | null {
  let best: T | null = null;
  let bestScore = -Infinity;
  for (const q of questions) {
    const s = scoreQuestion(q, settings, context, seen, seed, feedback);
    if (s > bestScore) {
      best = q;
      bestScore = s;
    }
  }
  return bestScore <= -recommendationWeights.repeatPenalty / 2 ? null : best;
}

export async function ensureRecommendationRow(env: Env, coupleId: string): Promise<RecommendationSettings> {
  const row = await env.DB.prepare('SELECT settings FROM couple_recommendation_settings WHERE couple_id=?').bind(coupleId).first<{ settings: string }>();
  if (!row) {
    await env.DB.prepare('INSERT OR IGNORE INTO couple_recommendation_settings (couple_id,settings,updated_at) VALUES (?,?,?)')
      .bind(coupleId, JSON.stringify(defaultRecommendationSettings), Date.now()).run();
    return { ...defaultRecommendationSettings };
  }
  return { ...defaultRecommendationSettings, ...(JSON.parse(row.settings) as Partial<RecommendationSettings>) };
}


/** Loads deterministic feedback signals for a couple (no private content involved). */
export async function feedbackFor(env: { DB: D1Database }, coupleId: string): Promise<RecommendationFeedback> {
  const empty = { questions: [] as string[], categories: [] as string[], types: [] as string[] };
  const result: RecommendationFeedback = { more: { ...empty, questions: [], categories: [], types: [] }, less: { ...empty, questions: [], categories: [], types: [] }, hide: { ...empty, questions: [], categories: [], types: [] } };
  const rows = await env.DB.prepare('SELECT target_type, target_id, signal FROM recommendation_feedback WHERE couple_id=?').bind(coupleId).all<{ target_type: string; target_id: string; signal: string }>();
  for (const r of rows.results) {
    const bucket = result[r.signal as keyof RecommendationFeedback];
    if (!bucket) continue;
    if (r.target_type === 'question') bucket.questions.push(r.target_id);
    else if (r.target_type === 'category') bucket.categories.push(r.target_id);
    else if (r.target_type === 'activity_type') bucket.types.push(r.target_id);
  }
  return result;
}
