import type { AiCard, CoachPersonalityId, MealType } from '@sunnahfit/shared';

export type AiFeature =
  | 'food_recognition'
  | 'nutrition_analysis'
  | 'meal_planning'
  | 'workout_planning'
  | 'coach_chat';

export type AiRequestStatus = 'success' | 'error' | 'blocked' | 'rate_limited';

export interface AiUsageRecord {
  userId: string;
  feature: AiFeature;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  imageCount: number;
  /** Integer micro-units of USD (1 USD = 1,000,000 micros). Avoids floating-point money. */
  estimatedCostMicros: number;
  latencyMs: number;
  status: AiRequestStatus;
  requestId?: string;
  createdAt: string;
}

export interface AiUsageSummary {
  requests: number;
  inputTokens: number;
  outputTokens: number;
  imageCount: number;
  estimatedCostMicros: number;
  averageLatencyMs: number;
}

export interface AiUsageMeter {
  record(usage: AiUsageRecord): Promise<void>;
  checkLimit(userId: string, feature: AiFeature): Promise<{ allowed: boolean; remaining: number; resetAt: string }>;
}

export interface AiCompletionRequest {
  systemPrompt: string;
  userPrompt: string;
  model?: string;
  temperature?: number;
  maxOutputTokens?: number;
  structuredSchemaName?: string;
  metadata?: Record<string, string | number | boolean>;
}

export interface AiCompletionResult {
  text: string;
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  latencyMs: number;
  isDemo: boolean;
}

export interface AIProvider {
  readonly id: string;
  readonly name: string;
  readonly isDemo: boolean;
  readonly models: string[];
  complete(request: AiCompletionRequest): Promise<AiCompletionResult>;
}

export interface RecognizedIngredient {
  name: string;
  portionLabel: string;
  grams: number;
  confidence: number;
}

export interface RecognizedMeal {
  name: string;
  mealType?: MealType;
  ingredients: RecognizedIngredient[];
  confidence: number;
  notes?: string;
}

export interface FoodRecognitionInput {
  mode: 'food' | 'barcode' | 'label' | 'text';
  imageUri?: string;
  description?: string;
  locale?: string;
  userId?: string;
}

export interface FoodRecognitionResult {
  provider: string;
  isDemo: boolean;
  recognizedMeals: RecognizedMeal[];
  requiresConfirmation: true;
  note: string;
}

export interface NutritionEstimate {
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  fiberG?: number;
  confidence: number;
  basis: string;
}

export interface NutritionAnalysisInput {
  mealName: string;
  ingredients: RecognizedIngredient[];
  /** Optional verified food database candidates. */
  candidates?: Array<{ id: string; name: string; per100g: NutritionEstimate }>;
}

export interface NutritionAnalysisResult {
  estimate: NutritionEstimate;
  isDemo: boolean;
  provider: string;
  breakdown: Array<{ name: string; grams: number; calories: number; proteinG: number }>;
}

export interface MealPlanRequest {
  userId: string;
  days: number;
  goal: string;
  dietaryPreferences: string[];
  allergies: string[];
  cuisinePreferences: string[];
  budget?: string;
  ramadan?: boolean;
  caloriesTarget?: number;
}

export interface MealPlanDay {
  day: number;
  meals: Array<{
    mealType: MealType;
    title: string;
    description: string;
    estimatedCalories: number;
    items: string[];
  }>;
}

export interface MealPlan {
  title: string;
  days: MealPlanDay[];
  isDemo: boolean;
  provider: string;
  disclaimer: string;
}

export interface MealPlanningProvider {
  createMealPlan(input: MealPlanRequest): Promise<MealPlan>;
}

export interface WorkoutPlanRequest {
  userId: string;
  goal: string;
  level: 'beginner' | 'intermediate' | 'advanced';
  daysPerWeek: number;
  equipment: string[];
  location: string;
  sessionMinutes: number;
  ramadan?: boolean;
}

export interface WorkoutPlanDay {
  day: string;
  focus: string;
  durationMinutes: number;
  exercises: Array<{ name: string; sets: number; reps: string; restSeconds: number }>;
}

export interface WorkoutPlan {
  title: string;
  days: WorkoutPlanDay[];
  isDemo: boolean;
  provider: string;
  disclaimer: string;
}

export interface WorkoutPlanningProvider {
  createWorkoutPlan(input: WorkoutPlanRequest): Promise<WorkoutPlan>;
}

export interface CoachContext {
  displayName: string;
  caloriesConsumed: number;
  calorieTarget: number;
  proteinG: number;
  proteinTargetG: number;
  carbsG: number;
  carbsTargetG: number;
  fatG: number;
  fatTargetG: number;
  hydrationMl: number;
  hydrationTargetMl: number;
  workoutsCompletedThisWeek: number;
  workoutTarget: number;
  weeklyHydrationAverageMl?: number;
  weeklyNutritionConsistencyPercent?: number;
  weightChangeKg?: number;
  nextPrayer?: string;
  ramadanMode?: boolean;
}

export interface FoodAnalysisItem {
  foodId: string;
  name: string;
  servingLabel: string;
  grams: number;
  quantity: number;
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  confidence: number;
}

export interface FoodAnalysisResult {
  isDemo: true;
  provider: 'mock';
  confidence: number;
  items: FoodAnalysisItem[];
  note: string;
}

export interface CoachingRequest {
  userId: string;
  conversationId?: string;
  personalityId: CoachPersonalityId;
  message: string;
  context: CoachContext;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
}

export interface CoachingReply {
  content: string;
  card?: AiCard;
  isDemo: boolean;
  provider: string;
  model: string;
  safety: SafetyEvaluation;
  suggestedActions?: RecommendedAction[];
  usage?: Omit<AiUsageRecord, 'userId' | 'createdAt' | 'requestId' | 'estimatedCostMicros'>;
}

export interface CoachingProvider {
  reply(request: CoachingRequest): Promise<CoachingReply>;
}

export interface RecommendedAction {
  id: string;
  label: string;
  tool: string;
  arguments: Record<string, unknown>;
  requiresConfirmation: boolean;
  risk: 'low' | 'medium' | 'high';
}

export interface SafetyEvaluation {
  allowed: boolean;
  flags: string[];
  safeResponse?: string;
  categories: Array<'medical' | 'eating_disorder' | 'religious_ruling' | 'self_harm' | 'none'>;
}

export interface FoodRecognitionProvider {
  recognizeFood(input: FoodRecognitionInput): Promise<FoodRecognitionResult>;
}

export interface NutritionAnalysisProvider {
  analyzeNutrition(input: NutritionAnalysisInput): Promise<NutritionAnalysisResult>;
}

export interface ModelSelection {
  provider: string;
  model: string;
  reason: string;
}

export interface ToolDefinition {
  name: string;
  description: string;
  requiresConfirmation: boolean;
  risk: 'low' | 'medium' | 'high';
}
