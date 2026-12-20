# Mutual Reveal Security

## Goal

A spouse's answer must never reach the other spouse's device, API response, WebSocket event, notification, log, cache or analytics row before the server authorizes a mutual reveal (both spouses have submitted non-withdrawn answers).

## Enforcement points

1. **Single answer-reading query** — `dailySelect` in `services/api/src/routes/connect.ts`. It reads:
   ```sql
   CASE WHEN d.revealed_at IS NOT NULL AND mine.id IS NOT NULL AND theirs.id IS NOT NULL
        THEN theirs.body END AS partner_body
   ```
   Unless the reader has their own answer, the partner has an answer, and the reveal event exists, `partner_body` is SQL `NULL`. No request parameter or client change can alter this.
2. **Authorized reveal transaction** — on the second answer insert, the server runs a conditional update:
   ```sql
   UPDATE daily_questions SET revealed_at=?
   WHERE id=? AND revealed_at IS NULL
     AND (SELECT COUNT(*) FROM question_answers WHERE daily_question_id=? AND withdrawn_at IS NULL)=2
   ```
   Only the request whose update changes a row writes `answer_reveal_events` (unique per daily question), awards the deduplicated reward and publishes `question.revealed`. Concurrent submissions are safe: both answers succeed, exactly one reveal row and one reward exist (covered by the concurrency test).
3. **Reaction/follow-up gates** — reactions and follow-ups check `revealed_at IS NOT NULL` and return `403 not_revealed` before reveal.
4. **History** — uses the same redacted query.
5. **Extra questions** — `question_assignment_answers` are returned with `CASE WHEN mine.id IS NOT NULL AND theirs.id IS NOT NULL THEN theirs.body END`; no reveal body is sent to the partner before both answer.
6. **Draft privacy** — drafts are joined only for the current user (`draft.user_id=?1`); never selected for the spouse.
7. **Overview** — `GET /connection/overview` only exposes `daily` through `loadDaily`, which applies the same redaction.
8. **Export** — `GET /privacy/export` exports only the requesting user's authored answer rows; the spouse's answer is never included.
9. **Notifications** — `partner_answer` and `answers_ready` use neutral lock-screen text ("Something new to see" / "Both answers are ready"); answer bodies never enter notification rows, push payloads or logs. Request logging records only method, path, status and duration.
10. **Realtime** — events contain ids and flags only (`{ dailyId }`). No answer content is broadcast. Clients refetch the authorized REST view.
11. **Analytics** — `question_answered`, `mutual_reveal_completed` and `daily_activity_completed` carry only event name, user id, couple id and timestamp. No answer text, length, or question id is sent to analytics.

## Editing, withdrawing and skipping semantics

| Action | Allowed window | Effect |
|---|---|---|
| Save draft | Any time before reveal | Private row upserted; spouse cannot read it |
| Edit answer (`PUT /answers/:dailyId`) | After own submit, before reveal | Updates own body; clears own draft; publishes `answer.updated` hint |
| Withdraw (`DELETE /answers/:dailyId`) | Before reveal | Deletes own answer; publish `answer.withdrawn`; user can submit again |
| Skip / replace | Before reveal | Server clears both answers, drafts, reactions and reveal events for that daily row, records old question as seen (`skipped`), assigns a new question; no penalty |
| Edit/withdraw after reveal | Not allowed | `409 already_revealed` |
| Skip after reveal | Not allowed | `409 already_revealed` |

A spouse who has answered first sees only `{ answered: true, body: null }` for the partner. A spouse who arrives second sees "partner answered; write yours to open both" without content.

## Caching and device state

- Shared content is held in memory (`queryClient` in `apps/mobile/src/lib/api.ts`); it is cleared on sign-out and on `couple.dissolved`. No relationship content is persisted to unencrypted device storage.
- Drafts stored server-side are private per user; local drafts live only in the memory query cache.
- The message outbox (SecureStore) stores only outgoing message text/media ids scoped by user and couple, cleared after delivery.
- Media uses authorized `GET /media/:id` with membership checks and `cache-control: private, no-store`; there are no public URLs.

## Tests covering this boundary

`services/api/test/connection.test.ts`:
- hidden partner answer across `/questions/daily`, `/questions/history`, `/privacy/export` before second answer;
- concurrent `Promise.all` submissions produce exactly one reveal event and one reward;
- reaction/follow-up before reveal returns `403`;
- edit/withdraw before reveal succeed; after reveal return `409`;
- third couple cannot answer, react or read (404 / empty);
- draft text isolated from spouse and from overview;
- skip clears draft/answer and never repeats the skipped question.
