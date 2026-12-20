# Learn Together Architecture

Synchronized shared learning for two spouses (brief §14–15), reusing the existing Together Time
conventions: Durable Object couple channel for realtime hints, REST as the authorization and
state authority, server-side revisions for concurrency.

## Session lifecycle

`invited → active → (paused ⇄ active) → completed | cancelled`; `leave` unjoins a participant.
Stored in `academy_shared_sessions` + `academy_shared_session_participants`, 7-day expiry.
Creation requires a paired couple and a *shareable* (non-sensitive) published lesson;
sensitive lessons are refused with 400. Host auto-joins; partner joins on `accept`.

## Synchronization contract

Synchronized: session created/accepted, status changes, `currentBlock` index, `revision`,
optional mutually-agreed `sharedTakeaway` on completion. **Never synchronized:** private
reflections, exercise answers, assessment answers, journal content, audio position.

Realtime events (`academy.invitation.created`, `academy.session.updated`) carry only
`sessionId`, `lessonId`, `revision`, `currentBlock` — clients refetch over REST, where
authorization is re-checked (session's `couple_id` must match the caller's membership).

## Concurrency

`advance`/`complete` accept `baseRevision`; a stale revision returns 409 `revision_conflict`
instead of overwriting. Block index is clamped to the lesson's block range server-side.
Duplicate accepts/joins are idempotent updates.

## Expiry, departure, unlinking

Expired sessions return 410. Leaving unjoins only the caller. `dissolve()` on unlink cancels all
open shared sessions for the couple immediately. Personal progress remains owner-scoped and
inaccessible through couple endpoints after unlinking.

## Verification

API test "Journey 2": invite → third user 404 → accept → stale revision 409 → advance →
complete with takeaway; response bodies asserted free of reflection content. Unlink test asserts
session cancellation in D1.
