# Prayer Calculation Test Report (Phase 8.2)

Engine: adhan-js via `packages/deen/src/prayer.ts` → `@noor/lifestyle` mapping.
Existing fixture tests (`packages/deen/test/deen.test.ts`, 20 tests, pass in 8.2) cover:
Makkah UmmAlQura in Ramadan, ISNA Hanafi across New York DST, high-latitude 69.65°N
(AqrabYaum — all five prayers non-null), qibla bearings for known fixtures.

## Verified

- 12 calculation methods with published angles; madhab Shafi/Hanafi Asr; UmmAlQura Ramadan
  Isha +30min rule; polar adjustment `AqrabYaum` fallback.
- Manual offsets clamped ±60 minutes at validation, API parse, and calculation layers
  (defence in depth — a tampered client cannot inject larger offsets).
- Time-zone handling: prayer times computed for the saved location's own IANA zone
  (shared lifestyle package handles date-line/DST edge cases with its own tests: Suva,
  Apia, Kiritimati, Honolulu — see root `docs/DEVELOPMENT_STATUS.md`).
- Monthly timetable endpoint exists and is used by Ramadan/prayer screens; countdowns derive
  from the same computed times (no second calculation path to drift).
- Qibla bearing math correct against fixtures (`packages/deen/src/qibla.ts`).

## Fixed in 8.2 (adjacent)

- Prayer journal “today” used UTC date on mobile while UI displayed the user zone → records
  could save against the wrong religious day near midnight. Now `todayIso(prefsZone)`
  (`features/deen/shared.tsx`, used by `salah.tsx`). Server already used `todayIn(prefs)`.

## Limitations (§17 honesty)

- **No live compass:** device magnetometer/expo-location are not in this build; Qibla is a
  static dial with manual coordinates/presets and an in-app admission. Bearing accuracy
  claims must not be made.
- **No manual-location city search parity:** presets + lat/lng entry only in Deen screens.
- High-latitude UI copy misdescribes the implemented rules (“twilight angle further north”,
  “one seventh added”) vs adhan semantics — copy fix needed (P3, `packages/deen/src/prayer.ts`).
- Reminder dispatch is hourly (cron), matching the configured hour only — suhoor/prayer
  reminders can land early by up to ~1h; disclosed in settings UI (P3).
- `qiblaFor().reverseBearing` is bearing+180, not a great-circle reverse bearing — latent,
  not exposed by the API (P3).
- Locations in §17 matrix (Dubai, Colombo, London, Kuala Lumpur, Oslo, Jakarta) were **not**
  re-run against external reference tables in 8.2; existing fixtures cover Makkah/NY/high-lat.
  Acceptable tolerance is therefore “matches adhan-js with identical settings” — cross-library
  differences of ±1–2 minutes at extreme latitudes remain possible and are not claimed away.

## Conclusion

Calculation core: **pass** (fixtures green, clamping verified). UX/config gaps are P2/P3
above; none corrupt computed times.
