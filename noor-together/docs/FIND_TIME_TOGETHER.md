# Find Time Together

Find Time Together finds mutually free time from explicitly authorized availability without revealing private appointment details.

## How it works
- Each spouse sets availability preferences per activity type (`life_availability_preferences`), including allowed days/time-of-day windows and minimum notice.
- `POST /life/availability/find-time` intersects free intervals for both spouses over a bounded search range and requested duration/time-of-day, respecting each person's availability preferences and quiet hours.
- Busy inputs come only from authorized free/busy data: private/shared busy intervals are masked and carry no titles or descriptions. The response contains only free slot starts/ends, local labels, duration, assumptions and a privacy note.
- Suggestions are stored in `life_time_suggestions` with statuses (suggested/proposed/accepted/declined/confirmed/cancelled) and per-spouse responses.
- `POST /life/availability/suggestions/:id/respond` supports propose, accept, decline and counter. Both spouses must accept before confirmation.
- `POST /life/availability/suggestions/:id/confirm` explicitly adds a shared couple calendar activity. Nothing is booked automatically.
- Realtime event `availability.suggestion.created/updated` carries IDs/status only.

## Edge cases
An empty calendar never implies unlimited availability — default planning hours apply. If no slots fit, the API returns an empty list and safe reason. Time-zone differences are handled using each user's stored time zone and DST-safe conversion.

Domain logic lives in `packages/life/src`, API routes in `services/api/src/routes/life-*.ts`, validation in `packages/validation/src/life.ts`, D1 tables in `database/migrations/0026_intelligent_life.sql` and deterministic seed data in `database/seeds/intelligent_life.sql`. Mobile screens live in `apps/mobile/src/features/life/intelligent*.tsx` and are registered in the Journey `future` module.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
