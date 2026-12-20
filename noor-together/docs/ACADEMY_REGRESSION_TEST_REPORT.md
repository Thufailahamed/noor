# Academy Regression Test Report (Phase 10.2)

| Area | Regression check | Result |
| --- | --- | --- |
| Existing Academy API tests | `academy.test.ts`, `academy-immersive.test.ts` updated only where stricter auth/schema required (baseRevision, valid replay choices) | Pass in full API run (251) |
| Other app server routes | Full API suite 20 files includes Phase 4/4.1/5/6/6.1/7/7.1/8/8.1/9/widgets/security tests | **251 pass** with `--maxWorkers=2`; isolated phase41 16 pass |
| Mobile navigation/copy/design/other feature tests | Full mobile suite 13 files | **63 pass**; new screens/copy/routes covered by navigation loop |
| Database migrations/seeds (all phases) | Fresh apply all migrations + 12 seeds twice, FK check, phase assertions | **14 pass** |
| Admin console build | Next.js production build + TypeScript | Pass |
| Mobile build | Expo export iOS + Android | Pass (11 MB each) |
| API bundle | Wrangler deploy dry-run | Pass (5,712.16 KiB raw / 1,111.46 KiB gzip; +74.93 KiB raw vs 10.1 baseline) |
| Virtual home / pets / widgets / Deen / Memories / Our Life | Not modified; covered by API/full suite and type packages; device widgets not run | Server regression pass; device blocked |
| Typechecks | academy, types, validation, api-client, mobile, admin, api | Pass |

## Notes

- Two tests in `test/phase41.test.ts` timed out (60s) in one unconstrained parallel full run;
  isolated rerun and throttled full run passed. No production code change was needed.
- No runtime behavior related to our changes broke other feature tests.
- Existing admin sessionStorage token risk and missing device QA are inherited, not regressions.


## Phase 10.3 verification

- Domain **39** tests, Database **14** tests, API **252** tests (20 files, `--maxWorkers=2`,
  75.57s), Mobile **64** tests all pass; typechecks (domain/api/mobile/admin/types/validation/
  api-client) pass; Admin Next build and Expo iOS+Android export pass; content validation PASS.
- No existing application feature code was modified outside Academy/domain/types/API search
  metadata; all prior-phase tests remain green.
