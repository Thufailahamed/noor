# Academy Automated Test Report (Phase 10.3)

Environment: macOS local, Node v24.16.0; commands run via package-local binaries (pnpm shim in this
environment pointed to a missing global binary).

| Suite / check | Result |
| --- | --- |
| Domain (`@noor-together/academy`, 3 files) | **39 tests passed** (was 38; added 20-path theme/dark-light/contrast assertions; all 20 courses/170 lessons validation) |
| Domain typecheck | Pass |
| Database suite (`node --test noor-together/database/test/migrations.test.mjs`) | **14 tests passed** (all migrations + seeds twice, FK clean; updated counts 20 courses/15 published/40 draft lessons etc.) |
| API integration full (`vitest run --maxWorkers=2`, 20 files) | **252 tests passed** (was 251; new full-curriculum test walks all 15 published courses / 130 lessons / knowledge checks) in ~75.6s |
| Focused Academy API tests (3 files) | **39 tests passed** (academy 13 + immersive 11 + mastery 15) |
| API typecheck | Pass |
| Mobile tests (13 files) | **64 tests passed** (was 63; new path-theme/editorial UI component assertion; 63→64) |
| Mobile typecheck | Pass |
| Types / validation / api-client / admin typechecks | Pass |
| Admin Next production build | Pass (compiled, TypeScript, 3 routes) |
| Expo export iOS + Android | Pass; **12 MB Hermes bundle each** (was 11 MB after added curriculum/UI code) |
| Content validation script | PASS — 0 errors, 16 expected draft warnings, 32 branch reports; counts 20/15/5 courses, 170/130/40 lessons, 26 scenarios, 40 daily, 18 programs, 23 worksheets |
| API Wrangler dry-run | Pass; **5,873.94 KiB raw / 1,156.62 KiB gzip** |

## New verification coverage

- `every published course, module, lesson, knowledge check and draft gate works end-to-end`: lists
  20 paths, verifies 15 published paths have ≥1 course and draft paths 0, loads all 15 courses and
  130 lessons, asserts titles/objectives/block kinds/reflection/activity/sources, enrolls each
  course, grades correct MCQ+T/F on first lesson, checks 26 scenarios/23 worksheets/18 programs
  (13 published)/130 library lessons/daily lesson, and confirms draft review-gated course 404.
- Domain: all 39 tests incl. path theme completeness/contrast, catalog validation, narrative
  branch coverage/replay, workshops.
- Mobile: manifest/copy/navigation integrity (new screens + themes), editorial component presence.

## Not covered / blocked

No native device/emulator or screenshot/E2E UI automation, screen-reader/RTL/large-text/gesture
device verification, physical two-device sync, offline airplane mode, load/soak, or FPS/memory/
battery profiling. External scholarly/professional reviews are human gates.
