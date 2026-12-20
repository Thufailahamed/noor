# Storage Quota System

Storage is shared by the couple space. It is enforced server-side by `services/api/src/lib/memories.ts` using `storage_accounts`, `media_upload_sessions` and `storage_transactions`.

## Planning entitlements

Configurable in `memories_admin_settings` key `storage_config` (admin endpoint `PUT /admin/memories/entitlements`):

| Plan | Default limit | Entitlement |
|---|---|---|
| Free couple | 1 GB (`1073741824` bytes) | no `media.expanded` |
| Plus couple | 20 GB (`21474836480` bytes) | `media.expanded` (existing entitlement architecture; a subscription of either spouse applies while linked) |
| Future add-ons | configurable | `memories_admin_settings` can be extended without schema changes |

These are planning defaults, not final commercial pricing. Real-money purchasing is not activated in Phase 7.

## Accounting

- `storage_accounts` per couple: `used_bytes`, `reserved_bytes`, `limit_bytes`, `plan_key`.
- `limit_bytes` is recomputed lazily on upload/summary from the current entitlement and admin config (`ensureStorageAccount`).
- **Reservation:** session creation atomically increments `reserved_bytes` only if `used + reserved + bytes <= limit`. Failure → HTTP 402 `storage_full`. A `reserve` transaction is recorded.
- **Commit:** finalize decrements `reserved_bytes` by the session reservation and increments `used_bytes` by the *actual* stored byte length, recording a `commit` transaction. (If the uploaded file is smaller than declared, actual bytes are charged and the difference is released.)
- **Release:** abort/expiry/duplicate uploads release the reservation with a `release` transaction.
- **Variants:** thumbnail/gallery/etc bytes add to `used_bytes` via `accountExportBytes` (transaction note identifies variant). If quota is full, variant upload is skipped while the original stays available.
- **Exports/keepsakes:** generated PDF/JSON and device-rendered PNG/JPEG files are charged as `export` media.
- **Permanent deletion/purge:** subtracts bytes (floor 0) and records a negative `delete` transaction.
- **Reconcile** (`POST /memories/storage/reconcile`): recalculates used/reserved from actual `media_assets` and active upload sessions; returns summary + ledger.

## Concurrency

- Reservations use a conditional SQL `UPDATE ... WHERE used_bytes + reserved_bytes + ? <= limit_bytes` and check `meta.changes`, preventing over-allocation from concurrent requests in the serialized D1 database.
- Storage ledger rows are append-only for auditability; there is no direct client mutation endpoint.
- Failed session insertion releases its reservation.

## Quota UX

`GET /memories/storage` returns:

- `usedBytes`, `reservedBytes`, `limitBytes`, `availableBytes`, `percentUsed`, `plus`, `planKey`;
- breakdown `byKind`: image, video, audio, exports, other;
- `pendingUploads`, `recentlyDeletedBytes`;
- `warning` at ≥80% and ≥95%;
- policy `{ recentlyDeletedDays: 30, graceDays: config.readOnlyGraceDays, readOnlyAfterExpiry: true }`;
- recent transactions (latest 50, trimmed to 12 in mobile UI).

Mobile Storage screen shows a visual bar, breakdown, pending uploads, recently deleted recovery list (restore / permanent delete), reconciliation and recent transactions, plus separate local temporary download clearing.

## Expiry policy

Planning policy (documented, not yet commercially activated): if an entitlement lapses, existing memories stay readable and exportable during a grace period (default 30 days configurable via `readOnlyGraceDays`) and new uploads become read-only/blocked when over the free allowance. **No automatic deletion of personal memories on entitlement expiry is implemented or planned.** The current API enforces quota on new uploads/exports only; it does not delete or hide existing data.

## Limitations

- No per-user sub-quota inside a couple; storage is couple-shared.
- Admin-configured limit changes affect the next request; existing uploads are not interrupted mid-session (session already holds a reservation; finalize commits actual bytes).
- Storage accounting counts variant/export bytes; legacy Phase 4/6 `/media` route quota is separate (200 MB free / 5 GB Plus) and unchanged in this phase.
- No live load test of concurrent reservations; correctness relies on D1 serialized writes and conditional updates.
