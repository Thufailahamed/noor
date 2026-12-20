# Religious content review policy

## Workflow statuses

`draft` → `source_verification_pending` → `source_verified` → (`religious_review_pending` / `editorial_review_pending`) → `approved` → `published`; plus `correction_required` and `archived`. Defined in `packages/deen/src/review.ts` and exposed in admin.

## Approval kinds and required levels

| Approval kind | Meaning |
|---|---|
| `source_integrity` | Exact checksum/source verification (Quran text, translations, licensed audio) |
| `source_verification` | Wording/citation imported from audited source; scholarly review still pending |
| `editorial` | Original NOOR editorial guidance with no religious ruling |
| `scholarly` | Review by a qualified scholarly reviewer recorded by a `content.review` admin |

Required minimum by content type:
- `quran_text`, `quran_translation`, `audio`: **exact** `source_integrity`.
- `dua`, `dhikr`, `daily_knowledge`, `occasion`, `activity`: `source_verification` (scholarly approval also accepted at API level; seed leaves `scholarly_review='pending'`).
- `reflection`, `collection`, `charity_guidance`, `artwork`, `app_guidance`: `editorial`.
- `marriage_lesson`, `pilgrimage_guide`, `zakat_education`, `ramadan_content`, `eid_content`: **`scholarly` only**.

The same gates are enforced at three layers:
1. `packages/deen/src/review.ts` `canPublish` used by API routes.
2. Admin review route (`routes/deen-admin.ts`) refuses approval/publication that does not meet the required kind and records `content_reviews`.
3. D1 triggers in migration `0021_our_deen.sql` abort inserts/updates of sensitive or Quran content published with an inadequate approval kind.

## What is published today

- Quran text and translations: integrity-verified (not a claim of scholarly review of translation style).
- 113 duas/adhkar: `source_verification`, scholarly authenticity review **pending**; UI/API clearly disclose this.
- 10 editorial reflections, 10 learning collections, 20 editorial lessons, 22 general beneficial activities: editorial approval.
- 5 daily knowledge Quran verse+translation items: source integrity verified for Arabic/translation.
- Sensitive fiqh, Ramadan/Eid religious content, pilgrimage ritual guides, Zakat rules: **none published**; drafts remain unpublished if qualified review is unavailable.

## Corrections and reports

- Users can report published content (`POST /deen/content/:id/report`); reports are listed under `support.manage` and resolved by dismiss or withdraw (withdraw sets `workflow_status='correction_required'`, `publication_status='withdrawn'`).
- Editing published content records a version snapshot and immediately withdraws it for re-review (`correction_required`, publication draft).
- Rollback restores an older snapshot as a new draft requiring re-verification.

## Honest status rules

- Do not describe content as scholar-reviewed unless a `content_reviews` row with `approval_kind='scholarly'` exists and the workflow shows approval.
- Do not auto-publish AI-generated religious content; nothing in the backend calls an LLM.
- Automated tests verify gates, not religious accuracy. Human qualified review remains an outstanding requirement documented in `PHASE_6_REPORT.md`.
- No personalized fatwas, no guarantees of acceptance/outcomes, no dating of Laylat al-Qadr.
