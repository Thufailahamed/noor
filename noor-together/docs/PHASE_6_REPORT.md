# Phase 6 — Our Deen implementation report

Date: 18 December 2026 (local development environment). Nothing in this report is a production-readiness or religious-accuracy claim.

## 1. Executive implementation summary

Phase 6 adds Our Deen, an Islamic lifestyle companion for married couples, built over the existing NOOR Together stack (Expo, TypeScript, Hono, Cloudflare Workers, D1, R2, Durable Objects) and reusing the audited NOOR Quran/lifestyle libraries. It includes:

- A new reusable pure domain package `@noor-together/deen` (11 tests).
- Additive migration `0021_our_deen.sql` (no existing table/data removed; 221 tables total after seed) with D1 triggers enforcing religious publication gates.
- A checksum-enforcing seed generator producing `database/seeds/deen_content.sql` from verified Tanzil files, two QuranEnc translation packs and the audited `@noor/lifestyle` supplication library.
- Public/user APIs for dashboard, Quran reader/search/plans/goals/listening/reflections/audio metadata, Salah/prayer journal/Qibla/reminders, Dua library/Dua for My Spouse/shared journal/Dhikr, Ramadan Together/fasting/meals/last ten nights/Eid, Islamic calendar, learning/activities, pilgrimage/savings, Sadaqah/Zakat planning, privacy/sharing, reminders, content reporting and administration.
- Mobile Our Deen screens (42 registered screens) with original emerald/gold visual language, original SVG artwork, reader UI, audio player, synchronized listening UI, dua composer with cards and private voice recording, tasbih, Salah, Ramadan hub and more.
- Admin console tools for the source registry, content review workflow/versioning/rollback, reports, learning, Sunnah activity gating, seasonal themes and Quran edition/licence metadata.
- 22 new/updated documentation files and an updated feature registry, implementation status and roadmap.

The three priority experiences — shared Quran reading & synchronized listening, Dua for My Spouse & shared Dua journal, and the complete Ramadan Together dashboard — are implemented end-to-end at API and mobile UI level with automated coverage. Religious content review, additional artwork, audio credentials and device/offline verification remain open and are listed below.

## 2. Previous-phase audit findings

- Repository contains NOOR Together at `noor-together/` (API in `noor-together/services/api`, mobile/admin apps, own D1 migrations 0001–0020 and seeds) plus the original NOOR Quran app under `apps/quran`, NOOR Companion under `apps/companion`, and root `workers/api`, `packages/lifestyle`, `packages/quran-content`.
- Phase 1–5.1 auth, pairing, home, pets/gardens, Connect/Phase 4/4.1, games and admin all passed their existing tests before changes.
- Our Deen was scaffold-only: `/deen`, `/duas`, `/quran-goals` returned 501 from `planned.ts`; mobile `journey.tsx` showed `Empty`/`DraftForm` placeholders; `0010_connection_phase4.sql` and seeds confirmed a functional couple home/connect foundation; `content_sources`, `islamic_content`, `content_reviews`, `duas`, `shared_duas`, `quran_goals`, `ramadan_plans`, `pilgrimage_goals`, `deen_activities` existed from migration 0003 but were mostly unused.
- Existing reusable strengths: adhan-js prayer/qibla library plus Hijri/Ramadan/events/lifestyle data in root `packages/lifestyle`; verified Tanzil Quran text/metadata and QuranEnc translations with hashes in root `packages/quran-content` and `.translations/`; Together Time D1/DO patterns; couple channel and notification architecture.
- Gaps fixed/avoided: removed the 501 stubs for `/deen`, `/duas`, `/quran-goals`; preserved every existing route/test; extended existing tables where appropriate instead of duplicating (quran_goals, ramadan_plans, pilgrimage_goals, deen_activities, content_sources, islamic_content, content_reviews, notification_preferences); added no new infrastructure.

## 3. Existing Quran application components reused

- `@noor/quran-content` pure functions: `parseTanzilText`, `parseTanzilMetadata`, `AYAH_COUNTS`, `juzOfAyah`, `pageAyahs`, `MUSHAF_PAGE_COUNT`, `parseReference`, `parseJump`, `foldSearch`, `QuranFoundationProvider`.
- `@noor/lifestyle`: `prayerTimes`, `prayerWindow`, `CalculationMethod` mapping, `Qibla`, `SunnahTimes`, `ramadanDates`, `ramadanTimetable`, `hijriMonth`, `gregorianFor`, `withOffset`, `eventsOn`, `upcomingEvents`, `fastingStatus`, `ADHKAR`, `DUA_EXTRA`, `ALL_DUAS`, `DUA_COLLECTIONS`, `searchDuas`, `duaOfTheDay`.
- Verified data files: `quran-uthmani.txt`, `quran-data.xml.txt`, `quran-simple-clean.txt`; QuranEnc packs `english_saheeh.json`, `english_rwwad.json`; translation catalog hashes.
- Existing NOOR Together infrastructure reused: Hono router/OpenAPI registry, auth/session, couple membership and audit helpers, product event tracking, realtime CoupleChannel, notifications/quiet hours, design tokens (Azure Blue/Rose light/dark), UI kit components, admin shell/sections/table, private media endpoint and React Query patterns.

## 4. Our Deen architecture

See `OUR_DEEN_ARCHITECTURE.md`. Pure domain logic lives in `noor-together/packages/deen` split by domain (sources, review, privacy, prayer, qibla, calendar, ramadan, quran-plan, duas, dhikr). API routes are split into `deen.ts` (dashboard/preferences/prayer/calendar/sharing/reminders/content/home), `deen-quran.ts`, `deen-duas.ts`, `deen-ramadan.ts`, `deen-learning.ts`, `deen-admin.ts`, with shared helpers in `lib/deen.ts`, `lib/deen-reminders.ts`, `lib/quran-audio.ts`. Mobile is split under `apps/mobile/src/features/deen/` (`shared.tsx`, `dashboard.tsx`, `quran.tsx`, `duas.tsx`, `salah.tsx`, `ramadan.tsx`, `learning.tsx`, `settings.tsx`) and a screen registry `features/modules/deen.tsx`.

## 5. Quran reader implementation

- D1 seed: 114 surahs, 6,236 Uthmani ayahs, Simple Clean search column, juz/page/sajda metadata, two translation editions (6,236 rows each).
- API: surahs/surah/ayah/juz/page/search/translations/position/bookmarks/read/log/history/progress/plans.
- Features: all 114 surahs, 30 juz, 604-page mappings, verified translations with footnotes, reference/page/juz jumps, Arabic + translation search, private bookmarks, continue-reading position, reading log, adjustable plans recalculated on date change, font size, translation visibility, edition switching, reading theme/layout preference.
- Mobile reader loads progressive 20-ayah ranges to avoid rendering long surahs at once; ayah actions bookmark/reflect/mark read.
- Partial: dedicated visual continuous/Mushaf page mode is represented by verified page data/API/SVG preference but the reader currently shows the ayah card flow with page/juz metadata.

## 6. Quran audio implementation

- Direct streaming via `QuranFoundationProvider` using optional `QF_CLIENT_ID`/`QF_CLIENT_SECRET`; no proxy, no R2 audio storage, no scraping.
- `GET /deen/quran/reciters` and `GET /deen/quran/audio/:surah` report honest unavailable state without credentials.
- Mobile `AudioScreen` (`expo-audio`): direct URL playback, play/pause, ±10 s seek, progress, background audio mode when available, 15/30-minute sleep timer, user-initiated only.
- Live playback was **not** verified locally because no provider credentials exist; API tests cover the unavailable path and attribution/notice. A sleep timer UI and playback controls exist; no download caching.

## 7. Shared Quran functionality

- **Goals** (`quran_goals`, `quran_goal_progress`): invitation/accept/decline, pause/resume/complete/cancel/adjust, per-user explicit progress, aggregate progress, no individual khatm claim, no rewards/XP/leaderboards.
- **Synchronized listening** (`quran_listening_sessions`): invitation, explicit accept, play/pause/seek/ayah/leave/complete/cancel, optimistic version conflicts, server-authoritative position/time, client drift correction threshold 1.8 s, reconnect polling and realtime invalidation, audio direct per device, no auto-start. API integration tests cover lifecycle, stale-version 409, leave-pause, reconnect fields and cross-couple isolation. Two-device native playback was not run.
- **Reflections** (`quran_reflections`, comments): private default, explicit share/unshare, comments only while shared, revoke hides comments, unrelated-account 404.
- **Reading plans** (`deen_reading_plans`): private, automatic recalculation on date/target changes.

## 8. Salah calculation implementation

See `SALAH_CALCULATION_GUIDE.md`. adhan-js via `@noor/lifestyle`; 12 methods; explicit Shafi'i/Hanafi Asr choice; high-latitude rules; ±60 min adjustments; IANA timezone; Umm al-Qura Ramadan Isha adjustment; month timetable; next prayer countdown. Unit tests match Aladhan reference fixtures for Makkah 2026-03-01 (UmmAlQura, within 3 min, Ramadan 12/1447) and New York 2026-07-15 (ISNA Hanafi DST, within 3 min), plus high-latitude resolution and manual adjustment exactness.

## 9. Qibla implementation

`qiblaFor` using adhan-js Qibla/distance; API from user's saved private location or ephemeral manual coordinates; verified fixtures London 119°, New York 58.5°, Jakarta 295.2°, Cairo 136.1° (±1.5°). Mobile renders original SVG compass dial with numeric bearing, calibration steps and magnetic limitation warnings. **Not implemented:** live magnetometer/compass sensor rotation (no `expo-sensors` dependency in this build) — documented on screen and in `QIBLA_ARCHITECTURE.md`.

## 10. Dua and Dhikr functionality

See `DUA_SYSTEM.md` and `DHIKR_SYSTEM.md`.
- 113 seeded duas/adhkar (57 `dhikr`, 56 `dua`; 18 Quranic references resolved from verified Quran text, 95 transmitted with Arabic/transliteration/our meaning/citation), category mapping across 21 requested categories, search, favourites, daily deterministic selection.
- Dua for My Spouse: spouse-relevant catalogue filter, personal/spouse composer, card style key + preview, private voice recording upload via existing private media, explicit sharing, export.
- Shared journal: private default, explicit share toggle, revocation by scope, comments on shared reflections, categories, archiving flag (API), deletion.
- Dhikr: large accessible counter with bead ring, haptics, sourced vs personal count labelling, 6 styles, custom targets, private session persistence and stats; zero reward ledger calls (tested).
- Limitations: scholarly authenticity review pending on all seeded duas/adhkar; sound toggle lacks a bundled licensed tick asset; target of 300 duas not met.

## 11. Ramadan Together implementation

See `RAMADAN_TOGETHER.md`. Date-agnostic Ramadan dashboard, calendar, suhoor/iftar calculation, plans (private/shared), daily reflection/dua, reading plan summary, upcoming occasions, last ten nights screen/plan, Eid dates/plan/cards, shared meal planner/groceries, eight original recipes with allergens/food safety, seasonal home theme API+UI settings. No hardcoded Ramadan dates; ±3 day local offset tested shifting dates. Unreviewed Ramadan/Eid religious content is not published.

## 12. Fasting privacy implementation

Dedicated table `fasting_records`, private by default, optional per-entry sharing, owner-only edit/delete/clear, private summary with no streaks/scores, no realtime events, neutral notification handling, tests confirm spouse default and `includeShared=1` reveal nothing until explicit share and scope revocation makes nested charity/savings private too. See `FASTING_PRIVACY_GUIDE.md`.

## 13. Meal planning functionality

`meal_plan_entries`, `grocery_items`; shared couple CRUD with assignee membership check, servings, guest count, notes, optional recipe key; eight original recipes with allergens/food-safety notes; grocery add/check/remove; realtime `deen.meal.updated` identifiers only; tests cover cross-couple isolation and shared edits.

## 14. Islamic calendar functionality

Umm al-Qura/arithmetic converter + offset, verified occasion fixtures, month endpoint, upcoming occasions, personal Gregorian or recurring Hijri events with private/shared visibility, mobile month grid and selected-day details. Tests cover Hijri fixtures (Umm al-Qura 12 Ramadan 1447 on 2026-03-01; arithmetic 1 Ramadan 1447 on 2026-02-18), offset shift, upcoming events and private/shared events.

## 15. Islamic learning functionality

10 original editorial collections, 20 lessons, private progress (saved, completed, reflection, optional share), daily knowledge (5 verified Quran verse + translation items), 22 published general beneficial activities, 2 Sunnah-labeled drafts blocked from publication without explicit qualified review. Review workflow, editorial labelling and no-outcome-guarantee notices are implemented. Only 20 of the 100-lesson target exists; no fiqh-sensitive lesson is published.

## 16. Hajj and Umrah functionality

Shared couple plan with target date/year, notes, checklist with per-item personal/shared ownership and server-side private-item filtering/merge; reviewed guide publication gate requiring scholarly approval (no published guide; drafts remain blocked); official resource links (haj.gov.sa, nusuk.sa) with verification warnings; relevant published duas; manual savings goals with private/shared contributions; mobile planner/savings screens. Ritual instructions are intentionally unpublished before qualified review.

## 17. Charity planning functionality

Sadaqah Together intentions and contributions, explicit private/shared amounts, shared totals only from shared rows, owner editing/deletion, export, neutral notifications; Zakat educational planning foundation with user-entered assets/liabilities/assumption prices (no fetched prices), deterministic estimate, prominent non-ruling notice, private draft/shared draft retrieval. No real donations or bank connections. See `CHARITY_PLANNING.md`.

## 18. Virtual home integration

- `GET /deen/home-actions` exposes the reading-room interaction objects (Quran stand, bookshelf, prayer rug, tasbih beads, writing desk, lantern, wall calendar) through the existing `home_object_actions` registry with a static fallback; mobile `ReadingRoomScreen` renders an original interactive SVG/room scene mapping objects to `/deen/quran`, `/deen/learning`, `/deen/salah`, `/deen/dhikr`, `/deen/reflections`, `/deen/ramadan`, `/deen/calendar`.
- Seasonal home themes `ramadan-nights` and `eid-celebration` with ten catalogued decorations, `GET /home/seasonal`, `PUT /home/seasonal`; cosmetic only, no worship unlock logic, realtime `deen.home.season`.
- Partial: seasonal decoration placement in the existing virtual home scene rendering is not fully rendered inside `SharedHome`; the reading room interactive scene is a dedicated mobile experience using the registry routes rather than new 3D furniture assets.

## 19. Islamic artwork inventory

Original Phase 6 artwork is **vector/SVG**: 9 `DeenHero` variants (dashboard, quran, duas, ramadan, eid, salah, dhikr, calendar, learn), Qibla compass dial, Tasbih bead ring, dua card preview seal, reading-room window/objects UI. Seasonal home catalogue uses ten existing original NOOR artwork keys. **No new premium 2.5D/raster illustrations were produced.** Target of 100 original illustrations and 30 original decoration assets is not met; existing reusable original artwork reduces visual gaps. No generated Arabic calligraphy and no depictions of Allah/Prophets are used. See `ISLAMIC_ARTWORK_GUIDE.md`.

## 20. Religious content statistics

| Item | Count |
|---|---|
| Quran surahs | 114 |
| Quran ayahs | 6,236 |
| Translation editions seeded | 2 (`english_saheeh` v1.1.2, `english_rwwad` v1.0.21) |
| Translation rows | 12,472 |
| Content sources registered | 106 (6 core + 100 citation records) |
| Sourced duas/adhkar | 113 (18 Quranic references, 95 transmitted; 57 dhikr / 56 dua) |
| Editorial reflections | 10 |
| Daily knowledge (verified verse+translation) | 5 |
| Learning collections | 10 |
| Learning lessons | 20 |
| Activity definitions | 24 (22 published beneficial, 2 draft Sunnah) |
| Published Ramadan/Eid religious content | 0 (gated) |
| Published pilgrimage guides | 0 (drafted/gated) |
| Seasonal home themes / items | 2 / 10 |
| Published `islamic_content` rows | 128 |
| Content review records seeded | 128 |

## 21. Religious source verification status

- Quran text/metadata/search files and both translation packs: checksum-verified at seed generation and covered by integrity tests.
- Supplications: citations retained verbatim from the audited NOOR lifestyle library; recorded as `verification_status='cited'` with source ids; **not independently scholar-reviewed**.
- Core editorial/artwork sources registered as verified original works.
- Quran Foundation provider source remains `pending` without live credentials/terms verification.
- No fabricated citations were added; no new hadith references were invented.

## 22. Human review status

**No qualified human scholarly review has taken place in this phase.** All seeded duas/adhkar are explicitly `scholarly_review='pending'`; Ramadan/Eid religious content, marriage fiqh, pilgrimage ritual instructions and Zakat rulings are blocked from publication until scholarly approval. Editorial reflections, lessons and general beneficial activities received editorial labelling (not scholarly approval). Qualified reviewers are needed for all religious content, especially before production publication.

## 23. Content licensing status

See `ISLAMIC_CONTENT_LICENSES.md`. Tanzil CC BY 3.0 with attribution; QuranEnc translation terms with version/publisher/font attribution; adhan-js MIT; OFL fonts; original NOOR editorial/artwork. Quran audio licensing awaits configured Quran Foundation API credentials and terms confirmation. No third-party artwork or translations were copied without recorded source.

## 24. Database migration summary

`noor-together/database/migrations/0021_our_deen.sql` is additive:
- Extended existing tables: `content_sources`, `islamic_content`, `content_reviews`, `content_reports`, `quran_goals`, `quran_goal_progress`, `ramadan_plans`, `pilgrimage_goals`, `deen_activities`.
- New tables: `user_deen_preferences`, `deen_sharing_permissions`, `quran_translation_editions`, `quran_surahs`, `quran_ayahs`, `quran_metadata`, `quran_ayah_translations`, `quran_reciters`, `quran_reading_positions`, `quran_bookmarks`, `quran_reading_log`, `deen_reading_plans`, `quran_reflections`, `quran_reflection_comments`, `quran_listening_sessions`, `deen_duas`, `dua_favorites`, `dhikr_sessions`, `prayer_records`, `deen_shared_reminders`, `salah_reminder_log`, `fasting_records`, `ramadan_personal_plans`, `last_ten_plans`, `meal_plan_entries`, `grocery_items`, `eid_plans`, `eid_greetings`, `deen_calendar_events`, `deen_learning_collections`, `deen_learning_lessons`, `deen_learning_progress`, `deen_activity_definitions`, `deen_saved_content`, `deen_savings_goals`, `deen_savings_contributions`, `charity_intentions`, `charity_contributions`, `zakat_plans`, `deen_reminders`, `home_seasonal_themes`, `home_seasonal_items`, `home_seasonal_preferences`, `content_versions`.
- Triggers enforce scholarly approval for sensitive types and source-integrity approval for Quran types on insert/update. Indexes added on main lookups and owner/couple columns.
- Seeds: `database/seeds/deen_content.sql` generated (4.0 MB), loaded after existing seeds in tests and `db:seed:local`. Existing seeds and data untouched; all seeds apply twice cleanly.

## 25. API implementation summary

- 80+ new route registrations in five route modules plus admin routes; 47 total features in the registry.
- Typed Zod validation for prefs, prayer records, qibla, Quran position/bookmarks/read/plans/goals/reflections/listening, personal duas, dhikr, fasting, meals, groceries, Ramadan/Eid plans, calendar events, learning progress, activities, pilgrimage, savings, charity, Zakat, reminders, sharing, notifications, content reports and admin content/source/review/learning/source.
- Auth, couple membership, explicit sharing, idempotent reminder logs, optimistic session versioning, input limits, content publication gates, audit logs for admin.
- `@noor-together/api-client` gained a full typed `deen` namespace (dashboard, preferences, sharing, reminders, notifications, content, sources, offline manifest, home/seasons, audio, duas, dhikr, prayer, quran, listening, ramadan, fasting, meals, eid, learning, activities, pilgrimage, savings, charity, zakat, calendar).

## 26. Real-time synchronization results

New server event types added to `@noor-together/types` and allowed in `parseRealtimeEvent`: `deen.goal.created`, `deen.goal.invited`, `deen.goal.accepted`, `deen.goal.updated`, `deen.shared.progress.updated`, `deen.session.started`, `deen.session.paused`, `deen.session.resumed`, `deen.session.completed`, `deen.session.left`, `deen.session.updated`, `deen.dua.shared`, `deen.reflection.shared`, `deen.ramadan.plan.updated`, `deen.pilgrimage.plan.updated`, `deen.charity.goal.updated`, `deen.meal.updated`, `deen.sharing.revoked`, `deen.eid.greeting`, `deen.learning.progress`, `deen.home.season`, `deen.activity.updated`. Mobile realtime handler invalidates `['deen']` queries on any `deen.*` event. Payloads pass through `safeEventData` stripping private text/amounts/location/status keys. No event is emitted for prayer records, fasting records, dhikr, Zakat, charity amounts or private duas/reflections. Automated tests exercise REST synchronization; two-device realtime delivery was not run natively in this phase.

## 27. Privacy and security verification

`services/api/test/deen.test.ts` tests with two paired accounts, unrelated third accounts and restricted admin roles:
- Dashboard/preferences do not leak location/madhab to spouse.
- Quran bookmarks/position/history/plans private; shared goals only for active couple; no reward ledger change.
- Listening sessions isolated per couple, optimistic conflicts rejected.
- Reflections private until shared; unshare hides comments; third account 404.
- Prayer records private; export contains no spouse record; missed record triggers no notification; reminder duplicate prevented.
- Personal duas private; spouse edit/delete 404; sharing scope revocation makes shared duas private; exports only own data.
- Dhikr sessions private; no reward change.
- Fasting private default and opt-in only; revocation covered via sharing scope.
- Meals/groceries couple-scoped; savings/charity/Zakat private contributions hidden and excluded from shared totals.
- Content admin review gates; restricted `content_reviewer` cannot list reports until granted `support.manage`; private dua text does not appear in admin responses.
- `GET /admin/deen/*` has no query touching private worship tables.
- Admin UI built with existing role/permission shell.

## 28. Offline functionality

Implemented: offline manifest with verified checksums/versions; deterministic pure calculation modules; local Dhikr counting; honest offline screen. **Not implemented:** persistent on-device download/cache of Quran text, translations or audio in mobile; offline queued mutations for Deen records. Documented in `OFFLINE_DEEN_ARCHITECTURE.md` and on screen.

## 29. Administration tools

Sections added: Our Deen overview, content workflow (create draft/verify/approve/publish/correction/archive), religious source registry (list + register source), Islamic content reports (dismiss/withdraw), learning collections/lessons (publish/unpublish/reject), activities (Sunnah qualified-review confirmation gate), seasonal home themes (publish/draft/archive), Quran editions & audio licensing (checksums, edition status). Existing admin audit table records mutations. Version history/rollback endpoints exist (`/admin/deen/content/:id/versions`, `/rollback`); rollback UI button not added to admin table (API tested).

## 30. Infrastructure usage estimates (unmeasured assumptions)

These are engineering estimates, not measured bills. Assumptions: Cloudflare Workers Paid plan rates at time of writing; each authenticated API call averages ~1 Worker request + 2–5 D1 row reads; couples open the app ~4 times/day with ~15 Deen API calls each; listening sessions add polling every 2.5 s while a session screen is open; Quran text/translation rows are served from D1 (not R2) in this implementation; audio streams leave Cloudflare entirely through the provider → device.

| Active couples | Est. Deen API requests/day | Est. D1 rows read/day | Est. DO realtime messages/day | Notes |
|---|---|---|---|---|
| 1,000 | ~60k | ~0.4–0.9M | ~20–60k | Fits comfortably within Workers paid + D1 free/paid tiers; cost likely single-digit USD/month excluding audio. |
| 10,000 | ~0.6M | ~4–9M | ~0.2–0.6M | D1 read volume and Worker requests are the main variable; still small for paid plan. |
| 50,000 | ~3M | ~20–45M | ~1–3M | D1 read costs and row-scan efficiency matter; add indexes/pagination if heavy search; consider R2/cache for full-surah reads. |
| 100,000 | ~6M | ~40–90M | ~2–6M | Needs caching layer for Quran/duas catalogue (KV/Cache API) and measured load test; cost still moderate but not measured. |
| 500,000 | ~30M | ~200–450M | ~10–30M | Must move catalogue reads to edge cache/R2, compress responses and load-test D1; real cost unknown until measured. |

**Audio bandwidth (separate):** a full Quran stream is roughly 40–80 MB per complete listening pass depending on reciter bitrate. At 10k couples listening to one full Quran-equivalent per month (~0.6 GB/month/couple) that is ~6 TB/month; at 100k couples ~60 TB/month. Because audio streams directly from Quran Foundation/provider to devices, NOOR Together pays no Worker/R2 egress for it, but provider bandwidth terms/limits apply. No audio cost is included above.

**Measured local bundle sizes:** API Worker dry-run bundle is 2,665.00 KiB raw / 480.33 KiB gzip after adding the Deen package (seed data is loaded into D1, not bundled into the Worker). Mobile Expo export produced 7.5 MB Hermes bundles for iOS and Android in this build, with artwork assets separate. Admin build succeeded with the existing static `/` and dynamic `/[section]` routes. These are local measurements only.

## 31. Performance measurements

- Local API vitest suites run in ~23 s total (141 tests); seed loading adds ~1.5 s per test worker.
- `/deen/quran/search` limits to 30 hits and one translation edition; Arabic search uses unindexed `LIKE` on `text_simple` (acceptable for 6,236 rows; measure at scale; consider FTS5 if needed).
- Quran page/juz/surah reads are single indexed queries; 2 translation rows per ayah.
- Mobile surah reader paginates 20 ayahs at a time; 114-surah list renders in one scroll view (should be virtualised for very low-end devices; not measured).
- No production performance, memory or battery profiling was performed. Offline/device measurements remain open.

## 32. Automated test results

| Suite | Result |
|---|---|
| `@noor-together/deen` | 11 passed |
| Database migration/seed tests (`node --test`) | 7 passed |
| API (`vitest run` in `noor-together/services/api`) | 141 passed, including 25 new Our Deen integration tests |
| Mobile (`vitest run` in `noor-together/apps/mobile`) | 33 passed |
| TypeScript checks (API, mobile, admin, deen, api-client, validation, types, UI, localization, design tokens, content, shared-utils, notifications, realtime, background-jobs) | Passed |
| ESLint on all Phase 6 source/test files | Passed after cleanup |

## 33. Build results

- API: `wrangler deploy --dry-run --outdir dist` succeeded locally.
- Admin: `next build` succeeded (compiled, TypeScript and static page generation passed).
- Mobile: `expo export --platform ios --platform android --output-dir dist` succeeded; iOS and Android Hermes bundles generated (~7.5 MB each) plus assets.
- No app store builds, native signing or device installs were performed in this phase.

## 34. Screenshots and recordings

No new simulator screenshots or recordings were captured in this Phase 6 session. Existing earlier-phase screenshots remain in `docs/screenshots/`. Manual visual review on device/simulator, RTL, large text and dark mode for the new Our Deen screens is outstanding.

## 35. Remaining religious content review requirements

- Qualified scholarly review of all 113 duas/adhkar and of any future hadith/dua content; add authenticity gradings only from verified reviewers.
- Qualified review/publication of Ramadan/Eid religious educational content, marriage fiqh lessons, ritual pilgrimage guides, and Zakat educational content before any such content is published.
- Editorial review of original lessons/reflections/activities and Arabic/translation rendering/Quran font shaping by a human.
- Review of translation edition expansion (other 17 existing editions) and tafsir integration policy.
- Confirm source/citation provenance for any additional content; never auto-publish AI-generated religious content.

## 36. Remaining artwork and licensing requirements

- Produce the premium 2.5D/original illustration pack for Quran environments, gardens, mosques, Ramadan lanterns/crescents, Eid scenes, pilgrimage, learning covers, empty/loading states and dua cards (target 100 illustrations / 30 decorations not met; current work is SVG + reused existing artwork).
- Wire seasonal decoration items into the actual shared virtual home scene renderer.
- Configure and verify Quran Foundation credentials/terms, then load licensed reciter catalogue; verify audio streaming and permissible download rights.
- Review `quran-foundation` source record, reciter licences and any future tafsir provider terms; record in source registry before publishing.
- Add licensed tick sound for Tasbih if desired.

## 37. Known technical limitations

- Quran audio unavailable without credentials; no live audio test performed.
- Qibla device compass sensor not integrated (`expo-sensors` absent); static dial + numeric bearing only.
- Offline persistent downloads/cache and offline mutation queue not implemented in mobile.
- Dedicated Mushaf/continuous visual layouts only partially implemented (preferences + page data exist; reader uses ayah flow).
- Admin rollback exists via API/tests but not surfaced as a UI button; admin content creation/edit forms are basic; translations/images review UI minimal.
- Seasonal home decoration rendering partial; reading room is a dedicated screen using the object action registry rather than integrated 3D room.
- Mobile surah list not virtualised; performance on low-end devices unmeasured.
- Local prayer time fixtures are compared to a third-party API with ±3 minute tolerance; not independently verified against every local mosque.
- No E2EE claim; private data is protected by session/couple authorization and platform storage controls only.
- Live Google/Apple auth, push delivery and realtime two-device testing remain outside this phase (existing project limitations).
- `docs/API_REFERENCE.md` was not regenerated with the new Our Deen routes in this environment; the typed client and route modules are the current reference. Regenerate with `scripts/gen-docs.mjs` against a running local API.
- Our Deen mobile body copy is English-first inline text. Screen titles/intros are in the English localization dictionary and existing locale/RTL infrastructure remains available, but new body strings are not yet extracted/translated into the nine prepared locales and RTL layout of the new screens is untested.

## 38. Updated implementation status

- `docs/IMPLEMENTATION_STATUS.md` updated with Phase 6 section and remaining gates.
- `docs/FEATURE_REGISTRY.md` regenerated from code (47 features; new `deen.*` entries with entities/APIs/screens).
- `docs/ROADMAP.md` updated with Phase 6 status and later phases.
- Feature statuses use `tested` for API-verified core Deen domains and `partially_implemented` for audio credentials, pilgrimage review-limited module and seasonal home integration. Nothing is marked production ready.

## 39. Recommendations for Phase 6.1 / next steps

1. Commission qualified scholarly review workflow in practice: recruit reviewers, assign content, record approvals; keep sensitive content unpublished until then.
2. Produce the original premium illustration/decor pack and integrate seasonal decorations into the shared home scene; finish reading-room scene polish.
3. Configure Quran Foundation credentials for real reciter/audio verification and test two-device synchronized listening; add download caching only where licence permits.
4. Implement persistent offline packs in mobile using verified checksums, then test no-network reading, Dhikr, prayer calculations and sync-on-reconnect.
5. Add `expo-sensors` compass integration with calibration/accuracy UX and privacy-safe permissions.
6. Device QA: iOS/Android, RTL/Arabic, dark mode, both Azure Blue/Blossom Pink themes, accessibility (VoiceOver/TalkBack, dynamic type, reduced motion), large screens/tablets.
7. Harden and measure infrastructure: edge caching for Quran catalogue at scale, load tests at 10k–100k couples, paginate surah list, verify D1 index usage and document real costs.
8. Finish admin UX: rollback button, edit forms, translation/artwork review screens, regenerate `API_REFERENCE.md`.
9. Expand editorial content targets (100 lessons, 365 daily items, more reviewed duas) only under review; keep unreviewed content out of production.
10. Remove remaining Phase 6 scope limits before Phase 7: no payment for religious features, no ads inside worship screens, no AI fatwas or generated Quran; start Phase 7 only after these gates are approved.
