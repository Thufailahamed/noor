# Meal Recommendations

Meal Recommendations provides deterministic weekly suggestions without AI inference, medical claims or nutrition guarantees.

## Preferences
`life_meal_preferences` per user/couple: cuisines, dietary preferences, allergies to filter out, preferred max prep time, budget level, default servings and Ramadan mode (suhoor & iftar context). Read/update via `GET/PUT /life/meal-preferences`.

## Recommendation behavior
`POST /life/meals/recommendations` scores recipes from the existing recipes table and Phase 8.1 catalog deterministically using explicit preferences, accepted cuisines/dietary tags, allergy exclusion, pantry availability, favourites, recently planned meals and variety across the week. Reasons and warnings are returned per suggestion. Allergen filtering is best-effort on structured tags and explicitly warns users to verify ingredients and suitability themselves; it cannot guarantee allergen-free or halal-certified food.

- `POST /life/meals/recommendations/replace` replaces one suggestion slot with the next eligible recipe.
- `POST /life/meals/recommendations/accept` adds selected suggestions to the shared meal plan (never overwrites existing entries).
- `POST /life/meals/prep-plan` builds an optional weekly batch/prep plan from planned meals.
- `POST /life/meals/reuse-suggestions` suggests recipes that reuse recorded leftovers or pantry ingredients.

## Mobile
`future/meal-recommendations` lets users save preferences, generate 7 days, review reasons/warnings, replace or add each suggestion; it explicitly displays the no-medical-claims/allergen warning.

Domain logic lives in `packages/life/src`, API routes in `services/api/src/routes/life-*.ts`, validation in `packages/validation/src/life.ts`, D1 tables in `database/migrations/0026_intelligent_life.sql` and deterministic seed data in `database/seeds/intelligent_life.sql`. Mobile screens live in `apps/mobile/src/features/life/intelligent*.tsx` and are registered in the Journey `future` module.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
