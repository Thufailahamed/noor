# Phase 8.2 Feature Audit Registry

Stage-A audit of Phases 6–8.1 (snapshot 2026-12-19). Statuses per §4. “Verified” = automated
tests in this repo pass for that surface at audit time; device verification is called out
separately where absent. Full defect detail: PHASE_8_2_DEFECT_REGISTRY.md.

Totals: **305 manifest screens** audited (home 6, connect 63, play 10, deen 59, memories 49,
future 69, widgets 5, learn 8, ai 7, rewards 6, notifications 5, store 8, settings 10).
Baseline tests: 372 pass. After 8.2 fixes: 372 pass (see BUILD_VERIFICATION_REPORT.md).

## Our Deen (Phase 6/6.1) — 59 screens, `routes/deen*.ts` (245 endpoints), migrations 0021+0022

| Feature | Status | UI | Backend | Sync/Offline | Privacy | Tests | Known defects → 8.2 action |
|---|---|---|---|---|---|---|---|
| Quran reader/search/bookmarks/positions | Implemented and functional | Cards layout only | Complete (114/6236 verified) | Sync via account APIs; no offline cache | Private by default ✓ | deen pkg + API | Basmalah inline → **split field + heading (fixed)**; prefs write-only (open); no juz/page UI (open) |
| Quran audio + reciters | Blocked (config) | Honest unavailable notice | Provider sound when configured | No downloads | n/a | API mapping tests | No QF credentials/seeded reciters → available:false (P1-07 open) |
| Shared Quran goals/listening/reading | Implemented and functional (API) | ✓ | Optimistic versions, drift protocol | Realtime hints | Opt-in sharing ✓ | API suites | Two-device device test Blocked |
| Prayer times/Qibla/journal | Implemented and functional | ✓ (static dial) | adhan-js, fixtures pass | Records server-private | Forced private ✓ | deen pkg fixtures | UTC-today mobile bug **fixed**; no compass/location (open); copy P3 |
| Dua library/journal/spouse duas | Implemented and functional | ✓ | Catalog correct; daily paths defective → **fixed** | No offline packs | Explicit share ✓ | API suites | Export broken → **fixed (file share)**; scholarly pending (P1-08) |
| Dhikr/Tasbih | Partially implemented | Counter in-memory | Sessions API exists | — | ✓ | API suites | Persistence/search gaps (open P2/P3) |
| Ramadan dashboard/calendar/fasting/meals | Implemented and functional | ✓ | Dates converter-based ✓ | Reminders hourly | Private fasting ✓ | API suites | Daily-dua label **fixed**; offline partial (open) |
| Ramadan Journey/home/kitchen/last-ten/Eid | Implemented but defective (governance) | ✓ | Editorial gate vs scholarly policy | — | ✓ | API suites | Policy inconsistency (P1-08 open); helper P3s |
| Learning/marriage lessons/activities | Partially implemented | ✓ | Admin publish ignored classification → **fixed** | — | Shared reflections write-only | API suites | Partner-read UI missing (open) |
| Pilgrimage/Hajj-Umrah/Charity/Zakat | Partially implemented (planners) | ✓ | User-data only, no fiqh published ✓ | “Offline-friendly” overstated | Amounts private ✓ | API suites | Shared Zakat drafts not displayed (open) |
| Reflections/discovery/garden/journey/letters/immersion | Implemented and functional | ✓ | Scopes existed for garden/journey? No → **scopes added** | — | Revocation now covers all | API suites | Garden/journey revocation **fixed** |

## Our Memories + Creative Studio (Phase 7/7.1) — 49 + creative screens, migrations 0023+0024

| Feature | Status | UI | Backend | Sync/Offline | Privacy | Tests | Known defects → 8.2 action |
|---|---|---|---|---|---|---|---|
| Dashboard/timeline/albums/search | Implemented and functional | Editorial ✓ | Cursor pagination server-side | No binary queue | Private-by-default ✓ | phase7 suites | Mobile first-60 cap → **Load more (fixed)** |
| Media pipeline (upload/quota/variants) | Implemented but defective | Picker flows ✓ | Magic bytes, dedupe, quotas ✓ | Whole-file only | Bearer private streaming ✓ | phase7 suites | Metadata claim **fixed**; variant delta **fixed**; no resume (open) |
| Gallery/viewer | Partially implemented | Grid ✓, viewer ✓ | ✓ | No cache | ✓ | Mobile tests | Pagination **fixed**; batch download caps (disclosed) |
| Scrapbooks (legacy editor+reader) | Implemented and functional | ✓ real editor | Leases/conflicts ✓ | Drafts ✓ | ✓ | API suites | Text-PDF label **fixed**; duplicate export UX (open) |
| Creative Studio editor/templates | Implemented but defective | Sheets/tools ✓ | Documents/versions ✓ | Drafts+autosave (undo gap) | ✓ | creative suites | PNG **fixed**, selection leak **fixed**, Decrease **fixed**; adjustments invisible (open) |
| Memory films (legacy + Creative) | Placeholder-equivalent for MP4 | Static preview | JSON real; MP4 job stalls | — | ✓ | API suites | MP4 end-to-end missing (P1-09 open) |
| Capsules/anniversary/recap/keepsakes/frames/garden | Implemented and functional | ✓ | Server-gated opens ✓ | — | Surprises private ✓ | API suites | No-op chips P3 (open) |
| Print/export (Creative PDF) | Implemented and functional | ✓ | Device JPEG → server PDF ✓ | — | Private files ✓ | API suites | Selection leak fixed under editor exports |

## Our Life + Intelligent Life (Phase 8/8.1) — 69 future screens, migrations 0025+0026

| Feature | Status | UI | Backend | Sync/Offline | Privacy | Tests | Known defects → 8.2 action |
|---|---|---|---|---|---|---|---|
| Calendar (share/invite/ICS) | Implemented but defective → **P0 fixed** | ✓ | Authorized reader ✓ | Realtime hints | Revocation was broken → **fixed** | life suites | Add dedicated regression test (recommended) |
| Daily Planner/briefing/review/autopilot | Implemented and functional | ✓ | Deterministic engine ✓ | — | Counts-only notifications ✓ | phase81 suites | Tick thresholds **fixed** |
| Tasks/household/routines/inventory | Implemented and functional | ✓ | CRUD+sync receipts ✓ | Sync queue (shopping only mobile) | ✓ | life suites | Maintenance ownerId unvalidated (P2 open) |
| Shopping + Shopping Mode + pantry | Implemented but defective → **fixed offline paths** | One-hand mode ✓ | addShoppingItemCore ✓ | Queue+cache ✓ | ✓ | sync tests | Quick-add discard **fixed**; conflict loop **fixed**; grocery totals P2 open |
| Meals/recipes/cooking/grocery | Partially implemented | ✓ | Recipes real; prices absent | — | ✓ | life suites | Grocery estimate ≈0; pantry overwrite P2 open |
| Finances/budgets/splits/reports | Implemented but defective → **fixed aggregation** | ✓ (÷100 displays P3) | Integer ledger ✓ | Drafts wording | Shared/private filters ✓ | phase8 suites | Mixed-currency **fixed**; relabel **fixed**; spouse-edit policy open |
| Savings/forecast/scenarios/simulator/calculators | Implemented and functional | Bar was hardcoded → **fixed** | Calculators real, zero-return default ✓ | — | Private by default ✓ | life suites | Raw-minor/JSON UX P3 open |
| Dreams/travel/dates/projects | Implemented and functional | Procedural board (not full canvas) | Templates/deps ✓ | — | Private aspirations ✓ | life suites | Canvas-parity gap documented |
| Documents/Family/Decisions | Partially implemented | Metadata forms | Vault server ✓ | — | Owner-only edit ✓ | life suites | Mobile attach/download missing (P2 open) |
| Automation Studio/engine | Implemented but defective → **tick fixed** | Builder stub (mobile) | Permissions/idempotency ✓ | Outbox cron | Scope checks ✓ | phase81 suites | Builder stub, chaining, stuck states (P2 open) |
| Recommendations/inbox/search | Implemented and functional | ✓ | Deterministic, authorized-only ✓ | — | No private-message analysis ✓ | suites | Suggestion-stub actions P3 open |

## Platform

| Feature | Status | Notes |
|---|---|---|
| Auth/session/pairing/unlink | Tested (API) | Strong; push-token revocation **fixed** (P1-05); queued-push residual P2 |
| Navigation (305 screens) | Tested | safeRoute query bug **fixed**; paired gate client-side open P2 |
| Themes (Azure/Blossom × light/dark) | Tested (contrast) | Spec hexes aligned; auto-role inference **fixed**; device visual verification Blocked |
| Realtime DO | Tested (API) | Content-free hints; socket lingering after logout P2 residual |
| Notifications | Partially implemented | Neutral copy ✓; show_previews ignored; no dead-token pruning |
| Admin console | Partially implemented | Server permit ✓; sessionStorage tokens P1-06 open; 7 planned sections labelled |
| Widgets/Learn/AI/Store (29 screens) | Placeholder (honest) | ComingSoon/disabled/501 — labelled, surfaced in Profile (P2) |

## Sign-off rule

Nothing above is marked “Production candidate”: every module carries at least one open
P1/P2 or a Blocked device-verification item (see PHASE_9_READINESS_REPORT.md).
