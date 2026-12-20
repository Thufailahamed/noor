# Visual Savings Goals

Visual savings goals connect an authorized shared/personal savings goal to a miniature environment whose stages unlock only as the user manually records progress.

## Environments
Five original environments: Future Home, Travel Together, Dream Garden, Education Journey and Business Dream. Each has five stages at 0/25/50/75/100% recorded progress.

## API
- `GET /life/savings-goals/:id/visual` requires independent authorization to the goal (`shared` or owner). Returns target/saved minor units, progress basis points, environment with stage unlock flags, linked authorized dream boards, visibility and disclaimer.
- `PUT /life/savings-goals/:id/visual` lets the goal owner (or spouse for private own context) choose an environment and visibility.

## Mobile
`future/savings-visual` displays progress, allows switching environment and shows unlocked/locked stages and disclaimer.

## Honesty
Progress reflects only manually recorded NOOR Together savings. It does not represent money held by NOOR Together or a bank, and implies no interest, investment return or spiritual ranking.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
