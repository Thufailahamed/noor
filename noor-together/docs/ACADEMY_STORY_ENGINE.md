# Story & Conversation Simulation Engine (Phase 10.2)

See `ACADEMY_NARRATIVE_VALIDATION_REPORT.md` for full validation/coverage results and
`ACADEMY_ILLUSTRATION_QUALITY_REPORT.md`/`ACADEMY_ANIMATION_QUALITY_REPORT.md` for presentation.

## Model & validation

- `StoryDefinition` typed data (13 node kinds, choices with label/next/explanation/perspective/
  decisionKind, variables/conditions, chapters, assets, sources, skills, status/review).
- `validateStoryGraph` (10.2 hardened): schema/cast/expression/camera/condition checks, duplicate
  IDs, missing refs, unreachable nodes, dead ends, traps that can't reach ending, self-loops/closed
  cycles, missing/unreachable endings, non-terminal story_end, uncovered chapters for published,
  empty choice labels/explanations, choice next-node requirement, exercise ref check, approved
  review requirement. Draft chapters without nodes warn only.
- `storyBranchReport` traverses every reachable branch; result 32 definitions valid, 87/87 choices
  reachable, 0 dead ends; 16 draft warnings for outlined chapter 2.

## Runtime & persistence

- `advanceStory` rejects advancing a finished story, applies node/choice variable writes and
  conditions, marks chapter_end and final story_end chapter complete, records history/choices.
- `replayStorySession(def, nodeId, takenChoices)` deterministically derives checkpoint from start;
  server PUT rejects impossible/extra choices or premature `finished` (422) and persists derived
  variables/history/completedChapters/takenChoices/finished. Existing API tests updated to send
  valid playthrough choices. Completion event tracked only on first finish.
- Published: 4 stories (The Unspoken Expectation, A Difficult Day, The Unexpected Expense, Our
  First Ramadan) + 12 simulations; 16 drafts remain first-chapter previews (404 to learners).
- Player: explicit route kind (no silent story→simulation fallback), immediate save with retry +
  banner, replay, decisions/explanations, transcript, reduced-motion camera/characters, accessible
  continue/choices; exercise refs route via `exerciseRouteFor` to Skills Lab or Labs (finance-lab
  fixed to `labs:finance`).
