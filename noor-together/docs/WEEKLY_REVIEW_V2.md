# Weekly Review 2.0

Weekly Review 2.0 upgrades the existing weekly/monthly review into a guided shared planning flow with customizable sections and shared counts only.

## Flow sections
Events, household, meals, shopping, budget, bills, projects, goals, dates and reflection. `GET /life/weekly-review/preview?weekStart=` returns authorized shared summary counts and items (private spouse records excluded, private finances summarized only when explicitly shared, no private tasks or private budgets). Users can toggle sections, reorder them and change included sections via `GET/PUT /life/weekly-review/preferences` stored in `life_review_preferences`.

## Guided session integration
Mobile `future/weekly-review` shows section toggles, the shared counts summary, optional reflection prompt and can create a review session through existing `/life/reviews` endpoints. Nothing is assigned automatically. Together Time planning sessions can also be launched from the screen.

## Privacy
Only shared-authorized content appears in shared counts; private items are never summarized. Review sessions remain private-by-default per existing Phase 8 review rules.

Domain logic lives in `packages/life/src`, API routes in `services/api/src/routes/life-*.ts`, validation in `packages/validation/src/life.ts`, D1 tables in `database/migrations/0026_intelligent_life.sql` and deterministic seed data in `database/seeds/intelligent_life.sql`. Mobile screens live in `apps/mobile/src/features/life/intelligent*.tsx` and are registered in the Journey `future` module.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
