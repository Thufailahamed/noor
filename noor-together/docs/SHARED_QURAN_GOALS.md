# Shared Quran goals

## Lifecycle

`POST /deen/quran/goals` (paired couples only) creates a goal with status `invited`. The spouse accepts or declines through `POST /deen/quran/goals/:id/action`:
`accept`, `decline`, `pause`, `resume`, `complete`, `cancel`, `adjust`.

Supported plan modes: a surah, a juz, a range, whole Quran shared reading (explicitly labelled “shared reading — not an individual khatm”), study, discussion, or listening.

Fields: `title`, `description`, `kind` (`reading` | `listening`), `target`, `unit` (`ayah` | `page` | `juz` | `minute`), `plan` JSON, `start_day`, `end_day`, `reminder_enabled`.

## Progress

`POST /deen/quran/goals/:id/progress` records only the authenticated user's own amount (`amount`, optional `note`) into `quran_goal_progress`. Aggregation returns total and per-user amounts. It is explicit shared-goal progress; personal reading history remains private.

## Deliberate safeguards

- `individualKhatm` is always `false` for shared couple goals; the server label states: “Shared goal progress — voluntary, not a religious measure or an individual khatm”.
- No virtual currency, XP, coins, leaderboards, streaks or religious performance scores are produced. The rewards ledger is untouched.
- A spouse cannot accept for the other person, record progress before acceptance, or access another couple's goal (404).
- Pause/resume/complete/cancel/adjust are allowed at any time; no punitive state exists.
- Adjusting end date or target recomputes intent without erasing recorded progress.

## Reading plans

Personal plans (`deen_reading_plans`) are separate and private. `buildReadingPlan` recalculates daily targets when dates change (e.g. a 7-day Al-Baqarah plan: 41 ayahs/day; 14 days: 21 ayahs/day). No missed-target shaming is displayed; the API notices say missed targets are not failure.
