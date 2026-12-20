# Life Projects

Life Projects provides collaborative project workspaces for significant household and future plans with neutral progress tracking.

## Model
Projects have owner, visibility (shared/private), category, dates, optional estimated budget/currency, template metadata, version and status. Members include the owner and (for shared) spouse. Tasks support category, stage, priority, status, assignee, estimate, due date, position and version. Milestones support status, due date, ordering and dependencies. Dependencies for tasks and milestones reject cycles using domain graph helpers. Project budget links, independently authorized resource links, notes (shared/private) and history are stored separately.

## API highlights
- `GET/POST /life/projects`, `/life/projects/from-template`, `GET/PATCH/DELETE /life/projects/:id`.
- Task/milestone CRUD and dependency endpoints; cycle detection returns a validation error.
- `POST /life/projects/:id/calendar-event` creates and links an authorized event.
- `POST /life/relationships` and `GET /life/relationships` manage authorized cross-module links; `lib/life-resources.ts` re-checks access on each read so unauthorized linked titles are omitted (`restrictedResourceCount`).

## Mobile
`future/projects`, `future/project`, `future/moving-home` and `future/renovation` provide list/template browse/create, task/milestone completion and notes.

## Privacy
Private projects are owner-only. Shared projects require membership. Linked resources are never leaked by title or route if the viewer lacks access.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
