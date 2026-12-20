# Financial Insights

Financial insights are transparent, rule-based observations with visible calculations. They are not scores, diagnostics or financial advice.

## Engine
`buildFinancialInsights` in `packages/life/src/finance-forecast.ts` evaluates authorized shared/own records for categories such as spending trends, budget usage, upcoming bills, subscription load and savings progress. Each insight carries a stable key, category, title, explanation, calculation string and optional action route. Amounts are integer minor units.

## Controls
- `GET /life/finances/insights?asOfDate=` returns un-dismissed insights for the current user.
- `POST /life/finances/insights/dismiss` stores a dismissal keyed by user/insight/date/category.
- `GET/PUT /life/finances/insight-preferences` lets users disable categories.
- Private spouse transactions never appear; shared insights use only shared records.

## Mobile
`future/financial-dashboard` displays insights with explanation and calculation, dismiss buttons and links to relevant modules. UI states clearly that insights are not advice or judgement.

Domain logic lives in `packages/life/src`, API routes in `services/api/src/routes/life-*.ts`, validation in `packages/validation/src/life.ts`, D1 tables in `database/migrations/0026_intelligent_life.sql` and deterministic seed data in `database/seeds/intelligent_life.sql`. Mobile screens live in `apps/mobile/src/features/life/intelligent*.tsx` and are registered in the Journey `future` module.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
