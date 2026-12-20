# Academy Privacy Audit (Phase 10.2)

**Verdict: critical re-pair sharing leaks and checkpoint integrity gaps found and fixed; server
authorization tests pass for all known Academy data classes. Device-level confidentiality and
E2EE are not claimed.**

## Data flow audit & fixes

| Data | Finding before | Fix & enforcement |
| --- | --- | --- |
| Shared journal entry after unlink + re-pair | **P0:** editing old shared entry after pairing with a new spouse reassigned `couple_id` while keeping `visibility='shared'`, exposing old text to new spouse | `PATCH /academy/journal/:id` resets stale share to private unless owner explicitly re-shares, rejects share when unpaired, publishes only on genuine new share; unlink (`dissolve`) sets shared entries private + couple_id NULL; API regression test with A→B unlink→A+C |
| Worksheet shared response | **P0:** no spouse read path; GET didn't check couple ownership, and re-save could expose old shared answers to new spouse | GET presents visibility private if couple_id differs; PUT requires current couple for shared and sets couple_id NULL for private; new `GET /academy/worksheets/shared` returns only current couple's explicitly shared rows; unlink resets shared rows; test covers revoke and re-pair |
| Story checkpoints | Server trusted client variables/history/finished; forged completion possible (own data, integrity issue) | Replay derives all state; forged finish/invalid path 422; only owner reads; track completion once; test |
| Workshop responses | New | Private by default/owner-only; partner sees only explicit-share steps marked shared; schema + API reject sharing private steps (422); unshare immediate; run couple-scoped (outsider/re-paired 404); unlink cancels |
| Shared sessions | Host could accept for guest; advance before spouse accepted; leave left join flags | Guest-only accept, both-joined required, revision required, leave cancels + clears joins, expiry 410; DTO/event carry only ids/revision/block/status; spouse/third tests |
| Sensitive path data | Dashboard totals/enrolled included sensitive rows in some aggregate queries | Dashboard enrolled/continue/saved/completed/totals now filter `academy_learning_paths.sensitive=0`; workshop/story/journals remain owner-scoped; safety views emit no analytics |
| Worksheet/journal shared inboxes | Couple-scoped reads | Both require membership/current couple; revoked data disappears immediately; journal shared returns only partner entries |
| Downloads | Accepted any content id | Validates published content and guardAdult; owner-only; list excludes removed |
| Admin Studio | No read of private rows; new endpoints added | All new endpoints query catalog/review/source/workshop tables only; tests assert journal secret absent from overview/story detail/list |
| Analytics | Coarse events only; safety-resources untracked | New events: `academy_workshop_started`, `academy_workshop_completed`, `academy.workshop.updated` realtime (ids/status only). No response bodies/journals/answers in events/logs introduced |
| Realtime | Academy events not invalidating queries; payload safe | Added generic `academy.*` invalidation; payloads only IDs/revision/current step/status |

## Tests

`services/api/test/academy-mastery.test.ts` (14 tests) plus existing `academy.test.ts` and
`academy-immersive.test.ts` exercise spouse A, spouse B, unrelated user, third couple, unlinked
spouse and re-paired spouse; academy domain tests assert no relationship scores; full API suite
**251 tests pass** (20 files, run with 2 workers).

## Residual risks / not verified

- No E2EE; server-side authorization + TLS as per app baseline. A compromised/monitored device
  can expose local content (stated on safety page).
- Admin tokens remain in `sessionStorage` (inherited Phase 8.2 P1-06; needs httpOnly cookies).
- No real-device screenshot/screen-reader pass for privacy UI; device-level cache wiped on
  logout via existing mechanisms, but Academy-specific offline cache is not built.
- Log redaction of request bodies depends on existing platform logging; this audit did not
  perform an external log-bucket inspection.
