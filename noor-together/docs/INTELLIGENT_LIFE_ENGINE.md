# Intelligent Life Engine

The Intelligent Life Engine is the deterministic rule and scheduling layer behind Phase 8.1. It consists of pure TypeScript modules with no network, model or clock side effects except explicitly passed timestamps/time zones.

## Modules
- `events.ts`: domain event envelope and allow-listed event types emitted by existing Life mutations and outbox dispatch.
- `automation.ts`: 18 trigger definitions, 12 safe action definitions, condition AST/validators, rule evaluator, human-readable descriptions, simulation, permission derivation, execution limits and 58 original templates across 12 categories.
- `scheduling.ts`: working/planning/quiet hours, buffers, minimum notice, time-of-day windows, DST-safe time-zone conversions, busy-interval merging and Find Time Together intersection.
- `planner.ts`: daily timeline building, schedule suggestion, reorder constraints (fixed appointments never move), Morning Briefing, Evening Review, Weekly Review 2.0 flow and Annual Planning book builder.
- `parser.ts`: local deterministic quick-capture parser (no external AI) for tasks, events, shopping items, expenses, reminders, notes and planning commands with confidence and confirmation rules.
- `grocery.ts`: ingredient dictionary normalization, unit dimensions/conversions, recipe ingredient aggregation, deduplication and confirmed-only pantry deduction helpers.
- `meal-recommend.ts`: deterministic scoring from explicit preferences, time, budget, pantry, favourites, recent meals, variety and optional Ramadan mode; no nutrition/medical claims.
- `finance-forecast.ts`: fixed-precision cash-flow forecast (30/90/180/365 days), financial scenarios/simulator, scenario comparison, transparent rule-based insights, 10 educational calculators.
- `projects.ts`: project templates (including 12-stage Moving Home and Home Renovation), dependency cycle detection, topological order, neutral progress computation, celebrations/anniversaries/gifts helpers.
- `templates.ts`: 30 original planning templates across 15 categories with version/module previews and safe apply/undo helpers.
- `recommendations.ts`: deterministic recommendation generation with explanations and explicit preference feedback.
- `catalog-intelligent.ts`: original Intelligent Life palette, 360 artwork metadata entries, 30 Planning Room 2.0 objects, daily effects and search ranking helpers.

## Determinism and safety
All arithmetic is integer minor-unit or bounded integer basis points. Timezone operations use explicit IANA zones. No module executes user-provided code, performs network calls, classifies relationships/religion, or reads private data implicitly. Domain logic lives in `packages/life/src`, API routes in `services/api/src/routes/life-*.ts`, validation in `packages/validation/src/life.ts`, D1 tables in `database/migrations/0026_intelligent_life.sql` and deterministic seed data in `database/seeds/intelligent_life.sql`. Mobile screens live in `apps/mobile/src/features/life/intelligent*.tsx` and are registered in the Journey `future` module.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
