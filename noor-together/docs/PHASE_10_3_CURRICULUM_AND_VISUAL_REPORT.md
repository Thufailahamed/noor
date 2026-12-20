# Phase 10.3 — Complete Curriculum, Verified Materials & Editorial UI Refresh

This follow-up to Phase 10.2 completes authored educational content for **all 20 learning paths**
and refreshes the Academy UI with a path-themed editorial design system aligned with the app’s
home, Our Life and Memories screens.

## Curriculum completed

- **20 authored courses** (was 5): **15 published editorial courses** and **5 complete
  review-gated drafts** (Rights & Responsibilities; Marital Intimacy & Wellbeing; Islamic
  Parenting; Growing in Faith Together; Healthy Relationships & Personal Safety).
- **170 authored lessons** (was 50): 130 published lessons + 40 draft lessons. Existing 5
  foundational courses remain 10 lessons each; the 15 new courses each contain 8 lessons across
  2 modules with reading, cards, knowledge checks (MCQ + true/false), skill block, private
  reflection, practical activity, sources and summary.
- **15 published learning paths** (was 5); 5 review-gated paths remain draft. Every one of the
  20 paths now has an authored course; published paths expose their course, while draft paths
  show an honest “Course authored — awaiting qualified review” state and stay inaccessible to
  learners.
- **Materials expanded:** scenarios 20→**26**, daily lessons 30→**40**, programs 12→**18**
  (13 published), worksheets 15→**23**. New materials align with newly published paths:
  preparing for marriage, newlywed rhythms, emotional intelligence, appreciation, family
  boundaries, parenthood preparation, long-distance marriage, difficult seasons, career and
  marriage, lifelong marriage.
- **Review governance preserved:** new published courses are general editorial relationship
  education using original editorial sources (no new religious claims or fabricated citations);
  all review-gated courses are seeded as `draft` with draft lessons/artwork. Draft paths and all
  40 draft lessons remain hidden from learner APIs. Existing religious references remain
  `verification_pending`; nothing claims scholarly or professional approval.
- **Database seed** regenerated: `academy_content.sql` now ~893 KB (20 courses, 170 lessons,
  26 scenarios, 18 programs, 23 worksheets, 40 daily lessons) and applies idempotently; DB tests
  verify draft/published counts, gates and seed constraints.
- **Content validation:** 0 errors, 16 expected draft-story warnings, branch reports 32/32.

## Verification of all published courses

New API test `every published course, module, lesson, knowledge check and draft gate works
end-to-end` walks **all 15 published courses, all 40 modules, all 130 published lessons**:
fetches each course and lesson, asserts block structure/checks/reflection/activity/sources,
enrolls each course, submits a correct knowledge check, also verifies 26 scenarios, 23
worksheets, 18 programs (13 published), 130 library lessons, daily lesson, and confirms draft
review-gated courses return 404 to learners. All pass.

## UI design refresh (home-level editorial quality)

- **Path theme system:** `ACADEMY_PATH_THEMES` in `packages/academy/src/design.ts` gives all 20
  paths distinct light/dark palettes (soft, softAlt, accent, secondary, ink) and motifs. Every
  accent meets ≥4.5:1 contrast on paper/soft in both modes (domain-test verified).
- **Original artwork:** `AcademyCover` expanded from 10 to **19 motifs** (arch, conversation,
  bridge, coins, home, story, workshop, path, garden, study, compass, bloom, sprout, horizon,
  sunrise, mountain, lantern, hearth, shield) using path palettes; compact and full covers for
  courses, paths, stories, workshops and tiles.
- **New components (`components.tsx`):** `AcademyHero` (personal-theme soft hero with editorial
  serif, ornament, cover badge), `EditorialSection` (serif section header + rule), `StatStrip`,
  `CourseCard` (featured, standard and horizontal-scroll compact), `PathCard`, `FeatureTile`,
  `EditorialNotice`, `ThemeMotifBadge`.
- **Screens redesigned:** dashboard (personal-theme hero, stats, today lesson card, horizontal
  continue courses, course carousel, cinematic featured story, current program, practice tiles,
  Learn Together card, quick-link learning space, collapsed all-destinations), paths (published
  vs review-gated sections with themed path cards), path detail (themed hero + featured course /
  honest review card), catalog (hero, search, horizontal path filter chips, length filters,
  featured course card + rich full-width course rows), course detail (cinematic themed hero,
  “What you will learn” numbered panel, module journey with lesson row cards, polished
  assessment with option radio styling/result panel, certificate callout), lesson player
  (themed header with segmented progress, editorial reading cover/layout, styled feedback, new
  completion panel), plus hero/editorial refresh across scenarios, programs, daily, library,
  search, journal, worksheets, my learning, certificates, preferences and safety, and story
  list/workshop headers.
- **App themes:** Academy heroes use personal `primarySoft` on personal pages and path themes on
  content pages, so Azure Blue and Blossom Pink themes remain visible inside the Academy; dark
  mode uses designed dark surfaces, not inversion.
- **Data addition:** lesson detail API now returns `pathKey` so the lesson player uses the same
  path theme as its course; search API now returns complete path metadata for the themed search
  results card (previously would have lacked fields for the UI card).

## Test & build verification

- Domain: **39 tests** (was 38; added 20-path themes/dark-light/contrast assertions).
- Database: **14 tests** (updated catalog counts, all migrations/seeds apply twice, gates and
  constraints pass).
- API: **252 tests** across 20 files (`--maxWorkers=2`; +1 full-curriculum end-to-end
  verification test). Focused Academy files 39 tests pass.
- Mobile: **64 tests** (was 63; added path-theme editorial component/UI check).
- Content validation: PASS, 0 errors, 16 expected draft warnings, counts above.
- Admin Next build, mobile TypeScript, API/type/validation/api-client typechecks pass.
- Expo export iOS+Android succeeds; 12 MB Hermes bundle each (was 11 MB).
- Wrangler dry-run pass: 5,873.94 KiB raw / 1,156.62 KiB gzip. Full API suite ran in 75.57s
  (`--maxWorkers=2`).

## Remaining limits (unchanged/honest)

No scholarly/professional review completed (5 complete draft courses await review; existing
religious paraphrases pending); 16 story drafts/1 workshop draft remain; no licensed audio/video
or hand-drawn plates; no device/simulator QA, screenshots, VoiceOver/TalkBack/RTL/large-text,
two-device, offline cache/profiling; localization English-only reviewed; admin sessionStorage
risk inherited. Phase 11 commercial work has not started.
