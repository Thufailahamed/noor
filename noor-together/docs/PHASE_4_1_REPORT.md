# NOOR Together — Phase 4.1 Final Report

_Advanced relationship experience refinement. Nothing in this report is deployed or production ready._

## 1. Executive implementation summary

Phase 4.1 refines the Phase 4 connection experience into a premium, personalized relationship suite without changing the app's visual system or infrastructure. It adds: a daily activity engine with 12 activity types, 6 connection modes, reveal styles, follow-up prompts and feedback controls; a 3,020-item original generated library (1,008 launch-published + 2,012 queued, plus 22 legacy rows = 3,042 total; 1,030 published); structured daily answers (choice, photo, drawing, voice, act of kindness, with text fallback) under the existing secure mutual-reveal gate; emotional check-in refinements; an expanded Letter Studio (25 templates across 12 collections, favorites, live preview customization, signature, local drafts); a vector drawing canvas; voice letters with recording and private playback; 16 postcards across 8 collections with studio/collection screens; 8 Open When conditions with server-enforced sealing/date locks; optional long-distance mode (local times, reunion countdown, consensual availability — no GPS); synchronized Together Time sessions; 165 date idea titles across 11 categories with shared planning state; an appreciation wall with pinning; custom rituals; journey private reflections and completion keepsakes; a unified inbox; monthly recaps; messaging subtype cards and voice playback; virtual-home action updates; a personalized Connect hub; and admin catalog/rule tooling. Docs, tests, typechecks and local production builds pass.

## 2. Scope and constraints honored

- Built on the existing Expo Router mobile app, Hono API Worker, D1, private R2 media, CoupleChannel Durable Object and notification queue; no new infrastructure provider.
- All new UI uses existing design tokens/themes (Ocean/Rose, light/dark, Plus Jakarta Sans + Cormorant) and shared UI components; decorative stationery/postcard palettes are fixed editorial art colors, not competing themes.
- Existing Phase 4 API compatibility preserved: the pre-reveal `partner` object remains exactly `{ answered, body }`; non-text activities accept text fallback.
- Virtual home, pets, garden, economy and progression remain functioning; realtime invalidation map extended without breaking prior events.
- Original content only (templated original prompts, original vector/knowledge-based art, no competitor assets); sensitive/religious content never auto-published and requires explicit qualified review.
- No end-to-end encryption claim; no GPS/hidden surveillance; no LLM/AI inference on private content; no therapeutic claims.

## 3. Previous-phase issues discovered and fixed during 4.1

- `services/api/src/routes/studio.ts` (original furniture admin) was accidentally overwritten during development and restored; new letter-studio API lives separately in `routes/letter-studio.ts`.
- `messages.kind` CHECK constraint remained compatible by adding `subtype` + `reference_id` and mapping special subtypes onto allowed base kinds; partner generic message notification is skipped for subtype messages so the source item's neutral route notification is the only one.
- Legacy phase-4 docs had no unified inbox, recap, Together Time, long distance, date ideas, drawings, voice letters, postcards or Open When architecture; all added and cross-linked.
- Earlier docs listed 16 moods/6 supports/11 stationery/17 interactions/12 packs; seeds and docs now reflect 17 moods/8 supports/25 stationery/28 interactions/20 packs/16 postcards/8 Open When/14 follow-up prompts.
- Content quality documentation corrected to avoid overstating review coverage or date-idea description polish.

## 4. Daily activity engine and personalization

Daily assignment now supports question metadata (`activity_type`, `interaction_type`, `choice_options`, `modes`, `duration`, `depth`, `sensitivity`, `curated`) and six modes: Quick Connection, Meaningful Moment, Deep Conversation, Playful Connection, Long-Distance Connection, Faith & Shared Values. Mode filters candidates while always applying sensitivity gating and seen-question exclusion. Couples choose daily mode, reveal style (envelopes/pages/scrapbook/cards/bloom/memory), preferred duration and activity mix via settings API or the new Personalize screen. Recommendations use explicit interests/stage/sensitivity/pacing + recent/saved/skipped/avoid history + explicit feedback (`more`/`less`/`hide`) — deterministic, explainable, no LLM and no inspection of private answers/messages. Feedback/hide/reset endpoints and UI controls (more/less/hide on library cards) are wired. Daily payload includes mode/revealStyle metadata; library shows activity metadata.

## 5. Question and content statistics

- **Questions/activities:** 3,020 generated original entries + 22 legacy reference questions = **3,042 rows**. **1,008 generated launch-published** (56 per category, `curated`/`published`/`approved`, non-sensitive) + 22 legacy = **1,030 published**; **2,012 remain `in_review`** pending human review. Distribution: love 240, communication 240, emotional 195, marriage 195, gratitude 160, memories 160, fun 235, future 195, family 155, growth 155, trust 130, conflict 130, distance 130, newlywed 130, finances 110, faith 135, everyday 130, deep 195. 12 activity types; dedicated multiple-choice option banks; every published mode >50 items. Exact-duplicate check passes (zero duplicate lower(text)); metadata/sensitivity/activity checks pass in database tests.
- **Collections:** 20 conversation packs × 18 = 360 links; 18 categories.
- **Catalogs:** 17 moods, 8 support options, 14 follow-up prompts, 28 interactions (5 hug variants + 23 gestures), 25 stationery templates across 12 collections, 16 postcard templates across 8 collections, 8 Open When conditions, 165 date ideas across 11 categories, 10 journeys with 100 activities.
- **Modes:** quick, meaningful, deep, playful, long_distance, faith (documented in `DAILY_ACTIVITY_ENGINE.md` and `QUESTION_RECOMMENDATION_ENGINE.md`).

## 6. Content review status and originality

- Originality: generator templates and curated title lists are authored for NOOR Together; no competitor content or copyrighted assets copied. All illustrations/art are original code-rendered SVG/shapes.
- Automated QA covers uniqueness, metadata completeness, mode/activity-type coverage, choice-option logic and zero auto-published sensitive/religious items.
- **Human review remains a release gate:** none of the 1,008 generated launch items has had a documented line-by-line human editorial sign-off; 2,012 queued items are unreviewed; sensitive topics and any future faith content require explicit qualified review (faith prompts currently seeded as reflection prompts, no scriptural rulings generated). Date idea descriptions are template-composed (`"{title}. A {category} idea..."`) with repeated category durations/prep text and need editorial polish. Journey copy has editorial review noted but not licensed counselor review. No professional clinical review or certification is claimed.

## 7. Secure reveal and privacy architecture

Unchanged single SQL projection `dailySelect` nulls partner body/media/drawing/choice unless `revealed_at` exists and both non-withdrawn answers exist. Before reveal, `partner` is `{ answered, body: null }` and `partnerExtra` is null; media/drawing ids are withheld. Structured answers validate choice against question options, couple-owned image media for photos, couple-owned audio for voice, author-owned drawing for drawing activities, explicit checkbox for acts of kindness; text fallback accepted for any activity type. Drafts are author-only (local SecureStore + server `question_drafts`). Concurrent second submission creates one reveal event/reward. Reveal UI supports 6 styles with reduced-motion immediate path, reaction/follow-up prompt chips/chat continuation/save memory. Third-couple isolation and pre-reveal hiding are covered by existing + new tests.

## 8. Modes, reveal styles, feedback and personalization UI

`PersonalizeScreen` (`/connect/personalize`) edits daily mode, reveal style, preferred duration and activity mix, saves/resets settings, explains feedback behavior, and links to long-distance/studio/date ideas/inbox/recap/together/rituals. Library cards expose activity metadata and more/less/hide feedback. Recommendation settings persisted per couple; modes endpoint returns metadata; hidings update avoid categories/activity mix. Admin `RecommendationRules` panel edits/audits stored weights — **limitation:** stored weights are documented/audited but the scoring engine still uses its safe server constants; wiring live config is a follow-up (sensitivity gating is always enforced independently).

## 9. Emotional check-in functionality

17 original moods (frustrated added), 8 support preferences (listen, encourage, help solve, quiet time, kind message, spend time, virtual hug, explain in own words), optional intensity, note, new `whatHappened` (≤500) and `supportNote` (≤300) fields, private/shared visibility defaulting to share-mood preference, partner mood view with supportive actions, reactions gated to linked spouse/shared entries, visibility revocation/deletion removes partner reactions and timeline hints, personal journal/weekly descriptive summary with no scores or diagnosis. Mobile check-in/history/partner-mood screens updated with new fields/support labels, plus Connect tab quick mood strip includes existing quick moods and journal entry.

## 10. Love Letter Studio and stationery

25 published templates across 12 collections (Timeless Letters, Blossom Garden, Ocean Romance, Golden Anniversary, Botanical, Moonlight, Arabian Elegance, Minimal Love, Long-Distance Letters, Ramadan Nights, Eid Wishes, Vintage Memories). Added texture/border/floral/sticker/paper color/envelope style metadata. Composer offers live StationeryArt preview with customization (paper swatch, border, floral, sticker, typeface preference, signature) stored in `love_notes.customizations` + `signature`; favorites endpoint; local SecureStore backup draft; photo attachment; save draft/send; received/preview/envelope animation/reaction/reply/save/collections; author-only delete; received letter displays signature/customizations. Stationery screen groups by collection with favorite toggle.

## 11. Animated letter delivery

Preserved Phase 4 delivery flow: draft privacy, neutral send notification (`love_note` route only), realtime metadata event, envelope pulse/unfold animation with haptics and reduced-motion fallback, recipient open updates delivered/read state, post-open reactions/reply/save-as-memory, timeline metadata. New stationery art supports envelope/paper variants and customization overlays. New letters can be echoed into chat via existing reference-message support where used (appreciation share-in-chat button added; letter/studio screens share via subtype cards).

## 12. Drawing message system

Vector drawing canvas (`DrawingScreen`, PanResponder + SVG): 8 ink colors, eraser, 4 brush sizes, undo/redo, clear, 6 paper backgrounds, title, local draft backup, server draft save, send to spouse, and "Use for today's activity" integration (`/connect/drawing?daily=`). Drafts author-only; sent drawings visible to spouse; open/save/delete rules; drawings can be attached to daily answers, postcards and Open When letters with author/couple validation. Rendering via `DrawingPreview` normalizes coordinates and scales stroke width. API tests cover draft privacy, send/open, invalid cross-couple references. Not device-verified for touch smoothness/performance.

## 13. Voice letters

Private audio recording studio (`VoiceLetterStudioScreen`) with expo-audio: permission request, record/pause/resume/stop timer up to 5 min, local audio preview, delete/re-record, generated waveform bars, 6 cover arts, title, draft/save/send (upload audio/mp4 via private `/media`, validate couple-owned audio ≤10 MB). Received screen with sealed cover → open → `VoiceCoverArt` + `VoicePlayer` (authorized streaming, waveform, progress, tap-seek, 1×/1.5×/2× speed, compact embed), save. Draft privacy, send/open/save/delete API, neutral notification, realtime id, chat subtype card, inbox item, Open When reference validation. **Limitation:** recording/playback compile and are wired but have not been manually verified on a simulator/device in this phase; waveform is a gentle deterministic visual generated from duration, not an audio analysis.

## 14. Postcard system

16 original templates across 8 collections (`Thinking of You`, `From Far Away`, `Our Next Adventure`, `Good Morning`, `A Peaceful Evening`, `Anniversary`, `Eid Mubarak`, `Just Because`) with `PostcardArt` keyword motifs/stamps. Studio screen with template grid preview, title/message, optional private photo, optional drawing attachment support server/types, sender-typed location/date labels (no GPS), send; timeline/analytics/neutral notification/realtime/chat subtype. View screen with full art card, metadata, film-style photo, drawing preview, open tracking, save/keepsake collection; collection screen received/sent two-column grid. API tests cover templates, validation, send/open/save/boxes, media/drawing auth and third-couple isolation.

## 15. Conditional (Open When) letters

8 conditions (`miss-me`, `need-encouragement`, `difficult-day`, `cannot-sleep`, `feel-proud`, `need-smile`, `anniversary`, `remember-us`) plus custom conditions. Server `toOpenWhen` serialization withholds body/media/voice/drawing ids from sealed recipient letters; detail returns `403 sealed`; optional `availableFrom` checked against couple time zone (`403 locked_until`); open atomically transitions to opened and emits timeline/inbox realtime; PATCH locked after open (`409 locked`); delete author-only while draft/sent; attachments validated (photo image, drawing/voice author-owned, stationery published). Mobile list/detail/compose screens support envelopes, lock state, open button, paper body with stationery/photo/voice/drawing display as available, draft/send/edit/delete. **Limitation:** compose UI currently exposes text/photo/stationery/availableFrom; server/types/client support voice/drawing attachments but UI pickers for attaching an existing voice letter/drawing are a follow-up.

## 16. Long-distance mode

Optional per-couple enable, reunion date + countdown, dual local times from profile time zones, consensual availability share toggle + slot chips (hidden from partner unless explicitly shared), quick good-morning/good-night gestures, links to postcard studio, `long-distance-love` pack, date ideas (long-distance filter), future letters, privacy note. No location/GPS permission or tracking API. Server endpoints `GET/PATCH /long-distance`; realtime `long_distance.updated`; Connect tab card when enabled. Tests cover enable/local times/countdown/availability sharing privacy and third-couple isolation.

## 17. Together Time

7 session kinds (guided conversation, daily question, shared reflection, appreciation, plan date, memories, quiet moment) with 4 gentle steps each. Invitation → accept/decline by invited spouse → active sequential steps with optional response text → advance/complete → restart/leave, with `baseVersion` optimistic concurrency (`409 version_conflict`), invite reuse, per-step responses surfaced only to couple, neutral notification, timeline-free content-free realtime `together.updated`. Mobile screen has kind chooser, waiting/invite/active/completed/declined states, timer, progress, both person labels, response field, recent responses, confirm-leave dialog, reconnect/refresh on conflict. Tests cover lifecycle/version/isolation. **Limitation:** two-device live sync not device-verified.

## 18. Date ideas

165 original titles across 11 categories (`at_home`, `outdoor`, `budget`, `creative`, `cooking`, `long_distance`, `weekend`, `anniversary`, `family`, `meaningful`, `kindness`), shared couple state (`saved`, `suggested`, `accepted`, `declined`, `planned`, `completed`), suggest with note/planned date, partner-only accept/decline (own suggestion rejected), plan/reset/unsave/complete, plans section, category chips, long-distance filter. Notifications/timeline/analytics/realtime. Tests cover actions and isolation. **Limitation:** descriptions/preparation text are template-composed and category durations are uniform; human editorial polish required before release.

## 19. Appreciation wall and emotional interaction library

28 interactions (5 hug variations + 23 gestures/greetings/care) with new art mappings and 17/8 mood/support catalogs. Appreciation history now offers Wall/Timeline segmented views, sticky-note style wall cards with rotation, pinned appreciation state (`pinned_at`) toggled by author/recipient, keep/save for recipient, share-in-chat subtype card, and virtual-home preview of pinned appreciation (`featuredAppreciations`). Admin interaction/stationery endpoints remain. Tests cover pinning and sharing/messaging subtype validation.

## 20. Rituals and Journey enhancements

Custom couple rituals: create/edit/delete (`/rituals/custom`), name/period (morning/evening/weekly)/schedule note/active toggle, dynamic 1–6 steps, validation and cap, visibility restricted to owning couple; Rituals screen lists custom badge and edit link; Ritual Editor screen added. Journeys: optional `privateReflection` stored per user completion, returned only to author, never copied to shared reflections/timeline/notifications; completion creates idempotent `journey_keepsakes`, returned on completion/detail/progress, list endpoint `/journeys/keepsakes` registered before `/:key`, realtime `journey.keepsake`; keepsake card displayed in journey detail/progress. Tests cover private reflection isolation, keepsakes, isolation.

## 21. Inbox, timeline, monthly recap and history

Unified derived inbox (`GET /inbox`) aggregates received love notes, delivered future letters, interactions, appreciations, postcards, voice letters, sent Open When letters and sent drawings with metadata previews (no hidden body for unopened Open When/postcards), filters by type, unread counts, archived/saved views, per-user archive/save state table, pagination. Mobile Inbox screen with type chips/counts, segmented All/Saved/Archived, art thumbnails, open/save/archive/restore actions. Overview returns `inboxUnread`, `longDistance`, `togetherActive`; Timeline kinds expanded (postcard/voice/open-when/drawing/date idea/recap). Monthly recap: candidates derived from shared/general moments (revealed questions, memories, appreciations, letters, journey keepsakes, completed date ideas, interactions, milestones, shared chat photos), explicit user selection up to 40, title/note, save/delete, list; excludes private moods/private reflections; mobile Recap screen with month navigation, selectable candidates, preview, save/delete, saved recaps list. Tests cover inbox actions/counts, recap candidates/save/delete, privacy.

## 22. Connect tab redesign

Personalized greeting (morning/afternoon/evening + name), spouse presence avatars, anniversary chip when within 30 days, and five editorial sections: **Today's connection** (featured daily activity art card with mode/activity/category pills, both answered states, CTA, compact mood strip/journal); **From your spouse** (partner mood card, unread inbox carousel with art, recent letters fallback, upcoming scheduled letter lock); **A little moment together** (Together Time feature, suggestion card, appreciation/letter tiles, quick secondary actions like hug/studio/drawing/chat); **Discover something new** (horizontal conversation packs, date ideas tile); **Your shared journey** (active journey progress or empty state, long-distance card/countdown if enabled, ritual/recap/appreciation wall/long-distance shortcuts, recent events, saved memories band, more list). Loading/error/empty states; offline banner; tokens preserved.

## 23. Messaging refinements

Messages support `subtype` + `referenceId` for studio/shareable items (drawing, postcard, voice letter, open when, appreciation, question follow-up, future letter, love note, interaction, gift) validated against couple/author ownership, rate limit 60/min, hydration in paginated list. Mobile chat renders special subtype cards linking to source screens, plays voice attachments via authorized `VoicePlayer`, retains optimistic outbox/read receipts/typing/photos/replies/reactions. Sending studio items also posts a lightweight subtype message so partner sees a tappable chat card. **Limitation:** message edit UI/grouping remain future; subtype chat notifications rely on source notifications (generic partner message notification skipped) so mention/content-free semantics hold.

## 24. Virtual home integration

`home_object_actions` seed extended and mobile `ConnectionSpots` handles new keys (`together`, `appreciations`, `studio`, `keepsakes`, `recap`, letters) with art and routes; pinned appreciation preview card added; `GET /home/actions` returns `featuredAppreciations` from pinned appreciations. Existing virtual home/pets/garden/progression screens and tests untouched and mobile tests pass; Phase 3 home data not modified destructively.

## 25. Database migration summary

`database/migrations/0011_phase4_1.sql` extends questions (activity metadata/curated/modes/choice options), adds/extends tables: stationery fields/favorites, mood fields (what_happened, support_note), note customizations/signature, drawing columns, voice letters (+updated_at), postcards, postcard_templates, open_when_templates, open_when_letters, together_sessions/events (+response), couple_long_distance, long_distance_availability, date_ideas, couple_date_ideas, journey_keepsakes + private_reflection, appreciation pinned_at, custom ritual columns, connection_recaps, inbox_states, recommendation_feedback, follow_up_prompts. `scripts/generate-phase41-content.mjs` regenerates `database/seeds/phase41_content.sql`; seed order `reference.sql`, `questions.sql`, `connection_content.sql`, `phase41_content.sql` configured in vitest, API package test script and DB tests. DB tests confirm all migrations/seeds apply twice idempotently; 177 tables total (server docs). Note: `studio.ts` furniture admin preserved.

## 26. API, realtime and notifications summary

Added/updated routes (OpenAPI 311 operations at gen time): connect daily/answers with structured payloads; question-library modes/follow-up prompts/feedback; letter-studio `letter-studio.ts` for drawings/voice letters/postcards/Open When + stationery favorites; letters customization; interactions pin + rate limit; journeys keepsakes/private reflection; rituals custom CRUD; moods fields; messaging subtypes; long-distance; date ideas; inbox; recap; together; admin content activity metadata, date ideas/postcard/Open When/follow-up CRUD, recommendation rules get/put, content summary. `packages/validation`, `types`, `api-client` updated and typechecked. Realtime types/invalidation: `together.updated`, `long_distance.updated`, `inbox.updated`, `recap.updated`, `date_idea.updated`, `drawing.created`, `voice_letter.created`, `postcard.created`, `open_when.created`, `studio.updated`, `ritual.updated`, `journey.keepsake`; payloads carry ids/flags only. Notification categories extended (`together`, `postcard`, `voice_letter`, `open_when`, `date_idea`, `studio`) with neutral templates in notification service; subtype messages don't emit duplicate generic message notification. Tests assert route behavior; live delivery/WebSocket remains unverified on device.

## 27. Admin dashboard functionality

Admin connection sections updated with catalog controls (questions with activity metadata incl. import, stationery fields, date ideas CRUD with duplicate/review approval, postcard templates, Open When templates, follow-up prompts, content summary counters) and a `RecommendationRules` form that loads/saves audited weights. Admin TypeScript and Next production build pass. **Limitation:** recommendation weights stored/audited but not yet applied live by scoring; admin lacks bulk human-review UI/similarity report; new Phase 4.1 aggregate analytics counters not added to overview tiles (events stored for querying).

## 28. Privacy, security and media verification

Server-side hiding tested for unrevealed answers/media/drawings, drafts (notes/drawings/voice/Open When), private mood fields, private journey reflections, sealed/locked Open When letters, partner availability hidden without explicit share, per-user inbox state, Open When post-open edit lock, voice/audio and image ownership validation, and third-account isolation across daily/studio/date/together/recap/inbox/long-distance. Media remains private R2 via authenticated `/media/:id` (`no-store`, no public URLs), 10 MB/MIME allowlist/quota, couple-scoped ownership. Notifications/realtime/timeline/analytics carry no private content; analytics client events honor `analytics` consent; no third-party analytics SDK. No GPS/location permission; no AI inference on private data. **Limitations:** no external security audit/pen test, no malware scanning, no media garbage collection for soft-deleted R2 objects, no E2EE claim.

## 29. Automated test results

- **API tests:** `services/api`: **79 passed** across 9 files (63 existing + 16 new Phase 4.1 tests in `test/phase41.test.ts`). Covers modes/reveal styles/feedback, structured choice/photo/drawing/voice answers and pre-reveal hiding, media/drawing validation, check-in fields, stationery favorites/customization, drawings lifecycle, voice letters draft/send/open/save, postcards templates/send/open/save/collection, Open When sealing/custom/date lock/409 after open/delete rules, long-distance enable/countdown/availability privacy, Together Time lifecycle/version conflict/restart/isolation, date idea actions, custom rituals, journey private reflection + keepsake, appreciation pin, messaging subtypes/rate limit, inbox filters/archive/save, recap candidates/save/delete, admin content/rules. Tests run with two spouse accounts + unrelated third account/couple isolation helpers.
- **Mobile tests:** **26 passed** across 4 files (`connection-copy` English dictionary coverage incl. all new screens/components, navigation manifest validity, etc.).
- **Database tests:** **6 passed** (`node --test database/test/migrations.test.mjs`), including idempotent migrations+seeds, couple uniqueness, religious publish gate, Phase 4 library invariants, catalogs/packs/journeys/home interactions, uniqueness constraints.
- **Typechecks:** API, all shared packages/services (`types`, `validation`, `shared-utils`, `api-client`, `ui`, `design-tokens`, `localization`, `content`, `realtime`, `notifications`, `background-jobs`), admin and mobile pass.

## 30. Build results

- **API:** `tsc --noEmit` + `wrangler deploy --dry-run --outdir dist --env=""` completed; dry-run exits after config/env/bundle check (local env vars shown, no deployment).
- **Admin:** `tsc --noEmit` + `next build` compiled successfully, 3 static/dynamic routes generated.
- **Mobile:** `tsc --noEmit` + `expo export --platform ios --platform android --output-dir dist` exported iOS and Android Hermes bundles (6.8 MB each) and metadata.
- No CI pipeline or E2E test runner was executed; commands were run locally via direct `node_modules/.bin` binaries (workspace `pnpm` wrapper is broken in this environment).

## 31. UI/UX, accessibility and original artwork inventory

Shared tokens/themes/components reused across 15 new screens/routes (`personalize`, `drawing`, `voice-letter`, `voice-letter-studio`, `postcard`, `postcard-studio`, `postcards`, `open-when`, `open-when-compose`, `long-distance`, `together`, `date-ideas`, `inbox`, `recap`, `ritual-editor`) plus upgrades to existing letters, moods, messages, journeys, rituals, home-spots and Connect tab. New English copy keys added and enforced by copy test; loading/error/empty/offline states present; touch targets/labels/screen-reader roles used; reduced motion honored in reveals/animations. Original art added: `PostcardArt`, `VoiceCoverArt`, `DrawingPreview`, stationery customization overlays, interaction/keyword mappings, mood `frustrated` color, journey/gift art reuse. **Limitation:** no new complex haptics beyond existing feedback helpers; some repeated tile patterns; no RTL/translation work this phase; device rendering of SVG art/voice controls not visually verified.

## 32. Screenshots, recordings, device QA and remaining content/artwork requirements

- **No new simulator screenshots or recordings were captured in Phase 4.1.** The final report does not claim visual/device verification for new screens.
- Device QA still needed: drawing canvas touch/performance, voice recording permission + upload + authenticated playback on iOS/Android, postcard/Open When card rendering at large text sizes/tablets/dark themes, Together Time two-device realtime sync, inbox/recap long lists, Connect tab on small screens, haptics/reduced motion.
- Remaining content/art: human editorial sign-off for 1,030 launch items (including 1,008 generated) + 2,012 queued items; date idea descriptions/preparation/varied durations; similarity/near-duplicate tooling in importer; qualified review of faith/sensitive content; licensed counselor review of journey copy; broader illustration variety for artwork keys; voice/drawing attachment pickers in Open When compose UI; live recommendation-rule weight application; media garbage collection; admin bulk review UX and analytics tiles.

## 33. Updated implementation status, cost note and Phase 5 recommendations

- **Status:** Phase 4.1 is implemented locally with server behavior covered by automated tests and screens typechecked/bundled. New registry features `connect.studio` and `connect.together` are marked **Tested** (meaning automated server tests; not device-tested); existing features remain as before. **Nothing is production ready** and Phase 5 has not been started.
- **Infrastructure/cost:** architecture uses existing D1/R2/Durable Object/notification queue; recommendations deterministic (no LLM cost); catalog endpoints bounded (date ideas 165 rows, inbox derived with capped source queries, messages 30/page); D1 adds small tables/indexes; R2 audio up to 10 MB/file under existing quota. No production load/cost measurements were performed in this phase; treat as architectural estimates only.
- **Phase 5 recommendations:** (1) complete human content review/editorial polish incl. date ideas/question variants and add admin bulk-review + similarity tooling; (2) wire stored recommendation weights into scoring or remove editable claim until wired; (3) device QA/accessibility audit/RTL/tablet/large-text + fresh screenshots/recordings, two-device realtime validation; (4) live push/OAuth/deep-link verification and messaging polish; (5) media GC + external security/legal review; (6) then proceed to the 15-game platform, reviewed Islamic marriage education, native widgets, memories scrapbook/finance per roadmap, keeping AI consent-first and never inferring from private content.
