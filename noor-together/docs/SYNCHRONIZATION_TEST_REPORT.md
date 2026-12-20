# Synchronization Test Report (Phase 8.2)

Scope: realtime hints (Durable Object per couple), REST version-conflict handling,
offline sync push (`/life/sync`), optimistic updates. Two-device live tests were **not**
run in 8.2 (no devices/credentials); evidence is API integration tests + code audit.

## Verified sound

- Realtime: hashed single-use 30s tickets; membership (and now active-account status)
  re-read at upgrade; events are content-free refetch hints (secret content never appears
  — tested); client dedupes by event id, validates shape, backs off, stops after unlink
  close-code 4003; max 4 sockets/user; DO accepts only `ping`.
- Server sync (`life-sync.ts`): receipt-based idempotency (unique `client_mutation_id`),
  version conflicts return server snapshots (`conflict` status + `server` payload) rather
  than overwriting; duplicate deliveries return `duplicate`.
- Route-level optimistic concurrency on transactions/savings/budgets (`baseVersion` → 409).

## Fixed in 8.2

- Shopping sync flush kept conflicts queued forever (re-push + re-toast every mount) and
  silently dropped `failed` mutations: conflicts now resolve to the freshly fetched server
  list and leave the queue; failures stay queued with a visible count toast.
- Offline shopping delete ignored versions (offline delete silently beat spouse edits):
  server now returns `conflict` when `baseVersion` is stale.
- Offline quick-add built a mutation then discarded it: now queues a real `create`
  (server `applyShoppingItem` create path with `addShoppingItemCore` + mutation receipt).

## Open issues

- Multi-step sync applies (planner blocks, project tasks, savings contributions) write
  receipts after inserts — crash between insert and receipt can duplicate on retry
  (savings double-counts when `baseVersion` absent). Server-API-only paths today (no
  mobile caller), P2.
- Automation actions don't emit domain events (chained sync/automation silently no-op) —
  see AUTOMATION_RELIABILITY_REPORT.md.
- Outbox `processing`/`running` stuck states have no lease recovery — delayed/lost
  automation executions possible after crashes (P2).
- Sync update paths for tasks/projects/planner accept raw payload fields without enum
  validation (any status string persists) — P3 hardening.
- Queue truncation at 200 (newest kept) drops older queued mutations unannounced — P3.

## Journey coverage (§70)

Sync-dependent journeys (1 Islamic connection partial, 7 household, 8 grocery, 14 offline
recovery) are covered at API level by existing suites (205 tests pass) but **not** by
two-device end-to-end runs in 8.2. Status: Blocked (environment), not Passed.
