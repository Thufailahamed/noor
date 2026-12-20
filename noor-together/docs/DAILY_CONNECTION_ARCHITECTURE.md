# Daily Connection Architecture

Phase 4 adds the emotional relationship layer to NOOR Together. It is built on the existing Expo app, Hono API Worker, D1 database, R2 media bucket, Durable Object couple channel and scheduled Worker triggers. No new platform dependency was introduced.

## Modules

| Module | Route file | Database domain | Mobile module |
|---|---|---|---|
| Daily questions, drafts, mutual reveal, answers, reactions, extra questions | `services/api/src/routes/connect.ts` | questions, daily_questions, question_answers, question_drafts, question_answer_reactions, answer_reveal_events, question_assignments | `apps/mobile/src/features/connect/questions.tsx` |
| Question discovery, categories, packs, recommendations | `services/api/src/routes/question-library.ts`, `lib/recommend.ts` | question_categories, question_packs, question_pack_items, saved_questions, question_favorites, couple_recommendation_settings | `questions.tsx`, library screens |
| Emotional check-ins, partner mood, reactions, journal, reflections | `routes/moods.ts` | mood_definitions, mood_entries, mood_reactions, mood_support_options, emotional_reflections | `features/connect/moods.tsx` |
| Love letters, stationery, envelopes, future letters, time capsules | `routes/letters.ts`, `services/background-jobs` | stationery_definitions, love_notes, love_note_reactions, future_letters, future_letter_delivery_events | `features/connect/letters.tsx` |
| Emotional interactions, hugs, appreciation | `routes/interactions.ts` | emotional_interaction_definitions, emotional_interactions, appreciation_prompts, appreciations | `letters.tsx` |
| Connection journeys | `routes/journeys.ts` | journey_definitions, journey_activities, couple_journeys, journey_activity_completions | `features/connect/journeys.tsx` |
| Rituals | `routes/rituals.ts` | ritual_definitions, user_ritual_settings, ritual_completions | `features/connect/rituals.tsx` |
| Relationship preferences | `routes/preferences.ts` | preference_categories, relationship_preference_definitions, preference_questions, preference_discovery_responses, user_relationship_preferences, history | `features/connect/preferences.tsx` |
| Private couple messaging | `routes/messaging.ts` | couple_conversations, messages, message_attachments, message_reactions, message_delivery_records, message_deletions | `features/connect/messages.tsx` |
| Connection history, memories, home gateway, settings | `routes/history.ts` | connection_events, connection_memories, home_object_actions | `features/connect/history.tsx`, `home-spots.tsx` |
| Content administration | `routes/admin-content.ts` | questions, packs, translations, versions, catalogs, reports | `apps/admin` |

## Layering

- **Presentation:** Expo Router screens registered in `app/[module]/[screen].tsx` via `features/manifest.ts`; shared visual primitives in `packages/ui`; original Phase 4 SVG artwork in `packages/ui/src/connection-art.tsx`.
- **Typed client:** `packages/api-client` wraps every endpoint; types live in `packages/types/src/connection.ts`; request contracts live in `packages/validation`.
- **Business logic:** individual route modules under `services/api/src/routes`; shared visibility, schedule and event helpers in `lib/connection.ts`; recommendation scoring in `lib/recommend.ts`.
- **Content management:** catalog tables seeded from `database/seeds/connection_content.sql` and `questions.sql`; admin workflows in `admin-content.ts`; CSV/JSON import validated on the server.
- **Privacy enforcement:** enforced in SQL and route guards, never in the client. Couple membership always comes from the authenticated session (`lib/couple.ts`).
- **Notifications:** `services/notifications` with neutral lock-screen copy, preference checks and quiet hours; opt-in scheduled reminders in `services/background-jobs`.
- **Realtime:** `services/realtime` Durable Object; new event types added to `packages/types/src/realtime.ts`. Events carry ids and flags only, never bodies.
- **Persistence:** migration `0010_connection_phase4.sql`, latest migration; all relations use foreign keys, unique constraints and cascade cleanup.
- **Recommendations:** deterministic weighted scoring with no external AI inference and no analysis of private answers.

## Data flow example (daily question)

1. Spouse A opens Connect → `GET /connection/overview` and `GET /questions/daily`.
2. Server resolves the couple's configured time zone and assigns one question to the couple for that local date (`daily_questions` unique on `couple_id, local_date`), excluding every question in `couple_seen_questions` for that couple.
3. Spouse A saves a draft (`question_drafts`, private) and submits (`question_answers`). Spouse B's read still returns `partner.body = null`.
4. Spouse B submits. The conditional `UPDATE daily_questions SET revealed_at = ... WHERE revealed_at IS NULL AND COUNT(answers)=2` fires once. `answer_reveal_events` gets one unique row; reward is deduplicated by `dedupe_key`.
5. `question.revealed` is published to the couple channel. Both clients refetch the authorized REST view and see both answers.
6. Revealed exchanges appear in `question history`; reactions and follow-ups are allowed only after `revealed_at` exists. Saving as a memory requires a revealed question.

## Extension points (no core changes needed)

- **Question category:** add a row to `question_categories` and a visual key in `CategoryCover` / `connection-art.tsx`, then insert questions with that `category_key`.
- **Conversation pack:** `PUT /api/v1/admin/question-packs/:key` with title, cover and questionIds; appears in discovery automatically.
- **Emotional interaction:** add a row via `PUT /api/v1/admin/emotional-interaction-definitions/:key`, add its art branch in `InteractionArt` (falls back to the heart illustration if unknown).
- **Stationery:** `PUT /api/v1/admin/stationery-definitions/:key`; the composer and envelope use the definition's colors, animation key and collection name. Add a matching motif branch in `StationeryArt` for new artwork.
- **Ritual:** `PUT /api/v1/admin/ritual-definitions/:key` with `period` and ordered `steps` JSON; the UI renders steps dynamically.
- **Journey:** `PUT /api/v1/admin/journeys/:key` with duration and one activity per day; approval requires a non-clinical review note. Add a cover theme to `JourneyCover` if a new cover key is used.
- **Home object action:** insert into `home_object_actions`; the Home gateway renders it from `GET /connection/home-actions`.
- **Notification copy:** `PUT /api/v1/admin/notification-templates/:category`; push copy remains neutral when `notify_privacy` is on.

## Virtual home integration

`home_object_actions` defines object → action → route mappings (coffee table → today's question, sofa → journeys, mailbox → letters, vase → flowers/gestures, frame → memories, nook → reflections, garden → milestones). The existing tile/frame actions continue to work; `ConnectionSpots` renders the configurable catalog below the shared home scene. Emotional interactions with `home_visible = 1` are returned as `recentGifts` without message bodies.

## Real-time events added

`question.skipped`, `question.replaced`, `answer.updated`, `answer.withdrawn`, `question.reaction`, `mood.reaction`, `interaction.received`, `appreciation.received`, `letter.opened`, `letter.reaction`, `future_letter.delivered`, `journey.updated`, `ritual.completed`, `preference.updated`, `message.received`, `message.updated`, `message.reaction`, `message.deleted`, `home.gift`.

Each is an invalidation hint; clients re-read through REST where authorization runs again. The existing deduper (`createDeduper`) ignores repeated event ids, reconnection refetches all active queries, and the couple channel closes on unlink.

## Infrastructure efficiency

See `docs/PHASE_4_REPORT.md` §24 for 1,000 / 10,000 / 100,000 monthly active couple estimates. Key choices: one question row per couple per day, indexed lookups, bounded page sizes, no polling (WebSocket + TanStack Query invalidation), catalog served from D1 small tables, no AI inference for recommendations, scheduled delivery handled by the existing hourly/daily cron rather than per-couple timers.
