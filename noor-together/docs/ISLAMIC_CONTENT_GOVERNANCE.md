# Islamic Content Governance (Academy)

## Principles

1. **No ruling without qualification.** Academy lessons are editorial general education. They do
   not issue fatwas, marriage rulings, zakat calculations-as-rulings, or fiqh positions.
2. **Paraphrase, don't fabricate.** Qur'an references are paraphrases pointing to verified
   translations. Hadith are used only as general themes until verified in a checked edition.
3. **Differences are named.** Where scholars legitimately differ (rights, mahr, finance), content
   says so and directs learners to qualified scholarship instead of presenting one view as universal.
4. **AI is never a reviewer.** Nothing in the Academy is AI-generated at serving time, and
   AI-drafted text would still require the same human review gates before publication.
5. **Consent is never overridden by "responsibility".** Intimacy, finance and family content never
   frames duties as permission to override a spouse's consent or safety.

## Content statuses

Draft → source verification pending → religious review pending → professional review pending →
editorial review pending → approved → published; plus correction_required and archived.
Implemented as `academy_lessons.status` + `review_status`/`religious_review`/`professional_review`
columns and `academy_content_reviews` records. See `ACADEMY_CONTENT_REVIEW_WORKFLOW.md`.

## Current truthful status

All 50 published lessons: `classification=editorial`, `review_status=editorial_approved`,
`religious_review=verification_pending`. They are labelled on every screen/API response as
pending qualified scholarly review. Paths 8 (Rights), 12 (Intimacy, also professional) and 20
(Safety) are unpublished drafts. No content claims scholar approval that has not happened.

## Existing Deen corpus

Verified Tanzil Qur'an text and licensed translations already in D1 (Phase 6) remain the source
of truth for quoted scripture. Future Academy religious lessons should link those verified
references through the source registry rather than copying new text.
