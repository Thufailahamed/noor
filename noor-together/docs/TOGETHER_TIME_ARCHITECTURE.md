# Together Time Architecture

## Purpose

Synchronized, lightweight couple sessions ("Together Time") — invitation, accept/decline, guided steps, optional responses, optimistic concurrency, completion, leave and restart. Uses D1 as the source of truth and the existing CoupleChannel Durable Object for wake-up hints. No timers/jobs required and no private content is broadcast.

## Session kinds (7)

`guided_conversation` (default), `daily_question` (pulls today's assigned question text for the couple date), `shared_reflection`, `appreciation`, `plan_date`, `memories`, `quiet_moment`. Each produces a title and 4 gentle steps `{ key, title, prompt, placeholder }` via `stepsFor()` in `services/api/src/routes/together.ts`.

## Schema

- `together_sessions`: `id`, `couple_id`, `kind`, `title`, `steps` JSON, `current_step`, `status` (`invited | active | completed | declined | cancelled`), `started_by`, `partner_id`, `version` (optimistic lock), `started_at`, `accepted_at`, `completed_at`, `ended_at`, `updated_at`.
- `together_session_events`: `id`, `session_id`, `user_id`, `action` (`invited | accept | decline | advance | complete | leave | restart | response`), `step`, `response` (nullable), `created_at`.

## API

| Method | Path | Notes |
|---|---|---|
| GET | `/together/sessions/active` | Current invited/active session with details (`isInviter`, `isMyTurn`, `responses`) |
| GET | `/together/sessions` | Last 12 sessions |
| POST | `/together/sessions` | `{ kind, title? }`; if an invited/active session exists returns it with `reused: true`; else creates invitation, event, analytics `together_session_started`, neutral `together` notification, realtime `together.updated` |
| GET | `/together/sessions/:id` | Reconnect/read authorized session |
| POST | `/together/sessions/:id/action` | `{ action, baseVersion?, response? }`; see state rules below |

State rules:

- `baseVersion` optional: mismatch → `409 version_conflict` ("The session moved on. Reconnecting…").
- `accept`: invited → active, only invited spouse (`partner_id`); sets `accepted_at`, increments version.
- `decline`: invited → declined, only invited spouse.
- `advance` / `complete`: only active. Optional trimmed `response` (≤1000 chars) stored as an event with current step. `complete` (or advancing from last step) → completed, `completed_at`, analytics `together_session_completed`, realtime `together.updated { completed: true }` (no response text). Otherwise increments `current_step`.
- `leave`: invited/active → cancelled.
- `restart`: allowed only when completed/declined/cancelled; creates a new invited session with same kind/title for the caller, notifies partner.
- Every action publishes realtime `together.updated` with `{ sessionId, version }` only.

Realtime notifications let the partner refetch `/together/sessions/active`; the payload contains no session prompts/responses.

## Mobile experience

`TogetherTimeScreen` (`activity-screens.tsx`):

- Hero (`CategoryCover category="marriage"`), kind chooser grid (7 kinds) + Start.
- Inviter waiting view: session title, step outline, "waiting for {name}" state, leave.
- Invitee view: inviter identity, title, step count, Accept / Decline.
- Active view: timer from `acceptedAt`, progress bar, step counter, both person labels, current step prompt card, response `TextField`, recent responses (labelled by author), Advance / Complete (sends `baseVersion` + trimmed response), Leave with confirmation dialog. On `version_conflict`, shows info toast and refreshes.
- Completed/declined view: completion art/copy, Start again (restart), Back to Connect.
- Realtime invalidation via `togetherActive`/`togetherList`; loading/error states; reduced-motion respected by shared components.

## Privacy

- Session responses are only returned to the two couple members through authorized endpoints.
- Realtime events, notifications and analytics carry ids/kinds only — never responses, prompts derived from private data, or partner text.
- `daily_question` kind uses only the couple's assigned daily question text, not answers.
- Leaving/cancelling leaves stored responses accessible only via the session list; deleting couple (unlink) is covered by existing cascade/cleanup. (Explicit per-session purge UI is a follow-up.)

## Tests

`phase41.test.ts` covers start/invite, accept by partner, advance with response, version conflict, complete, restart, and third-couple isolation. Realtime delivery relies on existing CoupleChannel infrastructure covered by realtime tests; live two-device sync is unverified.
