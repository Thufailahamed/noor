# Ramadan Journey

An illustrated 29- or 30-day pathway for Ramadan. It is a calm, voluntary devotional reading experience — never a score, completion tracker or lock system.

## What exists

- 30 seeded editorial days in `deen_ramadan_journey_days` (`database/seeds/deen_v2_content.sql`). The API exposes only the actual `length` (29 or 30) calculated from the user's Hijri converter and local offset; day 30 returns 404 in a 29-day Ramadan.
- Every day contains: title, theme, one of 10 original journey environments, a validated Quran reference, a validated sourced dua reference, an original editorial reflection, an optional shared activity idea and a private journal prompt.
- Verified passages are fetched live from `quran_ayahs` with licensed translations (default `english_saheeh`, or the user's configured edition). Arabic text is never stored in the journey table.
- Private journal entries in `deen_journal_entries` (`context='ramadan_journey'`, `ref_key='ramadan-journey:<day>'`), editable/deletable only by the author.
- Countdown before Ramadan shown only if `ramadanCountdownEnabled` is true. It is explicitly labelled estimated.
- Daily experience integration: `RamadanDashboardDto.daySegment` and `journeyToday`; `RamadanScreen` reorders content for before Fajr / morning / afternoon / evening / night and never infers fasting or prayer status.
- Mobile screens: `deen/ramadan-journey` (overview pathway + countdown), `deen/ramadan-journey-day` (day reader + journal).

## API

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/v1/deen/ramadan/journey` | user | Overview: `year`, `phase`, `length`, `todayDay`, `days[]`, `countdownEnabled`, `daysUntil`, `start`, `notice`. |
| GET | `/api/v1/deen/ramadan/journey/:day` | user | One day with `quran`, `quranAyahs` (Arabic + translations), `dua`, `reflectionTitle/Body/Attribution`, activity, `journalPrompt`, caller's `journalEntry`, `journey` metadata. 400 for invalid day, 404 if outside month length. |
| GET/POST/PATCH/DELETE | `/api/v1/deen/journal[/:id]` | user | Private journal CRUD (`context`: `ramadan_journey`, `last_ten`, `general`). |

## Religious accuracy and labelling

- Quran text comes verbatim from the hash-verified Tanzil seed; translations from QuranEnc with attribution/version.
- Duas point to `islamic_content` ids (`dua:...`) that already exist in the audited lifestyle seed with citations. Scholarly review of transmitted duas remains **pending** and the API notice says so.
- Reflections are original NOOR editorial writing and are sent with `reflectionAttribution`: “Original NOOR editorial reflection — not a tafsir or religious ruling.”
- The journey does not claim any spiritual outcome, does not date Laylat al-Qadr and does not grade or measure the user.

## Deliberate non-features

- No locking of days behind worship completion.
- No unlocking sequence, streaks, points, rankings or comparison.
- No automatic spouse visibility of journal entries.
- No hardcoded Gregorian Ramadan dates; everything uses `ramadanContext` and local Hijri offset (±3 days).

## Extending

Add or edit days through the admin studio (`PUT /api/v1/admin/deen/journey/:day`) or extend `scripts/generate-deen-v2-seed.mts`. Both reject invalid Quran references and require `editorial_approved` or `scholarly_approved` with `content_status='published'`; the database trigger enforces the same gate. Each save stores a `deen_studio_versions` snapshot; rollback restores a draft for re-review.

## Verification status

Server/API behaviour is covered by `services/api/test/deen-v2.test.ts` (29/30 length logic, verified text, privacy, countdown, admin gates/versions). Device/simulator visual QA and qualified scholarly review are outstanding.
