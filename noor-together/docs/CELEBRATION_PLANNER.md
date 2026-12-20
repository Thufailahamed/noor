# Celebration Planner

Celebration Planner supports anniversaries, nikah, weddings, Eid, iftar, family reunions, birthdays, personal milestones and custom events.

## Surprise protection
Surprise celebrations are forced private (`visibility='private'`, `surprise=1`) to their creator. Server reads, lists, detail, search, dashboards, digests, notifications, exports and admin counts exclude surprise plans from the spouse. A surprise plan cannot be made shared unless surprise mode is explicitly turned off. Guest lists are manual labels only (name, relationship, optional contact note, RSVP, dietary note, plus-ones, notes); no contacts are uploaded and no invitations are sent externally.

## Templates and API
Nine original templates with suggested tasks, menu and decoration notes. Full CRUD for celebrations, tasks, guests, calendar event creation (surprise events are private) and template creation exists under `/life/celebrations`. Linking gift ideas uses the authorized gifts rules.

## Mobile
`future/celebrations` and `future/celebration` implement plan creation, template apply, status updates, tasks, manual guest list, menu notes and calendar link.

Domain logic lives in `packages/life/src`, API routes in `services/api/src/routes/life-*.ts`, validation in `packages/validation/src/life.ts`, D1 tables in `database/migrations/0026_intelligent_life.sql` and deterministic seed data in `database/seeds/intelligent_life.sql`. Mobile screens live in `apps/mobile/src/features/life/intelligent*.tsx` and are registered in the Journey `future` module.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
