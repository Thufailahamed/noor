# Phase 10.2 Master Audit — Initial State, Defects and Remediation

**Date:** 2026-12-19 · **Scope:** NOOR Together repository, active Academy implementation under
`noor-together/` (domain package, D1 migrations/seeds, API routes, mobile screens, admin Studio,
tests, docs). Root-repository NOOR Quran content was left untouched.

## Method

1. Read all Phase 10/10.1 reports, architecture, curriculum, design, narrative, character,
   privacy, safety, security, performance, offline, Studio and cost documents.
2. Inspected actual code in `packages/academy/src`, `services/api/src/routes/academy*.ts`,
   `apps/mobile/src/features/academy/*`, `apps/admin/lib/academy-admin.tsx`, migrations
   `0028`/`0029`, seed generators and tests.
3. Ran the baseline suites before changing behaviour: domain 28 tests, database 13 tests,
   API 237 tests, mobile 61 tests.
4. Classified each area and fixed functional/privacy defects before UI refinement.

## Initial feature inventory (before changes)

| Area | State found | Classification |
| --- | --- | --- |
| Learning engine (blocks, scenarios, programs, catalogue, recommendations) | Implemented and unit tested | Implemented + refinement |
| 5 published foundational courses (50 lessons, 100 checks) | Implemented; source labels honest | Implemented; content gate blocked by external review |
| 20 scenarios / 30 daily lessons / 12 programs / 15 worksheets | Implemented; daily source labels had two misapplied citations | Implemented + fixes |
| Our Stories (4 published of 20) | Implemented; narrative validator missed dead ends, bad expressions/cast, chapter coverage, choice quality; story progress trusted client variables/finished flag | Partially implemented + defects |
| Conversation Simulator (12) | Implemented; `finance-lab` exercise reference in story had no route (dead “exercise” link) | Implemented + fixed |
| Skills Lab (15 skills) | Implemented; empty answers could submit; ordering had no remove affordance | Implemented + refinement |
| Labs (Life Simulator / Financial Lab / Family Decision Lab) | Deterministic, no relationship scores | Implemented + accessibility/theme refinement |
| Learn Together | Basic sync; host could accept own invitation, actions without baseRevision bypassed stale checks, advance before spouse accepted allowed, leave left participant flagged joined | Broken edge cases + security defects |
| Journal sharing | Owner-scoped; editing a previously shared entry after unlink + re-pair silently attached it to the new spouse | **Privacy defect (P0)** |
| Worksheet sharing | Owner could read; shared responses had no spouse read path; re-pair leaked old shared response | **Privacy defect (P0)** + missing feature |
| Couples workshops | No workshop engine/schema/routes/screens; brief flagship “Our Shared Vision Workshop” missing | Missing |
| Academy onboarding | Preferences screen only; no optional short onboarding flow; schedule/mode not persisted | Missing / partial |
| Dashboard | Dumped 18 feature links; no new/returning/empty/pairing state nuance | Generic + needs redesign |
| Course discovery | 5 cards only, no filters/search/cover art | Partial |
| Lesson player | Works; card template for every block; no cover art; some unlabeled Pressables; no completion summary | Partial |
| Story player | Works; silent story→simulation fallback on error, debounced save without retry feedback, procedural scene minimal | Partial + reliability defects |
| Dark mode | Warm ivory cards hardcoded across Academy | Defect |
| Narrative validation | Missing dead-end/trap detection, all-branch coverage report, choice/cast/expression/chapter checks | Partial |
| Content validation pipeline | Domain test asserted some invariants; no CI-ready machine-readable report | Partial |
| Academy Studio | Counts, lesson list, structure-less JSON story validation; browser `prompt` correction; no story authoring/review/coverage, workshop inspection, source/review view or catalog validation | Partial |
| Programs | “Open my program” button pushed the list route again (dead control); DB already had enrollment id but DTO didn't expose it | Broken UI control |
| Realtime | Academy events published but mobile realtime map did not invalidate Academy queries | Reliability defect |
| Character universe | Two conflicting character lists existed (`ACADEMY_CHARACTERS` 6-couple list vs actual 12 `CHARACTERS`); immersive seed did not seed character sheets | Inconsistency |
| Accessibility | Tap alternatives existed; unlabeled ordering/choices/flashcards, no dynamic live-region feedback | Partial |
| Offline | Server download ledger only; mobile copy implied lessons stayed offline; no durable device cache/outbox | Partial; copy was misleading |
| Localization | English only; non-English dictionaries empty fallback | Foundation only; blocked by review |
| External reviews | None completed for Qur'an/hadith paraphrases or sensitive topics | **Blocked gate** |
| Audio/video/illustrations | No licensed media; procedural SVG only | **Blocked / partial** |
| Native device QA, screenshots, profiling, two-device physical test | No device programme | **Blocked** |

## Prioritized remediation and completion status

**P0 privacy/security (fixed in Phase 10.2):**
1. Journal/worksheet shares tied to the couple they were created in; unlink resets shared rows to
   private; re-pair edit cannot hand old content to a new spouse. Server tests added.
2. Story checkpoints derive variables/history/chapters/finished from server-side replay of the
   choice sequence; forged finishes and invented variables are rejected (422).
3. Learn Together and Workshops enforce guest-only acceptance, both-joined transitions, required
   base revisions, state validity, 410 expiry and leave cancellation. Host cannot fabricate
   spouse presence.
4. Shared worksheet read endpoint is couple-scoped and returns only currently shared rows;
   revoking hides immediately.
5. Adult-path guards added to check/assessment/certificate/bookmark endpoints; dashboard totals
   exclude sensitive-path rows.

**P1 functional/reliability (fixed):**
- Narrative validator + branch report + replay; all 32 narratives validate with 87/87 choices
  reachable and every path ending at `story_end`.
- Program enrollment id exposed; dead button now opens the actual program.
- Realtime invalidates Academy queries for any `academy.*` event (session, journal, workshop).
- Downloads validate published content/type; unavailable media types rejected honestly.
- Goal: exercise refs route to Skills Lab or Labs; `finance-lab` dead link fixed.
- Daily lesson misapplied citations corrected; Qur’an 4:21 registered and linked to the nikah
  lesson; hospitality/shared-intention citations changed to original editorial.
- Character list consolidated to 12 consistent characters/6 couples; 12 character sheet asset
  rows seeded.
- Mobile copy no longer claims offline lessons are cached.

**P1 product completeness (implemented in 10.2):**
- Our Shared Vision Workshop: full vertical slice (domain, migration `0030`, generated seed,
  API, privacy, sync revisions, mobile list/detail/run screens, tests).
- Optional onboarding with persisted schedule/mode/format preferences.
- Theme-aware Academy surfaces and tokens with verified contrast.
- Original procedural vector cover system for courses/stories/workshops/paths, and composed
  scene/environment art.
- Functional Studio tabs: lesson review/publish/correct, story create/review/publish/coverage,
  workshop registry/validation, source registry/reviews, catalog validation report.
- Machine-readable CI validation script + report.

**Still blocked / not done (not claimed):**
- Qualified Qur’anic/hadith verification and professional review (content remains pending
  review; external reviewer queue exists).
- 16 draft stories are unfinished concepts; one workshop is a draft.
- Hand-drawn illustration plates, licensed narration/audio/video.
- Native device/simulator QA, screenshots, two-physical-device test, FPS/memory/battery measurement.
- Durable offline cache/outbox; full localization/RTL device QA; admin cookie auth and E2EE.
