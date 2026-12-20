# Question Engine

## Library

- **2,300 original questions generated for Phase 4** (plus 22 legacy reference questions = 2,322 total rows in the seeded database).
- Distribution matches the brief: love 180, communication 180, emotional 150, marriage 150, gratitude 120, memories 120, fun 180, future 150, family 120, growth 120, trust 100, conflict 100, distance 100, newlywed 100, finances 80, faith 100, everyday 100, deep 150.
- **Reviewed launch collection:** 504 questions (28 per category), all non-sensitive, `status='published'`, `review_status='approved'`.
- **Remaining 1,796 questions** are stored as `in_review` / `pending` and are invisible to couples until a human reviewer approves and explicitly publishes them.
- Source files: `scripts/generate-questions.mjs` → `database/seeds/questions.json` (structured import format) and `database/seeds/questions.sql`. Every text is unique across the entire seeded library. No competitor content is used.

Every question carries: unique `id`, `text`, `category_key`, `subcategory`, `emotional_depth` (1–5), `estimated_seconds`, `stages` (relationship stages JSON), `sensitivity` (`general | reflective | sensitive | religious`), `language`, `status`, `review_status`, `version`, `illustration`, `follow_up`, `premium`, `reviewed_at`.

## Assignment rules

1. Daily questions are **couple-level** (`daily_questions.couple_id`), never user-level.
2. The calendar date is computed in the **couple time zone** (`couples.time_zone`, configurable with `PATCH /connection/settings`; falls back to the space creator's profile time zone, then UTC).
3. `UNIQUE(couple_id, local_date)` guarantees one primary question per couple per day even if both spouses request concurrently (`INSERT OR IGNORE`, then both read the winning row).
4. `couple_seen_questions` records every question ever assigned, skipped or replaced for the couple. Assignment excludes all seen questions, so questions never repeat.
5. A skipped or replaced question is recorded with reason `skipped` and its answers/drafts/reactions are removed before a fresh question is assigned the same day.
6. Queries filter `status='published' AND review_status='approved' AND language='en'`, non-premium unless the couple has `questions.library`, and sensitivity within the couple's `sensitivityPreference`.

## Answer lifecycle

- **Draft:** `PUT /questions/daily/:dailyId/draft` stores one private draft per user per question. The spouse can never read it. Drafts older than 180 days are purged by housekeeping.
- **Submit:** `POST /answers/:dailyId` inserts one answer per user (unique). Re-submission returns `409 already_answered`.
- **Edit before reveal:** `PUT /answers/:dailyId` updates the author's answer while `revealed_at IS NULL`. Blocked after reveal.
- **Withdraw before reveal:** `DELETE /answers/:dailyId` removes the answer while unrevealed. Blocked after reveal.
- **Skip / replace:** `POST /questions/daily/skip` or `/replace` clears the day's answers/drafts/reactions (without penalty), records the old question as seen, and assigns a new question if one is available. Skipping after reveal returns `409`.
- **Reveal:** only server-authorized when two non-withdrawn answers exist. See `MUTUAL_REVEAL_SECURITY.md`.
- **After reveal:** reactions (`POST /questions/:dailyId/reaction`), follow-up conversation (`POST/GET /questions/:dailyId/follow-ups`), save as memory (`POST /connection/memories` with `sourceType: question`).

## Personalization (weighted recommendations)

Implemented in `services/api/src/lib/recommend.ts` with no LLM and no analysis of private answer text.

Inputs: couple interests (category keys), relationship stage, sensitivity preference, avoid categories, pacing, completed categories, saved categories, skipped categories, recent categories (last 10 assignments), and seen question ids.

Weights (configurable constants in `recommendationWeights`):
- interest category +6, subcategory +4
- stage match +3
- saved category up to +6
- diversity penalty −3 per recent occurrence in the last 10
- completed category small positive +1.5, unseen category +1
- skipped category −4 per skip (max 2)
- avoided category −100
- gentle pacing favours depth ≤ 2 (+1.5); curious favours depth ≥ 3 (+1.5)
- seen question / disallowed sensitivity −50 and excluded from selection

A tiny deterministic jitter avoids every couple receiving identical ordering. Settings are stored per couple in `couple_recommendation_settings` and can be updated (`PUT /questions/recommendations/settings`) or reset (`POST /questions/recommendations/reset`).

## Discovery and extra questions

- `GET /questions/library/discovery` returns categories, 12 published packs, recommended, recently added, popular (aggregate reveal counts only — no answer content), saved, answered and total published count.
- `GET /questions/library` supports `category`, `search`, `filter=all|recommended|recent|popular|saved|favorites|answered|extra`, limit/cursor.
- Packs: `GET /questions/packs`, `GET /questions/packs/:key`, `POST /questions/packs/:key/start` (creates an optional extra assignment for the next unanswered pack question).
- Optional extra questions use `question_assignments` and `question_assignment_answers` with the same mutual-reveal redaction rule. They do not affect the daily streak/reward.
- Saved (`saved_questions`) and favorites (`question_favorites`) are personal, not shared with the spouse by default.
- Reports (`POST /questions/:id/report`) create `question_reports` rows for admin review; they never reveal the reporter's answer.

## API summary

`GET /questions/daily`, `POST /questions/daily/skip`, `POST /questions/daily/replace`, `GET /questions/history`, `POST/PUT/DELETE /answers/:dailyId`, `PUT/DELETE /questions/daily/:dailyId/draft`, `POST /questions/:dailyId/reaction`, `GET/POST /questions/:dailyId/follow-ups`, `POST/DELETE /questions/:id/favorite`, `POST/DELETE /questions/:id/save`, `POST /questions/:id/report`, `GET/POST /questions/extra`, `POST /questions/extra/:id/answer`, `GET /questions/categories`, `GET /questions/library`, `GET /questions/library/discovery`, `GET /questions/packs`, `GET /questions/packs/:key`, `POST /questions/packs/:key/start`, `GET/PUT /questions/recommendations/settings`, `POST /questions/recommendations/reset`.
