# Gift Organizer

Gift Organizer stores gift ideas and plans with forced-private surprise protection.

## Features
- Recipient kind (partner/family/friend/other), label, optional family contact/celebration link, occasion, title, description, optional product URL, estimated/target budget and currency, purchase status (idea/considered/purchased/wrapped/given), actual price, delivery notes, wrapping task/done flag, personal message, visibility and surprise flag.
- Private surprise gifts are forced private to their creator and are excluded from spouse list/detail/dashboard/search/notifications/exports. Shared gift lists never reveal secret ownership.
- Gift plans store planned date, budget, status, wrapping/delivery notes, optional reminder timestamp, visibility and surprise.
- No automatic purchase, payment, ordering or shipping occurs. Product URLs are plain references.

## API and mobile
`/life/gifts` CRUD and `/life/gifts/plans` create/update. Mobile `future/gifts` saves ideas, changes status, marks wrapped and creates a plan; `future/celebration` shows authorized linked gift ideas.

Domain logic lives in `packages/life/src`, API routes in `services/api/src/routes/life-*.ts`, validation in `packages/validation/src/life.ts`, D1 tables in `database/migrations/0026_intelligent_life.sql` and deterministic seed data in `database/seeds/intelligent_life.sql`. Mobile screens live in `apps/mobile/src/features/life/intelligent*.tsx` and are registered in the Journey `future` module.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
