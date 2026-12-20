# Connection Journeys

## Catalog (10 reviewed journeys)

| Key | Title | Days |
|---|---|---:|
| seven-appreciation | Seven Days of Appreciation | 7 |
| better-conversations | Seven Days of Better Conversations | 7 |
| fourteen-know-you | Fourteen Days of Getting to Know You | 14 |
| seven-quality-time | Seven Days of Quality Time | 7 |
| newlywed-connection | Newlywed Connection | 7 |
| long-distance-together | Long-Distance Together | 7 |
| thirty-kindness | Thirty Days of Little Acts of Kindness | 30 |
| shared-future | Our Shared Future | 7 |
| understanding-each-other | Understanding Each Other | 7 |
| favorite-memories | Rediscovering Our Favorite Memories | 7 |

Every journey has original cover art (`JourneyCover`), description, estimated duration, one activity per day with title/activity/question/optional reflection prompt, shared progress, flexible pacing, pause/resume, skip, restart, and a non-clinical disclaimer (`professionalReview`: editorial review completed, not clinical or therapeutic advice, not a substitute for counseling). No journey makes therapeutic claims. Professional review is still recommended before public release; a future phase may add licensed counselor review.

## Lifecycle

- `POST /journeys/start` enrolls the couple (`couple_journeys`, status `active`, `current_day=1`). Starting the same journey while active/paused returns the existing enrollment (idempotent). Completed/abandoned journeys can be started again as a new enrollment.
- One activity per day; `day_number` unique per journey.
- `POST /journeys/enrollments/:id/complete` with `activityId`, optional shared `reflection` (≤2000 chars), optional `privateReflection` (≤2000 chars, own-only), optional `skipped`.
  - Rejects if enrollment not active (`409 journey_not_active`) or activity day is ahead of `current_day` (`409 not_yet`).
  - Stores per-user completion in `journey_activity_completions` (unique per enrollment/activity/user; upsert updates reflection/private_reflection/skipped).
  - **Private reflection (Phase 4.1):** stored in `journey_activity_completions.private_reflection`; only ever returned to its author (`journey activity` view has both shared `reflection` and own `privateReflection`; partner only sees shared). Never copied to `connection_reflections`, timeline, notifications or analytics.
  - **Shared progress:** an activity counts as reached when either spouse completes or skips it; `current_day` advances through consecutive reached days; when all days are reached the journey becomes `completed`, one `journey_completed` reward (25 XP, dedupe `journey:<enrollmentId>`), timeline event, partner notification (optional/neutral), analytics event.
  - **Keepsake (Phase 4.1):** on completion a `journey_keepsakes` row is created (idempotent per enrollment) with title, note, journey metadata, completed_at. Returned on completion response and `GET /journeys/:key` as `keepsake`; also exposed via `GET /journeys/keepsakes` (couple-scoped list, registered before `/:key`). Keepsakes power the monthly recap candidates and home-object gateway. Realtime `journey.keepsake`.
- `PATCH /journeys/enrollments/:id` actions: `pause`, `resume`, `abandon`, `restart`.
- Unlinking abandons active/paused journeys.
- `GET /journeys` returns catalog + latest non-abandoned enrollment per journey. `GET /journeys/active` returns active/paused journey with activities/reflections. `GET /journeys/:key` returns details, activities with `completedBy` and own-private reflection only for caller, shared reflections, `completedCount`, `keepsake`.
- Reflections are optional and never used to award depth-based rewards. Rewards are for voluntary recreational participation only.

## UI

Catalog with cover illustrations and progress; details with day list, pause/resume/continue/restart/abandon; activity screen with activity, conversation question, shared reflection field, private reflection field (clearly marked "only you can see this"), complete, skip; progress screen with completion ring, day statuses, reflection timeline, completed keepsake card and restart. Detail and progress show the keepsake on completion.

## Adding a journey without changing core architecture

Call `PUT /api/v1/admin/journeys/:key` (content.edit) with title, description, `coverKey`, `durationDays`, status, reviewStatus, `professionalReview` note, activities array (one per day). Approval requires a non-empty review note. Add a cover palette/motif mapping in `JourneyCover` when introducing a new `coverKey` (unknown keys fall back to the default theme). No route or schema change is required.

## Tests

`services/api/test/messaging.test.ts` covers the 10-journey catalog, 30-day journey length, shared progress across spouses, start idempotency, advance blocking, third-couple isolation, reflections visible to spouse, pause blocking/resume, skip, completion reward single award, restart, and server-side paid/entitlement-free availability. `services/api/test/phase41.test.ts` covers private reflection isolation (partner/third account cannot read), keepsake creation and listing, and third-couple isolation.
