# Academy UI/UX Audit — Phase 10.2

## Before

- Dashboard listed every Academy destination as 18 identical `ListRow`s, with no new-learner,
  returning-learner, paired/unpaired or in-progress hierarchy.
- Every Academy screen hard-coded warm-ivory cards/borders, producing low-contrast/incorrect
  surfaces in dark mode. Small gold labels used `#C5A46D` on ivory (insufficient text contrast).
- Catalog had no search, filters or artwork; course pages were plain cards.
- Lesson reading and every block shared the same card treatment; no course/story cover art.
- Story player silently fell back from `/stories/:key` to `/simulations/:key` on any error,
  masking real failures. Checkpoint save showed a toast but retained no retry state.
- Program “Open my program” pushed the programs list again (broken affordance).
- Workshops did not exist; onboarding was only a dense preferences form.

## Changes delivered

- **Theme-aware surfaces:** `academy/theme.ts` exposes `useAcademyTheme()` with designed light
  and dark editorial tokens (plus inherited personal Azure/Rose theme feedback). Cards, notices,
  labels and states use semantic paper/ink colours; no hard-coded ivory.
- **Editorial dashboard:** hero cover + contextual greeting (new learner vs activity), optional
  onboarding CTA, continue learning, today’s short lesson, featured story + featured course with
  covers, recommendations, current program, Learn Together state (paired/pending/active/unpaired
  explanation), practice cluster, personal learning-space cluster and a collapsed “Explore all”
  disclosure. Nothing is fabricated when there is no history.
- **Course discovery:** live search + path filters (only paths with published courses) + length
  filters + result count + empty state with recovery, featured cover card and compact cover list.
- **Course detail:** cover, meta pills, “What you will learn”, module lesson plan, start/continue
  action, enroll, certificate, honest offline-registration control and retryable assessment.
- **Lesson player:** block-specific layouts, reading cover, completion summary, accessible
  radio/checkbox/pressed states, toggleable ordering, live-region feedback, honest transcript-only
  media labels, no auto-completion on open.
- **Story player:** explicit route kind (no hidden fallback), cover/scene composition, chapter
  progress, immediate checkpoint save with retry + visible retry banner, reduced motion honoring
  both system and app setting, transcript, skip choices, replay.
- **Workshops:** list, detail with objectives/privacy, and run screen with private prep, explicit
  sharing controls, honest waiting states, participant completion and no-pressure leave.
- **Skills/Labs/Journal/Worksheets/Shared/Preferences:** theme-aware, accessibility roles/labels,
  disabled-until-valid submissions, shared worksheet viewing, schedule/mode/format preferences,
  onboarding link, honest offline copy.
- **Empty/loading/error:** loading states use shared skeletons; errors have retry; search and
  filters have explicit empty state; story save failures show retry banner; expired/cancelled
  shared sessions/workshops show recovery actions.

## Not done / unverified

- No native device/emulator run in this environment, so screenshots, VoiceOver/TalkBack,
  landscape, dynamic-type maximum, RTL and Android back-gesture verification are **Blocked**.
- Knowledge map, audio player and workbook page editor remain not built/partial; no claim made.


## Phase 10.3 visual refresh (course catalogue & learning experience)

- Added `ACADEMY_PATH_THEMES` (all 20 paths, light/dark palettes + motifs) and expanded
  `AcademyCover` to 19 motifs using path palettes.
- Added editorial component library (`AcademyHero`, `EditorialSection`, `StatStrip`, `CourseCard`,
  `PathCard`, `FeatureTile`, `EditorialNotice`, `ThemeMotifBadge`) matching the app's home/
  Our Life / Memories design language (serif editorial headings, soft tinted hero panels, original
  artwork, quiet stat pills, personal-theme primary buttons).
- Redesigned Academy Home, Paths, Path detail, Catalog, Course detail, Lesson player and refreshed
  Scenario, Program, Daily, Library, Search, Journal, Worksheets, My Learning, Certificates,
  Preferences, Safety, Stories list and Workshops headers.
- Course detail now has a cinematic path-themed hero with cover, editorial title, meta pills,
  progress and primary/outline actions; numbered “What you will learn”; module journey with
  lesson row cards; styled assessment and certificate callout.
- Lesson player now has a themed header with segmented progress, editorial reading panel with
  cover/alt caption, styled feedback, and a celebratory completion panel.
- Paths screen separates Published paths from “Authored & awaiting review” with honest counts;
  draft path detail shows authored-in-review state instead of an empty placeholder.
- Theme alignment: personal Azure Blue / Blossom Pink drives buttons/controls/personal hero soft
  backgrounds; path palettes drive educational heroes/covers; dark mode uses token values. All 20
  path accents verified ≥4.5 contrast on paper and soft in both schemes.
