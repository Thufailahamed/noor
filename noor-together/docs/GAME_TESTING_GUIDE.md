# Game testing guide

Run the engine Vitest suite, the API Vitest suite (local loopback worker required), mobile Vitest suite and database migration tests. Current results: 52 engine tests, 115 API tests, 33 mobile tests and six database tests passed. Engine, API, mobile and admin typechecks, Worker dry-run, iOS/Android Expo exports and admin Next production build passed.

The iPhone 17 Pro native sweep captured 26 active boards. A dedicated QA fixture test verified a real accepted action on each of the 23 newly implemented games across two runs; the three adjusted control tests passed. Screenshots and sequence evidence are stored under docs/screenshots/phase-5-1/. See the Phase 5.1 report for remaining full native playthroughs, device network recovery, audio and accessibility checks.
