# Personalization engine foundation (Phase 3)

Package: `packages/personalization` (`@sunnahfit/personalization`). It is deterministic, transport-safe and shared by mobile and API. It does **not** call an AI model for preference filtering.

## Structure

```text
packages/personalization/src/
  types/index.ts           UserPersonalProfile, FitnessGoalProfile, TrainingPreferences,
                           EquipmentPreferences, NutritionPreferences, DietaryRestrictions,
                           CuisinePreferences, FastingPreferences, RamadanPreferences,
                           PrayerPreferences, DailySchedule, NotificationPreferences,
                           PersonalConstraints, PersonalizationContext, DashboardConfiguration
  schemas/index.ts         Zod contracts for preference sections and patch endpoints
  rules/index.ts           Deterministic personalization functions
  onboarding/index.ts      Adaptive onboarding step definitions + visibility/validation/next rules
  preferences/index.ts     Dashboard/category/cuisine selectors
  scheduling/index.ts      Availability + next workout date + prayer-window conflict helper
  constraints/index.ts     Constraint guardrails (never diagnosis/treatment)
  transformations/index.ts Onboarding ↔ profile conversion, guest conflict resolution, summaries
```

## Deterministic functions

- `buildPersonalizationContext(input, options)` / `buildPersonalizationFromRecords({profile, appPreferences, goals, onboarding})`
- `getDashboardConfiguration(context)`
- `getRelevantOnboardingSteps(answers)` + `getOnboardingFlowSummary`, `resolveOnboardingStepId`, `getNextOnboardingStep`, `getPreviousOnboardingStep`, `validateOnboardingStep`, `normalizeEquipmentSelection`
- `getPreferredMealCategories(context)`
- `getAvailableWorkoutCategories(context)`
- `getWorkoutAvailability(context)` + `nextAvailableWorkoutDate`, `scheduleConflictsWithPrayer`
- `getPreferredMeasurementUnits(context)`
- `getPreferredCuisineOrder(context)`
- `getRamadanConfiguration(context)`
- `getVisibleDashboardSections(context)`
- `getMissingProfileInformation(context)` / `getProfileCompletionPercent(context)`
- `filterWorkouts(context)` / `selectRecommendedWorkout(context)`
- `filterFoodsByPreferences(foods, context)`
- `toCanonicalMeasurements` / `formatCanonicalMeasurements`
- `resolvePreferenceConflict` / `summarizeGuestTransfer` / `applyPersonalConstraints`

## Rules implemented

- **Goals**: primary goal + optional secondary goals. Goal changes recalculate conditional onboarding steps. Weight/muscle goals may show optional target weight; maintenance/general wellness do not require it.
- **Minors**: under-18 profiles never receive automated adult calorie targets, restrictive weight-loss targets or restrictive fasting programs. Home displays general tracking only. Age-appropriate guidance flags are produced (`isMinor`).
- **Equipment/location**: home + no-equipment profiles only receive workouts whose equipment is satisfied by `none`/`mat`; gym workouts are filtered out for home-only profiles. Full gym access satisfies all equipment requirements.
- **Cuisines**: selected cuisines map to food catalogue cuisine groups (e.g. Sri Lankan/Pakistani → South Asian, Arabic → Middle Eastern) and reorder food suggestions. Food estimates remain demonstration values.
- **Allergies/disliked ingredients**: stored as structured constraints and used to filter/reorder suggestions. **Never a guarantee that AI/future recipes are allergen-free.**
- **Prayer visibility**: when prayer features are disabled (or card hidden in dashboard layout) `visibleSections.prayer` is false, dashboard prayer data is omitted/hidden and the layout closes naturally.
- **Ramadan**: focus, movement periods, optional non-fasting day markers, Suhoor/Iftar preferences and preserved regular settings are stored independently. Disabling Ramadan mode restores the regular dashboard/fitness preferences; the focus/preferences remain for next time.
- **Weight focus / automated targets**: `avoid_weight_focus`, `avoid_automated_targets` and professional-guidance preferences hide weight/calorie target cards and prioritize consistency/activity metrics.
- **Low impact/mobility**: limited mobility, low-impact preference and minor profiles deprioritize advanced/high-impact workouts and prioritize mobility/beginner/bodyweight sessions.
- **Meal categories**: diet preferences, budget, goal and Ramadan focus determine prioritized tags (high protein, low carb, budget, suhoor/iftar, etc.).
- **Units**: canonical storage is **cm** and **kg**. Imperial display conversions preserve decimal precision; switching units doesn't mutate stored values.

## Dashboard wiring (mobile)

`usePersonalizationContext()` builds the context from persisted profile, preferences, goals and onboarding answers. `computeDashboard` accepts an optional `personalization` context:
- selects `todayWorkout` using `selectRecommendedWorkout`
- omits prayer schedule when hidden
- omits weight metrics when weight focus is hidden
- runs Ramadan overview only when Ramadan mode is active

`app/(tabs)/home.tsx` reads `getDashboardConfiguration` for greeting, visible cards, guidance notes, goal/schedule/cuisine chips, food suggestion ordering, empty-state handling and target visibility. New production accounts never see fabricated historical records.

## API wiring

`apps/api/src/services/dashboard.ts` uses `selectRecommendedWorkout` once normalized training preferences exist. `apps/api/src/services/personalization.ts` loads/saves normalized tables and applies completed onboarding answers to normalized rows. `/api/v1/preferences/*` endpoints expose each section for profile management and offline sync.

## Extension boundary for future AI

`PersonalizationContext` and typed preference tables are the input boundary for Phase 4+ AI features. No profile, health measurement, religious answer or other personalization context is sent to an AI provider in Phase 3.

## Tests

`packages/personalization/test/personalization.test.ts` covers adaptive flow branching, resume/validation, equipment conflicts, equipment/cuisine filters, prayer/weight hiding, Ramadan independence, minor/constraint guardrails, unit conversion, missing-profile completion and empty fallbacks.
