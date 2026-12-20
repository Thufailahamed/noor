# Our Deen V2 architecture (Phase 6.1)

Phase 6.1 is an additive refinement and expansion of Our Deen over the existing NOOR Together stack (Expo, TypeScript, Hono, Cloudflare Workers, D1, R2, Durable Objects). No new runtime, no external AI inference and no new infrastructure are introduced. Phase 6 functionality and data are preserved.

## Layers

| Layer | Location | Notes |
|---|---|---|
| Pure domain logic | `noor-together/packages/deen/src/` | Existing modules plus `v2.ts`: environments, personalization sections, day segments, journey length/clamping, letter scheduling helpers, Tasbih style metadata and week ranges. |
| Validation | `packages/validation/src/index.ts` | Existing Phase 6 schemas extended (preferences, listening environment, meal leftover/prep, pilgrimage travel fields, relative reminders, Tasbih styles) and new schemas for journal, Dua Letters, Dua Garden, Spiritual Journey, Discovery progress, shared reading, audio progress, user recipes and studio editing. |
| Contracts & typed client | `packages/types/src/deen.ts`, `packages/api-client/src/index.ts` | New DTOs and full typed client namespace methods. |
| D1 schema | `database/migrations/0022_our_deen_v2.sql` | Additive migration. See below. |
| Seed data | `scripts/generate-deen-v2-seed.mts` → `database/seeds/deen_v2_content.sql` | Validates Quran references and dua ids before writing SQL. Applied after `deen_content.sql` in tests and `db:seed:local`. |
| API routes | `services/api/src/routes/deen-v2.ts` (new), plus updates to `deen.ts`, `deen-quran.ts`, `deen-ramadan.ts`, `deen-learning.ts`, `deen-admin.ts`, `together.ts`, `index.ts` | Journey, journal, Dua Letters/Garden, Spiritual Journey, Discovery, session templates, personalization, immersion, shared reading, reflection cards, audio progress, kitchen, advanced calendar, last ten nights, Eid memories, seasonal home customisation and content studio. |
| Service helpers | `lib/journey.ts` (verified passages, journey day mapping), `lib/sessions.ts` (reading session mapping, upcoming session), `lib/dua-letters.ts` (scheduled delivery), `lib/deen-reminders.ts` (relative reminders + letter delivery) | Authorization is derived from the session server-side. |
| Mobile | `apps/mobile/src/features/deen/v2-art.tsx` (original procedural artwork), new screens (`ramadan-journey.tsx`, `immersion.tsx`, `dua-letters.tsx`, `dua-garden.tsx`, `discovery.tsx`, `spiritual-journey.tsx`, `shared-reading.tsx`, `ramadan-sessions.tsx`, `reflection-cards.tsx`, `kitchen.tsx`, `ramadan-home.tsx`, `pilgrimage-travel.tsx`), updates to dashboard, Quran, Dhikr, Ramadan, Settings, learning and the shared home stage (`scene/SeasonalOverlay.tsx`) | All 17 new screens are registered in `features/modules/deen.tsx`, `features/manifest.ts` and English localization. |
| Admin | `apps/admin/lib/deen-admin.tsx` (`DeenStudio`), `sections.ts`, `section-view.tsx` | Structured editors for Journey days and Discovery cards with versions/rollback, registries for stationery/environments/cards/session templates and publication gate reference. |
| Scheduled work | `services/api/src/index.ts` hourly job | `sendDeenReminders` now also delivers due scheduled Dua Letters and processes optional suhoor/iftar relative reminders. |

## Additive database changes (`0022_our_deen_v2.sql`)

- Columns added: `user_deen_preferences` (`ramadan_countdown_enabled`, `personalization_enabled`, `personalization_topics`, `quran_immersion_environment`, `quran_immersion_static`, `tasbih_style_v2`); `deen_reminders` (`relative_kind`, `relative_offset_minutes`); `quran_listening_sessions.environment_key`; `meal_plan_entries` (`leftover_plan`, `prep_tasks`); `eid_greetings.opened_at`; `pilgrimage_goals` (`itinerary`, `contacts`, `expenses`, `packing`); `deen_learning_lessons` (`reflection_questions`, `discussion_prompts`).
- New tables: `deen_ramadan_journey_days`, `deen_journal_entries`, `deen_dua_letter_stationery`, `deen_dua_letters`, `deen_dua_garden_markers`, `deen_spiritual_journey_entries`, `deen_immersion_environments`, `deen_reflection_cards`, `deen_reflection_card_shares`, `deen_discovery_cards`, `deen_discovery_progress`, `deen_session_templates`, `deen_user_recipes`, `deen_recipe_favorites`, `deen_audio_progress`, `quran_reading_sessions`, `quran_reading_session_positions`, `home_seasonal_item_preferences`, `eid_memories`, `deen_studio_versions`.
- Database triggers enforce editorial/scholarly approval gates on `deen_ramadan_journey_days`, `deen_reflection_cards` and `deen_discovery_cards` in addition to Phase 6 triggers.
- No existing table, row or column was removed or renamed.

## Deterministic personalization

`personalizationSections(enabled, topics)` in `packages/deen/src/v2.ts` maps explicitly chosen topic keys to dashboard sections. When disabled or no topics are chosen, every section appears in the default order. It reads no prayer, fasting, Quran history, dhikr, journal or location records and no external model is used.

## Seasonal home

`home_seasonal_item_preferences` stores per-couple disabled item keys. `PUT /home/seasonal/items` requires the item's theme to be the active enabled theme. `apps/mobile/src/scene/SeasonalOverlay.tsx` renders enabled items with existing original NOOR artwork above the shared home stage; it never blocks touches and contains no worship data.

## Privacy boundaries

- Private by default: journal entries, Dua Letter drafts and scheduled letters, Dua Garden private markers, private Spiritual Journey entries/export, reading positions, audio progress, reflection history and all Phase 6 private worship tables.
- Server derives `userId`, `coupleId` and `partnerId` from the session; no route accepts a user/couple id from the client.
- Realtime events added: `deen.letter.sent`, `deen.letter.opened`, `deen.journey.updated`, `deen.garden.updated`. All payload data passes through `safeEventData`; current publishers only send ids/flags.
- Admin responses never join private worship, journal, letter, garden or timeline tables. Tests assert secrets do not appear in admin responses.

## Integration points prepared for Phase 7 / later phases

- `deen_spiritual_journey_entries` stores optional `photo_media_id` and export includes photo references; scrapbook jobs can consume the export without changing privacy rules.
- `quran_reading_sessions` stores completed sessions in history for future keepsakes.
- `deen_dua_letters` keepsake flag and original stationery keys are ready for future cosmetic packs.
- `premium_hint` flags on stationery/environments are metadata only; no purchases or gating exist.
- `meal_plan_entries`, `deen_user_recipes`, `grocery_items` and `leftover_plan` are ready for Phase 8 household management.

## Known limits

Live device verification, native audio streaming (needs Quran Foundation credentials), persistent on-device offline packs, visual device/RTL testing and qualified scholarly review remain outstanding. See `PHASE_6_1_REPORT.md` and `IMPLEMENTATION_STATUS.md`.
