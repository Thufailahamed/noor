# Life Planning Templates

The Life Planning Template marketplace ships 30 original templates across 15 categories: newlywed household setup, weekly household organisation, monthly financial planning, moving home, renovation, travel, anniversary, Ramadan preparation, Eid preparation, Hajj preparation, Umrah preparation, home maintenance, family celebrations, meal planning and personal/family goals.

## Template content
Each template has key, category, title, description, duration days, cover art key, version, provenance/license, status and modules: tasks (with relative offsets/dependencies), milestones, categories, checklists, paused automation rule keys, budget suggestions and reminders.

## Application flow
- `GET /life/planning-templates` lists published templates with counts and category counts.
- `GET /life/planning-templates/:key` returns full modules and notices.
- `POST /life/planning-templates/:key/preview` shows what would be created for custom start/target date, selected modules, ownership/sharing and customization without writing.
- `POST /life/planning-templates/:key/apply` creates only selected modules, preserves existing records, creates automation rules paused, creates private reminders where requested and records an application with created-entity references.
- `GET /life/planning-template-applications` and `POST .../:id/undo` undo supported created records only, never touching existing user records.

Religious-guidance-review-required templates display a notice that practical planning only is provided and qualified review/official authorities should be consulted.

## Admin and mobile
Admin `/admin/life/planning-templates` supports create/update, status transitions, version snapshots and rollback. Mobile `future/templates` browses by category, previews, applies selected modules and undoes applications.

Domain logic lives in `packages/life/src`, API routes in `services/api/src/routes/life-*.ts`, validation in `packages/validation/src/life.ts`, D1 tables in `database/migrations/0026_intelligent_life.sql` and deterministic seed data in `database/seeds/intelligent_life.sql`. Mobile screens live in `apps/mobile/src/features/life/intelligent*.tsx` and are registered in the Journey `future` module.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
