# Cash Flow Forecast

Cash Flow Forecast provides a deterministic 30/90/180/365-day projection using only authorized records and explicit assumptions.

## Inputs
Authorized own/shared manual accounts, transactions, recurring expenses, budgets, obligations, savings goals and user-supplied expected incomes/opening balance. Currency is handled in integer minor units; records in other currencies are excluded and counted.

## Output
`POST /life/finances/forecast` returns:
- start/end dates and horizon days,
- occurrences with certainty levels: recorded, confirmed (recurring/obligations), planned (budgets/savings) and estimated (user-entered expected income),
- ending balances separately for recorded, committed (recorded+confirmed), planned and projected (including estimates),
- lowest projected balance/date and first negative date,
- assumptions list and disclaimer.

Projections are not guaranteed balances or financial advice. No bank connection, live balance, interest calculation or external data is used. Expected income is always labelled estimated.

`POST /life/finances/forecast` optionally saves a private snapshot (`life_forecast_snapshots`), retrievable via `GET /life/finances/forecast/snapshots`.

## Mobile
`future/forecast` lets users choose horizon, optional opening balance and one expected income; displays all four ending balances, lowest point, occurrence list, disclaimer and saved snapshots.

Domain logic lives in `packages/life/src`, API routes in `services/api/src/routes/life-*.ts`, validation in `packages/validation/src/life.ts`, D1 tables in `database/migrations/0026_intelligent_life.sql` and deterministic seed data in `database/seeds/intelligent_life.sql`. Mobile screens live in `apps/mobile/src/features/life/intelligent*.tsx` and are registered in the Journey `future` module.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
