# Academy Testing Guide

Run from the repo root (`/Users/thufailahamed/Downloads/noor`) with `corepack pnpm`:

| Suite | Command | Covers |
| --- | --- | --- |
| Domain engine | `pnpm --filter @noor-together/academy run test` | Catalog invariants (20 paths/5 courses/50 lessons/100 checks), block validation, exercise grading, assessment + certificates, scenario branching, recommendations/search/daily/programs |
| Database | `node --test noor-together/database/test/migrations.test.mjs` | 0028 applies, seed counts, publication triggers, privacy CHECKs, double-apply, FK check (all phases) |
| API integration | `pnpm --filter @noor-together/api exec vitest run test/academy.test.ts` | Journeys 1, 2, 3, 5, 8 (pattern), 10; journal sharing; admin gate (Journey 7 pattern); unlink cancellation |
| Mobile | `pnpm --filter @noor-together/mobile exec vitest run` | Manifest/components for all Academy screens, live flags, couple gating, navigation/copy integrity |
| Typecheck | `pnpm --filter @noor-together/{academy,api,mobile,types,validation,widgets} run typecheck` | Cross-package contracts |
| Build | `pnpm --filter @noor-together/api run build` (Wrangler dry-run), `pnpm --filter @noor-together/admin run build` | Worker bundle + admin production build |

## Journey coverage map (brief §57)

1. Individual learning — API test (enroll → progress → spouse/third isolation → resume).
2. Learn Together — API test (invite/accept/stale-revision 409/advance/complete).
3. Scenario — API + domain tests (branching, explanations, private reflection path).
4. Financial lesson → budget planner — **UI link only** (explicit confirmation navigates to
   `/future/finances`); creating a goal there is the existing Our Life flow, tested in Phase 8.
5. Guided program — API test (enroll/complete/skip/pause/resume).
6. Offline — download registration API test; device offline runs Blocked (no device programme).
7. Publication — API admin test (draft → blocked → review → publish → learner-visible).
8. Private learning — journal/reflection/safety tests (spouse/third/admin isolation, no analytics).
9. Correction — admin correct endpoint exists; version-bump + re-review asserted at API level in
   code review (endpoint covered by typecheck; full journey test is Phase 10.1).
10. Certificate — API test (403 early → issue → export → other-user 404).

## Not covered (stated, not hidden)

Device/simulator runs, two-device realtime, screenshots, screen-reader passes, load tests.
See `ACADEMY_VISUAL_REGRESSION_REPORT.md`.


## Phase 10.2 verification commands (local binaries)

```
node_modules/.bin/tsx noor-together/scripts/validate-academy-content.mts
cd noor-together/packages/academy && ./node_modules/.bin/vitest run
node --test noor-together/database/test/migrations.test.mjs
cd noor-together/services/api && ./node_modules/.bin/vitest run --maxWorkers=2
cd noor-together/apps/mobile && ./node_modules/.bin/vitest run
cd noor-together/apps/admin && ./node_modules/.bin/next build
```

Current recorded results: domain 38, database 14, API 251 (20 files), mobile 63; content
validation PASS (0 errors, 16 expected draft warnings, 87/87 choices reachable); admin build,
Expo iOS+Android export and Wrangler dry-run pass. See `ACADEMY_AUTOMATED_TEST_REPORT.md`.
