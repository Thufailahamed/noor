# Prayer time validation

Every check below runs in the test suites (`packages/lifestyle/test/intel.test.ts`, `apps/quran/mobile/test/prayer-intel.test.ts`).
Numbers are from the run on 20 December 2026.

## Independent reference

[praytimes](https://www.npmjs.com/package/praytimes) 0.0.5 (praytimes.org, Hamid Zarrabi-Zadeh, LGPL) is a separate
implementation of the same astronomy. It is a development dependency of `@noor/lifestyle` for tests only and is not in
the app bundle. The app's own NOAA solar module (`intel/solar.ts`) is a third, independent check on adhan-js.

## Results

| Check | Places and dates | Tolerance | Mean | Worst |
| --- | --- | --- | --- | --- |
| MWL, ISNA, Egyptian, Karachi, Umm al-Qura vs praytimes, standard Asr | 18 cities below 45°, 10 dates (equinoxes, solstices, leap day, Ramadan, US and EU DST changes, year end and start) | 2 min | 0.28 min | 1.70 min |
| Same, Hanafi Asr | same | 2 min | 0.26 min | 1.11 min |
| High-latitude rules (middle, seventh, angle) vs praytimes | London, Paris, Oslo × 4 seasons | 3 min | — | 1.87 min |
| Solar noon vs adhan Dhuhr | 26 cities × 10 dates | 0.6 min | — | within |
| Sun altitude at sunrise / Fajr / Isha | Makkah, June solstice | ±0.5° | — | −0.833° / −18° / −17° |
| Global fine grid vs exact engine | 13,200 times at the centres of cells holding 2,200 cities below 60° | 2 min | 0.29 min | 0.72 min |
| Grid vs exact, Egyptian, both Asr conventions | Cairo, Jakarta, New York, Sydney, Karachi × 3 seasons | 2 min | — | within |
| Maghrib line passes through Makkah at Makkah's Maghrib | medium grid | 2° | — | within |

adhan-js rounds to the minute, which accounts for most of the mean difference.

## Behaviour checks

- Order of the day at every place and date, including polar ones; an out-of-order day is never returned.
- Polar night and day at Tromsø (June and December solstices): `polar` set and basis `nearest-day`; on the global grid, cells at 80° are flagged and shown as unavailable rather than given invented times.
- Date line: Apia (UTC+13), Kiritimati (UTC+14), Suva and Honolulu land on their own civil days.
- DST gaps and repeats: `zonedInstant` picks the later instant in a gap and the earlier in a repeat; a Friday reminder
  stays at 09:00 local across London's change on 29 March.
- Method switching changes Fajr in the expected order (Egyptian earlier than MWL, MWL earlier than ISNA, Malaysia
  earliest); Custom equals MWL with MWL's angles; Isha interval respected up to 180 minutes.
- Hanafi Asr is later than standard wherever both are astronomical.
- Mosque timetable at Oslo: Fajr 02:30 applied with basis `manual`; a Fajr after sunrise is refused; without a zone nothing is applied.
- Invalid input (latitude 91, infinite longitude, month 13, hour 25, an unknown zone) returns null rather than a wrong time.
- Contours: lines wrap at the antimeridian, never step more than 3° between points, and lie on the event within the
  local spread of the field plus two minutes. Dhuhr's line follows the equation of time.
- Explored time never reaches reminders, prayer screens or sessions (a test reads those source files).

## Performance (development machine, V8)

| Work | Time |
| --- | --- |
| Fine field (64,800 cells) | 12–30 ms, computed in slices between frames |
| Medium field | 5–12 ms |
| Picture, one layer, fine | 9–21 ms |
| Picture, all prayers, fine | 40–85 ms (never while the globe is touched) |
| Picture, all prayers, medium | 15–22 ms |
| GPU draw with the field (SwiftShader) | under 1 ms median |

Phones running Hermes will be slower; see the limitations in [PHASE_3_REPORT.md](PHASE_3_REPORT.md).
