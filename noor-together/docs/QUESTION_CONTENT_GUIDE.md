# Question Content Guide

## Voice and principles

Questions are original to NOOR Together and written for married Muslim couples with warmth, respect and privacy. They should:
- invite reflection or conversation without assuming a particular cultural background, income, family structure, or that every couple has or wants children;
- avoid intrusive, accusatory, manipulative or confrontational wording;
- avoid clinical diagnosis or claims about relationship health;
- make sensitive topics clearly optional through metadata;
- never quote or paraphrase competitor apps or copyrighted question sets;
- never fabricate Quranic verses, hadith, or religious rulings. Faith-tagged items in the launch collection are values/reflection prompts, not religious rulings. Detailed Islamic marriage education belongs to a future phase and requires scholarly review.

## Category distribution (configurable in `scripts/generate-questions.mjs`)

| Category key | Display name | Target |
|---|---|---:|
| love | Love & Affection | 180 |
| communication | Communication | 180 |
| emotional | Emotional Understanding | 150 |
| marriage | Marriage & Partnership | 150 |
| gratitude | Gratitude & Appreciation | 120 |
| memories | Memories & Nostalgia | 120 |
| fun | Fun & Playful | 180 |
| future | Future Dreams | 150 |
| family | Family & Parenting | 120 |
| growth | Personal Growth | 120 |
| trust | Trust & Understanding | 100 |
| conflict | Conflict & Repair | 100 |
| distance | Long-Distance Marriage | 100 |
| newlywed | Newlywed Experiences | 100 |
| finances | Financial Communication | 80 |
| faith | Faith & Shared Values | 100 |
| everyday | Everyday Life | 100 |
| deep | Deep Conversations | 150 |

Total: 2,300. The legacy category `understanding` was merged into `emotional`; 18 categories are published.

## Metadata

- `subcategory`: short topic tag used by the recommendation engine.
- `emotional_depth` 1–5: light warm-up (1) to deep reflective (5). Never used to score couples or reward depth.
- `estimated_seconds`: 45 / 60 / 90 / 120.
- `stages`: array from `newlywed`, `established`, `parents`, `expecting`, `long_distance`.
- `sensitivity`: `general` (auto-publishable after editorial review), `reflective` (requires reflective preference), `sensitive` (never auto-published; couple must choose sensitive preference; reviewer must explicitly publish), `religious` (requires explicit reviewer publication with review notes and appropriate sourcing review; no fabricated religious content).
- `follow_up`: optional secondary prompt.
- `illustration`: optional artwork key.
- `premium`: reserved for future Plus packs; launch library is free (`premium = 0`).

## Review workflow

Statuses: `draft` → `in_review` / `review_status = pending` → reviewer decision → `published` / `retired`.
- New questions via admin create or bulk import always start in review, never published.
- Reviewer decisions: `approved` (ready), `approved` + `publish: true` (publishes), `changes_requested` (stays in review), `rejected` (retired).
- Sensitive and religious questions require `publish: true`; religious publication additionally requires review notes of at least 3 characters (source/reviewer rationale). Production policy requires qualified human review before publishing any religious material.
- Editing a published question increments `version`, stores a snapshot in `question_versions`, and returns the question to `in_review` / `pending`.
- Translations live in `question_translations` with their own `pending → approved/rejected` review; English is the only reviewed interface language in this phase.
- Reporting: `question_reports` + `content_reports`; support can dismiss or retire a question. Every admin change is audited in `audit_logs`.

## Import formats

### JSON (`format: "json"`)
```json
{
  "questions": [
    {
      "id": "custom-love-101",
      "text": "What small gesture from me made you smile this week?",
      "category": "love",
      "subcategory": "noticing",
      "emotionalDepth": 2,
      "estimatedSeconds": 60,
      "stages": ["newlywed", "established"],
      "sensitivity": "general",
      "language": "en",
      "premium": false,
      "illustration": "q-love",
      "followUp": "What comes to mind first?"
    }
  ]
}
```

### CSV (`format: "csv"`)
Header row required:
`id,category,text,subcategory,emotionalDepth,estimatedSeconds,stages,sensitivity,language,premium,illustration,followUp`
- `stages` separated by `|`, `;`, or `,` inside quotes.
- Booleans `true/false` or `1/0`.

### Validation (`POST /api/v1/admin/questions/import`)
- Maximum 2,000 rows per request, 1 MB payload.
- Rejects missing required metadata, invalid ids, unsupported categories, duplicate ids/texts (existing or within the import) and records per-row errors.
- Imported rows default to `in_review` + `pending` when `submitForReview` is true (default), otherwise `draft`.
- Duplicate texts are detected case-insensitively across the whole library. The generator also excludes legacy reference question texts to keep global uniqueness.

## Adding a category or pack

1. Categories: add a row to `question_categories` (key, name, description, icon, illustration, accent, position, status) through migration or admin catalog tooling; add artwork mapping in `packages/ui/src/connection-art.tsx`.
2. Packs: `PUT /api/v1/admin/question-packs/:key` with metadata and ordered `questionIds`; only publish after `reviewStatus = approved`.
3. Run `node --test noor-together/database/test/migrations.test.mjs` and the API test suite after content changes.

## Current review honesty

The 504 published launch questions passed automated uniqueness, metadata and editorial-template checks authored for this phase. The remaining 1,796 are intentionally gated behind human review. Before a public launch, a human editor should still read the 504 launch questions and a qualified reviewer should approve any `faith`/`religious` or `sensitive` item; the system will never auto-publish those beyond the reviewed launch collection.
