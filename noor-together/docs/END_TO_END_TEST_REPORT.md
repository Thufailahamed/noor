# End-to-End Test Report (Phase 8.2)

The 14 journeys in §70 were assessed against (a) automated API/integration suites and
(b) code-path audit. **No two-device or simulator end-to-end run was performed in 8.2**
(no devices/credentials in env). Statuses below are therefore *Blocked* for device-level
verification even where API-level coverage exists — do not read them as passed journeys.

| # | Journey | API-level coverage | Device E2E | Notes |
| --- | --- | --- | --- | --- |
| 1 | Islamic connection (goal → invite → sync listen → reconnect) | deen/deen-v2 suites pass | **Blocked** | Audio needs QF credentials (P1-07); drift protocol API-tested only |
| 2 | Ramadan planning (prefs → Quran plan → iftar meal → groceries → reminder) | deen-ramadan suites pass | **Blocked** | Reminder dispatch hourly (disclosed) |
| 3 | Dua for spouse (create → share → revoke) | deen suites incl. sharing revocation pass | **Blocked** | Garden/journey scopes added in 8.2 (untested on device) |
| 4 | Shared memory (upload → album → spouse device → privacy) | phase7 media/isolation suites pass | **Blocked** | Whole-file uploads; no resume |
| 5 | Creative Studio (create → edit → undo → draft → reopen → export) | creative suites pass; PNG/selection/Decrease fixed 8.2 | **Blocked** | MP4 export unavailable (P1-09); adjustments invisible in renderer |
| 6 | Anniversary (plan → private surprise → verify privacy) | celebrations suites pass; surprises forced private server-side | **Blocked** | — |
| 7 | Household planning (event → invite → tasks sync) | life-calendar/life suites pass; **P0 revocation fixed 8.2** | **Blocked** | Regression test for revocation should be added (see below) |
| 8 | Grocery collaboration (meal → ingredients → list → 2-device → offline) | life suites + sync receipts pass; offline create fixed 8.2 | **Blocked** | Grocery totals ignore quantities (P2) |
| 9 | Shared financial planning (budget → expenses → splits → goal) | phase8 suite passes; currency fixes 8.2 | **Blocked** | Mixed-currency now excluded+reported |
| 10 | Future aspirations (dream board → savings link → milestones → home) | life suites pass | **Blocked** | Dream board uses procedural controls, not full canvas |
| 11 | Life automation (rule → simulate → enable → trigger → idempotent → revoke) | phase81 suite passes; tick P1s fixed 8.2 | **Blocked** | Chaining/confirmation gaps remain P2 |
| 12 | Major project (moving template → milestones → tasks → budget) | life-projects suites pass | **Blocked** | — |
| 13 | Privacy & unlinking (private+shared → unlink → access revoked) | pairing/isolation suites pass (unlink immediacy tested) | **Blocked** | Queued-push residual P2 |
| 14 | Offline recovery (offline ops → restart → reconnect → no duplicates) | sync receipt/idempotency API tests pass | **Blocked** | Shopping-only mobile queue; restart test needed |

Existing Maestro flows: `apps/mobile/.maestro/` has 2 manual flows (tabs, sign-up) requiring
env credentials — not run in 8.2.

## Recommended immediate additions (no new frameworks)

1. API regression test: calendar share-revoke then spouse GET event/ICS/search (P0-01).
2. API test: tick emits bill event only within threshold day (seed rule daysBefore=3, bill
   due in 10d vs 2d) and shared recurring_schedule fires for shared rule.
3. API test: mixed-currency overview excludes other currency + reports it.
4. Device runs of journeys 1,5,8,14 when hardware exists (priority order).
