# Future Simulator

The Future Simulator (financial scenarios) models hypothetical life scenarios with fixed-precision arithmetic and explicit assumptions. Default annual return is zero unless the user enters a hypothetical rate.

## Assumptions
Savings initial balance, monthly income, monthly expenses, monthly contributions, optional annual return in basis points (0–3000 allowed by API validation), one-time events (month +/- amount) and named goals (target amount/target month). Currency is explicit per scenario.

## Semantics
Each month: hypothetical growth = balance × monthlyBp/10000 (rounded); balance increases by growth + monthly contributions + one-time net events. Net cash flow = income − expenses − contributions + one-time net and is reported separately. Goal estimates report estimated month or shortfall at target month. Summary reports total contributions, net cash flow, growth and ending balance.

## API and mobile
- `/life/finances/scenarios` CRUD, visibility private/shared (shared visible to spouse; private owner-only).
- `POST /life/finances/scenarios/compare` compares two or more authorized scenarios (differences vs base).
- `POST /life/finances/scenarios/:id/simulate` previews overrides without saving.
- Mobile `future/future-simulator` creates scenarios, selects two for comparison, previews contribution changes and displays assumption notes.

## Limitations
Illustrative only. No financial product recommendations, no investment advice, no live rates or tax modelling. Shared scenario visibility is explicit; private scenarios never appear to the spouse or in shared dashboards.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
