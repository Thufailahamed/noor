# Quran Integrity Report (Phase 8.2)

## Corpus verification (automated + seed inspection)

- Surahs: **114** seeded (`database/seeds/deen_content.sql`), PK-constrained 1–114.
- Ayahs: **6,236** seeded; per-surah counts exactly match the Kufan/Hafs `AYAH_COUNTS`
  reference (`packages/quran-content/src/reference.ts`), which is itself enforced against
  Tanzil files with sha256 hashes (`tanzil.ts`). Seed metadata records
  `surah_count=114, ayah_count=6236, page_count=604, juz_count=30` with text/metadata/
  search-text sha256s; the generator hash-checks source bytes before seeding.
- Translations: `english_saheeh` and `english_rwwad` each 6,236 rows (complete). Only 2 of
  19 catalogue editions are seeded — remaining editions require per-edition licensing/
  completeness verification before seeding (documented limitation, not corruption).
- Navigation data: juz (1–30) and Madani page (1–604) mappings seeded and constrained;
  `JUZ_STARTS`/`pageAyahs` helpers tested in `@noor-together/deen` (20 tests pass).

## Basmalah (fixed in 8.2)

Tanzil ayah-1 text includes the basmalah prefix (except surah 1, where it is the ayah, and
surah 9, which has none). API `mapAyahs`/`verifiedPassage` now split it via the tested
`splitBasmalah` helper: `textUthmani` returns the ayah proper (matching translation
alignment), additive `AyahDto.basmalah` carries the heading, and the mobile reader renders
it as a heading line. Stored text is never modified — splitting is a view-layer slice;
`basmalah + ' ' + rest` rebuilds the stored string exactly (asserted in quran-content tests).

## Audio mapping (when configured)

Provider validates `chapter_id === surah` and accepts timings only when exactly one
sequential range exists per ayah (`quran-foundation.ts`, `audio.ts`); API streams provider
URLs directly and never proxies audio through the backend (§16). **Not live-verified in 8.2:**
no Quran Foundation credentials in this environment and no reciters seeded, so
`/deen/quran/reciters` and `/audio/:surah` return `available:false` (P1-07, configuration
blocker). Synchronized-listening protocol (optimistic versions, drift correction) is
API-tested in isolated suites; two-device playback was not run in 8.2.

## Not verified

- Qualified human review of Quran rendering (Amiri/Naskh shaping, pause marks) on iOS/Android
  — pre-existing release blocker from the Quran app line, still open.
- Word-by-word, Indo-Pak script, tafsir/hadith-by-ayah surfaces belong to the Quran companion
  app (`apps/quran`), outside NOOR Together's Deen scope audited here.
- Search snippet endpoint still returns ayah-1 text with basmalah prefix (search context, not
  reading view) — cosmetic inconsistency, P3.

## Conclusion

Content integrity: **pass** (counts, hashes, constraints, alignment). Presentation defects
found (basmalah) fixed. Audio: **blocked on credentials**, honestly surfaced. No generative
modification of Quran text anywhere in the pipeline.
