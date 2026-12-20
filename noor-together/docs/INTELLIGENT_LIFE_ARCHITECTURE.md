# Intelligent Life Architecture

Phase 8.1 extends the existing Phase 8 architecture instead of adding a new deployable service. The monorepo structure is preserved: Expo mobile app, Hono API on Cloudflare Workers, D1, R2, Durable Objects, WebSockets, Queues and Cron, and the Next.js admin console.

## Layers
1. **Presentation:** 33 new live mobile screens in `apps/mobile/src/features/life/intelligent.tsx`, `intelligent-finance.tsx` and `intelligent-projects.tsx`, mapped through `journey.tsx`, `manifest.ts`, `packages/types/src/features.ts` and English localization copy.
2. **Typed client:** `packages/api-client/src/index.ts` exposes `api.life.planner`, `availability`, `briefing`, `quickCapture`, `automation`, `autopilot`, `responsibility`, `grocery`, `financePlus`, `projects`, `celebrations`, `gifts`, `emergency`, `templates`, `relationships`, `inbox`, `search`, `recommendations`, `weeklyReview`, `annualPlanning`, `planTogether`, `room` and `commandCenter`.
3. **API:** new route modules `life-planner.ts`, `life-automation.ts`, `life-grocery.ts`, `life-finance-plus.ts`, `life-projects.ts`, `life-celebrations.ts`, `life-experience.ts`; runtime helpers in `lib/intelligent-life.ts` and `lib/life-resources.ts`; event hooks added to existing Phase 8 routes; hourly/daily cron calls `runIntelligentLifeTick`.
4. **Domain:** pure modules in `@noor-together/life`.
5. **Persistence:** additive migration `0026_intelligent_life.sql` (502 table objects after migration) and idempotent seed `intelligent_life.sql` (638 statements).
6. **Realtime:** ID/status-only events added to `packages/types/src/realtime.ts`; mobile invalidates `['life']` queries on authorized Life event prefixes. No private payloads are sent.

## Automation runtime
User and household mutations emit domain events. `emitLifeEvent` records the event in `domain_event_outbox` and synchronously dispatches matching enabled rules in a bounded, best-effort pass for immediate UX; the hourly/daily cron drains any remaining outbox entries via `processEventOutbox`. Executions are idempotent on `(couple_id, rule_id, event_id, rule_version)`. Confirmation-required actions pause as `pending_confirmation`; shared sensitive permissions require spouse approval. Undo is supported for reversible actions and explicitly reports partial support otherwise.

## Data isolation
Every route derives couple scope from the authenticated session. Private resources are filtered by owner on reads and are never published to couple realtime events. Cross-module links use `authorizeResource` in `lib/life-resources.ts` at read time so that links cannot leak titles of resources the viewer cannot access.

Domain logic lives in `packages/life/src`, API routes in `services/api/src/routes/life-*.ts`, validation in `packages/validation/src/life.ts`, D1 tables in `database/migrations/0026_intelligent_life.sql` and deterministic seed data in `database/seeds/intelligent_life.sql`. Mobile screens live in `apps/mobile/src/features/life/intelligent*.tsx` and are registered in the Journey `future` module.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
