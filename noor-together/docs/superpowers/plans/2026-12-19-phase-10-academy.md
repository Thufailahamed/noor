# Phase 10 NOOR Academy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the Islamic Marriage Academy foundation: a reusable Learning Engine, five published foundational courses (50 lessons), scenario/assessment engines, Learn Together, guided programs, daily lessons, library/search, journal, worksheets, certificates, safety privacy, Academy Studio, and mobile screens — honestly labelled where religious/professional review is still pending.

**Architecture:** New pure domain package `@noor-together/academy` holds typed lesson blocks, catalog (20 paths metadata, 5 courses, 20 scenarios, 30 daily lessons, 12 programs, 15 worksheets), engines (validation, exercise/assessment evaluation, scenario traversal, deterministic recommendations, search, program scheduling, certificate eligibility, privacy classification) and tests. Content is seeded into D1 by a generated SQL seed (migration `0028_academy.sql`) so admins can publish without an app update. Hono routes under `/academy` enforce ownership server-side; sensitive/safety content is private-by-default and excluded from shared surfaces. Mobile reuses the existing `learn` manifest module with live screens and a typed api-client.

**Tech Stack:** TypeScript, Hono, Cloudflare D1/Workers, Vitest (node + @cloudflare/vitest-plugin), React Native/Expo Router, Next.js admin.

**Spec:** User Phase 10 brief (2026-12-19), sections 1–64.

## Global Constraints

- Existing personal themes (Azure Blue/Blossom Pink) unchanged; Academy palette #25463C/#327A62/#80AC91/#C5A46D/#FAF7EF/#E8DDCD/#26334D/#A6A4C8 for educational surfaces.
- No LLM inference for ordinary lessons; deterministic recommendations only from explicit interests/history; never infer marital problems, health, pregnancy, abuse, religiosity or finances.
- No marriage-health, compatibility, spiritual, husband/wife performance scores or leaderboards. Assessments grade factual knowledge only, retryable.
- Safety path (20) private by default: never in spouse dashboard, shared sessions, widgets, recaps, notifications or recommendations. Intimacy path (12) adult-gated, voluntary, non-graphic, no performance scores, unpublished until professionally reviewed.
- Religious claims require sources + review gates in DB and API; unreviewed religious content cannot publish. Qur'an references limited to well-known verified references with "paraphrase — consult a verified translation" labelling; no fabricated citations.
- Private reflections/journal/assessment answers never exposed to spouse, admin content previews, widgets or analytics. Shared learning syncs only lesson/block position and shared-exercise state with server revision.
- Preserve existing data/features; additive migration only.

## Review Focus

- Spouse B / third user / ex-spouse must not read private journal, reflections, sensitive progress or certificates — server-side ownership on every user row.
- Unpublished/draft course or lesson must 404 for normal users regardless of client URL.
- Shared-session advance with stale revision must 409, not silently overwrite.
- Certificate generation before course completion + assessment pass must be refused.
- Admin publish with missing required review must be refused; admin must never receive journal/reflection bodies.

---

### Task 1: Domain package `@noor-together/academy`

**Files:**
- Create: `packages/academy/package.json`, `packages/academy/tsconfig.json`, `packages/academy/src/index.ts`, `src/blocks.ts`, `src/catalog.ts`, `src/engines.ts`, `src/scenarios.ts`, `src/programs.ts`
- Test: `packages/academy/test/academy.test.ts`

**Interfaces:**
- Produces: `LessonBlock` union (20 kinds), `validateLessonBlocks`, `evaluateExercise`, `evaluateAssessment`, `traverseScenario`/`scenarioStep`, `recommendCourses`, `searchCatalog`, `programDayFor`, `certificateEligible`, `isSensitivePath`, `ACADEMY_PATHS`, `ACADEMY_COURSES`, `SCENARIOS`, `DAILY_LESSONS`, `PROGRAMS`, `WORKSHEETS`, `SOURCES`.

- [ ] Write failing tests (block validation rejects mcq without options/answer; ordering/matching evaluation; scenario branching returns explanation per choice and ends; recommendations exclude safety path and completed courses, honour interests; certificate requires all lessons + pass mark).
- [ ] Run package tests — fail (module missing).
- [ ] Implement engines + catalog (5 courses × 10 lessons with authored objectives/key points/checks; 20 scenarios; 30 daily; 12 programs; 15 worksheets; 20 path metadata with published/draft status).
- [ ] Run tests + typecheck — pass.

### Task 2: Database migration + seed

**Files:**
- Create: `database/migrations/0028_academy.sql`, `scripts/generate-academy-seed.mts`, generated `database/seeds/academy_content.sql`
- Modify: `database/test/migrations.test.mjs` (add seed file + Phase 10 assertions), `services/api/vitest.config.ts` (seed list), API `db:seed:local` script.

**Interfaces:**
- Tables: `academy_learning_paths`, `academy_courses`, `academy_modules`, `academy_lessons`, `academy_sources`, `academy_content_source_links`, `academy_content_reviews`, `academy_scenarios`, `academy_scenario_nodes`, `academy_programs`, `academy_worksheets`, `academy_enrollments`, `academy_lesson_progress`, `academy_assessment_attempts`, `academy_scenario_responses`, `academy_bookmarks`, `academy_journal_entries`, `academy_shared_sessions`, `academy_program_enrollments`, `academy_program_activities`, `academy_worksheet_responses`, `academy_certificates`, `academy_preferences`, `academy_downloads`, `academy_entitlement_mappings`.

- [ ] Add failing DB assertions (counts: 20 paths, 5 published courses, 50 published lessons, 20 scenarios, no user rows seeded; publication CHECK blocks unreviewed religious publish).
- [ ] Run DB tests — fail.
- [ ] Write migration with publication-gate triggers/CHECKs + indexes; generate seed from domain catalog (idempotent `INSERT OR IGNORE`).
- [ ] Run DB tests twice-apply — pass.

### Task 3: Types, validation, feature registry

**Files:**
- Create: `packages/types/src/academy.ts`
- Modify: `packages/types/src/index.ts`, `packages/types/src/features.ts` (replace `learn.courses` scaffold with academy features, phase 10, status tested), `packages/types/src/realtime.ts` (`academy.session.updated`, `academy.invitation`, `academy.journal.shared`), `packages/validation/src/*` (zod schemas).

- [ ] Add DTOs + zod schemas; typecheck affected packages.

### Task 4: Academy API

**Files:**
- Create: `services/api/src/routes/academy.ts`, `services/api/src/routes/academy-admin.ts`
- Modify: `services/api/src/index.ts`, `services/api/package.json` (deps `@noor-together/academy`), `services/api/src/lib/couple.ts` dissolve cleanup for shared sessions.

**Interfaces (consumes Task 1 engines, Task 2 tables):**
- `GET /academy` dashboard, `GET /academy/paths`, `GET /academy/paths/:key`, `GET /academy/courses`, `GET /academy/courses/:key`, `POST /academy/courses/:key/enroll`, `GET /academy/lessons/:id`, `PUT /academy/lessons/:id/progress`, `POST /academy/lessons/:id/check`, `POST /academy/courses/:key/assessment`, `GET /academy/search`, `GET /academy/daily`, `GET /academy/library`, `GET /academy/scenarios`, `GET /academy/scenarios/:key`, `POST /academy/scenarios/:key/respond`, `GET /academy/programs`, `POST /academy/programs/:key/enroll`, `POST /academy/programs/enrollments/:id/action`, `POST /academy/shared-sessions`, `POST /academy/shared-sessions/:id/action`, `GET /academy/shared-sessions/:id`, journal CRUD + export + share, bookmarks, worksheets + responses, certificates list/generate/export, preferences PUT/GET, downloads register/list/remove, `GET /academy/safety-resources`, `POST /academy/adult-confirm`.
- Admin: `GET /admin/academy/overview`, `GET /admin/academy/courses`, `POST /admin/academy/lessons` (draft), `POST /admin/academy/lessons/:id/review`, `POST /admin/academy/lessons/:id/publish` (gate), `POST /admin/academy/lessons/:id/correct` (new version).

- [ ] Write failing integration tests `services/api/test/academy.test.ts` (journeys 1,2,3,5,8,10 + third-user/ex-spouse isolation + admin gate).
- [ ] Run — fail.
- [ ] Implement routes with `requireUser`/`requireCouple`, server revision for shared sessions, `track()` aggregate events only (no bodies).
- [ ] Run API tests + typecheck — pass.

### Task 5: Mobile Academy + api-client

**Files:**
- Create: `apps/mobile/src/features/academy/*.tsx` (dashboard, paths, course, lesson player with block renderers, scenarios, programs, daily, library/search, journal, worksheets, certificates, shared, preferences)
- Modify: `apps/mobile/src/features/manifest.ts` (learn live screens), `apps/mobile/src/features/registry.ts` + remove placeholder `learn` in `modules/more.tsx`, `packages/api-client/src/index.ts` (`api.academy.*`), `apps/mobile/package.json` (dep), entry links from Deen dashboard + Journey tab.

- [ ] Add mobile tests for manifest/registry (screens exist, live, couple gating where needed).
- [ ] Implement screens using `@noor-together/ui` primitives and Academy palette tokens; lesson player supports prev/next, save, notes, text size, resume position, completion.
- [ ] Run mobile tests + typecheck; Expo export if time permits.

### Task 6: Admin Academy Studio

**Files:**
- Create: `apps/admin/lib/academy-admin.tsx`
- Modify: `apps/admin/lib/sections.ts` (replace planned `courses` with live `academy-studio`), `apps/admin/lib/section-view.tsx` wiring if required by pattern.

- [ ] Studio shows counts, course/lesson review states, publish gate results; never private rows. Admin builds.

### Task 7: Widgets + virtual home (minimal honest integration)

**Files:**
- Modify: `packages/widgets` registry (add `daily-lesson` kind if registry pattern allows), `services/api/src/routes/widgets.ts` snapshot (non-sensitive daily lesson only), home object actions seed/mobile (bookshelf → Academy, study desk → current path, learning table → Learn Together).

- [ ] Daily-lesson widget excludes safety/adult topics by construction; home actions route to live screens.

### Task 8: Documentation + registry updates

**Files:**
- Create: `docs/PHASE_10_READINESS_REPORT.md`, `docs/PHASE_10_IMPLEMENTATION_REPORT.md`, `docs/PHASE_10_1_READINESS_REPORT.md`, `docs/ACADEMY_*.md` set listed in spec §62 (architecture, learning engine, curriculum, schemas, blocks, scenario/assessment engines, design/character/illustration guides, source registry, governance, review workflow/corrections, safety, privacy, learn-together, programs, worksheets, audio/video, offline, recommendations, certificates, studio, entitlements, security audit, accessibility, performance, cost model, testing, visual regression).
- Modify: `docs/FEATURE_REGISTRY.md`, `docs/IMPLEMENTATION_STATUS.md`, `docs/ROADMAP.md`.

- [ ] Docs state actual status: published editorial content vs draft awaiting scholarly/professional review; no accreditation claims.

### Task 9: Verification

- [ ] Run: academy package tests, database tests, API tests (academy + full suite if feasible), mobile tests, typechecks (academy/api/mobile/types/ui), admin build, wrangler dry-run.
- [ ] Record results honestly in PHASE_10_IMPLEMENTATION_REPORT; screenshots only if simulator available (otherwise state Blocked, as prior phases did).
- [ ] Final report (§64 structure) in chat + doc.

## Spec coverage notes (honest scope)

- Long-term targets (§41: 100 courses, 1000 lessons, 365 daily…) are **not** claimed; first-release targets (§41/§42) are: 5 courses, 50 lessons, 20 scenarios, 100 knowledge checks, 30 daily lessons, 3+ programs published (12 defined), 15 worksheets. Remaining 15 paths ship as structured drafts pending content + review.
- Audio/video: block types + transcript/caption fields + player shells; no fabricated media assets — published lessons use text/interactive blocks until licensed media is supplied.
- Scholarly/professional review: workflow gates implemented; seeded foundational lessons are editorial general education with Qur'an references paraphrased and labelled pending qualified review — not marked scholar-approved.
