# Our Deen Quality Report (Phase 8.2)

Modules audited: Our Deen (Phase 6) + Ramadan/advanced experiences (6.1). 59 live screens,
245 API endpoints, migrations 0021 (44 tables) + 0022 (20 tables). Detail evidence in the
Stage-A Deen audit; headline results here.

## Verified sound

- **Quran corpus:** 114 surahs, 6,236 ayahs (Kufan/Hafs counts), both seeded translations
  complete, sha256-verified generator, DB constraints (surah 1–114, page 1–604, juz 1–30).
  See QURAN_INTEGRITY_REPORT.md.
- **Prayer:** adhan-js, 12 methods, madhab, high-latitude rules, ±60min adjustments clamped
  at three layers, reference-fixture tests (Makkah/NY DST/69.65°N). See
  PRAYER_CALCULATION_TEST_REPORT.md.
- **Privacy:** prayer records forced private server-side even if client asks shared;
  spouse reads require `visibility='shared'` + couple/partner match; realtime payloads
  stripped via `safeEventData`; admin exposes counts/content only, never worship records.
- **Ramadan dates:** never hardcoded Gregorian; Hijri converter + user offset ±3; 29/30-day
  handling; Laylat al-Qadr explicitly not dated.

## Fixed in 8.2

- Daily-dua endpoints mislabelled Quranic supplications (Latin reference rendered as Arabic
  on dashboard/Ramadan) — now mirror catalog mapping.
- Basmalah displayed inline inside ayah 1 — split into `basmalah` field + heading render.
- Mobile “today” forced UTC in prayer journal/fasting/meals/calendar defaults — now
  prefs/device time zone (`todayIso`).
- Dua Garden + Spiritual Journey unreachable by sharing revocation — new scopes.
- Learning admin could publish scholarly-classified lessons as editorial — now requires
  explicit qualified review.

## Open P1 (release gates)

- Scholarly review pending on published transmitted duas/adhkar (source-verification gate);
  Ramadan Journey/Discovery editorial-vs-scholarly policy inconsistency. See
  RELIGIOUS_CONTENT_REVIEW_REPORT.md.
- Quran audio dead without Quran Foundation credentials; no seeded reciters. Honest UI notice.

## Open P2 (dead promises / missing pieces)

- Quran reading preferences write-only (reader never loads them; always ayah-card layout);
  juz/page endpoints exist with no mobile UI despite search advertising them.
- Offline packs are manifest-only (no download/cache action; screen admits partial state);
  pilgrimage “offline-friendly” claim is plain `useQuery`.
- No device location or live qibla compass (manual coordinates + presets; static dial).
- Shared lesson reflections and shared Zakat drafts: write paths exist, no partner-read UI.
- Dhikr counter is in-memory only despite “remains on this device” copy; library truncated
  to 30 with no search; server trusts client `origin:'sourced'`.
- Reminder precision hourly (disclosed); high-latitude UI copy misdescribes implemented rules (P3).

## §14 dashboard redesign status

**Not redesigned in 8.2.** The Phase 6.1 dashboard hierarchy (next prayer / continue reading /
daily dua / goals / occasions) is intact and functional; the fixes above correct its data
(daily dua) without changing layout. A visual redesign pass remains future work and must not
be claimed as done.
