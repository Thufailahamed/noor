# Question Recommendation Engine

The recommendation engine is deterministic, explainable and lightweight. It never calls an LLM, never inspects private answers/messages/recordings, and never infers relationship problems.

## Inputs

- Couple explicit interests (category keys)
- Relationship stage
- Sensitivity preference (`general` → `reflective` → `sensitive` → `religious`)
- Avoid categories
- Pacing (`gentle`, `balanced`, `curious`)
- Daily mode (`quick`, `meaningful`, `deep`, `playful`, `long_distance`, `faith`)
- Preferred duration and preferred activity mix
- Saved categories, completed categories, skipped categories
- Last 10 recent categories and activity types (diversity)
- Seen question ids (`couple_seen_questions`)
- Explicit feedback signals `more` / `less` / `hide` on question/category/activity_type

## Scoring (`services/api/src/lib/recommend.ts`)

Default weights (documented; admin-visible via `/admin/recommendation-rules`, audited; constants remain safe defaults):

| Signal | Weight |
|---|---:|
| Interest category | +6 |
| Subcategory interest | +4 |
| Stage match | +3 |
| Saved category (max 3) | +2 each |
| Recent category repetition (last 10) | −3 each |
| Completed category | +1.5 |
| Skipped category (max 2) | −4 each |
| Avoided category | −100 |
| Gentle pacing depth ≤2 / curious depth ≥3 | +1.5 |
| Recent activity type | −2 |
| Activity mix match/miss | +2 / −1 |
| Feedback more question / category / type | +30 / +4 / +3 |
| Feedback less question / category / type | −30 / −4 / −3 |
| Feedback hide question/category/type | −100 |
| Already seen or sensitivity blocked | −50 and excluded |

Tiny deterministic jitter (sin hash) diversifies ordering across couples without randomness at runtime.

## Diversity and safety

- Seen questions excluded completely.
- Sensitivity order strictly enforced (`sensitivityAllowed`). Default `reflective`; sensitive topics require explicit preference. Religious classification requires `religious` preference; seed never auto-publishes sensitive/religious items.
- Skipped/replaced questions recorded and never repeated.
- `activityMix` encourages variety of activity formats; `recentTypes` prevents repeated formats.
- Daily mode filter applies before scoring; quick mode also accepts short ≤60s activities.
- Reset (`POST /questions/recommendations/reset`) restores defaults and clears feedback; time zone preserved.

## API

- `GET /questions/recommendations/settings` → settings object (now includes `dailyMode`, `revealStyle`, `preferredDuration`, `activityMix`).
- `PUT /questions/recommendations/settings` → partial update validated by zod.
- `POST /questions/recommendations/reset` → defaults + deletes feedback.
- `POST /questions/recommendations/feedback` → upsert signal, hide side-effects, realtime `preference.updated`.
- `GET /questions/modes`, `GET /questions/follow-up-prompts`.

## Admin rule configuration

`GET/PUT /admin/recommendation-rules` stores editable weights (`diversityPenaltyPerRecent`, `interestMatch`, `stageMatch`, `savedCategory`, `skippedCategoryPenalty`, `recentTypePenalty`, `sensitivityGating`, `feedbackSignals`) in `app_configuration` with audit logging. The server's hard-coded sensitivity gate remains enforced independently. Editing weights currently documents/audits operational rules; applying them live requires wiring the stored config into scoring (tracked as a small follow-up, no privacy impact).

## Phase 11 readiness

Consent-based AI personalization can later plug in as an optional re-ranker over the same candidate set, reading only explicit preferences and aggregate signals unless the user separately consents. No AI provider is called in Phase 4.1.

## Tests

`recommendation.test.ts` covers sensitivity filtering, interest/stage/saved boosts, skipped/avoid penalties, recent-category diversity, gentle/curious pacing, seen exclusion. `phase41.test.ts` covers mode/reveal settings persistence and feedback/hide/reset behavior through the API.
