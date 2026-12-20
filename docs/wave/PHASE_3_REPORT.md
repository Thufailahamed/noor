# NOOR Wave Phase 3 report: global prayer intelligence · 20 December 2026

[Architecture](PHASE_3_PRAYER_INTELLIGENCE.md) · [Methods](PRAYER_METHODS.md) · [Validation](PRAYER_VALIDATION.md) ·
[Religious review](RELIGIOUS_REVIEW.md) · [Privacy](PRIVACY.md)

## Delivered

- **Prayer engine** (`@noor/lifestyle`): 18 methods (adds JAKIM, KEMENAG, UOIF, Russia, Gulf and Custom angles),
  standard and Hanafi Asr, four high-latitude rules, nearest-day handling where the sun does not rise or set, a mosque
  timetable, a recorded basis for every time, and a check that rejects any day out of order.
- **Global field**: every prayer time for the whole Earth on a 1°, 1.5° or 3° grid, computed on the device in slices,
  cached for three-hour buckets; prayer states (approaching, entered, unavailable), coverage and cell inspection.
- **Boundaries**: marching-squares contours that wrap at the antimeridian, stop at polar caps and are thinned on the sphere.
- **Globe**: a prayer layer draped in the Earth shader (crossfading between pictures), boundary lines that drift slowly,
  hatched polar areas, an "all prayers" view and single layers for Fajr, Dhuhr, Asr, Maghrib, Isha, the last third of the
  night, morning and evening adhkar, Suhoor and Iftar. A new picture never interrupts a drag.
- **Screens**: Wave home gains the local prayer card (current time, next prayer and countdown, Hijri date, last third,
  method, alert status, latitude notice) and layer controls with legend. New: the global prayer explorer with explored
  time, the city explorer (2,264 offline places with favourites and recents), one city's times, the Tahajjud sanctuary,
  "How this works", and prayer layer settings. Tapping any point on the globe shows its prayer times, its zone (or solar
  time where no city is near) and any polar note. English and Arabic throughout.
- **Explored time**: play at four speeds, step by hour or day, drag across the day, jump to equinoxes and solstices, back
  to live. Labelled "Simulated time"; never reaches reminders or prayer screens.
- **Worship reminders**: last third of the night, Surah Al-Kahf on Friday, adhkar windows, after-prayer, a Ramadan
  pre-Fajr reminder; quiet hours for optional ones; one per minute and screen; rescheduled on a zone or DST change.
- **Personal settings**: Custom angles, the mosque timetable, and a notice on the prayer screen when a time follows a
  high-latitude rule or the nearest day.
- **Developer tools**: prayer diagnostics in the inspector, a browser render harness.

## Reused

adhan-js through `prayerTimes` (no second engine for personal times), the Hijri converter and offset, the single
notification scheduler and its 60-slot budget, the Wave store and its validation, the Living Earth renderer and its
`PrayerGeometry` lines, the existing region sheet, Wave UI components, the `waveScreen` flag gate, and the app's place.

## Files

`packages/lifestyle`: `src/intel/{solar,methods,night,experiences,grid,contours,availability,index}.ts`,
`src/world-cities.ts`, `src/world-cities-data.ts` (generated), `scripts/build-world-cities.mjs`, changes to
`src/prayer.ts`, `src/days.ts`, `src/index.ts`, `package.json` (praytimes for tests), `test/intel.test.ts`.

`apps/quran/mobile`: `src/wave/prayer/{engine,scene,time,place,components,diagnostics}.ts(x)`, `src/worship-reminders.ts`,
`src/i18n-prayer-intel.ts`, `app/wave/prayer/{index,cities,city,tahajjud,about,settings}.tsx`,
`scripts/prayer-harness/{entry.ts,run.mjs}`, `test/prayer-intel.test.ts`, `test/node.d.ts`; changes to
`src/wave/globe/{earth,scene,surface,contract,index}.ts(x)`, `src/wave/{store,types,flags,ui}.ts(x)`,
`src/wave/dev/inspector.tsx`, `src/reminders.ts`, `src/store.ts`, `src/i18n.ts`, `app/(tabs)/wave.tsx`,
`app/_layout.tsx`, `app/life/{prayer,settings}.tsx`.

`docs/wave`: this report, `PHASE_3_PRAYER_INTELLIGENCE.md`, `PRAYER_METHODS.md`, `PRAYER_VALIDATION.md`,
`screenshots/phase3/`, and updates to `README.md`, `PRIVACY.md`, `RELIGIOUS_REVIEW.md`.

No native module was added. `pnpm-lock.yaml` records praytimes as a test-only dependency of `@noor/lifestyle`.

## Screenshots

Rendered by the real renderer and prayer picture in headless Chromium (SwiftShader), 800 × 800
(`node apps/quran/mobile/scripts/prayer-harness/run.mjs`):

| | |
| --- | --- |
| [All prayers at Makkah's Maghrib](screenshots/phase3/all-prayers.jpg) | [Maghrib layer, with the "soon" band](screenshots/phase3/maghrib-layer.jpg) |
| [Fajr layer, June solstice](screenshots/phase3/fajr-layer.jpg) | [Last third of the night, December](screenshots/phase3/last-third.jpg) |
| [Polar night hatched, December](screenshots/phase3/polar-december.jpg) | [Isha across the antimeridian](screenshots/phase3/isha-antimeridian.jpg) |
| [Natural Earth (layer off)](screenshots/phase3/natural-earth.jpg) | [All prayers, medium grid](screenshots/phase3/all-medium-grid.jpg) |

These are globe renders only. The React Native screens (explorer, cities, Tahajjud, settings, sheet) were not captured:
this environment has no iOS simulator or Android emulator.

## Validation

Against praytimes.org's independent implementation, five methods with both Asr conventions at 18 cities on 10 dates:
mean 0.26–0.28 minutes, worst 1.70 (tolerance 2). High-latitude rules at London, Paris and Oslo: worst 1.87 (tolerance 3).
The global grid against exact times at 13,200 city-cell times: mean 0.29, worst 0.72 minutes. Full table in
[PRAYER_VALIDATION.md](PRAYER_VALIDATION.md).

## Tests and checks

| Check | Result |
| --- | --- |
| `@noor/lifestyle` Vitest | 109 passed (60 before) |
| `@noor/lifestyle` tsc | clean |
| Mobile Vitest | 294 passed in 15 files (266 before) |
| Mobile tsc | clean |
| ESLint on every changed and new file | clean |
| `expo export --platform ios` (Hermes) | built; `check-wave-bundle.mjs`: Wave present, sample data absent |

Root lint and recursive typecheck were not re-run; Phase 2 recorded failures in `noor-together`, which this phase does not touch.

## Performance

On a development machine (V8): fine field 12–30 ms in slices; picture 9–21 ms for one layer, 40–85 ms for all prayers
(15–22 ms on the medium grid); GPU draw under 1 ms in SwiftShader. The field is cached (4 × ~2 MB). Pictures are made every
20 seconds live and never while the globe is touched; the frame loop idles at 12 fps for drifting lines.

## Religious integrity

No people, counts of people or live adhan anywhere. Calculated start, prayer interval and app windows are kept apart and
labelled. Times from a high-latitude rule or the nearest day say so. The one hadith reference is cited by collection and
number. Every new wording item is listed in [RELIGIOUS_REVIEW.md](RELIGIOUS_REVIEW.md) as awaiting a qualified reviewer;
none has been reviewed.

## Limitations

- **Hermes speed is unmeasured.** Phones run JavaScript on Hermes, slower than V8; the all-prayers picture may take a few
  hundred milliseconds there. It runs only when the globe is still, but a slow phone may show a short pause every 20
  seconds. If so, the home screen can use the medium grid, or composition can move to a worklet.
- **No device screenshots or on-device timings**, for the reason above.
- Regional methods omit the precautionary minutes some authorities add; the mosque timetable covers that.
- Grid lines can be a few minutes off for a particular town (cell size); personal and city times are exact.
- The Moonsighting Committee's seasonal curves are not drawn globally (MWL stands in, and the screen says so).
- The world-city list comes from city-timezones 1.3.4 (MIT); its upstream place data should be confirmed for attribution
  before release.
- Arabic and religious wording await review by qualified people.

## Blockers

None for merging. Public release needs the religious review and an on-device performance check.

## How to review

```bash
pnpm install
cd packages/lifestyle && npx vitest run && npx tsc --noEmit -p .
cd ../../apps/quran/mobile && npx vitest run && npx tsc -p tsconfig.json
npx expo start   # Wave tab -> prayer card, layers button, "Global prayer explorer", "Tahajjud sanctuary"
```

On a device: open Wave, tap the layers button to choose a prayer layer and read the legend; tap any point for its times;
open the explorer and play time; search a city and add it to favourites; open Prayer settings for Custom angles and a
mosque timetable; turn on the last third reminder and check it in the scheduled notifications.

## Phase 4 readiness

`GlobalField`, `layerStates`, `coverage` and `experiencesAt` say which regions are inside which window without people;
presence can be joined by region. `GlobeData.field` is the renderer's single input for the layer. The region sheet says
presence is not shown, where it would go. Nothing in Phase 3 sends data, so Phase 4's contracts in
`src/wave/services/contracts.ts` and [PRIVACY.md](PRIVACY.md) remain the only gate.
