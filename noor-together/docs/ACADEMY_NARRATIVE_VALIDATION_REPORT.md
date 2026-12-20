# Narrative Validation & Branch Coverage Report (Phase 10.2)

Tool: `validateStoryGraph` and `storyBranchReport` in `packages/academy/src/immersive.ts`,
invoked by domain tests, the CI validation script, API publish gate and Academy Studio.

## Validation now blocks

- Missing/duplicate node, chapter, character, environment, source, skill or exercise refs.
- Unknown node kinds, invalid expression/camera/decisionKind values, missing required text,
  dialogue missing speaker/text, decisions without ≥2 choices or with stray nextNodeId.
- Empty choice labels, missing explanations/perspectives, missing next node, duplicate choice
  IDs (within/across nodes), non-terminal `story_end`, missing start/start at ending.
- Malformed conditions (missing var/value, unknown op, numeric comparison with non-number),
  non-primitive variable values, warnings for variables read but never set.
- Unreachable nodes, missing endings, **dead ends** (non-ending node with no exit), **traps**
  (reachable node that cannot reach any ending via reverse reachability), self-loops and closed
  SCC cycles with no exit/end.
- Published chapters with no nodes (blocking), unapproved/missing review on published content.
- Branch report traversal catches choices that fail to advance, unreachable condition-gated
  choices (reported), and counts endings/paths/max depth.

## Results (`docs/academy-content-validation.json`)

- **32 definitions validated** (20 stories [4 published, 16 drafts] + 12 simulation).
- **0 errors** for all definitions; **16 warnings** — expected: 16 draft stories have an outlined
  second chapter without nodes yet (UI labels them in development; detail 404s).
- **87/87 authored choices reachable**; every reachable branch terminates at `story_end`; no
  dead ends/traps/unreachable nodes/closed cycles; endings per definition recorded.
- Published flagship stories have two chapters each; completion now marks the final chapter
  complete when reaching `story_end` (runtime fix from replay tests).
- Tests include exhaustive traversal of every branch for all narratives and negative tests for
  dead ends, empty labels/explanations, invalid expression/cast, uncovered chapters, duplicate
  choice IDs and invalid conditions.

## Runtime checkpoint integrity (`PUT /academy/stories/:key/progress`)

Previously trusted client-supplied `variables`, `history`, `completedChapters` and `finished`.
Now `replayStorySession(def, nodeId, takenChoices)` replays from the start server-side; the
server derives all state and rejects impossible/extra choices, wrong target, or claiming
`finished` before a valid ending (422). Completion tracking is emitted only on first finish.
Spouse/third-party reads still return `progress: null` (API tests).

## Studio workflow

`POST /admin/academy/stories` (create draft, validated), `GET /admin/academy/stories` (list),
`GET /admin/academy/stories/:key` (validation + coverage + review history), `POST .../review`
(editorial/religious/professional decision recorded in `academy_immersive_reviews`),
`POST .../publish` (re-validates graph + approved review; DB trigger second gate).
Studio UI supports JSON validation, starter template draft create, review, publish, coverage.

## Limitations

- 16 drafts remain intentionally unfinished first-chapter previews, not passable full stories.
- Draft stories are not learner-accessible (404) until published.
- No device/audio narration sync verification (no audio exists).
