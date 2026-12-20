# Session management (Phase 3)

## Token handling

- Server-issued sessions are opaque 256-bit random tokens. D1 stores only `sessions.token_hash` (SHA-256), `expires_at`, `is_demo`, `revoked_at`, device metadata and timestamps (`evidence`: `packages/database/src/schema/core.ts`, `apps/api/src/auth.ts`).
- Mobile stores the token only in **Expo SecureStore** (`apps/mobile/src/services/authToken.ts`, `WHEN_UNLOCKED_THIS_DEVICE_ONLY`). It is never stored in AsyncStorage, SQLite, Zustand persisted state, analytics, logs or crash payloads.
- Request logging records only method, redacted path, status, duration and request ID. Export tokens in paths are logged as `[redacted]`.

## Session lifecycle

| Operation | Endpoint | Behaviour |
| --- | --- | --- |
| Sign in / sign up / OAuth | `/api/v1/auth/*` | Creates a new session row with device metadata (`device_id`, `device_name`, `device_type`, `platform`, `last_active_at`) |
| Restore on startup | `GET /api/v1/auth/session` | Validates token hash + expiry + revocation + active user; updates last activity; returns `onboardingCompleted` and `currentStepId` |
| Rotate / refresh | `POST /api/v1/auth/refresh` | Revokes the current session and issues a fresh token (same user, fresh expiry). Old token immediately returns `401`. Mobile coordinates concurrent calls with a single-flight promise. |
| Sign out | `POST /api/v1/auth/sign-out` (alias `/logout`) | Revokes only the current session |
| Sign out all devices | `POST /api/v1/account/sign-out-all` | Revokes all active sessions; `keepCurrent` optional |
| Password change/reset | `/account/password`, `/auth/reset-password` | Revokes all other sessions (password change keeps current) or all sessions (reset) |
| Email change | `POST /api/v1/account/email` | Requires reauthentication, revokes other sessions, clears verification |
| Account deletion | `DELETE /api/v1/account` | Requires password (or recent OAuth-only session), removes R2 media, cascades deletion |

Defaults: session TTL is `SESSION_TTL_DAYS` (30 days locally/test, configurable 1–365). The API validates session creation metadata and never uses the token in query strings.

## Device sessions UI

- `GET /api/v1/account/sessions` lists active sessions with safe metadata only: device name, type, platform, last active, created, expiry, `isCurrent`, `isDemo`. No hashes or tokens are returned.
- `DELETE /api/v1/account/sessions/:id` revokes an owned session; foreign IDs return `404`.
- Mobile screen: `apps/mobile/app/settings/sessions.tsx` (current-device indicator, revoke action with confirmation, sign out everywhere). Guest/demo users see an explanatory local-session card instead.

## Mobile session state

- `initializeAuth()` reads SecureStore and validates with `/auth/session`.
  - Success (online): hydrates profile, onboarding, preferences, goals and normalized personalization sections; restores onboarding/dashboard routing.
  - Network failure with cached account/guest identity: transitions to `offline_authenticated` or `guest` and uses the account-scoped SQLite cache. No network call is required to browse cached data.
  - Expired/revoked (`401`): clears the secure token, clears account caches, transitions to `session_expired` and routes to sign-in.
- On account switch/sign-out, `resetSessionCaches()` clears Zustand account fields and the React Query cache; query keys also include the account scope. Local SQLite data is partitioned by `scope` (`user:<id>`, `guest:<id>`, `demo`).

## Reauthentication and deletion

- Account deletion (`DELETE /api/v1/account`) requires the current password for password accounts. OAuth-only accounts must have signed in within the last 15 minutes (session `created_at`) or receive `REAUTHENTICATION_REQUIRED`.
- Failed media deletion marks the deletion request `failed`, keeps the account intact and returns `503 DELETION_RETRY_REQUIRED` so the user can retry safely.
- On mobile, deletion transitions through `account_deletion_pending` → `ACCOUNT_DELETED`, clears account-scoped local data, local avatar file, secure token and caches, and shows completion confirmation with the app-store subscription note.

## Security controls

- Password hashing: PBKDF2-SHA256 100k iterations with random salt.
- Verification codes: HMAC-SHA256 with `AUTH_SECRET`, 10 minute expiry, max 5 attempts, single use, previous codes invalidated on resend/request.
- Sign-up/reset/forgot endpoints avoid account enumeration except development-only `devCode` helpers in non-production.
- Generic invalid-credential responses for missing accounts, wrong passwords and OAuth-only accounts.
- `security_events` table records auth lifecycle events without emails, passwords, tokens or health values.

## Known limitations

- Access tokens are not JWTs; there is no public API/OpenID provider surface. Refresh rotation is session replacement (`/auth/refresh`), not dual access/refresh tokens.
- Automatic background refresh before expiry is not scheduled; expired sessions recover on next validation/startup or explicit `refreshSession()`.
- Remote push notification delivery is still not connected; sessions are device/app sessions, not push registrations.
