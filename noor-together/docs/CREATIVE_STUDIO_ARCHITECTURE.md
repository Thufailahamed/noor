# Creative Studio architecture (Phase 7.1)

Creative Studio extends the Phase 7 Our Memories platform with a unified design engine, a mobile studio/editor, an admin content workflow and additive persistence. It reuses `memories_asset_library`, `media_assets`, `media_references`, `couples`, `memories`, `time_capsules`, `audit_logs` and the private media pipeline rather than introducing a second storage stack.

## Layers

| Layer | Location | Responsibility |
|---|---|---|
| Pure engine | `packages/creative/src/*` | Schema-v2 documents, layout arithmetic, image parameters, typography, print geometry/PDF, 25 film templates + timeline/composition, 14 film scene types, 9 interactive object types, 8 gift archetypes, cards/invitations policies, template catalog, collaboration helpers, rendering plans, analytics allowlist |
| Shared DTOs | `packages/types/src/creative.ts` | API contracts used by API, typed client, mobile and admin |
| Validation | `packages/validation/src/index.ts` | Zod schemas for every creative/admin request |
| API | `services/api/src/routes/creative.ts`, `creative-films.ts`, `creative-admin.ts`, `lib/creative.ts`, `lib/creative-films.ts` | Private couple-scoped CRUD, collaboration, exports, print, gifts, films, cinema, admin catalog |
| Typed client | `packages/api-client/src/index.ts` | `api.creative.*` namespace |
| Mobile | `apps/mobile/src/features/creative/*` | Dashboard, canvas editor, collage studio, print studio, film studio, interactive book reader, cards, invitations, gifts, Memory Room, Virtual Cinema, Memory Globe |
| Admin | `apps/admin/lib/creative-admin.tsx` | Aggregate overview, template versions/rollback, asset metadata and collection curation |

## Data flow

1. Templates and assets are seeded in D1 (635 templates, 92 additional original assets, 10 collections) with provenance/licence on every row.
2. A project references a structured document stored as bounded JSON in `creative_documents`; each page is mirrored in `creative_pages` for edit reservations, page locks and page-scoped versions.
3. Writes use optimistic project/page versions; stale writes return `version_conflict` and the editor keeps an encrypted local draft.
4. Media references are synchronized into `media_references` (`ref_type` values `creative`, `film_project`, `print_project`, `gift`). `recomputeMediaAccess` grants media access only when the owning creative container is shared/active/delivered.
5. Exports are recorded in `creative_export_jobs` / `creative_exports`. PDF/JSON artifacts are produced server-side from user-owned inputs or generated metadata; images and MP4 files are produced on-device and uploaded to the user's private media library.

## Document model

Schema version 2 stores a normalized page (`360` logical units default), layers with normalized transforms (`0..1`), typed elements (`photo`, `text`, `shape`, `sticker`, `tape`, `frame`, `vector`, `interactive`, `video`, `audio`), groups, blend/visibility/lock flags, page backgrounds/transitions, export settings and source/template metadata. Legacy Phase 7 scrapbook documents convert via `fromScrapbookDocument`/`toScrapbookDocument`; both directions are used by the dashboard and tested.

## Explicit design choices

- Deterministic rendering plans (`renderPlanForPage`) drive preview and export so both share layout arithmetic.
- Fonts are licensed OFL families already bundled by the app (Cormorant Garamond, Plus Jakarta Sans, Noto Naskh Arabic, Noto Sans Arabic).
- No external generative design/AI services are called. Magic Layouts depend only on photo count, dimensions and focal points supplied by the user.
- No face detection, no biometric analysis, no relationship scoring, no invented religious text or calligraphy.
- Native video export is represented by an optional `NoorStudio` bridge; when the module is absent the UI says so and provides JSON manifests only.

## Known boundaries

See `CREATIVE_STUDIO_LIMITATIONS.md` for the complete, current list (native film module not bundled, raster PDFs, procedural shared motifs, no device QA, no load testing at 1k–500k couples).
