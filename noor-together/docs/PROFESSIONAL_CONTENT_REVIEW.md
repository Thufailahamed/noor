# Professional Content Review

## Scope requiring professional review

Mental wellbeing, relationship conflict, domestic abuse/safety, intimacy education, parenting,
financial education, medical topics, legal topics (contracts, mahr legal aspects by jurisdiction).

## How it works in the Academy

- Lessons/courses carry `professional_review` (`verification_pending` → `professionally_reviewed`),
  recorded with reviewer identity, scope and date in `academy_content_reviews`
  (`review_type='professional'`). `POST /admin/academy/lessons/:id/review` with a
  `content.review` permission records decisions; publication of `classification='professional'`
  content is blocked until `professionally_reviewed` (DB triggers + API gate).
- Reviewer credentials are the admin user's recorded account/role — **no reviewer is fabricated**
  and no endorsement is claimed without a real, recorded review.

## Today's honest status

**No Academy content has completed professional review.** The five published courses are general
editorial education with `professional_review=verification_pending` and explicit "not therapy /
not medical, legal or financial advice" labelling. Intimacy (Path 12), parenting-preparation,
difficult-times and safety curricula remain drafts until qualified reviewers approve them.

## Encountered disclaimers

Lessons state they are not a substitute for qualified counselling, medical, legal, financial or
religious professionals, and direct learners to those professionals where topics exceed general
education (conflict lesson 10, finance lessons 8–9, safety resources).
