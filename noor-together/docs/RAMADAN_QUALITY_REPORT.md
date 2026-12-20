# Ramadan Quality Report (Phase 8.2)

Scope: Ramadan Together dashboard/calendar/plans, fasting journal, meals/groceries,
last-ten-nights, Eid, Ramadan Journey (30 days), seasonal home, Ramadan Kitchen, suhoor/iftar
reminders. Backend: `routes/deen-ramadan.ts` (36 endpoints) + `routes/deen-v2.ts` (31).

## Verified sound

- Dates never hardcoded: Hijri converter + per-user offset ±3 days (moon-sighting
  differences supported); 29/30-day months handled; API serves only the actual month length.
- Imsak = Fajr − user minutes (default 10, clamped 0–60); suhoor ends Fajr, iftar = Maghrib.
- Fasting records private by default; spouse reads require explicit `visibility='shared'`;
  no UI forces a reason for not fasting; no worship-linked currency/scores.
- Laylat al-Qadr is never dated (explicit in API copy).
- Last-ten-nights serves verified Surah Al-Qadr text; journey reflections labelled editorial.
- Suhoor/iftar reminders derive from the user's own calculated times (hourly dispatcher —
  early-by-up-to-1h disclosed, P3).
- Seasonal home decorations: shared couple state, pointer-events-safe overlay, objects route
  through the existing home-action registry.

## Fixed in 8.2

- Ramadan daily dua could render a Latin Quran reference as Arabic (same root cause as
  Deen dashboard) — now `arabic: null` + `quran` reference for Quranic items.
- Fasting journal “today” used UTC → now time-zone-aware (`todayIso`).

## Open issues

- **Governance (P1-08):** Journey days + Eid-adjacent editorial content publish on editorial
  approval while written policy asks scholarly for ramadan/eid classes. See
  RELIGIOUS_CONTENT_REVIEW_REPORT.md. Content is not mislabelled.
- Estimated vs confirmed dates: countdown/dates derive from the converter + user offset;
  surfaces must keep “estimated” labelling where the offset is user-set (mostly true;
  audit any new surface).
- `nextEids` includes yesterday (`inDays >= -1`) and `ramadanDayTimes` fabricates a 1-day
  window forcing day=1 in a helper (P3, `packages/deen/src/ramadan.ts`) — latent display bugs.
- 17 Ramadan recipes hardcoded in route code (vs catalog tables used elsewhere) — P3 debt.
- Grocery generation from meal plans exists server-side; amounts/prices are estimates with
  no price data (see OUR_LIFE_QUALITY_REPORT grocery notes) — totals can be zero by design.
- Two devices in different time zones: suhoor/iftar reminders use each user's own prefs
  (correct), but shared meal/grocery screens display server day strings — near-midnight
  cross-zone mismatch possible; not device-tested in 8.2.
- Offline Ramadan content: journey/dua screens are API-backed with no persistent cache (P2).

## Seasonal states not exercised

Pre-Ramadan / during / last-ten / Eid transitions were reviewed in code, not run through a
clock-shifted device pass. `todayIso` fix reduces one class of day-boundary error.
