# Household Autopilot

Household Autopilot packages household rhythms into user-controlled configurations.

## Features
- 12 original routine templates (cleaning, laundry, groceries, meal prep, maintenance, bills, pets, garden, family visits, weekend rhythm and related household areas) seeded in `household_routine_templates`.
- Create from template with checklist items, cadence, area and linked paused automation template keys.
- Customize cadence, items, temporary changes, optional rotation and vacation pause (`status: vacation` plus `pausedUntil`).
- Run now creates an unassigned shared checklist task in the family responsibility pool; it never assigns work to a spouse automatically.
- Idempotent per configuration per local day (run history in `life_autopilot_runs`).
- Unassigned responsibility pool (`/life/responsibility-pool`) allows voluntary claim. Offers to spouse require acceptance.
- Explicit unavailability windows (`/life/responsibility-availability`) inform voluntary suggestions (`/life/responsibility-suggestions`).
- No workload scores, contribution rankings, gender assumptions or relationship scoring.

API routes: `/life/autopilot/templates`, `/life/autopilot`, `/life/autopilot/:id/run`, `/life/autopilot/:id/history`, `/life/responsibility-pool`, `/life/responsibility-claims`, `/life/responsibility-availability`, `/life/responsibility-suggestions`.

Domain logic lives in `packages/life/src`, API routes in `services/api/src/routes/life-*.ts`, validation in `packages/validation/src/life.ts`, D1 tables in `database/migrations/0026_intelligent_life.sql` and deterministic seed data in `database/seeds/intelligent_life.sql`. Mobile screens live in `apps/mobile/src/features/life/intelligent*.tsx` and are registered in the Journey `future` module.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
