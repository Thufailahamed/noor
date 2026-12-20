# Offline Test Report (Phase 8.2)

No airplane-mode/device offline pass was run in 8.2 (no simulator/device session).
Evidence: code audit + API tests for sync endpoints + mobile queue code paths.

## Supported today (code-verified)

- **Shopping:** per-account SecureStore queue + cached list, cleared on sign-out.
  Toggle-complete and (now, 8.2) quick-add create queue offline and flush idempotently
  by `clientMutationId` on reconnect; conflicts resolve to server version; failures stay
  queued (visible count). Cached list renders while offline.
- **Quran/Duas (Deen):** Arabic text + translations are server-seeded content fetched via
  API; mobile reader has no persistent download cache in NOOR Together (offline packs are
  manifest-only — §8.2 P2). Cached screens may render from React Query cache opportunistically,
  which is not a designed offline guarantee.
- **Creative/scrapbook drafts:** SecureStore local drafts with recovery dialogs; cleared
  on logout.
- **Life sync server:** receipt idempotency prevents duplicate application on retry
  (except crash-window paths noted in SYNCHRONIZATION_TEST_REPORT.md).

## Fixed in 8.2

- Offline quick-add items were discarded (name restored to search box, mutation voided).
- Conflict loop re-toasted on every mount (`shopping.tsx` flush).
- Failed mutations were silently dropped on flush.

## Not supported / partial (honest product state)

- Quran audio downloads, translation downloads, dua/dhikr offline packs: manifest-only.
- Calendar/tasks/meals/finances/projects: server sync API exists; mobile offline queues
  exist only for shopping. Other mutations require connection (errors surface via
  `useAction` toasts; forms preserve input on recoverable errors in most screens).
- Media uploads: whole-file, no resumable queue; backgrounding/termination loses progress.
- Pending-vs-synced distinction: shopping queue has a sync action + toasts; most other
  screens show cached data without a pending indicator (React Query default) — §63's
  “distinguish cached/pending/synchronized” is only partially met.

## Required device tests (blocked)

Airplane mode, weak/intermittent network, app termination mid-queue, restart recovery,
duplicate-after-reconnect, and logout cache-clearing on a physical device (§63 matrix).
Until run, offline support beyond shopping must be described as partial.
