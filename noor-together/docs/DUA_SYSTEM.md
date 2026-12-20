# Dua system

## Sourced catalogue

- Source dataset: the audited `@noor/lifestyle` library (113 duas/adhkar after deduplication; 57 adhkar + 56 additional supplications). Regenerated into `islamic_content` with `content_type` `dua` or `dhikr`.
- Every row retains: Arabic wording (for transmitted duas), transliteration, our own English meaning, cited source reference, suggested count, category tags, original library id and review metadata.
- **Quranic duas** (`kind: 'quranic'`) store only Quran references (`quran` ranges) and no duplicated Arabic. Detail endpoints resolve the verified Tanzil text and licensed translation (English Saheeh by default) at request time. `section 15` category mapping covers morning, evening, before sleep, after waking, after prayer, forgiveness, gratitude, protection, guidance, marriage, family, children, parents, health, hardship, travel, Ramadan, Hajj, Umrah, rizq and general.
- **Review status:** all seeded supplications carry `approval_kind='source_verification'`, `scholarly_review='pending'`, and a review note. The API exposes both `review.status` and `review.scholarlyReview` and the mobile UI labels them “Source-verified · review pending”. They are not labelled scholar-reviewed.
- Favourites are stored per user in `dua_favorites`; `GET /deen/duas/favorites` lists saved items.

## Dua for My Spouse

- `/deen/duas/catalog?spouse=1` surfaces supplications relevant to marriage and family (marriage/family/children/parents categories and spouse keywords).
- Users write personal duas (`deen_duas`, kind `spouse`) with optional title, reflection, card style (`card_key` stored via `POST /deen/duas/:id/card`), favourite flag and private uploaded voice recording (`voice_media_id`, uploaded to private couple media via existing `/media`).
- Original card preview in the mobile composer; card templates are design keys only (`warm-cream-floral`, `emerald-lanterns`, `moonlight-garden`, `blossom-stationery`, `minimal-geometric`).
- Personal supplications are never shown as Quran or Hadith; the API returns them as `deen_duas` entries with a clear “Personal supplication” label. No rewards or guaranteed outcomes are attached.

## Shared Dua journal

- Personal entries are `visibility='private'` by default even in a couple space.
- Explicit sharing (`POST /deen/duas/:id/share` or create with `visibility:'shared'`) enables spouse visibility and can notify the spouse (category `dua`, neutral preview). Real-time event `deen.dua.shared` carries only the dua id.
- Turning a dua private again, or revoking the `duas` sharing scope, immediately hides it from the spouse (`GET /deen/duas`, `GET /deen/duas/shared`, `GET /deen/duas/:id` all enforce visibility).
- Categories: marriage, family, health, children, education, career, rizq, home, travel, hajj_umrah, growth, gratitude, other.
- Export: `GET /deen/duas/export?format=json|text` returns only the authenticated user's entries.
- The concern about emotional language is respected: nothing labels a dua as accepted or rejected; reflections are user's own words.

## Limitations

The production target of 300 reviewed duas is not met. The seeded source-verified library is 113 entries pending independent scholarly authenticity review; user-written duas are unrestricted private journal entries.

## Phase 6.1 update

Added **Dua Letters** (24 original stationery designs, private drafts, scheduled delivery/cancel, sourced-dua selection, optional private voice, animated opening, keepsakes) and **Dua Garden** (optional visual organisation by category/flowers, private/shared markers, no growth/acceptance/scoring). See `DUA_LETTERS.md` and `DUA_GARDEN.md`. Transmitted duas still carry pending scholarly review notices.
