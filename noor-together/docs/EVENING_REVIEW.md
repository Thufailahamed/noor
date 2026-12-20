# Evening Review

Evening Review closes the day gently without scores, streaks or guilt.

## Content
`GET /life/briefing/evening?date=YYYY-MM-DD` returns:
- completed and unfinished authorized tasks for the day,
- tomorrow preview (authorized events/tasks/reminders; private spouse items masked),
- household needs (low pantry, responsibilities due) from shared/own data only,
- tomorrow's priorities with human-readable reasons,
- preparation checklist,
- optional reflection prompt,
- privacy note.

Language is non-judgmental; unfinished items are simply "still open".

## Actions
- `POST /life/briefing/evening/reflect` stores an optional private reflection in `life_evening_reflections` (never shared or included in digests).
- `POST /life/briefing/evening/reschedule` gently moves a task to another day or time (ownership/permission checked; reassignment to spouse requires their acceptance path, not silent assignment).

## Mobile
`future/evening-review` renders completed/unfinished lists with a "Move to tomorrow" action, tomorrow preview, priorities, checklist and private reflection input.

Domain logic lives in `packages/life/src`, API routes in `services/api/src/routes/life-*.ts`, validation in `packages/validation/src/life.ts`, D1 tables in `database/migrations/0026_intelligent_life.sql` and deterministic seed data in `database/seeds/intelligent_life.sql`. Mobile screens live in `apps/mobile/src/features/life/intelligent*.tsx` and are registered in the Journey `future` module.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
