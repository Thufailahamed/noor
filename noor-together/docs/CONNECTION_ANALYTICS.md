# Connection Analytics (Phase 4.1)

## Principles

- **Content-free events only.** `product_events` stores `(id, name, user_id, couple_id, created_at)` — see `track()` in `services/api/src/lib/db.ts`. No free text, no answers, no letter/recording/photo content, no mood values, no partner identity in the event row.
- **Consent-aware client events.** `POST /users/me/events` checks the caller's latest `analytics` consent; when explicitly `false`, the event is skipped. Server-side functional events (sending a letter, completing an activity) are aggregate product counters tied to couple/user ids.
- **No third-party analytics SDK** is bundled in the mobile app.
- **No surveillance metrics**: no location, screen recording, keystroke or attention tracking. No per-user content profiling.
- Admin analytics and overview are aggregate counts only; no private content is exposed to admin roles.

## Product events emitted by the server (`track`)

| Event | When |
|---|---|
| `onboarding_completed`, `invitation_created`, `spouse_paired` | onboarding/pairing |
| `daily_question_opened` | Daily card opened |
| `question_answered` | Answer saved |
| `daily_activity_completed` | Answer completion for a daily activity |
| `mutual_reveal_completed` | Mutual reveal occurs |
| `question_skipped` | Daily question skipped/replaced |
| `mood_checkin_completed` | Mood check-in created |
| `love_note_sent` | Love letter sent |
| `emotional_interaction_sent` | Gesture/hug sent |
| `appreciation_sent` | Appreciation shared |
| `connection_memory_saved` | Exchange saved as memory |
| `journey_started`, `journey_completed` | Journey lifecycle |
| `message_sent` | Chat message |
| `ritual_completed` | Ritual completed |
| `drawing_created`, `drawing_sent` | Drawings |
| `voice_letter_sent` | Voice letter sent |
| `postcard_sent` | Postcard sent |
| `open_when_sent` | Open When letter written/sent |
| `date_idea_suggested`, `date_idea_accepted`, `date_idea_completed` | Date ideas |
| `together_session_started`, `together_session_completed` | Together Time |
| `long_distance_mode_enabled` | Long-distance mode turned on |
| `connection_recap_saved` | Monthly recap saved |
| `notification_opened` | Notification interacted |

Client `POST /users/me/events` enum includes onboarding/subscription/game/home/memory and connection feature opened/notification interacted/journey started/question opened/letter opened — all content-free.

## Admin visibility

`GET /admin/overview` (`overview.read`) currently returns aggregate platform metrics including: users, active couple spaces, paired couples, DAU/WAU/MAU couples, daily activities completed, mutual reveals, daily questions opened, questions answered, 7-day mood check-ins, love notes, interactions, journeys started/completed, messages, notifications opened, question reveal rate, D7 retention (couples with any event ≥6 days after creation), active subscriptions. Phase 4.1 events are stored in `product_events` and can be queried the same way; additional surface counters can be added to the overview query without schema changes. Content summary counts (questions, modes, date ideas, stationery, postcards, Open When templates, follow-up prompts) are available at `/admin/content/summary`.

There are no marriage health scores, compatibility scores, mood rankings, streak shaming or partner comparisons in analytics or UI. MoM/retention metrics are aggregate and descriptive only.

## Future (not implemented)

- Cohort/retention dashboards beyond the existing D7 calculation.
- Opt-in research exports (aggregate, de-identified, legal review required).
- A/B experiments are not implemented; no hidden experimentation occurs.

## Tests

`phase41.test.ts` verifies functional behavior of analytics-emitting actions (they complete without exposing content); `connection.test.ts` and others cover consent-gated client events. No test asserts specific dashboard visuals beyond API metrics.
