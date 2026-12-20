# Prayer calculation methods

All parameters below are what the code computes with. The adhan-js presets are read from adhan-js 4.4.3 itself
(`CalculationMethod.*()`), so this table cannot drift from the engine; `packages/lifestyle/src/intel/methods.ts` builds
the regional and custom methods. Angles are the Sun's depression below the horizon. Adjustments are minutes the method
itself adds; the person's own adjustments come on top.

| Id | Name | Fajr | Isha | Maghrib | Method adjustments (min) | Source |
| --- | --- | --- | --- | --- | --- | --- |
| `MuslimWorldLeague` | Muslim World League | 18° | 17° | sunset | Dhuhr +1 | adhan-js; MWL |
| `NorthAmerica` | ISNA | 15° | 15° | sunset | Dhuhr +1 | adhan-js; ISNA |
| `Egyptian` | Egyptian General Authority of Survey | 19.5° | 17.5° | sunset | Dhuhr +1 | adhan-js |
| `Karachi` | University of Islamic Sciences, Karachi | 18° | 18° | sunset | Dhuhr +1 | adhan-js |
| `UmmAlQura` | Umm al-Qura, Makkah | 18.5° | 90 min (120 in Ramadan) | sunset | none | adhan-js; Umm al-Qura calendar |
| `Dubai` | Dubai | 18.2° | 18.2° | sunset | Sunrise −3, Dhuhr +3, Asr +3, Maghrib +3 | adhan-js |
| `Kuwait` | Kuwait | 18° | 17.5° | sunset | none | adhan-js |
| `Qatar` | Qatar | 18° | 90 min | sunset | none | adhan-js |
| `Singapore` | MUIS, Singapore | 20° | 18° | sunset | Dhuhr +1 | adhan-js |
| `Turkey` | Diyanet, Turkey | 18° | 17° | sunset | Sunrise −7, Dhuhr +5, Asr +4, Maghrib +7 | adhan-js (Diyanet's approximation) |
| `Tehran` | Institute of Geophysics, Tehran | 17.7° | 14° | 4.5° | none | adhan-js |
| `MoonsightingCommittee` | Moonsighting Committee Worldwide | 18° | 18° (seasonal) | sunset | Dhuhr +5, Maghrib +3 | adhan-js; Khalid Shaukat's seasonal curves |
| `Malaysia` | JAKIM, Malaysia | 20° | 18° | sunset | none | aladhan.com method 17; misykat method table |
| `Indonesia` | KEMENAG, Indonesia | 20° | 18° | sunset | none | aladhan.com method 20 |
| `France` | UOIF (12°) | 12° | 12° | sunset | none | aladhan.com method 12; misykat "French" |
| `Russia` | Spiritual Administration of Muslims of Russia | 16° | 15° | sunset | none | aladhan.com method 14; misykat "Russia" |
| `Gulf` | Gulf region | 19.5° | 90 min | sunset | none | aladhan.com method 8 |
| `Custom` | Your own angles | 10–22° | 10–22°, or 0–180 min | 0–6° | none | Person's choice, clamped |

Notes the app shows with each method (`METHOD_NOTES`):

- JAKIM and KEMENAG zone timetables add precautionary minutes (ihtiyat) that are not modelled; a mosque timetable can be
  entered instead.
- Many French mosques use 15° or 18° rather than 12°.
- The Moonsighting Committee's seasonal Fajr and Isha cannot be drawn for the whole Earth from one table, so the global
  picture uses Muslim World League angles in its place and says so. Personal times use the full seasonal method.

## Asr

- **Standard** (Shafi'i, Maliki, Hanbali): shadow length = object + noon shadow.
- **Hanafi**: shadow length = twice the object + noon shadow.

Computed from `asrAltitude(latitude, declination, factor)`; adhan's value is used unless it differs by more than three
minutes (which happens only near the polar circles), when the solar module's value is used.

## High latitudes

| Rule | Fajr no later than | Isha no earlier than |
| --- | --- | --- |
| Middle of the night | sunset + ½ night | sunrise − ½ night |
| Seventh of the night | sunrise − ⅐ night | sunset + ⅐ night |
| Twilight angle | sunrise − (angle/60) night | sunset + (angle/60) night |
| Automatic | seventh above 48°, middle at or below | (same) |

Where the Sun neither rises nor sets that day, every time but Dhuhr comes from the nearest day on which it occurs,
shifted by the change in solar transit ("nearest day", aqrab al-ayyam). Dhuhr stays at this day's solar noon. Every time
records its basis: `astronomical`, `interval`, `high-latitude`, `seasonal`, `nearest-day` or `manual`.

## Mosque timetable

`manual.times` holds "HH:MM" for any of the six times, in the place's IANA zone. They replace the calculated times for
the person's own place, are refused if out of order, and are never applied to other places on the globe.

## Global profile

The globe uses one profile for the whole Earth, separate from the person's own settings:

- **Reference**: Muslim World League, standard Asr, automatic high-latitude rule.
- **My method**: the person's method, Asr and rule (Moonsighting Committee shown with MWL angles; Custom with their angles).
- **Another**: any method above except Moonsighting Committee and Custom, with its own Asr and rule.
