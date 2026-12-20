# Advanced Connection Architecture (Phase 4.1)

Phase 4.1 deepens the Phase 4 daily connection platform without adding new infrastructure. It stays within the existing Expo Router app, Hono API Worker, Cloudflare D1, R2 private media, CoupleChannel Durable Object, notification queue and cron triggers.

## Module map

| Area | Server | Database | Mobile |
|---|---|---|---|
| Daily activity engine & reveal | `routes/connect.ts`, `routes/question-library.ts`, `lib/recommend.ts` | questions (activity metadata), daily_questions, question_answers (media/drawing/choice), question_drafts, answer_reveal_events, recommendation_feedback, follow_up_prompts | `features/connect/questions.tsx` |
| Modes, reveal styles, personalization | recommendation settings JSON + `/questions/modes`, `/questions/recommendations/feedback` | couple_recommendation_settings, recommendation_feedback | `questions.tsx`, `activity-screens.tsx` (`PersonalizeScreen`) |
| Emotional check-ins | `routes/moods.ts` | mood_definitions (17), mood_support_options (8), mood_entries (+what_happened, support_note), mood_reactions, emotional_reflections | `features/connect/moods.tsx` |
| Letter studio | `routes/letters.ts`, `routes/letter-studio.ts` | stationery_definitions (25 templates/12 collections), stationery_favorites, love_notes (+customizations/signature), drawings, voice_letters, postcards, open_when_letters, open_when_templates, postcard_templates | `letters.tsx`, `studio-screens.tsx`, `voice-player.tsx` |
| Interactions & appreciation wall | `routes/interactions.ts` | emotional_interaction_definitions (28), appreciations (+pinned_at) | `letters.tsx`, `home-spots.tsx` |
| Fun & connection discovery | `routes/date-ideas.ts`, `routes/together.ts`, `routes/long-distance.ts` | date_ideas (165), couple_date_ideas, together_sessions/events, couple_long_distance, long_distance_availability | `activity-screens.tsx` |
| Rituals & journeys | `routes/rituals.ts`, `routes/journeys.ts` | ritual_definitions (custom rows with couple_id/custom/schedule_note), journey_keepsakes, journey_activity_completions (+private_reflection) | `rituals.tsx`, `activity-screens.tsx`, `journeys.tsx` |
| Inbox, recap, history | `routes/inbox.ts`, `routes/recap.ts`, `routes/history.ts` | inbox_states, connection_recaps, connection_events, connection_memories | `activity-screens.tsx`, `history.tsx`, `app.tsx` Connect tab |
| Messaging refinements | `routes/messaging.ts` | messages (+subtype, reference_id), attachments/reactions/deletions | `messages.tsx`, `voice-player.tsx` |
| Content management | `routes/admin-content.ts` | questions, date_ideas, postcard/open-when/follow-up templates, recommendation rules in app_configuration | `apps/admin/lib/connection.tsx`, `sections.ts` |

## Vertical slices verified end-to-end

1. **Personalized daily activity → secure mutual reveal**: couple mode/settings → assignment filtered by mode/sensitivity/seen → structured answer (choice/photo/drawing/voice/text/kindness) → server-side hidden answer → mutual authorization → style-specific reveal → reactions/follow-ups/chat/memory. Covered by `services/api/test/phase41.test.ts` and `connection.test.ts`.
2. **Letter studio → animated delivery**: 25 templates, favorites, customization JSON, drafts, preview, envelope/stationery send, open/reaction/reply/save, drawings/voice/postcards/Open When conditional delivery with authorization. Covered in `phase41.test.ts`.
3. **Together Time synchronization**: invitation → accept/decline → synchronized step progression with response capture and optimistic version conflict → completion/restart/leave; realtime `together.updated` invalidation. Covered in `phase41.test.ts` and wired through `CoupleChannel`.

## Realtime

New content-free event types: `together.updated`, `long_distance.updated`, `inbox.updated`, `recap.updated`, `date_idea.updated`, `drawing.created`, `voice_letter.created`, `postcard.created`, `open_when.created`, `studio.updated`, `ritual.updated`, `journey.keepsake`. Clients refetch through authorized REST endpoints; no private content is broadcast.

## Extension guides

### New activity type
1. Add column value handling in `resolveAnswer` (`routes/connect.ts`) if a new interaction type is needed.
2. Add to `activityTypes` in `packages/validation`, `ACTIVITY_LABEL` and input UI in `questions.tsx`.
3. Seed questions with the new `activity_type`/`interaction_type` using `scripts/generate-questions.mjs` or admin import/creation.

### New conversation collection
1. `PUT /api/v1/admin/question-packs/:key` with title, description, coverKey and questionIds (or add to `generate-phase41-content.mjs` and regenerate `phase41_content.sql`).
2. Cover art uses `CategoryCover`; add a new category mapping if desired.

### New stationery/illustration
1. Insert/update via `PUT /api/v1/admin/stationery-definitions/:key` including texture, border, floral, sticker, paper color and animation keys.
2. Add a palette/motif entry in `packages/ui/src/connection-art.tsx` `stationeryArt` (unknown keys fall back to classic romance).
3. Postcard and Open When templates use `PostcardArt` keyword-based motifs; add keywords to `postcardPalettes` or submit via admin postcard template endpoints.

### New interaction animation
1. `PUT /api/v1/admin/emotional-interaction-definitions/:key` (name, illustrationKey, animation key, category, home object, position).
2. Add a `meta` entry + glyph branch in `InteractionArt` or a new `HugArt` palette in `connection-art.tsx`; unknown keys fall back to the heart illustration.
3. Optional home representation uses the `home_object` column.

### New journey or ritual
- Journey: `PUT /api/v1/admin/journeys/:key` with one activity per day and a reviewer note; add cover palette to `JourneyCover` when introducing a new cover key. Keepsakes are created automatically on completion.
- Ritual: global templates via `PUT /api/v1/admin/ritual-definitions/:key`; couples create custom rituals in-app through `POST /rituals/custom` (up to 12 per couple, 6 steps each).

## Cost and performance design

- Deterministic recommendations (no LLM calls). Feedback stored as small couple-scoped rows.
- Catalogs served from compact D1 tables; pages bounded (date ideas 165 returned in one small response; messages page 30; inbox derived from capped source queries).
- Media stays private in R2 via `/media/:id` with membership check and `no-store`.
- Together Time uses D1 + existing Durable Object hints, no per-session durable timers.
- Inbox is derived (no duplicated message storage); archive/save state is a tiny per-user table.
