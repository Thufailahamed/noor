# Testing guide

## Automated

| What | Command (from `noor-together/`) | Covers |
|---|---|---|
| API | `pnpm --filter @noor-together/api test` | auth, pairing including concurrency and idempotency, unlinking and purge, isolation, answer reveal, media access, billing webhook, admin roles, 501 contracts, realtime |
| Database | `node --test database/test/migrations.test.mjs` | migrations and seed apply, core constraints |
| Mobile | `pnpm --filter @noor-together/mobile test` | every screen has copy and a component, literal links resolve, onboarding order, notification route allow list |
| Types | `pnpm -r --filter '@noor-together/*' typecheck` | all packages |
| Lint | `pnpm exec eslint noor-together` (repository root) | |

API tests run in the Workers runtime with a local D1. No real email, store or push service is called.

## End to end

Maestro flows are in `apps/mobile/.maestro/` (`sign-up.yaml`, `tabs.yaml`). Install Maestro, run the API and a development build, then run a flow with `-e EMAIL=… -e PASSWORD=…` against local test accounts only. **These flows have not been run.**

## Not covered

- Component render tests for `packages/ui`.
- Admin UI tests.
- Android on a device or emulator. The debug APK builds (arm64); it has not been run.
- Physical devices, push delivery, Google and Apple sign-in, store purchases.
- CI: the existing workflow has not been extended for NOOR Together.

## Verified by hand on the iOS simulator (iPhone 17 Pro)

Sign-in, onboarding, invitation, acceptance, the daily question with a live reveal, the five tabs, sign out, and one preview screen. The second spouse joined and answered through the API. Admin: sign-in, overview, users and flags in a browser.

Start Metro without `CI=1`, otherwise it does not watch files and edits do not reach the app.

## Manual checklist

Register two accounts, create a space, invite, join, accept, answer the daily question from both, check the reveal, unlink, confirm the other side loses access. Repeat in dark mode, with large text, reduce motion on and the network off.
