# NOOR Wave Phase 3: global prayer intelligence

Phase 3 lets the Wave globe show where each prayer time is beginning across the Earth, calculated on the device. It also
adds the city explorer, the Tahajjud sanctuary, explored time, worship reminders that follow prayer times, and the
foundations for Phase 4 presence.

| Read | For |
| --- | --- |
| This page | Architecture, algorithms, rendering, time, notifications, offline, caching, backend decision, Phase 4 contracts |
| [PRAYER_METHODS.md](PRAYER_METHODS.md) | Every calculation method, its parameters and where they come from |
| [PRAYER_VALIDATION.md](PRAYER_VALIDATION.md) | What is checked against what, the tolerances and the results |
| [PHASE_3_REPORT.md](PHASE_3_REPORT.md) | What was delivered, files, results, limits and how to review |

## Principles

- **Calculated, never counted.** Every colour and line comes from astronomy and the chosen method. Nothing represents
  people, and nothing says an adhan is being called anywhere.
- **Three clocks stay apart.** The *calculated start* of a prayer time, the *prayer interval* (until the next time) and
  the *app window* (adhkar, Suhoor, Iftar, reminders) are different things in code and in words. App windows are labelled
  "an app setting, not a ruling".
- **Explored time never leaks.** Simulated time lives in one in-memory store (`src/wave/prayer/time.ts`) read only by
  globe views. Reminders, the prayer screens, sessions and countdowns read the real clock. A test scans those files.
- **No silent failure.** Where the sun does not rise or set, or twilight never ends, the time says how it was found
  (`basis`), the screens say so in words, and the globe hatches the area.
- **On the device.** No location or time is sent anywhere to calculate anything.

## Architecture

```text
packages/lifestyle/src
  prayer.ts            personal times: methods, Asr, high-latitude rules, nearest-day polar handling, manual timetable
  intel/solar.ts       NOAA solar position: declination, equation of time, altitude, hour angle, transit
  intel/methods.ts     method profiles, regional methods (Malaysia, Indonesia, France, Russia, Gulf), Custom
  intel/grid.ts        the global field: per-cell event offsets, flags, prayer states, coverage, cell inspection
  intel/contours.ts    marching squares with longitude wrap, spherical Douglas-Peucker
  intel/night.ts       night thirds, where an instant stands in the night
  intel/experiences.ts adhkar windows, after-prayer plan, Friday Al-Kahf, fasting day, Islamic calendar occasions
  intel/availability.ts which experiences are open at an instant, and on what basis
  world-cities.ts      2,264 offline places with IANA zones (curated list first)

apps/quran/mobile/src
  wave/prayer/engine.ts      field cache and sliced computation, scene refresh, global profile
  wave/prayer/scene.ts       field -> premultiplied RGBA texture + boundary lines (pure, timed)
  wave/prayer/time.ts        explored time (in memory only)
  wave/prayer/place.ts       any point: zone, times, current/next, night, notes
  wave/prayer/components.tsx layer chips, legend, time bar, local card, place details, profile line
  wave/prayer/diagnostics.ts developer diagnostics
  worship-reminders.ts       last third, Al-Kahf, adhkar windows, after prayer, Ramadan pre-Fajr (pure)
  wave/globe/earth.ts        fragment shader drapes the field texture (two samplers, crossfade)
  wave/globe/scene.ts        uploads the field on change, fades 1.1 s between pictures

apps/quran/mobile/app/wave/prayer
  index.tsx (explorer) · cities.tsx · city.tsx · tahajjud.tsx · about.tsx · settings.tsx
```

## Algorithms

### Personal times

`prayerTimes()` still uses adhan-js 4.4.3 for the main calculation and adds:

- **Methods.** Malaysia (JAKIM 20°/18°), Indonesia (Kemenag 20°/18°), France (UOIF 12°/12°), Russia (16°/15°), Gulf
  (19.5°, Isha 90 min) and Custom (Fajr and Isha 10–22°, Isha interval 0–180 min, Maghrib 0–6°). See
  [PRAYER_METHODS.md](PRAYER_METHODS.md).
- **Asr check.** adhan's Asr is compared with the solar module's own (`asrAltitude`). Near the polar circles adhan can
  return an Asr before Dhuhr; then the solar value is used. Shadow factor 1 (standard) or 2 (Hanafi).
- **Polar days.** adhan is set to leave unresolved polar days unresolved. Where the sun does not rise or set, the times
  come from the nearest day on which they occur (aqrab al-ayyam), shifted by the difference in solar transit. Dhuhr is
  always this day's transit. Each such time has basis `nearest-day` and the day carries `polar: 'day' | 'night'`.
- **Twilight that never ends.** The chosen high-latitude rule (middle of the night, seventh of the night, twilight angle,
  or automatic: seventh above 48°, middle below) applies, and the time's basis says `high-latitude`.
- **Order check.** A day whose times are out of order is never shown: it returns `null`, and the screens explain.
- **Mosque timetable.** `manual` times ("HH:MM" in the place's zone) replace calculated ones for the person's own place
  only, and are refused if they would break the order of the day.
- **Date line and zones.** Days are the place's civil days in its IANA zone (`zonedInstant`, `zoneOffsetMinutes`). A
  repeated hour takes the earlier instant; a skipped hour takes the later.

### The global field

For one instant (rounded to a three-hour bucket) and one profile, `fieldJob` fills a latitude-longitude grid:

| Level | Grid | Cells | Use |
| --- | --- | --- | --- |
| fine | 360 × 180 (1°) | 64,800 | Explorer and home, paused |
| medium | 240 × 120 (1.5°) | 28,800 | Explored time while playing |
| coarse | 120 × 60 (3°) | 7,200 | Low quality setting |

Per column it computes the solar transit and declination; per cell it stores eight event offsets in minutes from transit
(Fajr, sunrise, Dhuhr, Asr, sunset, Maghrib, Isha, last third) and flags (polar day, polar night, Fajr rule, Isha rule).
Because the offsets barely change over a few hours, the state at any instant is a subtraction: minutes since an event =
solar minutes − offset, wrapped to a day. That gives three rates: the field once per bucket, a picture every 20 seconds
(live) or every tick (playing), and the screen every frame from the last picture.

### Boundaries

`contours()` runs marching squares on "signed minutes since the event" at level 0 (beginning now) and at −approach
(beginning soon). Longitude wraps, so lines cross the antimeridian without a seam. Steps across the ±720-minute wrap or
missing values are not joined, so no false line runs along the day boundary or into a polar cap. `simplify()` thins the
line with spherical Douglas-Peucker (0.08° fine, 0.15° otherwise). The renderer joins points along great circles.

### Prayer states

`layerStates()` and the scene classify each cell as outside, approaching (within 10, 15, 20 or 30 minutes, the person's
choice), entered, or unavailable (no time that day). In the "all prayers" view each cell takes the colour of the most
recent prayer time, brightest in the first minutes; the last third of the night tints Isha violet.

## Rendering

- `composeScene()` writes a premultiplied RGBA texture the size of the grid and a list of lines. Polar cells get rings of
  light and shade so they read without colour. A window's far edge fades over its last 14 minutes instead of ending in
  grid steps.
- The earth fragment shader samples two field textures (units 3 and 4) with linear filtering and wrap in longitude, and
  crossfades over 1.1 s when a new picture arrives (instant under reduced motion). The blend keeps the land readable by
  day and lifts the night side gently.
- Lines are the existing `PrayerGeometry` curves (point sprites with glow), with a slow travelling brightness unless motion
  is reduced. The frame loop draws at 12 fps for drifting lines, 30 fps while fading or playing, 60 fps under a finger.
- A new picture is never made while a finger is on the globe or it is still moving (`busy`), so the tens of milliseconds
  it costs never drop a frame of a drag.
- The still mode (no GPU) shows the bundled illustration; the region sheet and every prayer screen still work.

## Time

- **Explored time.** `useExploredTime` holds an anchor (simulated and real instants), play state and speed (1 min/s,
  10 min/s, 1 h/s, 4 h/s), within 400 days of now. Steps of an hour or a day, a drag across the day, and the four
  equinoxes and solstices. The bar says "Simulated time" and "Exploring time changes only this view". Leaving the
  explorer returns to live.
- **Zones.** A point on the globe borrows the zone of the nearest listed city within 400 km; otherwise it uses a fixed
  solar zone (`Etc/GMT±N`, one hour per 15°) and says so.
- **Hijri.** The existing converter (Umm al-Qura where `Intl` supports it, arithmetic otherwise, with the person's day
  offset) dates the local card. The Hijri day turns at Maghrib.
- **Ramadan and Friday.** `fastingDay`, `lastTenNights`, `fridayWindow` and `calendarOccasions` are the foundations;
  status is always "calculated", never "announced".

## Notifications

`src/worship-reminders.ts` plans, from the real clock and the person's own place:

| Reminder | When | Quiet hours |
| --- | --- | --- |
| Morning and evening adhkar | Inside the chosen windows (20 minutes in, or the middle if sooner) | Held back |
| Last third of the night | At its start, or 15 or 30 minutes after | Let through |
| Surah Al-Kahf | Thursday 10 minutes after Maghrib, Friday morning (09:00 local), or both | Held back |
| After prayer | 5–20 minutes after each prayer time, first two days only | Held back |
| Before Fajr in Ramadan | 10, 20 or 30 minutes before Fajr | Let through |

They join the existing scheduler in `src/reminders.ts`, which keeps under iOS's 64 pending notifications (60 planned).
Prayer alerts and reading reminders come first; Wave reminders take only the room left. Duplicates (same minute and
screen) are dropped. The plan's signature now includes the device zone and UTC offset, so travel or a daylight-saving
change reschedules everything.

## Offline and caching

- Everything works offline: the engine, 2,264 cities, Hijri, the globe textures and the reminders.
- The field cache keeps four fields (about 2 MB each at fine level), least recently used first. A neighbouring bucket's
  field (same profile, within six hours) is shown while the next is computed, so a bucket change never blanks the globe.
- Field computation is sliced (30 rows at fine level, 40 otherwise) between frames.

## Backend evaluation

Decision: **no backend for Phase 3.** On-device computation is fast enough (fine field 12–30 ms, picture 10–85 ms in V8),
works offline, needs no infrastructure, and sends nothing. A server would add cost, a privacy surface (location and
time) and a failure mode, for no gain in accuracy. Phase 4 presence will need a server; it should receive only what
`PRIVACY.md` allows (coarse regions, never coordinates).

## Phase 4 contracts

- `GlobalField` and `layerStates()` answer "which regions are inside a prayer window now" without people. Presence can be
  joined to regions later by region id; the region sheet already has a place for it and says presence is not shown.
- `experiencesAt()` lists which experiences are open at an instant and on what basis (`prayer-time` or `application`).
- `coverage()` gives the share of listed places inside a window: a share of places, never of people.
- `GlobeData.field` is the renderer's only input for the prayer layer; any later data source can fill it.

## Developer tools

In a development build, the globe's layer sheet shows the inspector with prayer diagnostics for the inspected point: the
sun's declination, equation of time and elevation, solar noon, the method's angles, the exact schedule with each time's
basis, the night, the grid cell and the difference between the grid and the exact times, and field cache statistics.

`node apps/quran/mobile/scripts/prayer-harness/run.mjs [dir]` renders eight scenes with the real renderer in headless
Chromium and writes screenshots and timings.
