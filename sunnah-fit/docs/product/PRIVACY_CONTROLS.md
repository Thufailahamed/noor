# Privacy controls and data handling (Phase 3)

## Sensitive data categories

Treated as sensitive throughout schema, API and mobile:
- Health measurements, weight/body data, meals/hydration, sleep, activity
- Dietary restrictions, allergies, disliked ingredients
- Prayer/fasting/Ramadan religious preferences
- Location labels / manual city
- Profile photographs
- Account identifiers, emails, authentication secrets/tokens

## Data minimisation & local-first defaults

- Age collected as a number/band; sex/calculation information optional with explanation; no precise birth date.
- Country/language/units auto-suggested from device locale with manual override. No GPS permission requested; manual city label only when prayer features are enabled.
- Guest data stays on the device until explicit conversion. New guests/accounts start empty (no seeded demo history).
- Account scoped local SQLite (`scope`) + scoped KV keys + scoped sync queue prevent cross-account reads/writes.
- Allergies/disliked ingredients stored as structured planning constraints; UI explicitly states AI/future recipes cannot guarantee allergen-free meals.
- Personal constraints are optional and advisory; no diagnosis, treatment plans or detailed medical histories.

## Consent and preferences

- `user_consents` records `consentType`, `granted`, `version`, `source`, `grantedAt`, `revokedAt`, `createdAt`. Registration records Terms/Privacy (version `2026-12`) when accepted.
- Privacy toggles (`aiProcessing`, `analytics`, `healthDataSync`, `allowProgressPhotoAnalysis`) default **off** (`DEFAULT_PRIVACY_PREFS`) and sync to `/preferences`; account users also record consent rows via `/account/consents`.
- `/account/consents` lists recorded consent versions for the authenticated owner.
- Permission requests are contextual only: camera/photo library when scanner/photo picker opens, notification permission only after user taps allow/switch, never at launch. Denying never blocks the app.
- Notification categories and OS permission status are stored separately (`notification_preferences` table + preferences).
- Users can withdraw optional consents/preferences at any time in Privacy & data settings.

## Analytics privacy

`apps/mobile/src/services/analytics.ts`:
- Opt-in only (`privacyPrefs.analytics` defaults false); when off, events are not queued.
- Strict event name allow-list and property allow-list (`step_id`, `step_number`, `total_steps`, `method`, `success`, `error_code`, `surface`, `entry_point`, `record_count_bucket`, `duration_bucket`, `resumed`, `skipped`, `is_new_account`).
- Drops unknown properties and values that look like emails, URLs or phone numbers; truncates strings.
- Never includes health measurements, weight, religious preferences, allergies, exact location, names, email addresses, passwords or tokens. No analytics provider is connected yet (local capped queue only).
- User-facing privacy screen explains this.

## Logging and error handling

- API request logs contain only level, requestId, method, redacted path, status, duration. No query strings, bodies, tokens, health values, emails.
- Export download tokens are redacted in path logs.
- Development-only error logs include requestId/error name/message but no bodies or secrets; production suppresses internal error messages in responses.
- Email service never logs message bodies/types/codes/API keys; dev outbox is in-memory and codes are only returned in non-production dev provider responses.
- Security events contain event type + safe metadata (method, provider, counts, booleans) with no emails/passwords/tokens.

## Profile photographs

- Mobile crops square, resizes to 512×512 and re-encodes JPEG (EXIF metadata stripped) with `expo-image-manipulator`.
- Guest photos stored locally under account-scoped file names; never uploaded without conversion consent.
- Authenticated uploads use `POST /api/v1/profile/avatar`: magic-byte validation (JPEG/PNG/WebP only), 2 MB limit, server-generated object key (`avatars/<userId>/<uuid>.<ext>`), private R2 object, checksum metadata in `profile_assets`.
- Served only through authenticated `GET /api/v1/profile/avatar`; no public URLs. Replacing/removing/deleting account removes old R2 objects; deletion media failures keep the account intact for safe retry.

## Data export

- Account: `POST /api/v1/account/export` creates a one-time 15-minute download grant (HMAC-hashed in `verifications`); `GET /api/v1/account/export/:token` returns `sunnahfit.export.v2` once and marks consumed. Contains account profile, preferences, goals, onboarding answers, normalized personalization, diary/history, consents, linked provider names and profile asset metadata. **Excludes** passwords, hashes, session tokens, verification values and raw media bytes.
- Guest/local: export prepared locally and shared only via the OS share sheet.
- Export access requires authentication; replay of a used/expired link returns `400 INVALID_EXPORT_TOKEN`.

## Account deletion

- `DELETE /api/v1/account` requires typed `confirmation: 'DELETE'` plus password (email/password accounts) or a session created within 15 minutes (OAuth-only).
- Creates `account_deletion_requests` audit row (`processing` → `completed`, or `failed` with safe `failure_code`).
- Removes private R2 profile media first; failure returns `503 DELETION_RETRY_REQUIRED` without deleting the account.
- Deletes user row; foreign-key cascades remove profile, preferences, onboarding, personalization tables, meals, hydration, weights, workouts, fasting, consents, accounts, sessions, assets and sync operations. Deletion request row is retained with `user_id = null` for audit/retry.
- Mobile clears account-scoped SQLite data, local avatar file, SecureStore token, Zustand account data and React Query cache; confirms completion and explains that App Store/Google Play subscriptions are managed separately and not cancelled automatically.
- Guest local deletion removes the guest scope, local photo and guest identity from SecureStore.

## Remaining limitations

- Background/stored profile photo uploads strip EXIF metadata on the client via `expo-image-manipulator`; the server validates magic bytes/size but does not re-encode direct API uploads. Production should put uploads behind reviewed server-side image processing if clients other than the mobile app will call the endpoint.
- Legal retention periods, regulatory export format requirements and app-store subscription cancellation APIs must be reviewed/connected before launch.
- Remote push notification scheduling, AI provider processing and cloud sync of full diary records remain future phases.
