# Shared Quran sessions (listening + reading)

Two voluntary shared experiences that synchronise only what is needed; neither ranks religious progress nor treats one spouse's reading as the other's completion.

## 1. Synchronized Quran listening (extended)

Existing Phase 6 tables/API (`quran_listening_sessions`) extended with:

- `environment_key` (default `moonlit-courtyard`), validated against published `deen_immersion_environments` at create and in the new `environment` action.
- `ListeningSessionDto.environmentKey` returned to both participants.
- `action: 'environment'` updates the shared environment and publishes `deen.session.updated` with ids only. Stale `baseVersion` still returns 409.
- Mobile `ListenScreen` now has: shared environment selector, compact environment backdrop, verified passage around current ayah, independent translation toggle and Arabic font size, local device volume controls, buffering indicator, invite lobby, accept/decline, pause/resume/next/previous, leave (pauses session) and end; explicit reconnect banner on query errors.
- Audio continues to stream directly per device from the licensed source.

## 2. Shared Quran reading sessions (new)

Tables:
- `quran_reading_sessions`: `id`, `couple_id`, `surah`, `ayah_from`, `ayah_to`, `title`, `status` (`invited|active|paused|completed|declined|cancelled`), `started_by`, `partner_id`, `version`, timestamps.
- `quran_reading_session_positions`: per-session per-user `ayah` + `share_position` flag. Private by default.

Routes (all require active couple membership):

| Method | Path | Notes |
|---|---|---|
| GET | `/api/v1/deen/quran/reading-sessions/active` | Current open session with my position and *only* partner positions where `share_position=1`. |
| GET | `/api/v1/deen/quran/reading-sessions/history` | Completed/declined/cancelled sessions. |
| POST | `/api/v1/deen/quran/reading-sessions` | Invite spouse (`surah`, optional range/title). Reuses an existing open session. |
| GET | `/api/v1/deen/quran/reading-sessions/:id` | Reconnect. |
| POST | `/api/v1/deen/quran/reading-sessions/:id/action` | `accept` (invitee only), `decline`, `pause`, `resume`, `complete`, `cancel`; optimistic `baseVersion`; 409 conflict. |
| PUT | `/api/v1/deen/quran/reading-sessions/:id/position` | Save own ayah and optional `sharePosition`; validates ayah inside the chosen passage. |

Rules:
- Positions are independent; both people read at their own speed.
- Partner position is visible only if the partner explicitly set `sharePosition=true`; turning it off hides it immediately.
- Shared sessions never write `quran_reading_log`, bookmarks, reflections or personal positions; personal reading history remains private.
- Completing/leaving a session does not mark any Quran portion complete for either spouse.
- Realtime events reuse `deen.session.*` with ids/status only.

Mobile screen `/deen/shared-reading` (`shared-reading.tsx`) implements invite form, lobby, accept/decline, independent reading list with tap-to-save-place, share toggle, partner place card, pause/resume/end/cancel, translation selector, private bookmark/reflection shortcut and privacy notices. Realtime invalidation refreshes on `deen.*` events; polling every 5s handles reconnect.

## Verification and gaps

API tests in `services/api/test/deen-v2.test.ts` cover invitation/lobby, role checks, cross-couple 404, stale versions, private-by-default positions, opt-in share and revocation, completion/history, no reading-log creation and listening environment updates. Two-device audio playback and realtime delivery were not device-tested; audio credentials are absent.
