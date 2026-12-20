# Financial Calculation Test Report (Phase 8.2)

Engine: `packages/life/src/money.ts` + `finance-forecast.ts`; API routes
`life-finances.ts` / `life-finance-plus.ts`. Suites: life package 49 tests, API phase8 —
all pass after 8.2 fixes.

## Verified correct

- Integer minor units everywhere in the ledger write path; DB `INTEGER … CHECK` columns;
  validation rejects non-integer/unsafe amounts and excess fractional digits (no silent
  rounding of user input) — `parseAmount` (money.ts:115-123), `assertSafeInteger`.
- BigInt half-away-from-zero division (`divRoundHalfAway`), ratio/percent via BigInt,
  exact rational currency conversion with decimal-scale adjustment (`convertWithSnapshot`
  minor result was always correct).
- Allocations: percentage splits must sum to exactly 10,000bp; custom splits must sum to
  the total (sign-checked for refunds); equal/percentage via largest-remainder so shares
  reconcile exactly (`allocationsReconcile` semantics).
- Recurring estimates, budget summaries, savings projection (zero-return default exact;
  hypothetical return opt-in, labelled), historical-snapshot-only conversion (never live
  rates), report conversion flags missing rates per row.
- Idempotent transaction creation via unique `client_mutation_id`.

## Fixed in 8.2

- `allocateByWeights` used float `(abs*w)/weightTotal` — precision loss >2⁵³ → BigInt.
- Budget utilization used float `Math.round` → `mulRatio` (half-away, exact).
- `projectSavings` required-contribution used float `Math.ceil` division → BigInt ceil.
- `formattedRate` rendered rates ×10⁴ with source-currency decimals (e.g. “367.25”) →
  correct major-unit rate to 6dp, trimmed. (Display string only; amounts unaffected.)
- **Mixed-currency summation (P1-01):** overview/budgets/dashboard/insights/annual summed
  all currencies into display-currency totals. Now: budgets aggregate own currency only;
  dashboard/overview/insights filter to display currency and report exclusions
  (`otherCurrencies`, `excludedTransactionCount`). Reports already converted per-row.
- **Currency relabelling (P2):** PATCH could change a record's currency keeping the same
  numeric amount. Now rejected (400) for transactions, savings goals, budgets in
  `life-finances.ts`.
- **Quick Capture bypass (P2):** expense/savings branches accepted arbitrary currency
  strings → `isSupportedCurrency` enforced (`life-planner.ts`).
- Mobile `moneyInputMinor` ignored its currency argument (always ×100, ≤2dp regex) →
  uses `currencySpec(currency).decimals`.

## Remaining inconsistencies (documented, not silently “fixed”)

- Three currency registries: domain supports 13 two-decimal currencies + JPY(0)/KWD(3)
  precision examples; `isSupportedCurrency` excludes JPY/KWD while `currencySpec` and the
  parser accept them; validation enum allows only the 13. JPY/KWD records can be created
  via parser/automation paths but not normal APIs. Decision needed: promote JPY/KWD to
  supported everywhere (and fix ÷100 displays) or reject them at parser/automation too.
- Several mobile displays still do `(minor/100).toFixed(2)` — correct for the 13 allowed
  currencies, wrong 100×/1000× if a JPY/KWD record exists via bypass paths. Shared `Money`
  component uses `formatMinor` correctly.
- Basis-point *display statistics* in forecast helpers still use `Math.round` (half-up)
  vs documented half-away — display-only (P3).
- Reports treat missing-rate rows as 0 in monthly/category sums (flagged by count) (P3).
- Exchange-rate convert endpoint (`/life/exchange-rates/convert`) is not couple-scoped —
  any authenticated user can convert against any snapshot ID by guessing it (P3; snapshots
  carry no private amounts, but scope it for consistency).

## Conclusion

Ledger arithmetic: **pass** after fixes. Aggregation/reporting: **pass for single-currency
households; multi-currency now honest** (exclusions reported, never silently summed).
