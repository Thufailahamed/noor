# Guest mode and guest-to-account migration

## Guest identity and storage

- `continueAsGuest()` creates a random guest ID (`guest_<uuid>`) stored in Expo SecureStore (`sunnahfit_guest_id`) and persisted auth state.
- Guest data is written to an isolated SQLite account scope `guest:<guestId>`. Local tables were extended with a `scope` column (existing Phase 1/2 rows migrate to `scope='demo'`).
- Guests can complete onboarding, log meals, track hydration/weight/fasting, use available workouts, edit preferences, explore Ramadan mode and view premium previews without an account.
- Guests are told data stays on the device until conversion. No server token or account exists.

## Conversion flow (mobile)

1. From guest Settings/Account or the non-modal Home guest banner the user opens sign-up or sign-in.
2. Before account auth clears local state, `captureGuestSnapshotIfNeeded()` saves the guest profile, preferences, onboarding progress and goals under the guest scope (`guest:<id>:conversion_context`) in local SQLite KV.
3. After email/Google/Apple auth succeeds, `getPendingGuestConversionPreview()` counts eligible guest records and shows a confirmation dialog explaining exactly what can transfer and that existing account data is never overwritten.
4. On confirm, `completeGuestConversion({ guestId, confirmMerge })`:
   - Builds `POST /api/v1/sync/guest-migration` payload with profile, preferences, onboarding progress and records (meals + items, hydration, weights, fasting logs, workout sessions + sets).
   - If the server returns `409 CONFIRMATION_REQUIRED` (existing account data), the dialog explains merge behaviour and requests `confirmMerge: true` before retrying. Cancelling leaves guest data on device.
   - On success, local `transferScope(guestScope, accountScope)` copies records with `INSERT OR IGNORE` so existing account local records win, preserves IDs/timestamps, copies local guest photo to the account-scoped file (and uploads when account is remote-capable), then deletes the redundant guest scope and guest ID.
   - On network failure, a `guest_migration` operation is queued in the account scoped sync queue. Guest records stay on device until the server confirms; when connectivity returns `flushAccountSyncQueue()` retries idempotently and only then transfers/deletes local guest data.

## Server migration (`POST /api/v1/sync/guest-migration`)

- Requires an authenticated session; `userId` comes only from the session.
- Zod-validated payload (`guestMigrationSchema`): guest ID, optional client operation ID, `confirmMerge`, profile/preferences/onboarding and records arrays.
- Idempotency: unique `(user_id, client_operation_id)` in `sync_operations` with stored result. Default client op ID is `guest-convert:<guestId>`. Replays return the stored result with `alreadyProcessed: true` and do not create duplicates.
- Existing account data detection covers meals, hydration, weights, fasting logs, workout sessions or a completed onboarding. If present and `confirmMerge !== true`, returns `409 CONFIRMATION_REQUIRED`.
- Record insertion uses client-provided IDs with `ON CONFLICT DO NOTHING` (meal logs, hydration, weights, fasting logs, workout sessions/sets), preserving original `loggedAt`/`startedAt`/`createdAt`/`completedAt` timestamps.
- Foreign-key-safe references: food/workout/exercise references are validated against existing catalog rows and skipped/nullified when missing.
- Conflict resolution for profile/preferences/onboarding:
  - Account values win on conflicts; conflict **field names only** are returned in `conflicts` (no sensitive values).
  - Fresh accounts inherit guest profile/onboarding/preferences.
  - Completed onboarding data triggers normalized personalization persistence.
- Weight logs have a per-user/local-date uniqueness rule; existing account dates win and duplicates are counted in `skippedDuplicates`.
- Returns per-entity `migrated` counts, `skippedDuplicates`, `conflicts`, `preservedTimestamps: true`, `alreadyProcessed`.

## Sync status

`GET /api/v1/sync/status` returns server time, account ID, pending/processed operation counts, last sync timestamp and guest migration availability.

## Local account scoping

- Local SQLite tables now carry `scope`. `LocalRepository` filters every read/write/update by `getActiveAccountScope()` (set from auth state: `user:<id>`, `guest:<id>`, `demo`, or `guest:anonymous`).
- `sync_queue` operations store `accountScope` and are filtered before flushing; a cross-scope operation is explicitly rejected by the transport.
- Sign-out clears account-scoped Zustand state and React Query caches; local domain data remains isolated under its original scope for that account only.

## Test coverage

API integration tests (`apps/api/test/phase3.test.ts`) cover fresh guest migration, timestamp preservation, replay idempotency, merge confirmation and conflict reporting. Mobile unit tests cover guest/account auth states, scoped sync filtering and local persistence sanitization. Local SQLite migration is implemented in `apps/mobile/src/database/localDb.ts` (adds scope columns/rebuilds unique constraints non-destructively).
