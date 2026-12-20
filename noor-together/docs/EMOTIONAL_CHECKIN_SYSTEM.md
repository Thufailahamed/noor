# Emotional Check-in System

## Moods and support preferences

Sixteen original moods with original SVG illustrations (`MoodArt`, not generic emoji):
happy, peaceful, excited, loved, grateful, hopeful, relaxed, tired, stressed, worried, sad, lonely, overwhelmed, missing, thoughtful, space.

Legacy stored moods (`joyful`, `calm`, `frustrated`) remain valid and map to the closest illustration. Six support preferences: conversation, encouragement, practical_help, be_heard, quiet_time, virtual_hug. Catalogs live in `mood_definitions` and `mood_support_options`, seeded from `connection_content.sql`, manageable through admin endpoints.

## Check-in flow

`POST /moods` accepts `mood`, optional `note` (≤280 chars), `intensity` (1–5), `supportPreference`, and optional `visibility`:
- If `visibility` is omitted it follows `user_preferences.share_mood`.
- A shared check-in requires `share_mood = 1`; otherwise the server stores it as private.
- Private check-ins are only returned to their owner.
- Shared check-ins are visible only to the linked spouse while the couple is active and `share_mood = 1`.
- Partner notifications are optional and neutral ("Something new to see"). No alarming copy, no diagnosis, no inference from mood selection.

## Partner mood experience

- `GET /moods/partner` returns the partner's most recent shared, non-deleted mood with reactions.
- The partner screen shows illustration, feeling, optional shared note, support preference, time shared, and supportive response actions: send a hug, encouragement, love note, ask how to help, give space, or a thoughtful message. Responses call the interactions API and also record a mood reaction.
- The UI explicitly says mood is a feeling, not a diagnosis, with no score.
- Reactions: `POST /moods/:id/reactions` allowed only for the linked spouse on a shared visible mood; own mood reaction returns 400. Supported reactions include hug, encourage, love_note, ask_help, give_space, thoughtful, seen with optional message ≤280.
- Mood history is never shared automatically. Changing visibility to private removes partner reactions and removes the shared timeline hint (`connection_events` row) immediately. Deleting a check-in soft-deletes it (`deleted_at`) and removes partner reactions and shared timeline hint.

## Personal journal

`GET /moods/history` returns only the caller's own non-deleted entries, all own reflections, mood counts, and a descriptive weekly summary (shared count, private count, most frequent mood). No spouse comparisons, marriage health scores or emotional performance scores exist anywhere in the schema or UI.

Filters: mood, visibility, from/to date, limit. UI provides timeline and calendar views, mood filter chips, make-private/make-shared, delete, weekly summary, and descriptive visuals (no judgemental scores).

## Reflections

- `emotional_reflections` holds private journal entries (optional link to a mood entry), always private unless explicitly shared.
- `connection_reflections` holds shared reflections sourced from questions, journeys or general reflections.
- `GET /moods/reflections` returns the caller's entries plus shared reflections from the spouse.
- `POST /moods/reflections`, `PATCH /moods/reflections/:id`, `DELETE /moods/reflections/:id` enforce ownership; a spouse cannot edit or delete the other's entry (404).
- Export includes the caller's own reflections and connection reflections only.

## API summary

`GET /moods/definitions`, `GET /moods`, `GET /moods/partner`, `POST /moods`, `GET /moods/history`, `PATCH /moods/:id`, `DELETE /moods/:id`, `POST /moods/:id/reactions`, `GET/POST /moods/reflections`, `PATCH/DELETE /moods/reflections/:id`.

## Tests

`services/api/test/connection.test.ts` covers 16 mood definitions, private vs shared isolation, partner mood visibility, reaction authorization (owner 400, third couple 404), revoking sharing removes partner visibility, journal own-only isolation, private vs shared reflections, deletion from journal, and the privacy summary endpoint.
