# Academy Content Validation Report (Phase 10.3)

## Pipeline

Command (repo root): `node_modules/.bin/tsx noor-together/scripts/validate-academy-content.mts`
Implementation: `validateLessonContent`, `validateAcademyCatalog`, `storyBranchReport`,
`validateWorkshopDefinition` in `packages/academy/src/`. Machine-readable output:
`docs/academy-content-validation.json`.

## Latest run — PASS

- **20 paths; 20 authored courses = 15 published editorial + 5 review-gated draft; 170 authored
  lessons = 130 published + 40 draft; 9 sources; 26 scenarios; 40 daily lessons; 18 programs; 23
  worksheets; 15 skills; 20 stories (4 published / 16 drafts); 12 simulations; 2 workshops (1
  published); 12 characters; 6 couples; 20 environments.**
- **Errors: 0.** Warnings: **16** — only the 16 draft stories’ outlined second chapter (no nodes
  yet), intentionally labelled in development; published content has zero warnings.
- Narrative branches: **32/32 valid, 87/87 choices reachable**, all paths end at `story_end`.
- New checks added: every path has ≥1 authored course; published paths have a published course;
  published courses must have approved review and (if classified religious/professional) matching
  review; all 20 lessons paths validate against source registry; all path themes verified in
  domain tests (light/dark + accent contrast).

## What blocks publication (errors)

Lesson structural/source/alt-text/transcript errors; missing path/course; published course
without editorial approval or required classification review; scenario/daily/skill/source errors;
story graph dead ends/traps/unreachable/cycles/invalid references/empty choice copy/assets;
workshop privacy/asset/review errors. No executable code accepted in content definitions.

## CI & runtime gates

Run script in CI and fail non-zero on errors; upload JSON artifact. API publish endpoints
re-validate lessons/stories; DB triggers enforce lesson/story/workshop review gates; draft
courses/lessons are hidden from learner endpoints by DB status join (`status='published'`).
