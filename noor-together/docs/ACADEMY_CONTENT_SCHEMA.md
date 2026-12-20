# Academy Content Schema

Hierarchy: Academy → Learning Path → Course → Module → Lesson → Lesson Block.

## Catalog tables (seeded, admin-editable)

- `academy_learning_paths(key PK, title, summary, topics JSON, status, sensitive, adult_required, position)`
- `academy_courses(id PK, path_key FK, title, description, audience, difficulty, cover_key, tier,
  classification editorial|religious|professional, review_status, religious_review, professional_review,
  status draft|in_review|published|archived, version)`
- `academy_modules(id PK, course_id FK, title, position, UNIQUE(course_id, position))`
- `academy_lessons(id PK, course_id FK, module_id FK, slug, title, objective, minutes, illustration_key,
  blocks JSON, source_ids JSON, classification, review_status, religious_review, professional_review,
  status draft|in_review|published|archived|correction_required, version, position, UNIQUE(course_id, slug))`
- `academy_sources`, `academy_content_source_links`, `academy_content_reviews` — see
  `ACADEMY_SOURCE_REGISTRY.md` and `ACADEMY_CONTENT_REVIEW_WORKFLOW.md`.
- `academy_scenarios / _nodes / _choices`, `academy_daily_lessons`, `academy_programs`,
  `academy_worksheets(q key, fields JSON)`, `academy_artwork_assets(key, category, character_key,
  provenance, license, status)`, `academy_entitlement_mappings(course_id PK, tier, entitlement, always_free)`.

## Learner tables (owner-scoped unless noted)

- `academy_preferences(user_id PK, interests JSON, life_stage, preferred_minutes, preferred_formats JSON,
  personalization_enabled, daily_categories JSON, adult_confirmed)`
- `academy_enrollments(user_id, course_id UNIQUE)`, `academy_lesson_progress(user_id, lesson_id UNIQUE;
  reflection + answers owner-only)`, `academy_assessment_attempts`, `academy_scenario_responses`,
  `academy_bookmarks`, `academy_journal_entries(visibility private|shared)`, `academy_certificates`,
  `academy_downloads`, `academy_worksheet_responses(visibility private|shared)`.
- Couple-scoped: `academy_shared_sessions(couple_id, lesson_id, status, current_block, revision,
  shared_takeaway)` + participants; `academy_program_enrollments(user_id, program_key UNIQUE)` is personal.

## Publication gates (defense in depth)

1. DB triggers abort inserting/publishing a lesson/course whose review_status is not approved.
2. API `POST /admin/academy/lessons/:id/publish` checks editorial approval, classification-specific
   review (religious → scholarly, professional → professional) and at least one source for religious content.
3. Normal reads filter `status='published'` on both course and lesson, so drafts 404 for learners.

## Seed generation

`scripts/generate-academy-seed.mts` (run with the workspace `tsx`) emits
`database/seeds/academy_content.sql` from `@noor-together/academy`. Regenerate after editing the
domain catalog; never hand-edit the SQL.


## Phase 10.2 additive schema (`0030_academy_mastery.sql`)

- `academy_preferences` gains `preferred_schedule` (`any|morning|evening|weekend`, default
  `any`) and `preferred_mode` (`individual|shared|either`, default `either`).
- `academy_workshops` (catalog: objectives/duration/cover/environment/cast/steps/source_ids/
  action/status/review_status/version) with insert/update publication-gate triggers.
- `academy_workshop_runs` (couple_id, workshop_key, invited_by, status invited/active/paused/
  completed/cancelled, current_step, revision, timestamps); `academy_workshop_participants`
  (run_id, user_id, role host/guest, joined_at, completed_at).
- `academy_workshop_responses` (run_id, user_id, step_key, body, visibility private/shared,
  timestamps, UNIQUE(run_id,user_id,step_key)); API enforces private-step non-shareability and
  couple scoping.
- `academy_immersive_reviews` (review history for story/simulation/workshop from content.read/
  content.review permissions; content_type story/simulation/workshop, review_type, status, note).
- Supporting indexes for shared journal/worksheet lookups and source type/review status.
