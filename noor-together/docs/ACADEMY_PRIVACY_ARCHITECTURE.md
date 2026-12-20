# Academy Privacy Architecture (Phase 10.2)

Authoritative audit & regression evidence: `ACADEMY_PRIVACY_AUDIT.md`.

## Data classes (updated)

| Data | Storage | Who can read |
| --- | --- | --- |
| Lesson private reflections, exercise answers | `academy_lesson_progress` (owner-scoped) | Owner only |
| Assessment answers | `academy_assessment_attempts` | Owner only |
| Journal (private default) | `academy_journal_entries`, visibility private | Owner only |
| Journal explicitly shared | visibility='shared' AND `couple_id` = current couple | Owner + current spouse; unlink resets private + null couple; re-pair edit resets to private unless explicit new share |
| Worksheet responses | `academy_worksheet_responses` | Owner; spouse reads only current-couple `visibility='shared'` via `/academy/worksheets/shared`; re-pair reports private and unlink resets |
| Story checkpoint | `academy_story_progress` (owner-scoped; server-replayed) | Owner only; spouse/third `progress:null` |
| Skill attempts / lab sessions | owner-scoped | Owner only; result flags, no partner copy; workshop private responses not exposed |
| Workshop responses | `academy_workshop_responses` | Author only unless step is shareable AND visibility='shared'; partner sees only shared response on explicit steps; unlink cancels runs |
| Shared session state | `academy_shared_sessions(+participants)` | Current couple; ids/block/revision/join flags only, no reflections/answers |
| Workshop run state | `academy_workshop_runs(+participants)` | Current couple; ids/step/status/revision/join/completion flags only; partner private responses never included |
| Sensitive-path activity (drafts) | none published; queries filter `sensitive=0` from dashboard aggregates/continue/saved/completed/enrolled/certs, search/library/recommendations/shared sessions | Owner only if later published/gated; excluded from shared surfaces |
| Downloads | `academy_downloads` | Owner only; published content validation; removed hidden |
| Realtime | `academy.*` events | ids/revision/step/status only; never bodies/titles/answers |
| Analytics | coarse `product_events` names | No bodies/answers/journal; safety-resources views never tracked |
| Admin Studio | catalog/reviews/sources only | No private learner table is selected or returned; tests assert |

## Enforced server-side rules

- Owner-scoped queries include `user_id = caller`; couple-shared queries derive couple from active
  membership and filter by that `couple_id` AND partner user id; ex-spouses/third users receive
  404/empties.
- Unlink (`dissolve`) immediately cancels shared sessions/open workshops and resets shared
  journal/worksheet rows to private with `couple_id=NULL`.
- Re-pairing can never silently re-share prior content; owner must explicitly share again while
  paired to current spouse.
- Recommendations consume only explicit preferences/enrollments/completions; never journals,
  moods, worship, messages, finances or safety activity.
- Story checkpoints derived server-side; clients cannot inject variables/finished state.
- Notifications/widgets: no Academy private data sent; daily-lesson widget provider uses public
  daily pool only (planned native kind). No new notifications added in 10.2.

## Residual limits

No E2EE; monitored/compromised device can expose local content (safety page states this). Admin
sessionStorage risk inherited. Local device cache not built (offline ledger only).
