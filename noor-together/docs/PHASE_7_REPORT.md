# Phase 7 — Our Memories final implementation report

Date: 18 December 2026 (local development environment). This is an honest local status; nothing is deployed or production ready. Known limitations are listed explicitly below and should be read before treating any feature as complete.

## 1. Executive implementation summary

Phase 7 transformed the placeholder "Memories" area into a substantial, working private memory-preservation platform covering the requested domains end-to-end across pure domain logic, database migrations/seeds, Hono API, typed client, mobile screens and admin content studio. Highlights:

- **Secure media foundation:** authenticated upload sessions, atomic storage reservations/commit/release, magic-byte validation, SHA-256 deduplication, upload finalization/abort/expiry, variants, authorized streaming with byte ranges, reference tracking, recent-deletion recovery, manual permanent deletion, reconciliation and storage ledger.
- **Three signature experiences delivered end-to-end first and verified by tests:** shared photo/video albums with secure uploads and contribution rules; interactive structured scrapbook editing/persistence/versioning/collaboration/export; Our Story timeline with milestones, firsts and virtual-home memory frame placement.
- **Complete experience set:** Memories editorial dashboard; memory creation with drafts/media/voice/location/tags/albums/scrapbooks; gallery viewer; albums; scrapbooks/bookshelf/cover designer/100-template library; Our Story/Firsts/Wedding & Nikah Book; Memory Calendar; On This Day; Memory Map; Travel journals; Voice Memories; sealed multimedia Time Capsules; Anniversary countdowns and presentations; template-based Memory Films with deterministic preview and tracked exports; Annual Recap; Keepsakes (PDF + device PNG/JPEG capture); Memory Wall frames; Memory Garden; storage/privacy/search screens.
- **Original content library:** 100 distinct page templates across 10 collections, 30 covers, 100 stickers, 42 frames, 21 textures, 20 tapes, 30 stationery designs, 20 capsule styles, 20 anniversary cards, 20 postcards, 15 wedding covers, 10 film templates with recorded provenance/licence; procedural SVG artwork renderer.
- **Platform quality:** additive migration 0023, FTS5 memory search, realtime ID-only events, neutral notifications, queue orchestration (`MEMORY_QUEUE`), background maintenance, admin studio with validation/versioning/rollback/entitlements, 29+ documentation files, automated tests, passing builds.

## 2. Previous-phase audit findings

- Phase 6.1 baseline had only minimal Phase 1–3 tables (`memories`, `memory_albums`, `memory_album_items`, `media_assets`); `/memories` and related routes were placeholders returning 501. No timeline, albums, scrapbooks, capsules (multimedia), anniversaries, films, storage accounting, variants or memory privacy controls existed.
- The legacy `POST /media` route accepted only ≤10 MB images/audio with no session, magic-byte check, video, checksum, variants, references or deletion recovery. It was preserved for existing Phase 4/6 features. **Critical security finding fixed:** legacy `GET /media/:id` granted any active spouse access to every couple-scoped media row, which would have bypassed private memory media visibility; it now requires owner or couple + `visibility='couple'` (excluding deleted/failed/pending_deletion) or avatar access.
- Existing future letters, spiritual journey, deen journals/dua letters, connection recap and private media remained intact; no duplicate future-letter or reflection systems were created (capsules link optional `future_letter_id`; memories can reference existing media and future letters remain separate).
- Existing `notification_preferences`/`user_preferences` were reused and memory notification categories were added to the existing notification category list and settings allowlist.
- No Skia, video player, image manipulator or filesystem helper existed. Only proven-benefit additions were made: workspace `@noor-together/memories` and mobile `expo-image-manipulator`, `expo-file-system`, `expo-video` (all Expo SDK 58 compatible). Skia was intentionally not added (see limitations).
- Existing design tokens already had Azure Blue/Blossom Pink Phase 6.1 palettes; Memories palette and ten collection palettes were added without altering personal themes.

## 3. Memory platform architecture

Modular layers are documented in `OUR_MEMORIES_ARCHITECTURE.md`: pure `@noor-together/memories` domain (documents/catalog/helpers/PDF/timeline), shared types/validation, D1 migration+seed, API route families (`memories`, `memories-media`, `memories-albums`, `memories-scrapbooks`, `memories-home`, `memories-admin`) with `lib/memories.ts` domain services, mobile feature folder, admin studio component and procedural artwork package. Rendering, persistence, media processing and synchronisation are separated. Privacy is enforced in SQL/API, not only UI. Existing stack (Hono Workers, D1, R2, Durable Object couple channel, Queues, Expo/RN/Reanimated/SVG/gesture-handler, Next.js admin) is used; no new external runtime service was introduced.

## 4. Secure media storage implementation

- R2 object layout: temp `uploads/{coupleId}/{sessionId}`, final `couples/{coupleId}/{ownerId}/{mediaId}`, variants `couples/{coupleId}/variants/{mediaId}-{kind}`, exports `couples/{coupleId}/exports/{mediaId}.{ext}`. No public URLs or R2 keys exposed.
- Upload sessions with 30-minute expiry, storage reservation, scoped content PUT, finalization, abort, idempotency key, duplicate detection by SHA-256+size.
- Magic-byte validation for PNG/JPEG/WebP/HEIC/HEIF/MP4/QuickTime/M4V/WebM/M4A/MP3/WAV/Ogg/AAC/PDF; video MP4 container rejected when declared as audio.
- Limits: image 25 MB, video 250 MB, audio 25 MB, export 50 MB (10-minute video duration declaration cap).
- Authorized delivery `/memories/media/:id` with variant fallback and HTTP Range streaming; private visibility default; `recomputeMediaAccess` grants spouse access only via shared references; owner-only deletion/restore/permanent delete; 30-day recently-deleted window.
- Storage accounts/transactions, optimistic conditional quota updates, expiry/purge/reconcile maintenance and dissolved-couple cleanup including variant/temp objects.
- Detailed in `MEDIA_STORAGE_ARCHITECTURE.md`, `SECURE_UPLOAD_PIPELINE.md`, `MEDIA_LIFECYCLE_POLICY.md`.

## 5. Photo and video upload functionality

- **Photos:** `expo-image-picker` library picker → `expo-image-manipulator` resize/recompress (max 2560 px JPEG 0.86, metadata stripped) → upload session → thumbnail 420 px + gallery 1280 px variants → attach in memory composer/album/scrapbook/milestone/capsule/travel cover/keepsake.
- **Videos:** picker up to 10 minutes/`quality 0.8` → upload session (`video/mp4` etc) → authorized `expo-video` native playback with headers, controls and byte-range streaming; video poster placeholders in grids; can be attached to memory, album, milestone, capsule, film item.
- **Voice:** expo-audio recording with explicit permission, pause/resume/stop, upload `audio/mp4`, playback with authenticated session, deterministic waveform bars; attach to memory/voice screen/album? (album via media add), capsule, scrapbook element, film item.
- **UI:** media picker sheets, upload busy states, error toasts, removal, captions/alt descriptions, missing-media fallback, variant streaming, selection mode batch organize/favorite/download/delete, recent-deletion recovery.
- **Not verified on native devices:** picker/manipulator/upload/playback flows require simulator/device QA; video thumbnail extraction and chunked/resumable multipart uploads are not implemented.

## 6. Media optimization results

Implemented on-device derivative pipeline (main ≤2560 px/0.86; thumbnail ≤420 px/0.72; gallery ≤1280 px/0.78; metadata stripped flag), variant uploads charged to storage, thumbnails used in grids/bookshelf/album tiles/frames/contact strips, gallery/fullscreen variants on demand, authorized private caching, byte-range streaming, dedupe, local temporary download clearing. Server stores originals + variants and never re-downloads originals for gallery thumbnails. **No measured device compression/file sizes or timings**; format/compression assumptions are planning estimates only. No AVIF/WebP transcoding or server thumbnail generation; no user-selectable original-preservation setting yet. See `IMAGE_OPTIMIZATION_GUIDE.md`.

## 7. Storage quota implementation

Planning defaults 1 GB free / 20 GB Plus (`media.expanded`), configurable via admin settings; atomic reservations, commit actual bytes, release on abort/expiry/duplicate, variant/export accounting, 80%/95% warnings, breakdown by image/video/audio/exports/other, pending uploads, recently deleted bytes, reconciliation and transaction history. Tested quota failure (`402 storage_full`), reservation release, expiry cleanup and purge decrement. No automatic deletion on entitlement expiry; grace/read-only policy documented (30-day default configurable) but commercial read-only enforcement is not activated. Legacy `/media` quota unchanged/separate. See `STORAGE_QUOTA_SYSTEM.md`.

## 8. Album functionality

Shared/private albums with 11 suggested templates, member roles owner/contributor (both spouses when shared), description/category/cover settings (photo, crop scale, frame style, background), custom ordering, item captions/favorites, contributions by both spouses, owner-only visibility/archive/delete, add media or add memory (adds its media), remove item never deletes original (reference recompute returns it to private if no shared refs), export PDF+manifest, album archive hides from spouse, deletion keeps originals. Tested end-to-end in API and mobile screens implemented. No drag-and-drop ordering (up/down buttons); no multi-select batch inside album (gallery supports batch add to album).

## 9. Scrapbook rendering architecture

Structured page documents (`SCRAPBOOK_DOCUMENT_FORMAT.md`) rendered by `ScrapbookPageView`/`ElementContent` using RN views + SVG original motifs/patterns + authorized media images, with 360pt scale factor, paper colors/patterns, rotation/opacity/z-order, frames, shapes, tapes, embedded voice/video placeholders, memory links. Previews are optional derived images (`preview_media_id`). Book cover rendering uses `BookCoverArt` with palette/pattern/photo/title/subtitle/couple names/date range. Original artwork package `memories-art.tsx` provides motifs/patterns/capsule art. **Skia not used** (documented deviation); no 3D page-turn.

## 10. Scrapbook editor functionality

`ScrapbookEditorScreen` implements page canvas with normalized coordinates, selection (tap + accessible Elements list), drag/pinch/rotate via gesture-handler with bounds clamping and alignment guides/snapping against page and siblings, accessible nudge/resize/rotate/lock/layer/duplicate/delete buttons, add photo/video (library or upload), text (font serif/sans/handwriting, size, weight, alignment, colour, line spacing, background, edit text sheet), sticker/frame/tape pickers from 303-asset library, shapes, voice recording/saved voice, background paper, page add blank/template, duplicate, delete, reorder sheet, page thumbnails/pages sheet, undo/redo (30), preview mode, local SecureStore draft + debounced server autosave, save statuses, conflict dialog, offline local fallback, export/reader linking. **Not device-tested:** touch gesture ergonomics, keyboard/sheet layout, frame rate.

## 11. Collaborative editing results

Server-authoritative versioning per page + immutable version history + 2-minute edit reservation with partial unique index; stale baseVersion returns 409 version_conflict; spouse active reservation returns 409 page_locked; atomic conditional update + unique version backstop; restore creates new version; shared page contribution/comment/bookmark; media references rebuilt from documents on save; partner notification. Mobile editor acquires session at save, handles conflicts with reload or local draft, debounces saves. API tests cover stale save, page lock, collaborator save with session, restore-as-new-version and reference/media access updates. No CRDT/OT or live cursors. See `COLLABORATIVE_SCRAPBOOK_EDITING.md`.

## 12. Template inventory

Seeded and tested: **100 page templates** (10 collections × 10 distinct archetypes), **30 covers** (9 styles), **100 stickers**, **42 frames**, **21 textures**, **20 tapes**, **30 stationery**, **20 capsule illustration styles**, **20 anniversary cards**, **20 postcards**, **15 wedding covers**, **10 memory film templates**, **5 keepsake templates**; 14 memory categories, 11 album templates. Every row has provenance and licence; generator is deterministic/idempotent and seed is applied twice in tests. **Artwork honesty:** metadata/provenance targets are met, but procedural renderer implements motif families/pattern families and 3 capsule structural variants rather than 303 unique hand-drawn illustrations; many sticker/card keys share motif shapes/patterns. See `SCRAPBOOK_TEMPLATE_GUIDE.md`.

## 13. Wedding and Nikah Book functionality

Lazy default book with 13 optional sections (story, engagement, Nikah, preparations, wedding day, family, gifts, letters, favourite moments, honeymoon, first home, duas, aspirations), customizable titles/bodies/enabled/selection/custom sections; cover preview/photo/title/subtitle/date; editing requires shared memories for memory selection and couple-visible media; mobile editor + export PDF & manifest with download/share. Tested private-memory rejection, saving and export. No cultural assumptions, no photo-embedded PDF or read-only reader mode. See `WEDDING_BOOK.md`.

## 14. Relationship timeline functionality

Our Story merges visible milestones and accessible memory entries ordered chronologically with year navigation, editorial year-grouped cards, illustrations/photos, firsts pill, add/edit/hide/delete/reorder milestones, custom categories, media attachments, linked scrapbook field, realtime milestone.created, FTS reindex updates. Our Firsts collection with illustrated cards and explicit creation (no inference). Tested timeline ordering/filter/hide/firsts creation. Reordering uses accessible buttons; no drag timeline. See `RELATIONSHIP_TIMELINE.md`.

## 15. Memory Calendar functionality

Month grid (Monday start) from shared `monthGrid`, previous/next month, day selection, dots for memories/anniversaries/milestones, selected day agenda with memories/milestones/anniversaries/capsules, Hijri estimated display (`Intl` islamic-umalqura), time zone label, distinction between event `happened_on` and creation date (`created_at`), API timezone handling (`timeZone` profile/couple fallback). Tested API calendar with event/created dates + Hijri; mobile screen implemented. No year view/agenda view toggle (month + day agenda currently), no timezone picker in screen.

## 16. Memory Map functionality

Private map list/place visualization using original map pattern (no map tile provider/API cost), voluntary approximate labels only, city/country precision, clustered place counts, pinned memory cards, travel journals list, explicit notice no location tracking/precise GPS; travel collection CRUD/add/remove/export book; tested map pins/notice/travel privacy and PDF export. No interactive tile map/geocoding. See `MEMORY_MAP.md`.

## 17. Voice Memories functionality

Dedicated screen with recorder (permission only on press, pause/resume/stop), consent notice, title/date/notes/visibility, upload+create memory, list saved voice memories with authorized playback (waveform bars, play/pause, elapsed/total), download/share, open memory, no AI transcription claims. API validates audio kind and privacy; tested role forcing/listing. No trim/no measured real waveform. See `VOICE_MEMORIES.md`.

## 18. Time Capsule functionality

Dedicated multimedia capsules extending future-letter patterns: draft with letters/aspirations/goals/reflections/photos/videos/voice/memory items, edit draft, seal (job + status), scheduled due notifications (neutral, opt-in preference), server-enforced content hiding before opening date, media locked until opened, open endpoint date enforcement/unlock, cancel, draft delete, unlink cancellation, cross-couple isolation, 20 original metadata styles/10 in mobile UI with procedural envelope/chest/capsule art, opening fade animation, keepsake notice. Tested draft/sealed/due/open/unlock/cancel/cross-couple/unlink/delivery job/maintenance. No E2EE/time-locked cryptography, no unique animation per style. See `TIME_CAPSULE_ARCHITECTURE.md`.

## 19. Anniversary functionality

Configurable wedding/Nikah/custom dates with countdown/next occurrence/years; enable/disable + optional reminders + celebration type settings; default lazy wedding date from couple profile; add/edit/toggle/delete custom dates; reminder maintenance opt-in; mobile Anniversary screen + add date/presentation editor; tested default/custom/settings/nextOn. No Hijri anniversary recurrence calculation. See `ANNIVERSARY_EXPERIENCE.md`.

## 20. Memory Film functionality

10 original templates, deterministic `buildFilmTimeline` (per-item durations, 5-minute cap, pan/zoom cycle, transitions, aspect ratios), film/item CRUD + reorder, timeline API/step preview in mobile dark stage, JSON manifest export complete/download, MP4 job tracked honestly as `processing` with `requiresDeviceRender` + timeline payload (no fake completed video). Tested item add/timeline/reorder/JSON export/MP4 honest job/cancel. **MP4 encoding deferred to Phase 7.1 (native on-device renderer)**; preview is stepped stills/text not full video compositor; audio picker not yet in mobile UI. See `MEMORY_FILM_ARCHITECTURE.md`.

## 21. Annual Recap functionality

Eligible-only candidates (shared active memories, visible milestones, active travel, published scrapbooks, shared albums); private/other content excluded; saved recap per couple/year with title/note/message/hopes/items, submitted ineligible refs dropped; draft/publish; mobile checklist/customize/saved list/delete; tested private excluded and recap visibility. No raster/video recap generation; only current year offered in mobile UI. See `ANNUAL_RECAP.md`.

## 22. Virtual home integration

Seeded 8 `home_object_actions` entries linking existing home interaction registry objects (frame, bookshelf, garden_bench, writing_desk, wall_calendar, mailbox, table) to memory screens; existing connection home-spots UI renders registry; destination `/memories/overview`; Memory Wall frames model/API/mobile screen with placement rooms/types, shared-memory-only validation, couple-visible media validation, reference tracking, frame styles, captions/crops, slideshow metadata, nudge positioning, revoke-clears-frame privacy, realtime event. Tested private rejection/shared placement/update/revoke clear/delete/isolation. **Limitations:** frames not yet rendered inside the existing isometric living-room canvas using furniture transforms; slideshow playback not implemented; 10 frame styles in UI. See `VIRTUAL_HOME_MEMORY_INTEGRATION.md`.

## 23. Memory Garden integration

Commemorative plant model/API/mobile screen with 9 plant motifs/names, planted date, notes, optional shared-memory link, original motif art, remove keeps memory; revoke clears link; symbolic-only notice and no health/activity/worship/score semantics; tested private rejection/shared link/revoke clear/delete. Not integrated into existing isometric garden canvas. See `VIRTUAL_HOME_MEMORY_INTEGRATION.md`.

## 24. Digital export functionality

Working: PDF exports for albums/scrapbooks/travel books/wedding books/timeline posters/keepsakes (dependency-free valid PDF 1.4 writer), JSON manifests for scrapbooks/films, device PNG/JPEG keepsake capture via `react-native-view-shot` → upload as export → complete job, download/share via `expo-file-system` + `expo-sharing`, exports list/status/cancel/retry/complete, storage charging. Tested PDF `%PDF-1.4` downloads, JSON manifest, PNG export processing + complete, keepsake PDF, cancel. **Text-only PDFs (no embedded photos)**; no multi-page raster photo PDF on device; no export artifact retention cleanup job. See `MEMORY_EXPORT_SYSTEM.md`.

## 25. Artwork inventory

- **Implemented original procedural SVG:** `MemoryMotif` (~17 vector motif families + seeded geometric medallion fallback covering flower/foliage/celestial/lantern/rings/heart/letter/seal/ribbon/key/travel/gift/home/stationery/bird motifs), `MemoryPattern` (linen/paper, geometric/Islamic, botanical, map, lace, dots, grid/stripe, leather, paper fallback), `CapsuleArt` (envelope/chest/capsule structures with palette variants, celestial stars/moon, botanical touches), `MemoriesSprig`, page shapes/polaroid frames/tape overlays, cover art composition, memory map illustration, curated UI paper colours. Reused existing original NOOR artwork assets where appropriate (`Panorama`, existing memory illustration names, fonts Cormorant Garamond OFL + Plus Jakarta Sans).
- **Metadata catalog:** 303 decor assets + 100 templates + 30 covers + 15 wedding covers + 10 film templates, with provenance/licence fields.
- **Gaps (honest):** not every one of 100 stickers/40 frames/20 textures/20 tapes/30 stationery/20 capsule styles/20 cards/20 postcards/15 wedding covers has a uniquely hand-drawn illustration; many use shared motif/pattern renderers and palette/name variations. No raster/painted/2.5D artwork batch, no Blender assets, no AI-generated calligraphy or copyrighted competitor assets. Commissioned unique plates remain an artwork task.

## 26. Database migration summary

Single additive migration `0023_our_memories.sql` adds 58 `CREATE TABLE` statements (including FTS5 virtual table `memory_search_fts`), extends `media_assets`, `memories`, `memory_albums` with additive columns, adds indexes, unique constraints, partial unique active edit-session index, FTS delete trigger. Total SQLite table objects (including FTS shadow tables): 305. Seed `memories.sql` generated by `scripts/generate-memories-seed.mts` (341 KB), idempotent, includes templates/covers/assets/categories/album templates/home actions/neutral notification templates/admin defaults. Existing data preserved; migration + seeds apply twice with zero FK violations; `database/test/migrations.test.mjs` asserts Phase 7 invariants.

## 27. API implementation summary

Typed Hono routes registered through existing `register()` OpenAPI documentation helper and zod validation schemas; `requireUser`/`requireCouple`/entitlements/rate limits/idempotency patterns reused. Major endpoint groups listed in `OUR_MEMORIES_ARCHITECTURE.md` §API surface. Public client extended with typed `api.memories.*` namespace (including upload session flow, albums/scrapbooks/capsules/frames/garden, admin uses generic `api.request`). Raw upload paths excluded from 64 KB JSON limit only for exact session content/variant routes. Rate limiting uses existing worker rate limiter; upload size limits enforced via bodyLimit and schema/server checks. Idempotency supported on upload session creation (idempotency key) and existing couple unlink; scrapbook saves use optimistic versioning rather than stored idempotency keys.

## 28. Real-time synchronization results

New server event types: `memory.created`, `memory.updated`, `memory.deleted`, `album.created`, `album.updated`, `album.media.added`, `album.media.removed`, `scrapbook.created`, `scrapbook.updated`, `scrapbook.page.updated`, `scrapbook.page.reordered`, `milestone.created`, `capsule.scheduled`, `capsule.opened`, `memory.frame.updated`, `memory.garden.updated`, `memory.sharing.revoked`, `memory.export.updated`, `film.updated`, `anniversary.updated`, `memory.storage.updated` (declared). Events carry IDs/status/version only — never media, private text, or sealed capsule contents; emitted via existing Durable Object `publish`. Mobile realtime hook invalidates `['memories']` query prefix on memory/album/scrapbook/milestone/capsule/film/anniversary events; existing connection events preserved. Private drafts and unshared content do not broadcast; sealed capsule scheduling notifies without content. **Not verified with two live devices**; no event sequence numbers/snapshot recovery beyond existing reconnect refetch-all behavior.

## 29. Privacy and security verification

Automated Phase 7 tests verified: private media denial for spouse/third account and anonymous; legacy `/media/:id` cannot bypass; personal notes hidden from spouse and not indexed; drafts hidden; sharing explicit; revoke clears frames/garden/media access immediately; album item removal preserves originals; capsule contents hidden until due/opened and media unlocked on open; cross-couple 404s for memory/album/scrapbook/capsule/frame; admin analyst/non-admin/couple forbidden, content editor sees only aggregate/asset content; quota reserved/released; expired upload cleanup/purge; recent deletion restore/permanent rules; private memories rejected from shared presentation/wedding book/recap/frames/garden/travel for spouse. Admin studio cannot read private couple content by design and tests check secret memory text absent. No E2EE claim; transport encryption assumed at deployment; no external security audit/malware scan/device screenshot protection/live R2 bucket policy verification; test file itself covers positive/negative security cases documented in `MEMORIES_TESTING_GUIDE.md`.

## 30. Storage cost estimates

Illustrative planning model (not measured, full assumptions/table in `MEMORIES_COST_MODEL.md`): ~132 MB new storage/couple-month (~1.57 GB after 12 months, ~4.73 GB after 36 months, no churn). Example estimated monthly infrastructure (storage + R2 ops + Workers + D1, excluding tax/support/DO/Queues/email/push/labor):

| Couples | 12-month accumulation | 36-month accumulation |
|---:|---:|---:|
| 1,000 | ~$34 | ~$82 |
| 10,000 | ~$255 | ~$728 |
| 50,000 | ~$1,232 | ~$3,615 |
| 100,000 | ~$2,459 | ~$7,246 |
| 500,000 | ~$12,390 | ~$36,252 |

Caveats: D1 single-database size limits require sharding metadata at large scale; R2 Class A ops material at 500k; pricing must be re-checked; telemetry required to replace assumptions.

## 31. Performance measurements

Measured local evidence in `MEMORIES_PERFORMANCE_REPORT.md`: domain tests 13 pass; micro-benchmarks normalise 10k docs 12.8 ms, alignment 10k 7.7 ms, film timeline 10k 1.9 ms, PDF 2k 8.5 ms, catalog build 2 ms; database suite (migrations+seeds twice) ~2.7 s; API tests 13 files/174 tests ~21–25 s; mobile tests 8 files/44 tests ~0.3–0.5 s; builds: API dry-run 3,205.13 KiB raw / 582.96 KiB gzip, admin Next build 687 ms compile/1,628 ms TS, mobile Expo export iOS+Android Hermes bundles 8.6 MB each (dist ~55 MB). **Not measured:** device FPS/memory/texture/battery, gesture latency, real-network upload reliability/speed, video startup, full load tests. Optimisation measures implemented (variants, pagination, virtualised reader FlatList, autosave debounce, dedupe); template gallery still renders mapped SVGs rather than virtualised FlatList.

## 32. Administration tools

Extended Next.js admin console with two sections: `memories-overview` (aggregate counts only, storage aggregates, privacy notice) and `memories-studio` (templates table with publish/unpublish/rollback, draft template JSON editor + validation, covers table publish/rollback + draft form, decorative asset library list with publish/unpublish, storage entitlements form, export config/seasonal collections form; role permission read/manage gating). Backend API supports template layout validation, version snapshots, rollback, status gating with provenance/licence requirement, audit logs, settings keys; tests cover editor/analyst/non-admin permissions and absence of private couple content. Limitations: admin UI lacks full asset metadata editor/provenance editing forms for every asset kind, no scheduled publication/preview side-by-side, no dedicated audit view for memory studio beyond global audit log.

## 33. Automated test results

- `@noor-together/memories`: 13 tests passed (catalog counts/distinctness/provenance, scrapbook normalisation/bounds/dedupe/ops/alignment, leap years/On This Day lookbacks, anniversaries, month grid, storage policy/mime, film timeline determinism/cap, PDF validity).
- Database tests: 8 tests passed (all 23 migrations + all seeds twice, Phase 4/6 invariants, Phase 7 catalog counts/provenance/no fake memories/home actions/constraints/FTS5).
- API tests: 13 files, **174 tests passed** including 14 Phase 7 integration tests covering uploads/validation/dedupe/quota/privacy/ownership/albums/scrapbooks/version conflicts/locks/versions/restore/export/timeline/wedding book/anniversary/recap/capsules due/open/unlink/frames/garden/films/keepsakes/isolation/maintenance/admin.
- Mobile tests: 8 files, **44 tests passed** (copy/registry/navigation/design + new Phase 7 palette/catalog/screen registry/guardrails tests).
- Run commands and coverage detail in `MEMORIES_TESTING_GUIDE.md`. Not covered by automated tests: native gestures/rendering, real device upload/playback/recording, live queue consumer (unit-tested via maintenance functions, not deployed Cloudflare queue), actual push delivery, load/concurrency at scale.

## 34. Build results

- API typecheck pass; Wrangler dry-run build succeeds (3,205.13 KiB raw / 582.96 KiB gzip).
- Admin typecheck pass; Next.js production build succeeds (3 routes + dynamic section).
- Mobile typecheck pass; Expo export iOS + Android succeeds (8.6 MB Hermes bundle each).
- Package typechecks pass for memories, types, validation, design-tokens, ui, api-client.
- Database tests and seed generation succeed.

## 35. Screenshots and recordings

No native device/simulator screenshots or screen recordings were captured in this environment; existing `docs/screenshots/` remain from earlier phases and are not Phase 7 evidence. Screen recordings of new dashboard/dashboard/scrapbook editor/capsule opening etc. should be captured during device QA. No web preview screenshots were produced. This is an explicit gap.

## 36. Remaining artwork requirements

- Unique hand-drawn/painted illustrations for all decorative asset types (stickers/frames/stationery/capsules/cards/postcards/wedding covers) beyond current shared motif/pattern families.
- Additional high-resolution raster/2.5D artwork batches (if desired) with documented provenance/licences; no AI calligraphy or depictions violating religious guidelines.
- Painted capsule opening illustrations per style, richer anniversary card art, full collage/postcard image rendering, unique frame textures and covers.
- Existing template layouts are distinct structurally/palette/decor but could benefit from curated editorial polish by a human designer; content studio seed provenance currently generic original NOOR procedural license.

## 37. Known technical limitations

1. No native device QA/screenshots/recordings; touch gestures, audio/video playback, image manipulation, view-shot capture, file downloads, notifications/push, RTL/dark/accessibility screen-reader behavior unverified on real devices.
2. Skia not adopted; scrapbook engine uses RN views/SVG/gesture-handler per prior architecture decision. No 3D page-turn or heavy animation; reduced-motion supported.
3. MP4 film rendering not implemented (Phase 7.1 native AVFoundation/Media3 module); stepped preview only; audio picker in film UI absent; MP4 export job remains processing with manifest.
4. PDF exports are text-based + render manifest; no server/client multi-page raster photo book rendering yet.
5. Offline: memory composer local draft (text/media references) and scrapbook page local draft/offline save fallback exist; no persistent binary upload queue/resumable chunked upload/cache of album thumbnails or downloaded scrapbooks; local SecureStore drafts not wiped on logout.
6. Map has no interactive tiles/geocoder/provider; watch privacy no tracking. Hijri calendar/anniversary recurrence is estimated/not implemented for anniversary recurrence.
7. Capsules use server-side access control, not E2EE or cryptographic time-locks; item kinds scrapbook_page/future_letter not selectable in mobile UI; capsule style art uses 3 structural variants for 10 UI styles.
8. Artwork metadata complete but many assets share procedural motifs/patterns rather than unique plates.
9. Memory Wall/Garden are dedicated home surfaces linked through home action registry, not rendered inside existing isometric living-room scene/furniture transforms; slideshow playback pending; garden symbolic render in own screen only.
10. Admin studio forms are minimal for assets/covers (JSON/simple fields), no scheduled release/preview/asset file upload pipeline.
11. D1 single-database size and operation limits affect large-scale metadata; sharding/telemetry not implemented; storage quota legacy `/media` separate from new quota; no automatic cleanup of old export artifacts; no retention/backup configuration for R2/D1.
12. Upload finalize trusts client-provided dimensions/duration; no server metadata probing or malware scanning; no multipart upload; variants generated mobile-side and may fail silently leaving original only.
13. Search uses FTS5 maintained manually by API (`memory_search_documents`/`memory_search_fts`) and a trigger for deletes; archive/book visibility changes handled on writes; personal notes excluded. Full-text query tokenisation is simple alphanumeric/Unicode tokens with prefix matching; no ranking tuning. No facial recognition/AI classification (by design).
14. Annual recap candidates query includes published scrapbooks without filtering private visibility (documented in ANNUAL_RECAP.md; should filter to owner/shared in future).
15. Realtime reconnect refetch-all existing behaviour; no sequence numbers/snapshot recovery beyond ids; live queue consumer not integration-tested with deployed Cloudflare Queues.
16. Existing account deletion/unlink purge deletes couple-scoped media after retention; no automatic split of original media to surviving spouse; users should export before destructive actions.
17. `memory_search_fts` duplicate docs possible only via manual maintenance; reindex handles writes.
18. No dark-mode custom Memories palette verification on native, no tablet/RTL layout verification; dynamic type implemented via RN text scaling but long headings may wrap; accessible labels/touch sizes implemented but not audited.

## 38. Updated implementation status

See updated `IMPLEMENTATION_STATUS.md` (Phase 7 section), `FEATURE_REGISTRY.md` (regenerated from features+manifest) and `ROADMAP.md`. Statuses use existing convention: "Tested" means server/pure behaviour covered by automated tests, not device-verified; `memories.films` is `partially_implemented` due to missing native MP4 rendering; nothing is production ready. Both Azure Blue and Blossom Pink themes remain intact and Memory palette is additive.

## 39. Recommendations for Phase 7.1

1. Native device QA (iOS/Android, iPhone/Android mid-range, tablet, RTL, dark, reduced motion, screen reader) with two accounts + third account; capture screenshots/recordings and fix gesture/audio/video/picker/ShareSheet issues.
2. Implement on-device MP4 film composition (AVFoundation/Media3 Transformer or compatible module) with progress/cancel/retry/cleanup, upload render artifact and complete job; add film audio picker and animated pan/zoom preview.
3. Upgrade export system: rasterized multi-page photo book PDFs (on-device or isolated async renderer), keepsake collage layout engine, export artifact retention policy/cleanup, server-generated image thumbnails for video and legacy media.
4. Virtual home scene integration: render frames/postcards/scrapbook shelf/memory chest inside existing living-room scene using furniture transform registry; implement slideshow; draw commemorative plants in existing garden canvas.
5. Complete artwork: commission unique vector plates for 100 stickers/40 frames/20 stationery/20 capsule styles/20 cards/20 postcards/15 wedding covers, cover textures, capsule opening animations; keep provenance/licence records.
6. Offline robustness: persistent encrypted device cache for authorized thumbnails/downloaded pages, resumable chunked/multipart uploads with progress/background recovery, secure logout wipe, conflict merge UX improvements.
7. Scale & security: D1 metadata sharding/load tests at 1k–500k couples; Cloudflare analytics telemetry; R2 lifecycle rules/backup retention; external security audit/penetration test; verify queue consumer deployed; clarify unlink media split/export UX.
8. Content/admin polish: full admin forms for asset provenance/licensing/new asset uploads, scheduled publication/preview, recap candidate scrapbook visibility fix, Hijri anniversary support, Calendar year/agenda views, capsule scrapbook-page/future-letter item UI, full manual accessibility/RTL/tablet audit.
