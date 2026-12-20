# Recommendation Engine

Deterministic recommendations suggest helpful next actions with explicit explanations and full user control.

## Inputs
Explicit preferences (priority categories, show more/fewer, hidden items/categories), authorized shared/own deadlines, upcoming dates, active projects, meals, shared goals, budget dates and recent shared plans. It never uses private spouse data, conversations, religious practice, mood or sensitive traits, and never scores relationships.

## Engine
`generateRecommendations` returns items with stable keys, category, title, body, route, `whyShown` explanation and priority. `applyRecommendationFeedback` supports more like this, fewer, hide item, disable category and reset. `seasonalContextFor` optionally adds neutral Ramadan/Eid timing context without religious scoring.

## API and mobile
`GET /life/recommendations`, preferences GET/PUT, feedback POST and reset POST. Mobile `future/recommendations` shows why each suggestion appears and offers open/more/fewer/hide/disable category/reset controls.

Domain logic lives in `packages/life/src`, API routes in `services/api/src/routes/life-*.ts`, validation in `packages/validation/src/life.ts`, D1 tables in `database/migrations/0026_intelligent_life.sql` and deterministic seed data in `database/seeds/intelligent_life.sql`. Mobile screens live in `apps/mobile/src/features/life/intelligent*.tsx` and are registered in the Journey `future` module.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
