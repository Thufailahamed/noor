# Religious content accuracy audit (Phase 6.1)

Honest status of every content category after the Phase 6 audit and Phase 6.1 additions. **No qualified human scholarly review took place in this phase.** Nothing below should be read as a scholar-review claim.

## Source integrity — verified mechanically

| Item | Status | Evidence |
|---|---|---|
| Quran Uthmani text | Verified byte-for-byte | Tanzil file sha256 checked by seed generator and tests; 114 surahs / 6,236 ayahs. |
| Quran metadata (surah/ayah/juz/page/sajda) | Verified | Parsed from the Tanzil metadata file, sha256 checked. |
| Quran search text | Verified | Tanzil Simple Clean file sha256 checked. |
| English translations | Verified packs, licence recorded | `english_saheeh` v1.1.2 and `english_rwwad` v1.0.21; catalog sha256 + byte size checked; displayed verbatim with publisher/version/footnotes. 12,472 rows. |
| Quran references in Journey days / reflection cards / daily knowledge | Validated against structure | Generator + API use `AYAH_COUNTS`/`isValidAyah`; seeds assert no out-of-range references. |
| Source registry | Centralised | 106 `content_sources` rows (6 core + 100 citation records); every published `islamic_content` row has source and approval. |

## Editorial content authored this phase (NOT scholarly review)

| Collection | Count | Review status | Notes |
|---|---|---|---|
| Ramadan Journey days (reflections/activities/prompts) | 30 | `editorial_approved` | Original NOOR writing, labelled “not a tafsir or religious ruling”. Quran passage fetched live; duas referenced from cited corpus. |
| Journey day duas | references into 113 cited supplications | `scholarly_review='pending'` | Citations retained from audited lifestyle library; not independently reviewed. |
| Reflection cards | 8 editorial contexts/prompts | `editorial_approved` | Verified Quran + licensed translation kept separate; editorial notes explicitly “Not tafsir or a religious ruling.” |
| Islamic Discovery cards | 28 | `editorial_approved` | Original editorial summaries, timelines, vocabulary roots, knowledge checks; conservative facts; no rulings, no depictions, no fabricated citations. Sensitive topics require review before any expansion. |
| Dua Letter stationery | 24 designs | N/A (artwork) | Original procedural designs; no Arabic calligraphy. |
| Session templates | 8 | `editorial_approved` | General gentle activities; optional, no completion requirement. |
| Marriage learning extra lessons | 6 new (26 total) | `editorial_approved` | General relationship guidance, explicitly rejects coercion/abuse/surveillance; not fiqh. |
| Kitchen recipes | 16 | Original culinary content | Allergen/food-safety reminders; not medical/nutritional advice. |

## Remaining review gates (unpublished until qualified review)

- All 113 seeded duas/adhkar (Arabic wording, transliteration, meaning, citations, counts) remain `scholarly_review='pending'`; UI/API disclose this.
- `ramadan_content`, `eid_content`, `marriage_lesson`, `pilgrimage_guide`, `zakat_education` remain blocked from publication without `approval_kind='scholarly'` (DB triggers enforce). Only general editorial reflections/lessons of type `editorial`/`reflection` are published.
- Any hadith wording/attribution, tafsir attribution, authenticity classification, ritual instruction or Zakat ruling requires qualified scholarly sign-off before publication.
- No AI-generated religious text, tafsir, fatwa, Quran recitation or calligraphy is used.

## Known content issues / limitations

- Duas carry citations from the audited source library; citations were not re-verified against printed editions in this phase.
- Discovery timeline dates (e.g., 622 CE Hijrah, 750 CE Abbasid period) are broadly taught general history with editorial disclaimer; a specialist historian review is recommended before expanding historical claims.
- The journey reflects themes in the verified translation; it intentionally avoids asserting detailed tafsir meanings. A qualified reviewer should review all 30 days and 8 cards before production.
- Translation editions: only 2 of 19 catalogued editions are seeded; additional languages are not machine-translated.
- Arabic vocabulary rendering uses the standard Arabic font, not calligraphy; shaping/rendering should be human-checked on device.

## User-facing correction workflow

- `POST /api/v1/deen/content/:id/report` accepts reasons (`incorrect_reference`, `inaccurate`, `inappropriate`, `translation_issue`, `typo`, `other`) + note; stored in `content_reports`.
- Admin `GET /admin/deen/reports` and `POST /admin/deen/reports/:id/resolve` (`dismiss` or `withdraw`) support resolution; withdrawal marks content `correction_required`/withdrawn. Learning/activity/content review flows unaffected.
- Reporting UI exists on mobile Dua detail/source cards? Reports API and admin UI exist; a dedicated report form is available through content catalogue/admin flows (API tested). Adding a one-tap report button on every new card is a recommended polish item.

## Verification evidence

Database/seed integrity tests (`database/test/migrations.test.mjs`) and API tests (`services/api/test/deen.test.ts`, `deen-v2.test.ts`) cover references, gates, versions, privacy and corrections. Passing software tests are **not** a substitute for qualified religious review.
