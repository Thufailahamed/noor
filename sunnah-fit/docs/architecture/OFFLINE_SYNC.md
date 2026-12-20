# Local database & offline sync

Phase 1 is local-first: the mobile app remains fully usable for supported local features without an internet connection.

## Mobile SQLite (Expo SQLite)

`apps/mobile/src/database/localDb.ts` opens `sunnahfit.db`, enables WAL and creates these tables on first launch:

| Table | Key columns | Payload |
| --- | --- | --- |
| `kv_store` | `key` PK, `value` | App store state, coach conversation, achievements, challenge progress, seed marker |
| `meals` | `id` PK, `local_date` indexed | Full `MealLog` JSON including items |
| `hydration_logs` | `id` PK, `local_date` indexed | `HydrationLog` |
| `weight_logs` | `id` PK, `local_date` UNIQUE | `WeightLog` (upsert per day) |
| `activity_logs` | `id` PK, `local_date` UNIQUE | `ActivityLog` |
| `sleep_logs` | `id` PK, `local_date` UNIQUE | `SleepLog` |
| `workout_sessions` | `id` PK, `local_date` indexed | Full `WorkoutSession` JSON with exercises and sets |
| `fasting_logs` | `id` PK, `local_date` indexed | `FastingLog` |
| `notifications` | `id` PK, `created_at` | `NotificationItem` |
| `favorites` | `food_id` PK, `created_at` | Favourite food ids |
| `custom_foods` | `id` PK | Custom `Food` JSON |
| `saved_workouts` | `id` PK | Saved/custom `Workout` JSON |
| `sync_queue` | `id` PK, `status` indexed, `created_at` | `SyncOperation` JSON |

- All domain writes use `INSERT OR REPLACE`/upsert with client-generated IDs, so retries are idempotent.
- Weight entries upsert by `local_date`, preserving the original id and createdAt.
- Auth tokens are **never** stored in SQLite; they live only in Expo SecureStore.
- App preferences and onboarding progress are persisted via Zustand's `persist` middleware using `sqliteStateStorage` (backed by `kv_store`), separate from domain data.
- Demo dataset is generated relative to the device's local "today" on first launch (and on reset), so the dashboard always has today's records.

## Seed / reset lifecycle

- `repository.init()` checks `kv_store['demo_seeded_v1']`; if missing, calls `seedDemo()`.
- `seedDemo()` clears domain tables and inserts deterministic dataset: profile-independent domain records (today's 1340 kcal meals, 7-day history, 30-day weights, hydration, activity, sleep, 3 completed workout sessions, notifications, fasting logs, coach conversation, favorites, achievements, challenge progress).
- `resetDemoData()` re-seeds domain tables; user preferences, auth and onboarding remain untouched.
- `clearAll()` (account deletion) clears all domain tables and `kv_store`; caller clears SecureStore and Zustand state.

## Repository interfaces

`SunnahRepository` supports three sources:

1. **Local data source** — `LocalRepository` (SQLite).
2. **Development fixture source** — `FixtureRepository` (same contract, marked `source='fixture'`).
3. **Remote API data source** — `RemoteRepository` (uses `@sunnahfit/api-client`; future authenticated sync).
4. **Future synchronization** — operations queued by `LocalRepository` and consumed by `flushSyncQueue`.

Every mutation on `LocalRepository` enqueues a `SyncOperation` with a unique operation id, entity (`meal_log`, `hydration_log`, `weight_log`, `workout_session`, etc.), operation (`create|update|delete`), payload, retry count 0, status `pending`, and conflict strategy `last_write_wins`.

## Sync queue design

Implemented in `apps/mobile/src/services/syncQueue.ts` and unit-tested:

```ts
interface SyncOperation {
  id: string;                 // unique operation id
  entity: ...;
  operation: 'create' | 'update' | 'delete';
  payload: unknown;
  createdAt: string;
  updatedAt: string;
  retryCount: number;         // incremented on retry
  lastAttemptAt?: string;
  status: 'pending' | 'syncing' | 'synced' | 'failed';
  conflictStrategy: 'last_write_wins' | 'server_wins' | 'client_wins';
  error?: string;
}
```

### Flush behaviour (`flushSyncQueue`)

1. If `offline` is true → skip entirely (no status changes).
2. Read queue; select operations with status `pending`/`failed` and `retryCount < maxRetries` (default 5), de-duplicated by id, oldest first, batch size default 20.
3. Mark operation `syncing` before sending.
4. On transport success → mark `synced` (operation id remains, so repeated flush cannot resend or duplicate).
5. On failure → mark back to `pending` with error; retry count increments on the next mark.
6. Exponential backoff helper: `retryDelayMs(n) = min(15 min, 1000 * 2^min(n, 10))`.

### Conflict handling

`resolveConflict(local, remote, strategy)` compares `updatedAt` timestamps:

- `last_write_wins` (default): newer timestamp wins.
- `server_wins`: remote always wins.
- `client_wins`: local always wins.

### Duplicate prevention

- Local entity IDs are client-generated and reused on retries.
- Operations are marked `syncing` before network send and `synced` only once; pending selection excludes non-pending statuses.
- Hydration helper `appendHydrationLog` and SQLite primary keys/upserts make repeated writes idempotent.

## Phase 1 scope and next step

- The queue is populated locally by every write and tested with a fake transport; automatic background flushing to the remote API is intentionally deferred until authenticated sync/conflict APIs are complete.
- `RemoteRepository` is available for future authenticated reads/writes; unsupported local-only operations throw `RepositoryUnavailableError` rather than silently faking success.
- Phase 2 will add: background flush triggers (app foreground/connectivity), per-entity server sync endpoints, idempotency keys on POSTs, last-write-wins reconciliation, and retry telemetry (without sensitive payloads).
