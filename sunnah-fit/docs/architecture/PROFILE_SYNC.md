# Profile, preference and offline sync

## Local persistence model (mobile)

- Zustand persisted state (`sunnahfit.app-store.v1`) stores auth descriptors (never tokens), profile, preferences, onboarding progress/answers, goals, dev flags.
- Domain records and sync queue live in SQLite (`sunnahfit.db`) tables scoped by `scope`. The startup migration adds `scope TEXT NOT NULL DEFAULT 'demo'` and rebuilds unique-constrained tables (`weight_logs`, `activity_logs`, `sleep_logs`, `favorites`) with composite `(scope, local_date)` / `(scope, food_id)` uniqueness. Existing Phase 1/2 local data remains under the demo scope.
- KV keys that previously held per-user coach/achievement/challenge data are prefixed by scope. Seeded demo data is only created for the `demo` scope; new guest/account scopes start empty (no fake history).

## Profile and preference sync

| Mobile change | Local store | Remote sync | Offline fallback |
| --- | --- | --- | --- |
| Edit profile / avatar | `useAppStore.updateProfile` + local photo file | `PATCH /api/v1/profile`, `POST/DELETE /api/v1/profile/avatar` | Profile update queued (`profile`), photo kept local with a message |
| Global preferences | `updatePreferences` | `PATCH /api/v1/preferences` | Queued (`preferences`, section `global`) |
| Fitness/Nutrition/Islamic settings | `updateOnboardingData` + goals/prefs | `PATCH /api/v1/preferences/{fitness,nutrition,prayer,fasting,ramadan,routine,notifications,constraints}` | Queued (`preferences`, section name) |
| Onboarding step progress | persisted Zustand onboarding | `PATCH /api/v1/onboarding` (step answer + progress) | Queued (`onboarding`) |
| Onboarding completion | `completeOnboarding()` applies profile/goals/prefs | `POST /api/v1/onboarding/complete` | Queued as `onboarding` with `__complete` flag |
| Guest conversion | local guest scope | `POST /api/v1/sync/guest-migration` | Queued (`guest_migration`), guest data retained until server confirmation |

On sign-in/startup `hydrateAccountFromApi()` loads profile, onboarding, app preferences, goals and (for completed onboarding) all normalized preference sections, merging them into local state so a fresh device reproduces the same personalization. Account avatar bytes are downloaded into the account-scoped local file.

## Offline queue

Existing `sync_queue` was hardened:
- Each operation stores `accountScope`, `idempotencyKey`, `entity`, `operation`, `payload`, timestamps, `retryCount`, `status` (`pending/syncing/synced/failed`), `conflictStrategy`.
- `operationsForScope(queue, activeScope)` blocks cross-account uploads. `LocalRepository.getSyncQueue()` and `markSyncResult()` also scope by active account.
- `flushAccountSyncQueue()` uses `flushSyncQueue` with exponential backoff (1s → capped 15m; `retryDelayMs`) and skips operations whose `lastAttemptAt` is within the backoff window.
- Operations are marked `syncing` before network send, then `synced`; failures return to `pending` with error text and incremented retry count. Max 5 retries.
- Flush runs after auth initialization/sign-in hydrate and when Home mounts for authenticated non-demo accounts. `GET /api/v1/sync/status` reports server processed operations and timestamps.
- Supported queued sends: profile, global/section preferences, onboarding (patch or complete), meal create, hydration create, weight create, guest migration. Workout session creates made offline remain local for the dedicated future sync phase (the operation is marked synced locally without a remote write; documented limitation).
- Demo and guest modes never flush to the API.

## Cached/offline experience

- Startup with cached account + network failure transitions to `offline_authenticated` and keeps the dashboard, profile, preferences and local records available from the account scope.
- Profile, settings and onboarding edits still persist locally and queue for later.
- If no cached identity exists, startup routes to welcome/sign-in; expired sessions route to sign-in after clearing caches.

## Privacy boundaries

- Tokens are never persisted in SQLite/Zustand/queue. Only SecureStore holds the bearer token.
- Logs exclude request bodies, query strings, tokens, health values and profile photos. Export download tokens are redacted in path logs.
- Profile media uses private Cloudflare R2 objects under `avatars/<userId>/<uuid>.<ext>`; uploads validate magic bytes (JPEG/PNG/WebP), max 2 MB and store metadata in `profile_assets`. Objects are only served through authenticated `GET /api/v1/profile/avatar` and removed on replace/delete/account deletion. Mobile crops to 512×512 and re-encodes as JPEG without EXIF metadata before upload.
