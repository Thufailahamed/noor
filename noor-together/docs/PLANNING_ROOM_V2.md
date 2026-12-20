# Life Planning Room 2.0

Life Planning Room 2.0 extends the existing planning room screen (leaving the original 20 planning room objects and Phase 8 planning-room endpoint unchanged).

## Content
- 30 new interactive V2 object definitions (`planningRoomV2Objects` in `catalog-intelligent.ts`) with titles, descriptions, routes, art categories and accessibility labels.
- Room preferences (lighting warm/soft/bright/evening, theme ivory/teal/blush/navy, enabled daily effects, object layout) stored in `life_planning_room_preferences`.
- Optional daily effects (morning light, evening calm, Ramadan/Eid neutral ambience, weekly review glow) are cosmetic only and never reflect religious practice or private data.
- Privacy-safe displays: noticeboard shows only the viewer's own selected reminders; selected shared savings goal shows only shared goal progress; no private finances, calendar details or spouse notes.

## API and mobile
`GET/PUT /life/planning-room`; mobile `future/room-v2` lets users customize ambience/theme/effects, view shared displays and tap objects to open modules. Preserved old `/life/planning-room` and `planningRoomObjects` count 20 for Phase 8 compatibility.

Domain logic lives in `packages/life/src`, API routes in `services/api/src/routes/life-*.ts`, validation in `packages/validation/src/life.ts`, D1 tables in `database/migrations/0026_intelligent_life.sql` and deterministic seed data in `database/seeds/intelligent_life.sql`. Mobile screens live in `apps/mobile/src/features/life/intelligent*.tsx` and are registered in the Journey `future` module.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
