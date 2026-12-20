# Shared Learning (Learn Together) Test Report (Phase 10.2)

## Automated two-account API coverage (`academy-mastery.test.ts`, `academy.test.ts`)

| Scenario | Expected / verified |
| --- | --- |
| Host creates invitation | 201, status `invited`, host joined, guest joined=false |
| Host tries to accept own invitation | 403 `host_cannot_accept` |
| Advance/complete before guest accepts | 409 `session_not_active` |
| Mutation without baseRevision | 400 `revision_required` |
| Guest accepts with current revision | 200, `active`, revision increments, both participants joined |
| Duplicate guest accept | Idempotent 200, revision unchanged |
| Advance with current revision | 200, block clamped, revision increments |
| Stale revision on complete | 409 `revision_conflict` |
| Complete after both joined with current revision | 200, status `completed`, shared takeaway saved |
| Actions after completion | 409 |
| Leave | 200 status `cancelled`, all participants joined=false; further advance 409 |
| Expired session | GET returns `expired: true`; accept 410 `session_expired` |
| Third user / ex-spouse | 404/403; cannot read or mutate |
| Unlink | D1 batch cancels open sessions; ex-spouse GET not 200 |
| Private reflections/answers | Never included in session DTO, realtime event (ids/revision/status only), or journal/workbook surfaces |

Realtime event `academy.session.updated` carries only session id, revision, block index; mobile
realtime now invalidates `['academy']` queries on any `academy.*` event (previous gap fixed).

## Client behaviour (`AcademySharedScreen`)

Sends `baseRevision` for accept/decline/advance/pause/resume/complete/leave; shows joined count
(“N of 2 joined”) from server state only; host sees waiting copy until guest actually accepts;
expired/cancelled state explains recovery; never fabricates presence.

## Two-device / physical limits

- Real two-device/emulator interaction, network interruption during WebSocket reconnect,
  backgrounding/kill/resume, and touch latency were **not executed** in this environment
  (no simulator/device programme). Automated multi-account API tests use independent
  authenticated user accounts and assert server-authoritative state, not visual sync.
- Account unlinking during an active session is covered at API/D1 level; device UI flow blocked.
- Large-session load/latency (1k–500k) not measured.
