# Assessment Engine

## What is assessed

Factual lesson knowledge only: each course has a 10-question assessment built from its lessons'
multiple-choice knowledge checks. Matching, ordering and categorize blocks are graded formatively
inside lessons with explanations; scenario choices and reflections are never graded.

## What is never assessed

No marriage-health score, compatibility score, spiritual score, spouse-performance grade,
emotional-maturity ranking or leaderboard exists anywhere in the Academy. Educational progress
(courses/lessons completed) is displayed as progress, never as a judgement of a relationship.

This is enforced structurally: the engine (`evaluateAssessment`, `courseProgress`) returns only
percent-correct for factual questions and completion counts. There is no field in any DTO or
table for a relationship score.

## Behaviour

- Pass mark 70% (`passed` boolean). Unlimited free retries; every attempt is stored
  (`academy_assessment_attempts`) with the user's answers, visible only to the owner.
- Explanations are returned for every question after submission (teach-back), including correct ones.
- Certificates require 100% lesson completion **and** a passing assessment (see
  `ACADEMY_CERTIFICATES.md`).
- Lesson-level checks (`POST /academy/lessons/:id/check`) reuse `evaluateExercise` server-side and
  return the same explanations without affecting any score.

## Verification

Domain tests (perfect answers pass, empty answers fail, 10 explanations) and API integration test
(Journey 10) cover pass/fail, retry and certificate gating.
