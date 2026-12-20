# Salah calculation guide

## Library

Prayer astronomy uses `adhan-js` 4.4.3 (MIT) through the existing `@noor/lifestyle` wrapper in `packages/lifestyle/src/prayer.ts`. `@noor-together/deen/prayer` exposes typed server helpers over the same implementation. No paid AI or network calculation is used.

## Supported choices

- **Methods:** MuslimWorldLeague, NorthAmerica (ISNA), Egyptian, Karachi, UmmAlQura, Dubai, Kuwait, Qatar, Singapore, Turkey (Diyanet), Tehran, MoonsightingCommittee. Each method's angles are shown from `METHOD_INFO`.
- **Asr madhab:** Shafi'i/Maliki/Hanbali (one shadow length) or Hanafi (two lengths). Always an explicit user choice; never inferred from location or nationality.
- **High-latitude rules:** auto, middle of the night, one seventh of the night, twilight angle. Above polar circles the nearest day with times is borrowed instead of returning null.
- **Manual adjustments:** ±60 minutes per prayer (fajr, sunrise, dhuhr, asr, maghrib, isha) for local mosque timetables.
- **Time zone:** independent IANA zone saved on `user_deen_preferences`; supports long-distance couples and DST through `Intl` handling in the wrapper.
- **Ramadan:** Umm al-Qura Isha gets the +30 minute Ramadan adjustment when the Hijri month is Ramadan.

## Reference verification

`packages/deen/test/deen.test.ts` compares output against third-party reference fixtures from the Aladhan API (captured during Phase 6):

| Location | Date | Method / madhab | Fixture (local) | Tolerance |
|---|---|---|---|---|
| Makkah 21.4225,39.8262 | 2026-03-01 (12 Ramadan 1447) | UmmAlQura / Shafi'i | Fajr 05:25, Sunrise 06:41, Dhuhr 12:33, Asr 15:54, Maghrib 18:25, Isha 20:25 | ±3 min |
| New York 40.7128,-74.0060 | 2026-07-15 (DST) | NorthAmerica / Hanafi | Fajr 04:03, Sunrise 05:38, Dhuhr 13:02, Asr 18:12, Maghrib 20:26, Isha 22:01 | ±3 min |

Adhan-js rounds seconds and can differ by 1–2 minutes from another implementation; the tolerance reflects that. Tests also verify Hanafi Asr is later than Shafi'i, manual adjustments shift exactly, high-latitude dates resolve for all four rules, `nextPrayer` returns a positive countdown, and defaults remain explicit.

API integration tests exercise `/deen/prayer/times`, `/month`, saved preferences and time-zone handling through the Cloudflare Worker.

## Limitations & care

- Calculated times are an aid and can differ from a local mosque. The UI and API include this notice.
- The API computes times only from the user's own saved location; it never exposes location to the spouse.
- Human review against local timetables and a physical clock remains necessary before release claims. DST edge cases outside the tested zone and unusual time-zone rule changes should be included in device QA.
