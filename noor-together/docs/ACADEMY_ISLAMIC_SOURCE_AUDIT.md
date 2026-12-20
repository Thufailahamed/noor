# Islamic Source Verification Audit (Phase 10.3 update)

**No qualified scholarly verification completed. Nothing published is `scholarly_approved` and
`last_verified` remains NULL for every religious source.** Phase 10.3 added 10 published general
editorial courses using only `src-original-editorial` (and general Gottman organisation-level
framing on one course) plus 5 complete review-gated draft courses that use existing registered
paraphrases/sources; no new unverified citation was introduced into published content.

## Registry (9 rows, unchanged in count)

| ID | Type | Reference | Used by | Audit status |
| --- | --- | --- | --- | --- |
| quran-30-21 | quran | Qur'an 30:21 (tranquility, love, mercy) | foundations, peaceful-home, draft faith-together, daily d05/d30 | verification_pending — paraphrase only |
| quran-4-19 | quran | Qur'an 4:19 (kindness/ma‘ruf) | foundations, daily d06 | verification_pending |
| quran-4-21 | quran | Qur'an 4:21 (solemn covenant) | foundations/nikah lesson | verification_pending |
| quran-2-228 | quran | Qur'an 2:228 (comparable rights in kindness) | foundations, conflict, draft rights | verification_pending |
| quran-42-38 | quran | Qur'an 42:38 (consultation/shura) | foundations, finance, draft faith-together | verification_pending |
| quran-49-10 | quran | Qur'an 49:10 (brotherhood/reconciliation) | removed from hospitality/daily misuse in 10.2; registered only | verification_pending |
| hadith-tirmidhi-kindness | hadith | Kindness to family theme (unnumbered) | unused in published text | verification_pending |
| src-gottman-general | professional | Gottman Institute general relationship education (organisation-level) | communication, conflict, appreciation, daily; not a specific study | verification_pending |
| src-original-editorial | original | NOOR Together original editorial writing | core of 10 published courses and all materials; draft general lessons | editorial_approved (not religious authority) |

## New draft courses awaiting review

- **Islamic Rights and Responsibilities** (religious): cites `quran-2-228` paraphrase pending
  review; explicitly avoids issuing rulings and directs detailed questions to qualified scholars.
- **Growing in Faith Together** (religious): cites `quran-30-21` and `quran-42-38` paraphrases
  pending review; frames shared learning/dua/Ramadan as mercy, privacy, no comparison; directs
  specific questions to qualified guidance.
- **Islamic Parenting Academy** (professional, religious pending): no direct Quran/hadith citations;
  cites original editorial only.
- **Marital Intimacy and Wellbeing** (professional): non-graphic, consent-based, clinical
  questions directed to clinicians.
- **Healthy Relationships and Personal Safety** (professional): safety-first, no religious rulings;
  regional services signposted to verify locally, not hard-coded.

## Required external verification

Qualified reviewers must verify exact translations/context/scope for 30:21, 4:19, 4:21, 2:228,
42:38, hadith edition if used, and the religious framing in draft Rights and Faith courses before
publication or any `scholarly_approved` status. See `ACADEMY_EXTERNAL_REVIEW_QUEUE.md`.
