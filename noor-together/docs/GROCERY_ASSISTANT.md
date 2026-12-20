# Grocery Assistant

Grocery Assistant converts planned recipes into one deduplicated shopping list with unit conversions and confirmed-only pantry deduction.

## Ingredient dictionary and conversions
Seed data includes 40 ingredients and 26 unit conversions. `GET /life/ingredients`, `POST /life/ingredients/convert` and `POST /life/ingredients/parse-lines` expose deterministic normalization and conversion with documented rounding. Compatible dimensions (mass/volume/count) merge; incompatible units stay separate and are reported for review. Density conversion is opt-in and uses stored density metadata only.

## Generation flow
1. `POST /life/grocery/generate` with date range, optional target list and confirmed pantry ids builds a preview: aggregated items, sources, display quantity, estimated totals (using user-entered item estimates), duplicates already on the list (skipped), incompatible units and warnings. Pantry rows without explicit confirmation are listed in `pantryNeedsConfirmation` and not deducted.
2. `POST /life/grocery/generate/:recordId/confirm` adds reviewed items to the target shared/personal shopping list with duplicate prevention and applies pantry deductions only for confirmed rows. Allergens are for user review only; no medical claims are made.
3. Generation history via `/life/grocery/records`.

## Constraints
No online ordering, payment, store integration, barcode provider or delivery booking. Recipe data is never sent externally.

Domain logic lives in `packages/life/src`, API routes in `services/api/src/routes/life-*.ts`, validation in `packages/validation/src/life.ts`, D1 tables in `database/migrations/0026_intelligent_life.sql` and deterministic seed data in `database/seeds/intelligent_life.sql`. Mobile screens live in `apps/mobile/src/features/life/intelligent*.tsx` and are registered in the Journey `future` module.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
