# Islamic content licences

| Content | Source | Licence / terms | Status |
|---|---|---|---|
| Quran Arabic Uthmani 1.1 | Tanzil Project (tanzil.net) | CC BY 3.0 — credit and link required, verbatim | Verified (SHA-256) |
| Quran metadata | Tanzil Project quran-data.xml | CC BY 3.0 | Verified (SHA-256) |
| Quran Simple Clean search text | Tanzil Project | CC BY 3.0; matching only, never displayed | Verified (SHA-256) |
| English translation `english_saheeh` v1.1.2 | Noor International Center via QuranEnc.com | QuranEnc terms: verbatim, attribute publisher and QuranEnc.com, retain version | Verified (SHA-256/bytes) |
| English translation `english_rwwad` v1.0.21 | Rowwad Translation Center via QuranEnc.com | Same | Verified |
| Quran recitation audio | Quran Foundation Content API | Governed by Quran Foundation API terms; credentials required; direct streaming only | Integration ready; not configured locally |
| Tafsir (optional future) | Quran Foundation provider | Provider terms | Not integrated in Phase 6 UI |
| Dua/adhkar wording | Curated NOOR `@noor/lifestyle` dataset derived from published collections; citations recorded | Own renderings of meanings, factual citations | Imported; scholarly authenticity review pending |
| Hadith citations | Factual reference strings (e.g. Sahih al-Bukhari 6322) | Citation facts | Cited; authenticity review pending |
| Adhan/prayer calculation | adhan-js 4.4.3 | MIT | Used via dependency |
| Hadith/dua translations? | No third-party translation copied | — | — |
| Original NOOR editorial reflections/lessons/activities/recipes | NOOR Together editorial | © NOOR Together | Original |
| Original SVG artwork in Our Deen screens | NOOR Together | © NOOR Together | Original |
| Seasonal home items reference keys | Existing original NOOR Together artwork assets (`packages/ui/src/artwork`) | Original project artwork | Existing |
| Fonts | Plus Jakarta Sans (OFL), Cormorant Garamond (OFL), Noto Sans Arabic (OFL), Noto Naskh Arabic (OFL) | SIL Open Font License | Bundled via Expo Google Fonts |

## Rules

- Do not scrape or redistribute copyrighted recordings, translations or artwork.
- Any new translation pack must keep its catalog entry with version, bytes and SHA-256, and be rendered verbatim with attribution.
- Audio is not stored or proxied; download caching is disabled unless a future licence confirms permission.
- The artwork pipeline forbids AI-generated Arabic calligraphy presented as verified religious text and forbids depictions of Allah or Prophets.

## Gaps

- Only two translation editions are seeded out of the 19 existing NOOR editions; extend `generate-deen-seed.mts` to add more after confirming size/licence.
- Reciter-specific licensing/source URLs must be confirmed when Quran Foundation credentials are configured; no reciter is seeded offline.
- The `quran-foundation` source record remains `pending` until live credentials/terms review is completed.
