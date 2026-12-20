# API endpoints

Base URL local: `http://localhost:8787/api/v1`

## Conventions

- Success: `{ "success": true, "data": ... , "meta"?: {...} }`
- Error: `{ "success": false, "error": { "code", "message", "details"?, "requestId" } }`
- Private routes require `Authorization: Bearer <opaque session token>`. `userId` always comes from the session; client-supplied user IDs are never trusted.
- Validation: Zod (`422 VALIDATION_ERROR` with `details: [{path,message}]`). Malformed JSON `400 INVALID_JSON`.
- Pagination: `limit` 1–100 (default 20), `offset` ≥ 0; `meta` includes `page`, `limit`, `total`, `nextOffset`.
- Rate limits: 300 req/60s per IP + route group (Cloudflare binding with in-memory fallback locally/tests). `429 RATE_LIMITED` + `Retry-After`.
- Body limit: 128 KB JSON endpoints; 3 MB multipart limit for `POST /profile/avatar` (2 MB file max).
- Unconfigured external integrations return typed `501` codes; never false success.

## Health

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/health` (also root `/health`) | Public | Status, environment, database connectivity, timestamp |

## Auth (`/auth`)

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| POST | `/demo` | Public, dev only | `403 DEMO_AUTH_DISABLED` in production or when `ALLOW_DEMO_AUTH` off |
| POST | `/sign-up` (alias `/register`) | Public | Creates user/profile/prefs/onboarding/goals/consents; returns session + `emailVerification { required, expiresAt, delivery, sent, devCode? }`; `409 EMAIL_IN_USE` |
| POST | `/sign-in` (alias `/login`) | Public | Returns session + `requiresEmailVerification`; generic `401 INVALID_CREDENTIALS` |
| POST | `/sign-out` (alias `/logout`) | Bearer | Revokes current session |
| GET | `/session` | Bearer | User, expiry, demo flag, `onboardingCompleted`, `currentStepId`; updates `last_active_at` |
| POST | `/refresh` | Bearer | Rotates token: revokes current session and returns new session `{..., refreshed:true}` |
| POST | `/verify-email` | Public | `{ email, code }` (6 digits) or `{ token }`; 5-attempt limit, expiry, single-use; `400 INVALID_OR_EXPIRED_CODE`, `429 TOO_MANY_ATTEMPTS` |
| POST | `/resend-verification` | Public | Generic accepted response; 60s cooldown; new code invalidates prior; dev `devCode` non-production only |
| POST | `/forgot-password` | Public | Generic `{ accepted: true, message }`; dev `devResetCode` non-production only |
| POST | `/reset-password` | Public | `{ email, code, password }` or `{ token, password }`; revokes all sessions; `400 INVALID_OR_EXPIRED_CODE` |
| POST | `/oauth/google` | Public | `{ idToken }` or `{ code, redirectUri, codeVerifier? }` + optional device; `501 OAUTH_NOT_CONFIGURED` when unset; `409 ACCOUNT_EXISTS_REQUIRE_LINK` on email collision |
| POST | `/oauth/apple` | Public | `{ identityToken, nonce, fullName?, email? }`; verifies Apple JWKS + nonce hash; `501` when unset; `409` collision |
| POST | `/link/google` | Bearer | Links verified Google identity to the signed-in account (requires explicit session) |
| POST | `/link/apple` | Bearer | Links verified Apple identity to the signed-in account |

Device metadata accepted on auth calls: `device: { deviceIdentifier?, deviceName?, deviceType?, platform? }`. Only HMAC hashes of installation identifiers are stored.

## Profile, users, onboarding, goals

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/profile` | Bearer | UserProfile with email/preferredName/country/avatarUrl |
| PATCH | `/profile` | Bearer | Validated partial update (displayName, preferredName, countryCode, avatarColor, gender, age 13–110, heightCm 100–250, timezone, locale, hijriOffsetDays); increments version |
| POST | `/profile/avatar` | Bearer | Multipart `file`; JPEG/PNG/WebP magic-byte validation, ≤2 MB; stores private R2 object + `profile_assets`; replaces old media |
| GET | `/profile/avatar` | Bearer | Streams current owner's private avatar; `404 AVATAR_NOT_FOUND` |
| DELETE | `/profile/avatar` | Bearer | Deletes R2 object(s), marks asset deleted, clears profile avatarUrl |
| GET | `/users/me` | Bearer | Profile alias |
| GET | `/users/me/export` | Bearer | Legacy local-style export bundle |
| DELETE | `/users/me` | Bearer | Legacy simple delete (body `{confirmation:"DELETE"}`); use `/account` for reauth-protected deletion |
| GET | `/onboarding` | Bearer | OnboardingProgress + `answers` array from `onboarding_answers` |
| PUT | `/onboarding` | Bearer | Upserts full progress/data, reflects profile/prefs/goals; retains `currentStepId`/`flowVersion` |
| PATCH | `/onboarding` | Bearer | Partial progress; supports `stepId`, `stepNumber`, `stepData`, `skipped`, `currentStepId`, `completed`; persists step answer + completed/skipped IDs; returns progress + answers |
| POST | `/onboarding/complete` | Bearer | Marks completed (idempotent), persists answers and applies all normalized personalization tables; returns onboarding + answers |
| GET | `/goals` | Bearer | Active goals (objective, secondaryGoals, targets) |
| PUT | `/goals` | Bearer | Validated goals update |
| GET | `/settings` | Bearer | Legacy UserPreferences read (same shape as `/preferences`) |
| PUT | `/settings` | Bearer | Legacy preferences update |

## Preferences (`/preferences`)

All require Bearer. Section GET returns normalized personalization shapes; PATCH validates partial section(s) and increments versions.

| Method | Path | Notes |
| --- | --- | --- |
| GET | `/preferences` | Global `UserPreferences` + `personalizationReady` |
| PATCH | `/preferences` | Theme, units, language, week start, motion/haptics/sound, notifications, Ramadan mode (syncs `ramadan_preferences.enabled`), Hijri, dashboard layout, notification categories, privacy prefs (records consent rows) |
| GET / PATCH | `/preferences/fitness` | `fitnessGoal`, `training`, `equipment`, `availability`, `measurements` |
| GET / PATCH | `/preferences/nutrition` | `nutrition`, `dietaryRestrictions`, `cuisine` |
| GET / PATCH | `/preferences/prayer` | Prayer enabled/scheduling/display/reminders/method/Asr/manual city/timezone/Hijri |
| GET / PATCH | `/preferences/fasting` | Fasting enabled/schedule/preferred days/non-fasting visibility/Suhoor/Iftar reminders/prefer-not-to-say |
| GET / PATCH | `/preferences/ramadan` | Ramadan enabled/focus/workout periods/non-fasting days/reminders/schedule |
| GET / PATCH | `/preferences/routine` | Wake/bed/work/study/meal times, step goal, reminders, timezone, spansMidnight |
| GET / PATCH | `/preferences/notifications` | Categories, OS permission status, asked timestamp, enabled |
| GET / PATCH | `/preferences/constraints` | Personal constraints items/flags |

## Account (`/account`)

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/account/sessions` | Bearer | Active sessions: id, deviceName, deviceType, platform, lastActiveAt, createdAt, expiresAt, isCurrent, isDemo |
| DELETE | `/account/sessions/:id` | Bearer | Revoke owned session; foreign/missing `404 SESSION_NOT_FOUND` |
| POST | `/account/sign-out-all` | Bearer | Revokes all (optional body `{keepCurrent}`); returns `{signedOut:true, revokedSessions}` |
| GET | `/account/identities` | Bearer | Linked providers (`google`/`apple`) + connectedAt |
| POST | `/account/export` | Bearer | Creates one-time 15-minute export grant `{exportId, expiresAt, downloadPath, oneTime, format}` |
| GET | `/account/export/:token` | Export token | One-time download; `sunnahfit.export.v2`; no secrets/tokens; replay/expired `400 INVALID_EXPORT_TOKEN`; path redacted in logs |
| DELETE | `/account` | Bearer | Body `{confirmation:"DELETE", password?, reason?}`; reauth required (password or recent OAuth session); deletes media then account; `503 DELETION_RETRY_REQUIRED` on media failure; audit row in `account_deletion_requests` |
| POST | `/account/email` | Bearer | `{email, password?}`; reauth; revokes other sessions; sets unverified and sends code to new email |
| POST | `/account/password` | Bearer | `{currentPassword?, newPassword}`; reauth; revokes all other sessions; sends notification email |
| GET | `/account/consents` | Bearer | Consent history |
| POST | `/account/consents` | Bearer | `{consentType, granted, version}` |
| GET | `/account/me` | Bearer | Profile alias |

## Sync (`/sync`)

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/sync/status` | Bearer | Server time, accountId, pending/total operations, lastSyncedAt, guestMigrationSupported |
| POST | `/sync/guest-migration` | Bearer | Zod-validated guest profile/preferences/onboarding/records. Fresh accounts migrate directly; existing data requires `confirmMerge:true` else `409 CONFIRMATION_REQUIRED`. Idempotent via `sync_operations`; preserves timestamps and original IDs; reports migrated/skipped counts and conflict field names only |

## Dashboard

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/dashboard?localDate=YYYY-MM-DD` | Bearer | Derived targets/nutrition/hydration/weight/activity/sleep/prayer/workout/weekly/streak; uses personalized workout recommendation when normalized preferences exist; new accounts return empty records |

## Nutrition

| Method | Path | Auth | Notes |
| --- | --- | --- | --- |
| GET | `/foods?q=&category=&cuisine=&limit=&offset=` | Bearer | Paginated Food[] (demonstration catalog) |
| GET | `/foods/:id` | Bearer | Food with servings |
| POST | `/foods/custom` | Bearer | Custom food (estimated) |
| GET | `/meals?localDate=` | Bearer | Owner's MealLog[] |
| POST | `/meals` | Bearer | Create meal + items (chunked for D1 100-variable limit) |
| DELETE | `/meals/:id` | Bearer | Owner only; `404` otherwise |
| GET | `/nutrition?localDate=` | Bearer | Daily consumed/targets/remaining/byMealType |
| GET | `/nutrition/report?days=` | Bearer | Daily series (1–90 days) |
| GET | `/hydration?localDate=` | Bearer | HydrationLog[] |
| POST | `/hydration` | Bearer | Create log (50–3000 ml) |
| DELETE | `/hydration/:id` | Bearer | Owner only |
| GET | `/recipes`, `/meal-plans` | Bearer | Demonstration recipes/templates |

## Fitness, progress, Islamic, AI, subscriptions, notifications

Baseline Phase 1/2 endpoints retained with owner scoping:
- `/exercises`, `/workouts`, `/workouts/programs`, `/workout-sessions` (list/create/get/update/complete), `/progress?period=`, `/weight` (list/create upsert by local date)
- `/fasting` (+ `/preferences`, `/logs`), `/prayer` (+ `/preferences`, sample schedule flag), `/ramadan` (+ `/preferences`)
- `/coach/messages`, `/coach/personalities`, `/ai/food-analysis` (mock/demo labels), `/ai/usage`
- `/subscriptions/plans`, `/subscriptions/current`, `/subscriptions/select` & `/restore` (`501 BILLING_NOT_CONFIGURED`)
- `/notifications`, `/notifications/read`, `/achievements`, `/settings`

All private routes still require Bearer auth and derive ownership from the session. Demo response labels remain clearly marked as samples/demonstrations.
