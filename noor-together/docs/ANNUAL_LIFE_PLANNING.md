# Annual Life Planning

Annual Life Planning builds an editorial year-ahead book from records the user explicitly chooses. Nothing is included automatically.

## Options and book
`GET /life/annual-planning/options?year=` returns selectable authorized options grouped as memories, shared goals, upcoming milestones, future roadmap entries, major expenses/shared savings, travel aspirations, home & family dates, shared projects and dream-board suggestions. `POST /life/annual-planning/book` accepts year, title, selected section keys and chosen items (bounded) and returns a structured book with included/excluded sections, privacy note and export note. Private finances, private religious practice and relationship notes are never included automatically; private items are only included if explicitly selected and owned/authorized.

## Mobile
`future/annual-planning` lets users choose sections, build the book and view included items section by section with privacy/export notices.

Domain logic lives in `packages/life/src`, API routes in `services/api/src/routes/life-*.ts`, validation in `packages/validation/src/life.ts`, D1 tables in `database/migrations/0026_intelligent_life.sql` and deterministic seed data in `database/seeds/intelligent_life.sql`. Mobile screens live in `apps/mobile/src/features/life/intelligent*.tsx` and are registered in the Journey `future` module.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
