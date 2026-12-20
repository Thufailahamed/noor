# Academy Learning Engine

The Learning Engine is the reusable core in `packages/academy/src/`. It separates catalog,
content schema, evaluation and learner state so new courses need data, not code.

## Responsibilities

- **Content schema**: `LessonBlock` discriminated union (20 kinds), `validateLessonBlock(s)`
  requiring reading content + summary per lesson, unique block ids, valid answers, transcripts
  for media, source ids for source cards. Lessons contain data only — never executable code.
- **Exercise evaluation**: `evaluateExercise` grades multiple-choice, true/false, ordering,
  matching and categorize blocks with explanations. Reflections, reading, media and activities
  return `correct: null` (participation, never graded).
- **Assessment**: a course assessment is its lessons' multiple-choice checks (10 per course).
  `evaluateAssessment` returns percent + per-question explanations; pass mark 70%; retries free.
  The engine contains no marriage-health, compatibility, spiritual or spouse-performance scores.
- **Progress**: percent complete from published lesson completions; certificates require 100%
  lessons + passing assessment (`certificateEligible`).
- **Recommendations**: deterministic scoring from explicit interests, life stage, enrollment and
  completion, preferred duration. Sensitive paths excluded; personalization can be disabled/reset.
- **Search**: deterministic token scoring over published titles/objectives (DB `LIKE` in the API;
  domain `searchCatalog` mirrors it). Journal content is never indexed.
- **Programs**: `programItemForDay` rotates lesson/activity/reflection/shared-discussion days over
  a course's lessons; skip/pause/resume never penalize.
- **Daily lessons**: `dailyLessonForDay` hashes the date to a deterministic pick from the reviewed
  pool, narrowed by the user's chosen categories only.

## Versioning

Courses and lessons carry integer `version`. Admin corrections bump the version, record the
reason in `academy_content_reviews`, and return the lesson to review. Downloads store the version
they were taken at so stale offline copies are detectable.

## Audio/video blocks

`audio`/`video` blocks require transcripts. `src` may be `null` (transcript-only) until licensed
recordings are supplied; synthetic narration must be disclosed (`syntheticNarration`). No media
is fabricated, scraped or imitated. See `ACADEMY_AUDIO_LEARNING.md` / `ACADEMY_VIDEO_LEARNING.md`.
