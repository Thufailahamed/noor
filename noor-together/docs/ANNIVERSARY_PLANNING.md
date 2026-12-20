# Anniversary Planning

Anniversary planning stores plans and countdowns with optional private surprise handling.

## Features
- Create/list/get/update/delete anniversary plans with date, visibility, surprise flag, private notes, reservation notes, surprise notes, countdown toggle and reminder days before.
- Private/surprise plans are visible only to their creator. Surprise plans remain private and never appear in shared dashboards, notifications or realtime events.
- Optional private reminder is created as a private `life_reminders` row for the creator when reminder days are set (scheduled at 9:00 local time before the date).
- `anniversaryPreparationPlan` in the domain package suggests neutral preparation steps based on days until the anniversary and privacy mode.

## API and mobile
Routes under `/life/anniversaries`; mobile `future/celebrations` "Anniversaries" tab supports creation with surprise toggle and listing/delete. Countdown and preparation details are available from the detail endpoint.

Domain logic lives in `packages/life/src`, API routes in `services/api/src/routes/life-*.ts`, validation in `packages/validation/src/life.ts`, D1 tables in `database/migrations/0026_intelligent_life.sql` and deterministic seed data in `database/seeds/intelligent_life.sql`. Mobile screens live in `apps/mobile/src/features/life/intelligent*.tsx` and are registered in the Journey `future` module.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
