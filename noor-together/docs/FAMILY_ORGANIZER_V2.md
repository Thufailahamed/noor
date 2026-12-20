# Family Organizer V2

Family Organizer V2 extends the existing Phase 8 family organizer rather than duplicating it.

## Overview endpoint
`GET /life/family/organizer` returns authorized:
- contacts (shared or owned),
- upcoming family dates/occasions with next occurrence,
- visits,
- shared caregiving/family tasks (explicitly shared only; no scores),
- family-related shared/owned projects,
- shared family travel,
- authorized gift planning (shared non-surprise or owned),
- shared emergency contacts,
- a notice explaining no additional family accounts are created, contacts are never uploaded automatically and third-party details remain private unless explicitly shared.

## Privacy fixes and boundaries
Occasion visibility uses `created_by` ownership semantics; gift queries exclude private surprise items of the spouse; shared emergency contacts only are exposed in the overview. Existing `/life/family` contacts/occasions/visits/gifts/plans remain unchanged.

## Mobile
`future/family-organizer` displays all sections with links to family details, emergency reference and gifts.

Domain logic lives in `packages/life/src`, API routes in `services/api/src/routes/life-*.ts`, validation in `packages/validation/src/life.ts`, D1 tables in `database/migrations/0026_intelligent_life.sql` and deterministic seed data in `database/seeds/intelligent_life.sql`. Mobile screens live in `apps/mobile/src/features/life/intelligent*.tsx` and are registered in the Journey `future` module.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
