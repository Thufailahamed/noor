# Our Deen architecture

Phase 6 adds a dedicated Islamic lifestyle companion for married couples to NOOR Together. It is built over the existing Expo / TypeScript / Hono / Cloudflare Workers / D1 / R2 / Durable Objects stack without introducing paid AI inference or a continuous per-couple process.

## Modules

| Domain | Pure domain logic | API routes | Database |
|---|---|---|---|
| Quran reader, search, audio metadata | `@noor/quran-content` + `@noor-together/deen/quran-plan` | `routes/deen-quran.ts` | `quran_surahs`, `quran_ayahs`, `quran_ayah_translations`, `quran_translation_editions`, `quran_metadata`, `quran_reciters` |
| Reading positions, bookmarks, reading plans | `buildReadingPlan`, `planProgress` | `routes/deen-quran.ts` | `quran_reading_positions`, `quran_bookmarks`, `quran_reading_log`, `deen_reading_plans` |
| Shared Quran goals | `goalCompletionLabel` in `quran-plan.ts` | `routes/deen-quran.ts` | `quran_goals`, `quran_goal_progress` (extended Phase 3 tables) |
| Synchronized listening | server-authoritative session state | `routes/deen-quran.ts` | `quran_listening_sessions` |
| Reflections | privacy rules | `routes/deen-quran.ts` | `quran_reflections`, `quran_reflection_comments` |
| Salah, prayer journal, shared reminders | `@noor/lifestyle` adhan mapping via `packages/deen/src/prayer.ts` | `routes/deen.ts`, `lib/deen-reminders.ts` | `user_deen_preferences`, `prayer_records`, `deen_shared_reminders`, `salah_reminder_log` |
| Qibla | `packages/deen/src/qibla.ts` | `routes/deen.ts` | computed, no location storage beyond user prefs |
| Dua library / spouse duas / journal | `packages/deen/src/duas.ts` over `@noor/lifestyle` | `routes/deen-duas.ts` | `islamic_content`, `content_sources`, `dua_favorites`, `deen_duas` |
| Dhikr | `packages/deen/src/dhikr.ts` | `routes/deen-duas.ts` | `dhikr_sessions` |
| Ramadan, fasting, meals, last ten, Eid | `packages/deen/src/ramadan.ts` | `routes/deen-ramadan.ts` | `ramadan_personal_plans`, `ramadan_plans`, `fasting_records`, `meal_plan_entries`, `grocery_items`, `last_ten_plans`, `eid_plans`, `eid_greetings` |
| Islamic calendar | `packages/deen/src/calendar.ts` | `routes/deen.ts` | `deen_calendar_events` (+ computed occasions) |
| Learning, activities, daily knowledge | editorial seed + workflow | `routes/deen-learning.ts`, `routes/deen.ts` | `deen_learning_*`, `deen_activity_definitions` (+ extended `deen_activities`), `islamic_content` |
| Hajj / Umrah, savings | pure checklist merge + user-entered figures | `routes/deen-learning.ts` | `pilgrimage_goals` (extended), `deen_savings_goals`, `deen_savings_contributions` |
| Sadaqah / Zakat planning | deterministic user-entered estimate | `routes/deen-learning.ts` | `charity_intentions`, `charity_contributions`, `zakat_plans` |
| Reminders, notifications, sharing | `SANITIZED` realtime helper in `lib/deen.ts` | `routes/deen.ts`, `lib/deen-reminders.ts` | `deen_reminders`, `deen_sharing_permissions`, `notification_preferences` |
| Layout / home themes | original SVG artwork in mobile | `routes/deen.ts`, `routes/home.ts` additions | `home_seasonal_themes`, `home_seasonal_items`, `home_seasonal_preferences` |
| Administration | `@noor-together/deen/review` | `routes/deen-admin.ts` | `content_sources`, `islamic_content`, `content_reviews`, `content_versions`, `content_reports` |

## Reusable `@noor-together/deen` package

`noor-together/packages/deen` contains pure, deterministic, unit-tested domain modules used by the API and tests:

- `sources.ts` — core verified source records and citation ids.
- `review.ts` — workflow statuses, transitions and the server-side `canPublish` gate.
- `privacy.ts` — private-by-default domains, explicit shareable domains, realtime field denylist and user-facing sharing scopes.
- `prayer.ts` — typed wrapper over `@noor/lifestyle` (adhan-js, MIT).
- `qibla.ts` — great-circle bearing, distance and accuracy guidance.
- `calendar.ts` — Umm al-Qura via platform `Intl` where available, deterministic arithmetic fallback, ±3 day offset.
- `ramadan.ts` — date-agnostic Ramadan context, timetable, last ten nights, Eid dates.
- `quran-plan.ts` — plan scheduling, progress, and re-export of verified `@noor/quran-content` helpers.
- `duas.ts` / `dhikr.ts` — source-verified catalogue projections and personal/spouse relevance.

The package imports the existing NOOR project libraries `@noor/quran-content` and `@noor/lifestyle` from the repository root rather than copying their data.

## Privacy boundary (summary)

Private by default: prayer records, fasting records, personal Quran reading history/bookmarks/position, personal duas/reflections, dhikr sessions, individual charity and savings contributions, Zakat drafts, location, preferences. Shared only when opt-in: selected Quran goal progress, shared duas, shared reflections, explicitly shared fasting days, shared meal/pilgrimage/Eid/Ramadan plans, shared charity/savings contributions, shared learning reflection.

The server derives couple membership from the session. No route accepts a couple id or another user's id. Realtime payloads pass through `safeEventData`, which strips text and value fields. See `DEEN_PRIVACY_ARCHITECTURE.md`.

## Dashboard

`GET /api/v1/deen/dashboard` composes only:
- greeting and Hijri/Gregorian dates,
- next prayer from saved user preferences (if a location is configured),
- continue-reading position,
- deterministic published daily dua and editorial reflection,
- active shared Quran goal and saved/suggested activities,
- upcoming calculated occasions, Ramadan/Eid summary,
- learning collection progress and saved counts.

It never reads private prayer/fasting records and never uses spouse private data.

## Visual identity

- Personal Azure Blue (husband) and Blossom Pink (wife) palettes remain in `packages/design-tokens` and apply to navigation and personal controls.
- Our Deen shares an emerald/gold semantic palette defined in `apps/mobile/src/features/deen/shared.tsx` (deep emerald `#25463C`, emerald `#327A62`, sage `#80AC91`, champagne gold `#C5A46D`, soft green `#EDF5EE`, warm ivory `#FAF7EF`, midnight green `#142C26`) with dark-mode variants.
- Typography: Plus Jakarta Sans for interface, Cormorant Garamond for editorial display headings, Noto Sans Arabic for general Arabic, Noto Naskh Arabic for verified Quranic text.
- Original SVG artwork in `shared.tsx` (arches, lanterns, crescents, geometric motifs, beads, flowers) contains no generated Arabic calligraphy and no depictions of Allah or Prophets.

## Deliberate scope boundaries

No real-money giving, bank connections, AI fatwas, AI tafsir, AI Quran recitation, competitive religious scoring, or virtual rewards for worship. Phase 7+ integration points are documented in the implementation status and roadmap.

## Phase 6.1 update

See `OUR_DEEN_V2_ARCHITECTURE.md` for the additive migration `0022_our_deen_v2.sql`, new route module `deen-v2.ts`, original artwork system, deterministic personalization, content studio and privacy boundaries.
