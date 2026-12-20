# Analytics

Goal: know whether readers come back and which features bring them back, without learning anything
about their faith or their reading. First party only: events go to our API and D1, never to a third party
(`docs/SECURITY.md`).

## What is collected

Each event has a random ID, a name from the allow-list, the reader's local day (`YYYY-MM-DD`), the time,
and up to 8 properties that are short codes (`/^[a-z0-9_.:-]{1,40}$/i`), numbers or booleans. Each batch
adds a random install ID, the platform, the app version and the interface language.

Not collected: account, email, IP address, place, ayah references, reflections, search terms, or anything
typed. The install ID is made on the device and is not linked to the account; reinstalling makes a new one.

The API rejects any event or property not in `ANALYTICS_EVENTS` (`packages/validation/src/index.ts`).
To add one: add the name there, document it below, and only then send it.

| Event | Properties | Sent when |
| --- | --- | --- |
| `app_opened` | | Launch, or back after 30 minutes or more in the background |
| `onboarding_completed` | `goal`, `target` | Onboarding finished |
| `reader_opened` | `mode` (`study`, `mushaf`) | Reader screen opened |
| `daily_goal_met` | `target` | Today's ayah count reaches the daily target, once a day |
| `audio_played` | `reciter`, `saved` | A surah recitation loads |
| `tafsir_opened`, `ai_explained` | | Commentary viewed, AI explanation shown |
| `bookmark_added`, `reflection_saved`, `ayah_shared` | | |
| `hifz_added` | `ayahs` | Ayahs added to memorisation |
| `hifz_review_completed` | `ayahs` | A review session reaches its end |
| `khatam_started`, `khatam_completed` | `kind`, `days` | |
| `milestone_reached` | `id` | |
| `notification_opened` | `kind` (alert kind, or screen path without numbers) | A reminder or alert tapped |
| `prayer_times_opened`, `adhkar_opened` | | |
| `account_created`, `signed_in` | | |
| `circle_created` | `kind` (`khatam`, `ramadan`) | A circle is made |
| `circle_joined` | `kind` | An invite is accepted |
| `circle_juz_completed` | `kind` | A juz in a circle is marked read |
| `ramadan_checked_in` | `items` (how many of the four were ticked) | The first tick of the day on the Ramadan check-in |
| `share_card_shared` | `kind` (`ayah`, `reflection`), `theme`, `format` | A share card image is sent to the share sheet |

Most events come from changes to the saved guest data (`apps/quran/mobile/src/analytics/diff.ts`), so the store
knows nothing about analytics.

## Reader control

Settings › "Share anonymous usage statistics", on by default. Off stops tracking and deletes the queue.
Disclose "Product interaction, not linked to identity" in the App Store privacy label and the Play data
safety form, and describe it in the privacy policy.

## Delivery

The app queues events in SQLite (at most 500; oldest dropped) and sends batches of up to 50 to
`POST /api/v1/events` when 20 are waiting, after a minute, or when the app goes to the background.
Network and server errors keep the batch; `400` drops it. Event IDs make a retried batch a no-op.
Events older than 29 days are dropped before sending.

## Storage

Table `analytics_events` (migration `0001_analytics`). The cron trigger (`17 3 * * *`) deletes rows older
than 400 days.

## Reading it

```bash
pnpm analytics:report
```

Runs `database/queries/analytics.sql` against production D1: retention cohorts (day 1, 7, 30), daily actives
with sessions and goal completion, DAU/MAU, feature reach, and week-2 return by first-day action.

Targets to watch first: day 1 above 40%, day 7 above 20%, day 30 above 10%, DAU/MAU above 20%.


### Immersive

Immersive records `immersive_opened` with the playback mode, `immersive_theme_applied` and
`immersive_theme_downloaded` with the collection, and `immersive_journey_started` with a
boolean for reviewed or user-built sessions. A saved journey reaching its end records
`immersive_journey_completed` without a journey ID. These use the existing analytics consent and batching.
Listening position, ayah selection, AI queries, journey titles, and private notes are excluded.
