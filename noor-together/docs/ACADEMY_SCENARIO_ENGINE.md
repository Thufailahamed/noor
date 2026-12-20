# Interactive Scenario Engine

Content: `packages/academy/src/scenarios.ts` (20 scenarios). Data model:
scenario → nodes (speaker + dialogue) → choices (label, explanation, perspective, next node).
Seeded into `academy_scenarios`, `academy_scenario_nodes`, `academy_scenario_choices`.

## Rules enforced by design and API

- Fictional adult characters with names, descriptions and illustration keys; no real people.
- Every choice carries an educational explanation and a named perspective ("The spouse who needs
  decompression", "Mutual care"…). Subjective relationship choices are **never** marked
  right/wrong and never produce a diagnosis, compatibility or health score.
- Factual knowledge lives in lesson checks/assessments instead — scenarios explore judgement.
- Responses are stored privately per user (`academy_scenario_responses`), used only to mark
  "started". An optional private reflection can be saved to the owner's journal.
- The engine (`scenarioStep`) guarantees choices point at real nodes and paths terminate;
  domain tests assert this for all 20 scenarios.

## Review metadata

Scenarios carry `reviewStatus` (editorial_approved for the published set). Scenarios touching
safety, abuse or coercion are **not** published as joint exercises; the safety path ships private
resources only (see `ACADEMY_PERSONAL_SAFETY.md`).

## Flagship slice verification

Vertical slice 3 (illustrated fictional scenario with branching decisions, explanations, review
metadata, optional private reflection) is verified by API tests
(`POST /academy/scenarios/stressed-homecoming/respond`) and domain tests.
