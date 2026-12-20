# Ramadan Together

## Date handling

Ramadan and Eid are always derived from the Hijri converter (`umm_al_qura` when available, deterministic arithmetic fallback) plus the user's ±3 day local moon-sighting offset. No Gregorian Ramadan dates are hardcoded. The UI and API explain that local sighting and authority can differ.

## Dashboard — `GET /api/v1/deen/ramadan/dashboard`

- Current Hijri date, phase (`before`/`during`/`after`), Ramadan day number or days until Ramadan, start/end dates and length (29 or 30 from the converter).
- Calculated suhoor end (Fajr) and iftar (Maghrib) times with imsak precaution minutes, next countdown, next prayer.
- Deterministic daily editorial reflection and source-verified daily dua.
- Personal Ramadan plan and shared couple plan.
- Active personal Quran reading plan portion for today and percentage read.
- Upcoming occasions within 90 days, next Eid countdown, last-ten-nights summary.
- `reviewNotice` states that only source-verified content is shown and Ramadan rulings/religious content stay unpublished until qualified scholarly review.

## Calendar — `GET /deen/ramadan/calendar?year=`

Returns every day of Ramadan with Ramadan day number, weekday, imsak/fajr/maghrib/isha timestamps and formatted times when a location is configured (null otherwise, never fabricated).

## Plans

- Personal plan: `ramadan_personal_plans` (private).
- Shared plan: `ramadan_plans` (existing Phase 3 table extended with title/creator/visibility/unique couple+year). Both spouses can edit; realtime event `deen.ramadan.plan.updated` carries only `year`.
- Last ten nights plan: `last_ten_plans` (private), `GET /deen/ramadan/last-ten`, `PUT /deen/ramadan/last-ten/plan`.

## Last ten nights

Lists nights 21–30 from the converter, marking odd nights and today; explicitly states Laylat al-Qadr is not dated and no outcome is guaranteed. Shows only published reflections/duas; unreviewed Ramadan educational content is not published (seed contains no published `ramadan_content`).

## Eid Together

- `GET /deen/eid` returns calculated next Eid al-Fitr and Eid al-Adha dates with notices.
- Shared plan (`eid_plans`) editable by either spouse; greeting cards (`eid_greetings`) sent only to the spouse, using six original card keys; notification category `eid` is neutral on lock screens; realtime event `deen.eid.greeting` carries no message text.
- Eid decorations are cosmetic theme assets (see home section) and never unlocked by worship counts.

## Meals and groceries

`GET/POST/PATCH/DELETE /deen/meals`, `/deen/meals/recipes`, `/deen/meals/groceries`:
- Shared suhoor/iftar plans with day, title, notes, optional original recipe link, servings, assigned spouse, guest count.
- Eight original recipes with explicit allergen and food-safety notes (no medical/nutritional claims).
- Shared grocery list with checked state.
- Both spouses can edit; realtime `deen.meal.updated` carries no content.

## Ramadan virtual home

`home_seasonal_themes` / `home_seasonal_items` seed two cosmetic themes (`ramadan-nights`, `eid-celebration`) with 10 decorations referencing existing original NOOR artwork. `GET /home/seasonal`, `PUT /home/seasonal` let a couple apply or remove a theme; `deen.home.season` event carries only theme key and enabled flag. No unlock conditions exist.

## Missing / pending

- 30 reviewed Ramadan reflections and 30 family activities were not published automatically. Editorial reflections (10) and source-verified duas are shown; unreviewed religious Ramadan content remains unpublished.
- Sunday/date local moon-sighting confirmation is represented by manual ±3 offset only; no per-authority calendar feed.
- Eid home decorations are catalogued and toggleable in API/mobile settings, but full animated home scene decoration rendering is partial.

## Phase 6.1 update

Expanded with Ramadan Journey (29/30 days, countdown, day segments, private journal), Ramadan Kitchen (16 recipes, collections, household recipes, favourites, leftovers/prep tasks), advanced day/week/month/agenda calendar with shared-only agenda, curated Together Time session templates (8), expanded last-ten-night verified passage/editorial reflections/journal, Eid cards (8)/opening/prep checklist/private couple photo memories, and seasonal home customisation. See `RAMADAN_JOURNEY.md`, `RAMADAN_KITCHEN.md`, `EID_TOGETHER.md`, `RAMADAN_HOME_ARCHITECTURE.md`.
