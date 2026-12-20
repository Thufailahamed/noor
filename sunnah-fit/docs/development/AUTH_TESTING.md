# Authentication and Phase 3 testing

All tests use local resources, synthetic test accounts and the dev email provider. **No real emails are sent and no Google/Apple/Resend production accounts were created or verified.**

## Commands (run from `sunnah-fit/`)

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build:mobile
pnpm build:api
```

Environment note: if the global pnpm shim is unavailable, invoke the cached pnpm binary directly (`node ~/.cache/node/corepack/v1/pnpm/11.21.0/bin/pnpm.cjs <script>`) or place a wrapper on `PATH`.

## Automated coverage

### API integration (workerd + real D1 migrations + seed)

`apps/api/test/api.test.ts` (25 baseline tests) + `apps/api/test/phase3.test.ts` (15 tests):
- sign-up, duplicate email, validation errors, 6-digit verification, expiry (DB time override), 5-attempt lockout (`429`), code reuse rejection, resend cooldown, generic forgot-password, reset password, session revocation on reset, old password rejection, new password login, used reset code rejection
- transaction email template rendering/brand checks/no secret leaks
- multiple sessions/devices, session list redaction, refresh token rotation (old token `401`), revoke single session, cross-account session revoke `404`, sign-out-all, unauthenticated `401`
- password change + email change with reauthentication + verification code
- security event metadata contains no email/password/token
- preference section persistence and cross-account isolation (fitness/nutrition/prayer/ramadan/global), validation `422`, ramadan mode disable preserving focus preferences
- onboarding PATCH step/answers, resume `currentStepId`, completion idempotency, normalized preferences applied, empty dashboard for new account
- guest migration fresh transfer/timestamps/idempotent replay/merge confirmation/conflict reporting
- profile avatar upload (magic bytes validation, 2MB limit), private GET, cross-account `404`, delete; export one-time short-lived grant, no secrets, replay rejected; account deletion reauth, cascade cleanup, media deletion, deletion request completion
- production demo auth block, missing OAuth credentials return `501 OAUTH_NOT_CONFIGURED`

### Personalization package (`packages/personalization/test`)

14 tests: adaptive flow 14/15 steps, conditional Ramadan step, resume after hidden step, validation/minors, equipment conflict normalization, home/equipment workout filtering, cuisine/meal priority, prayer/weight card hiding, Ramadan on/off preservation, no-workout period handling, professional/minor guardrails, imperial↔metric canonical conversion, missing profile completion, empty-profile fallback, guest transfer summary.

### Mobile (`apps/mobile/test`)

35 tests across persistence, services and `phase3.test.ts`:
- auth state machine all lifecycle states, guest/offline/OAuth-unverified/demo, routing decisions (first-time, guest incomplete/complete, pending verification, expired, initializing)
- sanitized persisted auth descriptors (never tokens), onboarding flow version/currentStepId, new personalization fields on completion
- server hydration mapping for profile/preferences/onboarding/normalized sections
- analytics consent gating, property allow-list dropping email/name/religious/health/allergy/token fields, bucket functions
- sync operation scope filtering (no cross-account uploads)
- existing sync queue exponential backoff and dedupe tests

### Migration verification

- Fresh D1: workerd test suite applies `0000` + `0001` successfully.
- Existing Phase 1 local D1 (`.wrangler/state`, 25 seeded meals / 1 demo user): `wrangler d1 migrations apply DB --local` applied `0001_phase3_auth_personalization.sql` (66 commands) with existing rows preserved and new tables/columns present.
- Mobile SQLite migration (`localDb.ts`) adds scopes/rebuilds unique constraints non-destructively for existing installs.

## Manual local development testing (no external credentials required)

1. Start API: `pnpm dev:api` (uses `EMAIL_PROVIDER=dev` default).
2. Start mobile: `pnpm dev:mobile` — or use an iOS/Android dev build for native modules.
3. **Guest flow:** Welcome → Continue as guest → complete onboarding → Start my journey → Home (empty-state card, no fake history) → log meal/water → restart app → guest session and data restored.
4. **Email flow:** Sign up → note local dev code helper → verify email → onboarding → profile edit/photo → sign out → sign in → dashboard/profile restored. Forgot password → dev reset code → reset → all sessions invalidated → sign in with new password.
5. **Guest conversion:** Guest with logged records → Home guest banner → Create account → confirm transfer dialog (and merge confirmation if account has existing data) → records appear and guest scope is removed.
6. **Account isolation:** create two email accounts, save different preferences/meals, sign out and in between; verify profiles/dashboard never cross.
7. **Account deletion:** disposable local account → Delete account → reauth → confirmation → old session invalid and data removed.
8. **Offline:** stop API after sign-in, change preferences/log water; verify local save; restart API and Home mount flushes queue (`GET /api/v1/sync/status`).

## Not verified / requires external setup

- Google OAuth live consent screen, account chooser and token exchange (needs Google Cloud client credentials + dev build).
- Sign in with Apple live authorization, private relay and Apple capability (needs Apple Developer account + signed iOS build).
- Resend live delivery/domain verification (needs Resend API key/domain).
- Physical camera capture / notification permission flows on a physical device.
- Maestro smoke flow was written for the older 25-step onboarding labels; update/re-run the committed flow for the new adaptive onboarding before release.
