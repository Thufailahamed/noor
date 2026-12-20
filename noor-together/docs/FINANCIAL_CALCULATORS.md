# Financial Calculators

Ten educational household calculators with transparent formulas, assumptions and notices.

## Calculators
1. Savings target (months/years to target with optional hypothetical return)
2. Monthly contribution required for a target and horizon
3. Household affordability (income, essentials, debt, proposed payment; ratios shown neutrally)
4. Expense allocation (equal / percentages / custom amounts)
5. Emergency fund (months of cover)
6. Trip budget (travelers, nights, transport, accommodation, food, activities, buffer)
7. Renovation budget (rooms, materials, labour, contingency, permits/fees)
8. Subscription costs (monthly/annual equivalents)
9. Annual household expenses (monthly + annual one-offs)
10. Debt repayment schedule (hypothetical interest and monthly payment; no product offered)

## API
`GET /life/finances/calculators`, `POST /life/finances/calculators/:key/run`, and saved private presets via `/life/finances/calculator-presets`. Each result includes `result`, `formula` lines, `assumptions` and an educational notice. Admin definitions can be viewed/published/archived.

## Mobile and safety
`future/calculators` lets users pick a calculator, enter values (including JSON arrays for room/subscription lists), run it, see formulas/assumptions and save named scenarios. All calculators are local integer arithmetic with clearly documented rounding. No loans, investments, products or payments are offered.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
