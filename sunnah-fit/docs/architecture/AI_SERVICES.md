# AI services architecture

`packages/ai` is a **server-side** shared package. Mobile never imports it and never holds AI provider keys. In Phase 1 all AI behaviour is a clearly labelled local/server mock.

## Structure

```text
packages/ai/
├── src/
│   ├── providers/mock.ts      MockAIProvider (all provider interfaces)
│   ├── prompts/index.ts       Safety rules, personality prompts, food/meal/workout prompts
│   ├── schemas/index.ts       Zod structured output schemas
│   ├── tools/index.ts         Declarative tools + confirmation requirement
│   ├── safety/index.ts        Deterministic guardrails + redaction helpers
│   ├── usage/index.ts         Usage metering, cost micros, rate limiting, model selection
│   ├── services/index.ts      AiService orchestrator + sample analysis + suggested questions
│   ├── types/index.ts         Interfaces and records
│   └── index.ts
└── test/ai.test.ts            13 unit tests
```

## Interfaces

- `AIProvider`: `complete(request)` for general structured completions.
- `FoodRecognitionProvider`: `recognizeFood(input)` → `recognizedMeals` with ingredients, portions, confidence and `requiresConfirmation: true`.
- `NutritionAnalysisProvider`: `analyzeNutrition(input)` → `NutritionEstimate` + breakdown + confidence + basis.
- `MealPlanningProvider`: `createMealPlan(input)` → `MealPlan`.
- `WorkoutPlanningProvider`: `createWorkoutPlan(input)` → `WorkoutPlan`.
- `CoachingProvider`: `reply(request)` → `CoachingReply` (content, optional `AiCard`, safety evaluation, suggested actions, usage).
- `AiUsageMeter`: `record(usage)` + `checkLimit(userId, feature)`.
- `ToolDefinition`: name, description, `requiresConfirmation`, risk.

`MockAIProvider` implements all five provider interfaces and never calls an external service. Real providers (Gemini, alternatives) can implement the same interfaces and be selected by configuration.

## Structured schemas

Zod schemas in `schemas/index.ts`:

- `recognizedIngredientSchema` (name, portionLabel, grams, confidence 0–1)
- `recognizedMealSchema` (name, optional mealType, ingredients, confidence, notes)
- `nutritionEstimateSchema` (calories, protein, carbs, fat, fiber, confidence, basis)
- `mealPlanSchema` (days → meals with mealType, title, description, estimated calories, items)
- `workoutPlanSchema` (days → focus, duration, exercises with sets/reps/rest)
- `coachingMessageSchema` + `recommendedActionSchema`

Mobile-local demonstration cards use shared `AiCard` discriminated union (`meal_recommendation`, `workout_recommendation`, `nutrition_summary`, `weekly_report`, `suggested_schedule`, `shopping_list`, `confirmation_request`).

## Safety

Deterministic `evaluateSafety(input)` runs before any provider call and blocks:

- Self-harm language → urgent human support response.
- Eating disorder / extreme restriction / purging → safe refusal + professional support.
- Medical diagnosis, prescription or medication changes → refusal + qualified clinician.
- Authoritative religious ruling requests → route to qualified local scholar; no fatwas.

`redactSensitiveText` strips emails, phone numbers and long identifiers. `redactHealthPayload` removes health/identity keys (`weightKg`, `heightCm`, `bodyFatPercent`, `email`, `token`, `password`, `photoUri`, `imageBase64`, etc.) from telemetry payloads.

Prompt files include `SAFETY_SYSTEM_RULES` and coach personality prompts (Zayd, Rayyan, Amina, Maryam) plus food, meal-plan and workout-plan prompt guidance. No provider API keys exist in mobile; future keys are Worker secrets only.

## Tools & confirmation

`AI_TOOLS` declares read-only tools (`get_dashboard_summary`, `search_foods`) and state-changing tools (`log_meal`, `add_hydration`, `create_meal_plan`, `create_workout_plan`, `adjust_schedule_preview`). State-changing tools require explicit user confirmation (`requiresConfirmation: true`). Mobile coach cards use `AlertDialog` before adding a demonstration Suhoor meal; schedule previews never silently change data.

## Usage metering

`AiUsageRecord` fields: `userId`, `feature`, `provider`, `model`, `inputTokens`, `outputTokens`, `imageCount`, `estimatedCostMicros` (integer micro-USD), `latencyMs`, `status` (`success|error|blocked|rate_limited`), `requestId`, `createdAt`.

- `estimateCostMicros` uses a demo price table per 1K tokens + image cost; mock provider cost is 0.
- `InMemoryUsageMeter` records usage and enforces per-feature fixed-window limits (default 30/hour; tests use custom limits).
- `summarizeUsage` aggregates requests, tokens, images, cost micros and average latency.
- API stores usage rows in D1 `ai_usage`; `/api/v1/ai/usage` aggregates for the authenticated user. Admin demonstrates fleet-level usage/cost projections.
- `selectModel` chooses provider/model server-side (mock in Phase 1; future multimodal selection for image input).

## Orchestration (`AiService`)

```text
coach(request)
  → evaluateSafety (blocked? record blocked usage, return safe reply)
  → usageMeter.checkLimit (rate-limited? return typed rate-limit reply)
  → provider.reply(request)
  → record usage
  → return structured reply

recognizeFood / analyzeFoodSample
  → provider/sample result
  → record usage (image count when image present)
  → return clearly marked demo result

createMealPlan / createWorkoutPlan
  → provider result + usage record
```

Phase 1 API endpoints:

- `POST /api/v1/coach/messages` — uses server `AiService` + `buildCoachContext` from D1, persists conversation/messages/usage, returns structured card. Always `isDemo: true`.
- `GET /api/v1/coach/personalities`, `GET /api/v1/coach/conversations`
- `POST /api/v1/ai/food-analysis` — sample analysis (biryani + raita), clearly marked; no image upload.
- `GET /api/v1/ai/usage`

Mobile coach uses `src/services/coachService.ts` local deterministic provider (same cards, no network) so it works offline and keeps conversation in SQLite. Both paths clearly label demonstration output and include disclaimers.

## Cost controls

- Phase 1 uses zero-cost mock provider; no paid keys required.
- Per-feature rate limits; server-side keys only; model selection server-side; structured outputs avoid retry loops; token/image usage recorded in integer micros.
- Future budget alerts and provider fallbacks can be added in `usage/` and `services/` without changing mobile.

## Phase 2 next steps

1. Implement a real provider adapter (e.g. Gemini) behind `AIProvider` + food recognition, using Worker secrets.
2. Replace local mobile coach provider with authenticated API streaming while keeping offline fallback.
3. Add server-side tool execution with explicit confirmation tokens and audit logging (redacted).
4. Add evaluation suites for safety, structured schema validity and recognition accuracy; qualified clinical/religious review of prompts.
5. Connect verified nutrition databases for grounding and provenance.
