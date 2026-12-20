# Islamic calendar

## Calculation

- `packages/deen/src/calendar.ts` supports `arithmetic` (tabular) and `umm_al_qura` (platform `Intl` `islamic-umalqura` when available, with deterministic arithmetic fallback that is reported via `fallback: true`).
- Users can shift dates by ±3 days (`hijriOffsetDays`) for local moon sighting/local authority. Every Hijri info response includes `source: 'calculated'` and a note that dates may differ.
- Known verified fixture: 2026-03-01 maps to 12 Ramadan 1447 AH under Umm al-Qura; 2026-02-18 maps to 1 Ramadan 1447 AH under arithmetic.

## Occasions

Occasions come from the audited `@noor/lifestyle` `EVENTS` table (Islamic New Year, Ashura/Tasu'a, Ramadan, Laylat al-Qadr season note, Eid al-Fitr, six Shawwal, first ten Dhul Hijjah, Arafah, Eid al-Adha, Tashreeq) with cited sources, and are calculated from the converter, never hardcoded. Disputed observances are not presented as universally prescribed.

## API

- `GET /deen/calendar?month=YYYY-MM` returns every day with Hijri date, formatted label, Ramadan flag, occasions with source, upcoming occasions (180 days) with calculated flag, and visible personal events.
- `POST /deen/calendar/events` creates private (default) or explicitly shared events with either a Gregorian date or recurring Hijri month/day; `GET`, `PATCH`, `DELETE` manage them.
- Sharing: private events exist only in the owner's response; shared events appear to the active spouse; revoking is supported through editing visibility.

## Mobile

`DeenCalendarScreen` renders a month grid with Hijri day numbers, selected-day details and occasion sources, upcoming occasions, and an add-event form.

## Missing

- External authority calendars (e.g. local sighting announcements) are not integrated; manual offset is the adjustment mechanism.
- Disputed dates are deliberately not auto-asserted.
