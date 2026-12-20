# Smart Inbox and Notification Digests

Smart Inbox unifies actionable priorities, invitations, shared updates, planning suggestions, household needs, projects, financial reminders and automation confirmations.

## Inbox
`life_activity_items` was rebuilt additively in migration 0026 with priority, grouping key, snooze/completed/dismissed timestamps and statuses. `GET /life/inbox?category=` returns authorized items with counts, groups (repetitive updates grouped) and privacy note. `POST /life/inbox/:id/action` supports accept, decline, reschedule, snooze (bounded minutes), complete, review, dismiss, open and archive, routing to existing domain handlers where applicable (task assignments, trip invitations, responsibility offers, planning session invitations, automation confirmations). Private spouse items are never listed.

## Digests
Optional daily/weekly notification digests use `life_notification_digest_preferences` and return neutral count-only summaries: no titles, amounts, religious activity, relationship notes, calendar details or private content. Endpoints: preferences GET/PUT, `GET /life/notification-digest/preview?kind=daily|weekly`, `GET /life/notification-digest/history`. Digest body carries neutral counts per category only.

## Mobile
`future/inbox` filters by category, accepts/declines/snoozes/dismisses items, toggles digest preferences and previews the neutral summary.

Domain logic lives in `packages/life/src`, API routes in `services/api/src/routes/life-*.ts`, validation in `packages/validation/src/life.ts`, D1 tables in `database/migrations/0026_intelligent_life.sql` and deterministic seed data in `database/seeds/intelligent_life.sql`. Mobile screens live in `apps/mobile/src/features/life/intelligent*.tsx` and are registered in the Journey `future` module.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
