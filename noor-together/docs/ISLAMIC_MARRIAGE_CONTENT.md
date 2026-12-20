# Islamic marriage content

## What exists

- Ten original editorial collections: A Marriage Built on Mercy; Kindness in Everyday Life; The Art of Listening; Gratitude Between Spouses; Building Trust; A Peaceful Muslim Home; Growing Together in Faith; Managing Family Responsibilities; Preparing for Parenthood; Our First Ramadan Together.
- Twenty original editorial lessons (two per collection) seeded as `deen_learning_collections` / `deen_learning_lessons`, status `published`, `review_status='editorial_approved'`, classification `editorial`, source `noor-editorial`. Content is general relationship guidance written by NOOR, not religious rulings.
- Each lesson carries `estimated_minutes`, summary, body, citations (empty for editorial general guidance), and private progress with optional saved flag, completion timestamp and private/shared reflection.
- Daily knowledge: five source-verified Quran verse + translation items (`daily_knowledge`) with exact Umm al-Qura/Tanzil and QuranEnc notes; deterministic daily pick.
- Activities: 22 published general beneficial ideas; two Sunnah-labelled draft activities (smiling, gift exchange) remain unpublished pending qualified review. The API publishing route rejects Sunnah publication without a verified citation **and** explicit `qualifiedReview: true`.

## Review levels

- Editorial guidance: editorial approval.
- Marriage fiqh / rights / responsibilities (`marriage_lesson` content type): requires `scholarly` approval at both the server gate and a D1 trigger. When scholarly review is unavailable the material remains a draft.
- Marriage collections are original guidance and explicitly state they do not replace qualified marriage counselling or religious advice and do not guarantee a successful marriage.

## Gaps vs Phase 6 targets

- Target 100 marriage lessons: currently 20 editorial lessons. No fiqh-sensitive marriage lesson is published.
- Target 20 learning collections: 10 implemented.
- 365 daily knowledge items: 5 source-verified daily knowledge entries implemented (one is shown per day deterministically).
- 30 Ramadan daily reflections and 30 Ramadan family/couples activities: not produced; unreviewed religious content is intentionally not auto-published.
- Qualified scholarly review workflow is implemented technically but no human reviewer has signed off content yet; all transmitted duas/adhkar carry `scholarly_review='pending'`.

## Source transparency

Every published item links to `islamic_content.source_id` → `content_sources` with licence, edition and verification status. Editorial rows link to `noor-editorial`. See `RELIGIOUS_SOURCE_REGISTRY.md` and `RELIGIOUS_CONTENT_REVIEW_POLICY.md`.
