# Quran content integrity

Religious accuracy gate: any failure here blocks release.

## Verified sources

1. **Quran Arabic text** — Tanzil Project Uthmani 1.1 (`packages/quran-content/data/quran-uthmani.txt`), CC BY 3.0. SHA-256 `6933e133dd56db778c801bf738848454e43648105a151e8d84d86a7cae39ec5f`.
2. **Quran metadata** — Tanzil `quran-data.xml.txt`, SHA-256 `8867c1d88191472adec9db694b3cd9f135b1a2ef580574d32cf888dcb22c5c7a` (114 surahs, 30 juz, 604 pages, 240 quarters, 7 manzils, 15 sajdas).
3. **Search text** — Tanzil Simple Clean 1.1, SHA-256 `228df2a717671aeb9d2ff573002bd28d6b3f973f4bc7153554e3a81663d67610`. Only used for matching; never displayed.
4. **Translations** — QuranEnc.com packs. Only `english_saheeh` (v1.1.2) and `english_rwwad` (v1.0.21) are seeded. Each is checked against the catalog byte size and SHA-256 before seeding.

## How integrity is enforced

- `noor-together/scripts/generate-deen-seed.mts` aborts if any SHA-256/byte check fails or if the parsed corpus is incomplete.
- `noor-together/database/migrations/0021_our_deen.sql` stores `uthmani_sha256`, `metadata_sha256` and source versions in `quran_metadata`.
- `noor-together/database/test/migrations.test.mjs` asserts 114 surahs, 6,236 ayahs, 2 × 6,236 translation rows, metadata checksums present, and the exact count of 6,236.
- `noor-together/packages/deen/test/deen.test.ts` verifies navigation/plan calculations over the reference counts.
- API tests verify the exact Uthmani text of Ayat al-Kursi (2:255) matches the seeded verified string byte for byte, translation footnotes are present, and 114 surahs are returned.
- The existing root `packages/quran-content/test/tanzil.test.ts` continues to verify the canonical files and their hashes.

## Rules

- Never edit, reflow, normalise or regenerate Quranic Arabic. Arabic text in API responses is the stored string unchanged.
- Never generate Quranic verses with an LLM or image model.
- Display Quranic Arabic only with a verified Quran font (`NotoNaskhArabic_400Regular` in NOOR Together; Amiri Quran is available in the original NOOR app).
- Quranic duas in catalogues are references only; the Arabic shown is fetched from `quran_ayahs`.
- Translations are shown verbatim with title, publisher (QuranEnc.com), version and footnotes.
- The seed file header warns never to edit the Quran section by hand.
- Changing the corpus requires updating checksums, regenerating the seed and re-running all integrity tests.

## Remaining limits

Only two English translations are seeded. Other existing NOOR editions can be added through the generator. The integrity checks prove byte identity to the loaded files; they are not a substitute for scholarly review of translations or tafsir.
