# Financial Calculation Guide

All arithmetic uses integer minor units (`amount_minor`) and BigInt/Number safe-integer helpers in `packages/life/src/money.ts`.

## Rounding
`divRoundHalfAway(numerator, denominator)` rounds half away from zero deterministically. `mulRatio` and `percentOf` use it. Percentages are integer basis points (12.5% = 1250 bp).

## Allocation
- Equal split uses largest-remainder so `sum(shares) === total`.
- Percentage split requires basis points summing to exactly 10,000 then allocates by weights with largest remainder.
- Custom split requires exact minor-unit amounts summing to the total; sign rules reject positive/negative mix for a single total.
- Refund totals are negative so allocation sums reconcile.
- `allocationsReconcile(total, shares)` validates stored allocations.

## Budgets
Budget summary adds planned + optional rollover (explicit category rollover plus carried previous matching budget remaining when `rollover=1`) and subtracts actual (expenses add, refunds subtract). Utilization is basis points; over-budget is a neutral boolean with no shame messaging.

## Recurring
Monthly/annual estimates convert weekly/biweekly/quarterly/semiannual/annual/custom-day frequencies through annual integer multiplication then divide by 12 with rounding. Date advances clamp month-end (`Jan 31 → Feb 28/29`).

## Savings projection
Default monthly return is 0. If a user enters a hypothetical monthly return in basis points (0–2000), each month applies `round(balance × rate_bp / 10000)` using integer arithmetic plus contribution. Required monthly contribution is computed exactly (ceil for zero return) or via integer binary search for hypothetical return. Returns formulas, months to target, estimated completion date, projected at target date and on-track flag. UI/report labels assumptions clearly; no investment recommendations.

## Exchange rates
Snapshots store exact rational `rate_numerator/rate_denominator`, source, provider, effective and captured timestamps. Conversion uses only a supplied snapshot matching base/quote currencies: `sourceMinor × numerator × 10^quoteDecimals / (denominator × 10^sourceDecimals)`, rounded half away from zero. Missing snapshots are flagged, never replaced by current rates.

## Tests
`packages/life/test/life.test.ts` covers parsing/formatting across USD/AED/KWD(3 decimals)/JPY(0 decimals), rejection of over-precision input, deterministic rounding, zero/negative totals, largest-remainder allocations, percentage/custom validation, budget summaries, recurring estimates/date clamping, savings projection default/hypothetical/scenario, historical snapshots with different decimal precision, and missing-rate flags.
