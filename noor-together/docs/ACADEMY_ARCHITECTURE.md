# NOOR Academy — Architecture (Phase 10.2)

## Layers

1. **Domain package `@noor-together/academy`** (`packages/academy/src/`): pure, dependency-free
   TypeScript: typed 20-kind lesson-block schema (`blocks.ts`), catalogue (`catalog.ts` + Phase
   10.3 `curriculum-builder.ts` / `curriculum-published-1.ts` / `curriculum-published-2.ts` /
   `curriculum-drafts.ts`: **20 paths, 20 authored courses [15 published / 5 draft], 170 authored
   lessons [130 published / 40 draft], 9 sources**, 26 scenarios, 40 daily lessons, 18 programs,
   23 worksheets), deterministic engines (`engines.ts`), immersive narrative graphs, validation,
   replay, branch report, characters/environments (`immersive.ts`), content library (`stories.ts`,
   `skills.ts`, `workshops.ts`), design tokens incl. 20 path themes (`design.ts`), content
   validation pipeline (`content-validation.ts`).
2. **Database (D1):** `0028_academy.sql` (catalog/progress/privacy), `0029_immersive_academy.sql`
   (stories/skills/labs/characters/environments), **`0030_academy_mastery.sql`** (workshops, runs,
   participants, private responses, immersive review log, preferences schedule/mode, supporting
   indexes). Seeds are generated: `academy_content.sql` + `immersive_content.sql` (includes
   workshops and 12 character sheet assets), idempotent `INSERT OR IGNORE`. DB triggers enforce
   review gates for lessons, stories and workshops.
3. **API** (`services/api/src/routes/academy.ts`, `academy-immersive.ts`, `academy-workshops.ts`,
   `academy-admin.ts`): Hono routes under `/api/v1/academy` and `/api/v1/admin/academy/*`.
   Server-side authorization: `requireUser` personal learning, `requireCouple`/membership checks
   shared sessions/workshops/shared worksheet reads, admin role + permission middleware for Studio,
   manual couple scoping with 404 for outsider/re-paired access. Server-derived story checkpoints
   (replay), revision/state machines, private worksheet/journal/workshop response enforcement.
4. **Mobile** (`apps/mobile/src/features/academy/`): `components.tsx` (AcademyHero,
   EditorialSection, StatStrip, CourseCard, PathCard, FeatureTile, EditorialNotice,
   ThemeMotifBadge), `screens.tsx` (path-themed dashboard, paths, path detail, catalog filters,
   course/assessment, lesson player, scenarios, programs, daily, library, search, journal,
   worksheets+shared, Learn Together, my learning, certificates, preferences, safety),
   `immersive-screens.tsx` (stories/simulations/skills/labs), `workshop-screens.tsx`,
   `onboarding.tsx`, `theme.ts` (path themes + personal theme accents), `art.tsx` (AcademyCover
   19 motifs), `animated.tsx` (stateful SVG/Reanimated characters + composed environments).
   Typed client `api.academy.*`; manifest reg `learn` module.
   Realtime `academy.*` events invalidate `['academy']` query cache (no payload content).
5. **Admin Studio** (`apps/admin/lib/academy-admin.tsx`): tabbed functional workspace — overview,
   lessons (create/review/publish/correct), stories (list/detail coverage/validate/create/review/
   publish), workshops (inspect/validate), sources/reviews, catalog validation. Never queries
   private learner rows.

## Content & review flow

Domain/seeded or Studio-created content → validation (blocks/graph/workshop) → draft → review
record (editorial/religious/professional) → gated publish (API + DB trigger). Lesson corrections
bump version and force re-review; story creation always starts as draft; workshop validation
enforces private-step/privacy rules. External review queue documents required human approvals;
nothing currently claims `scholarly_approved`.

## No-LLM design

No generative AI, LLM calls, runtime lesson generation, AI counselling, spouse simulation or
private-content analysis exists in the serving path. Deterministic recommendations use only
explicit user choices/enrollments/completions; skills/labs are authored deterministic
simulations; realtime sync carries ids/status only.

## Main tables added in 10.2

`academy_workshops`, `academy_workshop_runs`, `academy_workshop_participants`,
`academy_workshop_responses`, `academy_immersive_reviews`; `academy_preferences` gains
`preferred_schedule` and `preferred_mode`. Existing tables unchanged except additive columns and
indexes. See `DATABASE_SCHEMA.md` (regeneration possible with `scripts/gen-docs.mjs`; not auto-run
here) and migration `0030_academy_mastery.sql`.
