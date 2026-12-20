# Educational Source Registry (Phase 10.2)

Table `academy_sources` now has **9 rows** (was 8: `quran-4-21` added in 10.2 and linked to the
nikah lesson). Links: `academy_content_source_links`; validation ensures every lesson/source_card,
daily lesson, skill, scenario/story/workshop source resolves. Detailed audit:
`ACADEMY_ISLAMIC_SOURCE_AUDIT.md` · external queue: `ACADEMY_EXTERNAL_REVIEW_QUEUE.md`.

| ID | Type | Reference | Status |
| --- | --- | --- | --- |
| `quran-30-21` | quran | Qur'an 30:21 (tranquility, love, mercy) | verification_pending |
| `quran-4-19` | quran | Qur'an 4:19 (live in kindness) | verification_pending |
| `quran-4-21` | quran | Qur'an 4:21 (solemn covenant) — added 10.2 | verification_pending |
| `quran-2-228` | quran | Qur'an 2:228 (comparable rights) | verification_pending |
| `quran-42-38` | quran | Qur'an 42:38 (consultation) | verification_pending |
| `quran-49-10` | quran | Qur'an 49:10 (brotherhood/reconciliation) — removed from misapplied lessons/daily | verification_pending |
| `hadith-tirmidhi-kindness` | hadith | Kindness-to-family theme paraphrase (unnumbered) | verification_pending |
| `src-gottman-general` | professional | Gottman Institute general resources (organisation-level) | verification_pending |
| `src-original-editorial` | original | NOOR Together original editorial writing | editorial_approved |

- Qur'an references are English paraphrases with “pending scholarly review/consult a verified
  translation” labelling; `last_verified` is NULL for every religious source. No generated Arabic
  sacred text/calligraphy exists.
- 10.2 corrections: added 4:21 because lesson text mentioned it; removed 49:10 from hospitality
  lesson & daily d21; removed 2:228 from daily d14; fixed hadith policy remains unnumbered.
- Do not mark `scholarly_approved` without a qualified reviewer recorded in
  `academy_content_reviews`; no admin shortcut exists to fake-verify sources.
