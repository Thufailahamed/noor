# Together Time Planning Sessions

Together Time planning sessions reuse the existing Together Time invitation and realtime infrastructure for guided shared planning.

## Session types
Plan our week, plan meals, plan a trip, plan a celebration and related guided flows. Each type defines ordered steps with titles and prompts.

## Lifecycle
- `POST /life/plan-together/sessions` invites the spouse (requires paired couple) with session type/title; creates shared session state and sends a Together Time invitation. No private records are copied automatically.
- `GET /life/plan-together/sessions`, `GET /life/plan-together/sessions/:id`.
- `POST .../:id/respond` accepts or declines the invitation.
- `POST .../:id/step` advances/skips/previous/pauses/resumes/completes or updates shared state with optimistic `baseVersion` conflict detection. Shared notes are stored in versioned sharedState.
- `POST .../:id/reconnect` returns a current snapshot (and detail GET supports hitting/reconnect checks).
- Realtime `planning.session.updated` events carry IDs/status/version only.

## Mobile
`future/plan-together` lists sessions, starts one, accepts/declines, steps through guided steps, saves shared notes, pauses/resumes, fetches reconnect snapshot and completes.

Domain logic lives in `packages/life/src`, API routes in `services/api/src/routes/life-*.ts`, validation in `packages/validation/src/life.ts`, D1 tables in `database/migrations/0026_intelligent_life.sql` and deterministic seed data in `database/seeds/intelligent_life.sql`. Mobile screens live in `apps/mobile/src/features/life/intelligent*.tsx` and are registered in the Journey `future` module.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
