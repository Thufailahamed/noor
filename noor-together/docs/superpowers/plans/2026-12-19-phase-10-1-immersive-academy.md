# Phase 10.1 Advanced Interactive Academy Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Transform the Academy with an Immersive Learning Engine: branching visual stories (Our Stories), a Conversation Simulator, Relationship Skills Lab, Marriage Life Simulator, Financial Harmony Lab and Family Decision Lab, supported by an original character universe (6 couples), 20 environments, a lightweight Reanimated+SVG character animation engine, a full-screen story player, and Academy Studio graph validation — all publishable as data without app updates or LLM inference.

**Architecture:** New pure domain modules in `@noor-together/academy` (`immersive.ts` narrative graph types/validation/runtime, characters, environments; `skills.ts` Skills Lab + visual exercises + life/finance/family lab engines; `stories.ts` story + simulation content). Additive migration `0029_immersive_academy.sql` + generated seed. API routes under `/academy/stories|simulations|skills|labs|environments|characters` plus admin story-graph validation. Mobile: animated character + scene components (Reanimated + react-native-svg, no new native deps — no Skia/Rive/Lottie in the app today), full-screen story player (immersive manifest screen), skills/lab screens, dashboard redesign. No generative AI anywhere; subjective decisions are never scored.

**Tech Stack:** TypeScript, Hono, D1, React Native/Expo Router, Reanimated 4, react-native-svg, TanStack Query, Next.js admin, Vitest.

**Spec:** User Phase 10.1 brief §§1–23 (received text ends mid-§23; completion standards mirror Phase 10 §§56–64: tests, docs, honest limits).

## Global Constraints

- Preserve Phase 10 functionality/data; additive migration only. Personal Azure/Rose themes unchanged.
- No LLM/generative AI for stories, conversations or simulations. No Unity/Unreal; no new heavyweight engine. No server-side animation rendering; no continuous network sync for animation.
- Never gamify safety, abuse, religious obligations or serious difficulties: safety content stays private/draft; no good-spouse/bad-spouse or compatibility scoring anywhere; subjective choices carry perspectives, not right/wrong scores.
- Fictional characters are labelled fictional; the simulator never impersonates the user's spouse and never predicts spouse responses.
- Life/finance simulators use clearly labelled fictional assumptions and deterministic math; no personalized investment/medical/legal/religious advice; no real financial records read without the user's explicit action in existing tools.
- Religious content: same governance as Phase 10 (paraphrases labelled pending scholarly review; drafts unpublished).

## Review Focus

- Story graph with a missing choice target or unreachable ending must fail validation and cannot publish.
- A subjective story choice must never produce a score/compatibility label (assert result shape has no score fields).
- Story progress of one spouse must never be readable by the other spouse (owner-scoped) or admins.
- Finance lab math must be exact in integer minor units (allocation sums, debt interest) — off-by-one is a failure.
- Life simulator output must contain resource outcomes only (savings/hours/backlog), never relationship-quality scores.
- Reduced-motion mode must disable idle/blink/camera animation (static alternative).

---

### Task 1: Immersive domain engine (narrative graph, runtime, characters, environments)

**Files:** Create `packages/academy/src/immersive.ts`; Test `packages/academy/test/immersive.test.ts`.
**Interfaces:** Produces `StoryNodeKind`, `StoryDefinition`, `StoryChoice`, `StoryCondition`, `validateStoryGraph`, `createStorySession`, `advanceStory`, `availableChoices`, `CHARACTERS`, `COUPLES`, `ENVIRONMENTS`, `EXPRESSIONS`, `characterByKey`, `environmentByKey`.

- [ ] Failing tests: missing ref, unreachable node, cycle without exit, no ending, missing asset, published-without-review all error; runtime branches by choice + condition, sets variables, rejoins, checkpoints serialize/resume; registries have 12 characters / 6 couples / 20 environments.
- [ ] Implement graph validation (BFS reachability, cycle-exit check, ending check) + runtime.
- [ ] Tests + typecheck pass.

### Task 2: Skills Lab + visual exercises + Life/Finance/Family labs (domain)

**Files:** Create `packages/academy/src/skills.ts`.
**Interfaces:** Produces `SKILLS` (15), `evaluateSkillExercise`, `runLifeSimulation`, `LIFE_SIM_ASSUMPTIONS`, finance calculators (`budgetAllocation`, `emergencyFundPlan`, `debtPayoffProjection`, `purchaseSavingsPlan`, `housingAffordability`), `FAMILY_DECISIONS`, `evaluateFamilyDecision`.

- [ ] Failing tests: each exercise kind evaluates (reframe/listen/question/arrange/assumptions/boundary/appreciation builder/solution builder); finance math exact; life sim deterministic, resource-only outputs, no score fields; family decision returns trade-offs for every option.
- [ ] Implement engines + 15 skill definitions (each authored explanation/example/activity/source).

### Task 3: Story + simulation content

**Files:** Create `packages/academy/src/stories.ts`.
**Interfaces:** Produces `STORIES` (20 concepts: 4 flagship complete published, 16 structured drafts), `SIMULATIONS` (12 conversation categories, published).

- [ ] Author 4 flagship multi-chapter stories with branching, variables, conditions, explanations, reflections.
- [ ] Author 16 draft stories (synopsis, objectives, chapter outlines, playable first chapter graph) labelled draft.
- [ ] Author 12 conversation simulations as branching trees over the narrative runtime.
- [ ] Domain tests: every published definition passes `validateStoryGraph` with zero errors.

### Task 4: Database + seed

**Files:** Create `database/migrations/0029_immersive_academy.sql`, `scripts/generate-immersive-seed.mts`, generated `database/seeds/immersive_content.sql`; modify DB test + API vitest seed list.

- [ ] Tables: `academy_stories`, `academy_story_progress`, `academy_skills`, `academy_skill_attempts`, `academy_lab_sessions`, `academy_family_decisions`.
- [ ] Publication trigger on stories (published requires editorial_approved).
- [ ] DB tests: counts (4 published stories, 12 simulations, 15 skills, 20 environments aren’t rows — skills/stories counts), trigger gate, no user rows seeded, double-apply.

### Task 5: Types/features/validation + API

**Files:** Modify `packages/types/src/features.ts` (+academy DTOs in `academy.ts`), `packages/validation/src/academy.ts`; create `services/api/src/routes/academy-immersive.ts`; modify `services/api/src/index.ts`, `academy-admin.ts` (story validate endpoint).

- [ ] Endpoints: stories list/detail/progress, simulations list/detail (same runtime), skills list/detail/attempt, labs life-sim run + finance calc + family decisions list/evaluate, registries (characters/environments), admin `POST /admin/academy/stories/validate`.
- [ ] API tests: story progress isolation (spouse/third), branch persistence, skill attempt privacy, finance calc exactness via API, life-sim no-score shape, admin validation rejects broken graph.

### Task 6: Mobile immersive experience

**Files:** Create `apps/mobile/src/features/academy/animated.tsx` (AnimatedCharacter, StorySceneBackground), `apps/mobile/src/features/academy/immersive-screens.tsx` (stories, story player, simulations, skills, skill practice, labs); modify dashboard, manifest, localization, `modules/more.tsx` learn registry.

- [ ] Story player: full-screen immersive, layered scene, animated characters, dialogue panel, choices, explanations, chapters, pause/resume (API progress), text size, transcript toggle, auto-advance toggle, reduced-motion static mode.
- [ ] Skills Lab + exercise renderers (tap-based alternatives), Life Simulator (week choices → resource outcomes), Finance Lab (sliders/inputs → exact results), Family Decision Lab (options → trade-offs).
- [ ] Tests: manifest/components/copy integrity for new screens.

### Task 7: Admin Studio graph validation UI

**Files:** Modify `apps/admin/lib/academy-admin.tsx` (story validation section), API in Task 5.

- [ ] Studio can validate a story definition (paste/seeded) and shows graph errors; publish gate unchanged.

### Task 8: Docs + verification

**Files:** Create IMMERSIVE/STORY/SKILLS/LAB docs + `PHASE_10_1_IMPLEMENTATION_REPORT.md` + `PHASE_10_2_READINESS_REPORT.md`; update IMPLEMENTATION_STATUS, ROADMAP, FEATURE_REGISTRY (regen).

- [ ] Run domain/db/api/mobile/widgets tests, typechecks, admin build, wrangler dry-run, Expo export.
- [ ] Report actuals honestly (drafts, media, device QA Blocked).

## Honest scope notes

- §§24+ of the brief did not arrive (text ends mid-§23). Completion follows Phase 10's standards; anything in the missing tail (likely backend/admin/testing/docs detail) is covered analogously and flagged.
- Character artwork: procedural SVG figures with expression/pose variants + Reanimated idle/blink/speaking animation — a lightweight layered system, not hand-drawn sprite sheets or skeletal rigs. Reduced-motion renders static figures.
- Stories 5,6,8–13,15,16,18–20 ship as structured drafts with playable first chapters, not fake-complete; flagship slices are the 4 complete stories.
