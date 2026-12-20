# Family Command Center

The Family Command Center is a personalized, calm daily view prioritizing what matters next from authorized data.

## Sections
Today together, upcoming events, important reminders, shared priorities, household needs, today's meals, shopping requirements, upcoming bills, active projects, shared goals, upcoming celebrations, suggested actions and weekly planning. Sections are ordered by local time of day, deadlines and explicit dashboard preferences. Users can hide/restore sections (`updateDashboardPreferences hiddenSections`), maintain a custom section order and see quick shortcuts.

## Privacy
Built only from records the viewer can access. Spouse private events appear masked or omitted; surprise celebrations/gifts and private finances/projects never leak. Quick capture is local deterministic, never external AI. Inbox count reflects authorized items only. Saved greeting uses display name.

## API and mobile
`GET /life/command-center`; mobile `future/command-center` displays hero greeting, sections with Hide/Open controls, hidden section chips, quick shortcuts and privacy notice.

Domain logic lives in `packages/life/src`, API routes in `services/api/src/routes/life-*.ts`, validation in `packages/validation/src/life.ts`, D1 tables in `database/migrations/0026_intelligent_life.sql` and deterministic seed data in `database/seeds/intelligent_life.sql`. Mobile screens live in `apps/mobile/src/features/life/intelligent*.tsx` and are registered in the Journey `future` module.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
