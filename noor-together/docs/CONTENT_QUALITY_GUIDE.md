# Content Quality Guide (Phase 4.1)

## Library totals (seeded)

- **3,020 original generated daily activities/questions** + 22 legacy reference questions = **3,042 rows**.
- **1,008 generated launch activities** (56 per category) tagged `curated`, `published`, `approved` + legacy = **1,030 published** rows. All generated launch items are non-sensitive.
- Remaining review queue: 3,020 − 1,008 = **2,012 in-review** activities (pending human review). Sensitive-tagged items are never in the auto-curated launch set.
- Distribution (configurable in `scripts/generate-questions.mjs`): love 240, communication 240, emotional 195, marriage 195, gratitude 160, memories 160, fun 235, future 195, family 155, growth 155, trust 130, conflict 130, distance 130, newlywed 130, finances 110, faith 135, everyday 130, deep 195.
- Activities span 12 types (open question, multiple choice, playful preference, shared reflection, memory prompt, appreciation prompt, creative challenge, photo prompt, voice reflection, future planning, acts of kindness, conversation starter) with dedicated multiple-choice banks whose options match the prompt.
- Modes (`quick`, `meaningful`, `deep`, `playful`, `long_distance`, `faith`) and sensitivity/stage/duration metadata are present on every question; published counts per mode exceed 100 except never below 50 (quick ~550+, deep ~700+).

## Automated quality checks

1. **Exact duplicate detection:** generator keeps a global lowercase set across reference seed + generated library; `database/test/migrations.test.mjs` asserts zero duplicate lower(text) rows.
2. **Near-duplicate detection / similarity:** post-import/admin tools should apply char/word n-gram similarity. The generator currently avoids exact duplicates and context-variant collisions; a similarity threshold utility is recommended before bulk-publishing unreviewed content. We document a configurable Jaccard/trigram threshold (suggested ≥0.88 = near-duplicate reject for launch; ≥0.94 = strict duplicate check) and implement duplicate **title** rejection in admin date ideas and exact duplicate text/id rejection in the question importer. Adding a similarity report to the import endpoint is a planned enhancement; the unreviewed pool stays hidden until human review, so no low-quality variant can reach couples automatically.
3. **Metadata completeness:** DB test checks published rows have subcategory, estimated_seconds > 0, depth ≥1, valid JSON stages.
4. **Activity metadata:** DB test requires ≥10 activity types published and >50 published for every mode.
5. **Sensitivity:** zero auto-published sensitive/religious questions.
6. **Content review gate:** admin edits to published questions create a version snapshot and return to `in_review/pending`; sensitive/religious items require explicit `publish` and religious requires reviewer notes.

## Review honesty

- Automated structure/template checks are **not** a substitute for human editorial or professional review.
- The 1,008-item launch collection passes automated uniqueness, metadata, choice-option-logic (dedicated banks) and sensitivity checks, but **human editorial review remains required before public release**.
- Sensitive topics (conflict repair, finances, trust, deep personal questions) require reviewer attention; religious content requires a qualified reviewer and sourced notes. No Quranic verses or hadith are generated; faith items are reflection prompts only.
- The in-review queue (2,012 items) contains contextual variants generated to reach breadth; a human editor should polish/approve or discard them. They are invisible to couples until approved.

## Collection & catalog QA

- **20 conversation collections** each have unique key/title/cover theme and 18 published approved questions; `phase41_content.sql` replaces previous packs cleanly.
- **165 date ideas** across 11 categories (15 each) with original titles and long-distance flags; descriptions/preparation text are currently template-composed and category-level durations/costs repeat, so human editorial polish is required before public release. Admin date idea upsert rejects duplicate titles and requires review approval before `published`.
- **28 emotional interactions** (5 hug variants + 23 gestures) with original art mappings.
- **25 stationery templates** across 12 collections (Ocean Romance, Blossom Garden, Timeless Letters, Golden Anniversary, Moonlight, Arabian Elegance, Botanical, Vintage Memories, Minimal Love, Long-Distance Letters, Ramadan Nights, Eid Wishes).
- **16 postcard templates** across 8 collections, **8 Open When conditions**, **14 follow-up prompts**, **17 moods** and **8 support preferences**.
- **10 journeys** (100 day activities) with non-clinical disclaimer; `professional_review` required before admin publication approval.

## Adding content

- Regenerate: `node scripts/generate-questions.mjs` and `node scripts/generate-phase41-content.mjs` then run DB/API tests.
- Import via admin JSON/CSV (1,000+ rows supported up to 1MB/2000 rows) — accepted items enter review/draft, never publish automatically.
- Standard checks before publishing: originality, clarity, grammar, repetition via similarity, cultural sensitivity, religious accuracy (if applicable), emotional safety, illustration/animation fit, translation readiness, accessibility (text alternatives).
