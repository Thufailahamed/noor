# Learning Labs — Life Simulator, Financial Harmony Lab, Family Decision Lab

## Marriage Life Simulator (§21)

Deterministic fictional-household simulation over four authored weeks (normal week, bonus,
repair shock, family visit). `runLifeSimulation` tracks **resources only** — savings balance,
shared/solo hours, household task backlog — with labelled assumptions
(`LIFE_SIM_ASSUMPTIONS`). There is deliberately no relationship-quality, compatibility or health
score field (domain + API tests assert the exact output shape). No real financial records are
read; no pregnancy/medical/mental-health simulation exists. Sessions (choice indexes + savings
trail) are owner-scoped in `academy_lab_sessions`.

## Financial Harmony Lab (§22)

Exact integer-minor calculators, each returning educational notes (not advice):
`budgetAllocation` (sum + leftover + percentages), `emergencyFundPlan` (3-month target, months
covered/to target), `debtPayoffProjection` (monthly interest rounding, avalanche/snowball order,
total interest), `purchaseSavingsPlan`, `housingAffordability` (ratio vs guideline band).
Islamic-finance content stays at the Phase 10 education level (principles named, rulings referred
to scholars). Our Life budget tools are linked only via an explicit user action.

Inputs are user-entered fictional/example figures in the lab; results are computed server-side
from the same domain functions the mobile UI calls, so client and server can never disagree.

## Family Decision Lab (§23)

Four published fictional decisions (household task division, weekly meal plan, family visit,
career support) with 3 options each carrying money/time costs, benefits and trade-offs.
`evaluateFamilyDecision` returns the chosen option's trade-offs plus the alternatives and the
note that several options can be reasonable — there is no verdict grade. No gender stereotypes
are encoded; options are costed by resources, not roles.

## Verification

Domain tests: allocation sums/leftovers, emergency/purchase month math, debt ordering + interest,
sim determinism + shape, decision trade-offs. API tests mirror finance/life/family endpoints,
including invalid-input rejection.
