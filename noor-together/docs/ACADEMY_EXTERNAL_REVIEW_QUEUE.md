# Academy External Review Queue

**Blocked gate:** qualified reviewers are not available in this environment. No review record is
fabricated. Content remains labelled `verification_pending`; safety-related and intimacy/
parenting drafts remain unpublished. Reviews must be recorded through the existing workflow
(`academy_content_reviews` / `academy_immersive_reviews`) by an authorized reviewer with
credentials documented.

| Priority | Content | Review needed | Current state | Publication rule |
| --- | --- | --- | --- | --- |
| 1 | 15 published courses (130 published lessons) Qur'an/hadith paraphrases: 30:21, 4:19, 4:21, 2:228, 42:38, hadith theme | Qualified Qur'an/hadith reviewer: verify exact reference, translation wording, context/scope; approve or request corrections | Published with explicit editorial + `verification_pending` labels; paraphrases only | Do not mark `scholarly_approved` until review recorded; any correction returns version to re-review |
| 2 | `navigating-disagreements/unhealthy-patterns` (safety awareness within conflict course) | Qualified professional (domestic abuse/safety specialist) to review safety framing, referral guidance, no-reconciliation-pressure wording | Published editorial with protective framing; needs professional review | Professional review required before continuing publication claims; safety resources always free |
| 3 | Complete authored draft courses: `islamic-rights-and-responsibilities`, `marital-intimacy-and-wellbeing`, `islamic-parenting-academy`, `growing-in-faith-together`, `healthy-relationships-and-personal-safety` (8 lessons each, 40 lessons) | Qualified scholar (rights/faith) and professionals (safety/abuse, counselling, parenting, health/intimacy) | Complete lesson outlines/checks/activities seeded as `draft`; zero published lessons; 404 to learners | No publication until matching reviews approved; assessment/editing after review |
| 4 | 16 draft story concepts + 1 draft workshop | Editorial completion + authoring; qualified scholarly/professional review if sensitive lesson/safety content added | Drafts only; detail 404 to learners | Must pass graph validation and approved review before publish |
| 5 | Regional safety resource directories | Region-verified local services with verification date | Deliberately not hard-coded; safety page directs users to verify local emergency services/trusted professionals | Only publish verified regional entries; safety page never paywalled |
| 6 | Hadith `hadith-tirmidhi-kindness` | Verify wording, edition, number if ever cited | Unused theme; pending | Keep unnumbered until verified |
| 7 | Audio/video/narration | Licensing review and religious content review for any recorded Qur'an/dua; no synthetic narration of sacred text | None recorded | Transcript-first; publish only with rights records |
| 8 | Localization (ar, ur, tr, id, ms, bn, fr, ta, si) | Human translation + review for UI and especially religious/sensitive content | English only; other dictionaries empty fallback | No machine-translated religious content publishes |

## How to clear a queue item

1. Reviewer reads exact content version (lesson blocks/story nodes/workshop steps) and sources.
2. Record review: `POST /api/v1/admin/academy/lessons/:id/review` or
   `/admin/academy/stories/:key/review` with `reviewType`, `status`, `note` (reviewer identity
   from authorized admin session; audit log entry written).
3. For lesson publish, classification and matching review must pass server gate; story/workshop
   publish re-runs graph/definition validation and review gate. Corrections bump version and
   require re-review.
4. Update source `last_verified` only through a controlled migration/tool after verification;
   currently no admin UI endpoint to fake-verify sources.
