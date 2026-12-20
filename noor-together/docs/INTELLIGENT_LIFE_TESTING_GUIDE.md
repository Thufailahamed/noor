# Intelligent Life Testing Guide

## Automated suites
- Domain: `cd packages/life && ./node_modules/.bin/vitest run` — 2 files / 49 tests (including `test/intelligent.test.ts` covering automation AST/simulation/validation/templates, scheduling/Find Time, planner/briefing/review/annual book, parser, grocery units/dedupe, meal recommendations, finance forecast/scenarios/insights/calculators, projects/cycles/progress, templates, recommendations, catalogs/search).
- Database: `node --test database/test/migrations.test.mjs` — 11 tests including migration/seed idempotence and Phase 8.1 catalog/constraint checks (502 tables).
- API: `cd services/api && ./node_modules/.bin/vitest run` — 16 files / 205 tests. `test/phase81.test.ts` has 12 integration tests covering planner/availability/briefing/quick capture/automation safety/templates/template apply/undo/grocery/meal recommendations/scenarios/insights/projects/celebrations surprise isolation/gifts/emergency/family organizer/inbox/search/recommendations/weekly review/annual planning/plan-together/room v2/command center/admin controls.
- Mobile: `cd apps/mobile && ./node_modules/.bin/vitest run` — 11 files / 56 tests including `test/phase81.test.ts` registry/copy/catalog/adversarial-copy checks.
- Admin typecheck/build and mobile typecheck/export, API Wrangler dry-run as recorded in `PHASE_8_1_REPORT.md`.

## Manual QA checklist (not yet executed on device)
Two paired accounts plus a third couple and restricted admin; verify surprise plans stay hidden from spouse across lists/search/command center/inbox/digests; verify sensitive shared automation approval and simulation; verify quick capture confirmation; verify planner fixed-appointment immutability; verify Find Time masked titles; verify forecast/calculator numbers; verify surprise gifts; verify admin counts contain no private rows; both themes, dark mode, RTL, dynamic type, screen readers, reduced motion.

## Test data notes
Timer/clock-dependent domain tests pass explicit timestamps/time zones. API tests use local D1/vitest harness with seeded reference data. No native simulator/device screenshots were captured in this session.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
