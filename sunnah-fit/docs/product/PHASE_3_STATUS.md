# Phase 3 status — Production authentication, onboarding, profiles and personalization

Status: **implemented and locally verified**. External Google/Apple/Resend live delivery requires the owner's credentials and native builds (documented below).

## Delivered

### Authentication
- Email sign-up/sign-in/sign-out with React Hook Form + Zod, password strength feedback, show/hide toggle, Terms/Privacy acknowledgements, inline accessible errors, autofill hints.
- 6-digit email verification (hashed HMAC codes, 10-minute expiry, 5-attempt limit, single use, resend cooldown) with paste/autofill UI and dev-only local code helper.
- Forgot/reset password with generic responses, one-time reset codes, session revocation and confirmation UI.
- Google OAuth (expo-auth-session + server `jose` JWKS verification/link, no silent email linking) and Apple Sign-In (expo-apple-authentication nonce + server JWKS verification, private relay support, first-auth name persistence) implemented; configured only when credentials are provided.
- Guest mode with unique secure local identity, isolated local scope, airtime-free exploration and natural conversion prompts.
- Centralized auth state machine: initializing, unauthenticated, guest, authenticating, pending_email_verification, authenticated, onboarding_incomplete, onboarding_completed, session_expired, reauthentication_required, account_deletion_pending, offline_authenticated, auth_error.
- Secure Expo SecureStore token storage, refresh rotation, single-flight request de-duplication, offline cached restore and startup routing.
- Local development demo auth retained behind dev/prod guards; production always rejects demo auth.

### Sessions & account security
- Active sessions list with device type/platform/last activity/current indicator/revoke; sign out everywhere.
- Password change (revokes other sessions), email change (reauth + verification code), security event audit log without secrets.
- One-time 15-minute data export; account deletion with reauth, R2 media cleanup, cascade DB cleanup, retry-safe records and local cache cleanup.
- Private R2 profile media (magic-byte validation, 2 MB cap, 512×512 re-encode without EXIF, authenticated read, replace/delete cleanup).

### Database
- Migration `0001_phase3_auth_personalization.sql`: 14 new normalized tables, additive columns on sessions/verifications/profiles/preferences/onboarding/goals/Islamic tables; versions/indexes/constraints. Verified on fresh D1 and existing Phase 1 local D1 without data loss.

### Onboarding
- Configurable adaptive engine in `@sunnahfit/personalization`; 14 default screens / 15 with Ramadan; conditional branching, backward navigation, skip optional, resume after interruption, recalculated flow on earlier answer changes.
- Premium Phase 2 design preserved: photography hero/gallery, illustrated goal cards, equipment grid conflict resolution, height/weight rulers, weekly day selector, custom duration/currency, allergens/disliked ingredients, Islamic optional toggles, Ramadan focus/periods/non-fasting days, constraints, daily routine (midnight-safe), notification permission flow, personalized summary with per-section edit links and optional premium preview card.
- Per-step answers persisted locally + `onboarding_answers`; completion applies profile/goals normalized preference tables server-side.

### Personalization & dashboard
- `@sunnahfit/personalization` deterministic functions for dashboard config, workout/meal filtering, cuisine ordering, availability/Ramadan config, visible sections, missing profile/completion, canonical unit conversion, constraints.
- Home dashboard uses actual profile/preferred name, units, goal, schedule, cuisines, prayer visibility, Ramadan mode, weight/automated-target hiding, empty first-day state for new users and guest save-progress banner. No fabricated records for new accounts.
- Profile screen shows real avatar/preferred name/goal/completion/statistics/preferences links; profile edit includes photo gallery/camera/remove, fields and unsaved-change warning.

### Guest conversion & sync
- Guest data preview, confirmation dialog, existing-account merge confirmation, server idempotency, preserved timestamps/IDs, duplicate prevention, conflict reporting, offline queue/retry and local scope transfer/deletion only after server confirmation.
- Account-scoped SQLite domain tables, scoped KV and scoped sync queue with backoff; preference/profile/onboarding/meal/hydration/weight sync and offline queue. React Query keys/cache cleared on account switch.

### Consent, privacy & analytics
- `user_consents` recording/versioning; privacy & data screen with export/delete; default-off analytics consent, strict event/property allow-list and scrubbing; sensitive data excluded from logs, analytics, exports and AI provider calls.
- Overview analytics events implemented via local queue (no provider connected).

## Verification executed

| Check | Result |
| --- | --- |
| `pnpm typecheck` | 15/15 workspace projects pass |
| `pnpm lint` | 0 errors, 0 warnings |
| `pnpm test` | 12 turbo test tasks pass: API 40 tests (25 baseline + 15 Phase 3 workerd/D1), personalization 14, mobile 35 (includes Phase 3 auth/analytics/sync tests), plus existing package suites |
| `pnpm build:mobile` | Expo iOS + Android Hermes export succeeds (10 MB bundles) |
| `pnpm build:api` | Wrangler dry-run bundle succeeds (1502 KiB / 270 KiB gzip) |
| `pnpm build:admin` | Next.js production build succeeds |
| Fresh D1 migrations | `0000` + `0001` applied during API test suite |
| Existing local D1 migration | `0001` applied to existing `.wrangler/state` DB (66 commands); 25 meals + 1 demo user preserved |

## Not externally verified (requires your credentials/builds)

- Google OAuth live flow (needs Google Cloud client IDs/secret + dev build); unconfigured API returns `501`.
- Sign in with Apple live flow (needs Apple Developer account/entitlement + signed iOS build); unconfigured API returns `501`.
- Resend live email delivery (needs Resend API key and verified sending domain); local dev provider works and is tested.
- Physical device camera/notification permission dialogs and native photo crop.
- Maestro smoke flow (`.maestro/smoke.yaml`) still references the old 25-step onboarding; update and run against the new adaptive flow before release.

## Remaining limitations

- Full offline diary sync is partial: meal create, hydration create, weight create send remotely; workout session remote sync is deferred, and local-first domain records are not automatically pulled down to a brand-new device.
- No background token refresh timer; expired sessions recover at next validation/startup.
- Reminder scheduling/push delivery is not connected (preferences + permission only).
- `docs/development/ENVIRONMENT.md`/older Phase 1 status docs still describe Phase 1 gaps; see this file for Phase 3.
- Profile photo EXIF stripping happens client-side via re-encoding; the server validates magic bytes/size/ownership but does not re-encode direct non-mobile uploads.
- AI, billing and accurate prayer calculations remain honest future phases (mock/demonstration/501 responses).
