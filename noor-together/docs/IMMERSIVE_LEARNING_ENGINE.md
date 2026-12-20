# Immersive Learning Engine (Phase 10.1)

The Immersive Learning Engine extends the Phase 10 Learning Engine with narrative and simulation
primitives, all pure data in `@noor-together/academy`:

- `immersive.ts` — story graph types (12 node kinds), condition AST (typed, no code),
  `validateStoryGraph`, runtime (`createStorySession`, `advanceStory`, `availableChoices`),
  character universe (6 couples / 12 characters), environment registry (20 environments).
- `stories.ts` — Our Stories (4 flagship published + 16 structured drafts) and the
  Conversation Simulator (12 published simulations).
- `skills.ts` — Relationship Skills Lab (15 skills + 8 exercise kinds), Marriage Life Simulator,
  Financial Harmony Lab calculators, Family Decision Lab.

## Publishing without app updates

Definitions are seeded into D1 (`academy_stories.definition` JSON, `academy_skills`,
`academy_family_decisions`) by `scripts/generate-immersive-seed.mts`. New stories/sims/skills are
new rows; the mobile player renders any valid graph generically. Seed commands are in the
generator header; never hand-edit generated SQL.

## Invariants

- No executable code in definitions: conditions are `{var, op, value}` / `all` / `any` trees.
- Subjective decisions carry `decisionKind` + perspective + explanation — the runtime never
  produces scores, compatibility labels or diagnoses (domain tests assert session shape).
- Safety stays out of entertainment: no story/simulation depicts abuse or coercion as a solvable
  puzzle; safety resources remain the separate, private, untracked Phase 10 surface.
- No LLM/generative AI anywhere in serving paths; no server-side animation; reduced-motion
  renders static figures (see `CHARACTER_ANIMATION.md`).


## Phase 10.2 additions

- `workshops.ts`: `WORKSHOPS`, `workshopByKey`, `validateWorkshopDefinition`.
- `immersive.ts`: hardened `validateStoryGraph`, `storyBranchReport`, `replayStorySession`.
- `content-validation.ts`: `validateLessonContent`, `validateAcademyCatalog`.
- `design.ts`: `ACADEMY_DESIGN_TOKENS`, `ACADEMY_PALETTE`, `academyContrastRatio`.
- `skills.ts`: `exerciseRouteFor` maps story exercise refs to `/learn/skill` or `/learn/labs`.
- API: `/academy/workshops*` (+ admin validation), server-replayed story progress, shared
  worksheet read endpoint, new Studio endpoints; migration `0030`.
