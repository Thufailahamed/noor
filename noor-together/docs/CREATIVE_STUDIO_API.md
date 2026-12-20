# Creative Studio API

Base path `/api/v1`. All couple routes require a user session with an active couple (“couple scope”); paths never accept a couple id. Body JSON limit for `/creative/*` and `/admin/creative/*` is 2 MB. Validation uses Zod schemas in `packages/validation`. Typed client lives under `api.creative.*`.

## Templates & assets

| Method | Path | Purpose |
|---|---|---|
| GET | `/creative/templates` | Published templates with search/category/collection/tag/favourite filters and category counts |
| GET | `/creative/templates/:key` | Template metadata |
| POST/DELETE | `/creative/templates/:key/favorite` | Per-user favourite toggle |
| POST | `/creative/templates/:key/instantiate` | Instantiate document/film/gift config without saving |
| GET | `/creative/assets/collections` | Published asset collections |
| GET | `/creative/assets` | Original asset metadata with filters |
| POST/DELETE | `/creative/assets/:id/favorite` | Asset favourites |

## Projects, documents, collaboration

| Method | Path | Purpose |
|---|---|---|
| GET/POST | `/creative/projects` | List (filters/sort/pagination) and create projects (blank, template, document, source refs) |
| GET/PATCH/DELETE | `/creative/projects/:id` | Detail, optimistic update, delete (owner-only; confirm body) |
| POST | `/creative/projects/:id/restore`, `/favorite` | Restore recently deleted, toggle favourite |
| PUT | `/creative/projects/:id/document` | Save full schema-v2 document with `baseVersion`, snapshot kind/note |
| POST | `/creative/projects/:id/pages` | Add page |
| PATCH/DELETE | `/creative/projects/:id/pages/:pageId` | Save/delete a page with base version |
| POST | `/creative/projects/:id/pages/reorder` | Reorder pages |
| POST/DELETE | `/creative/projects/:id/pages/:pageId/edit-session` | Acquire/release exclusive page edit reservation |
| GET | `/creative/projects/:id/pages/:pageId/versions`, `/versions` | Version list; `GET .../versions/:versionId` detail |
| POST | `/creative/projects/:id/versions/:versionId/restore`, `/duplicate` | Restore as new version/duplicate |
| GET/POST | `/creative/projects/:id/comments` | List/add comment (optional page) |
| POST/DELETE | `/creative/projects/:id/comments/:commentId/resolve`, `/:commentId` | Resolve/delete |

Folders: `GET/POST /creative/folders`, `PATCH/DELETE /creative/folders/:id`.

## Exports, print, gifts

- `GET/POST /creative/exports`, `GET /creative/exports/:id`, `POST .../cancel|retry|complete`, `GET /creative/exports/artifacts`.
- `GET/POST /creative/print-projects`, `GET/PATCH/DELETE /creative/print-projects/:id`.
- `GET/POST /creative/gifts`, `GET/PATCH/DELETE /creative/gifts/:id`, `POST /creative/gifts/:id/send|cancel|open`.

## Films, audio, cinema

- `GET/POST /creative/films`, `GET/PATCH/DELETE /creative/films/:id`, `PUT /creative/films/:id/timeline`, `POST /creative/films/:id/scenes/reorder`, `PATCH /creative/films/:id/scenes/:sceneId`.
- `GET/POST /creative/films/:id/exports`, `GET/PATCH /creative/films/:id/exports/:jobId`, `POST/GET /creative/films/:id/cinema-sessions`.
- `GET/POST /creative/film-audio-assets`.
- `GET /creative/cinema-sessions/:id`, `POST /creative/cinema-sessions/:id/playback|react|save-memory`.

## Admin (`/admin/creative/*`)

`GET /overview`, `GET/POST /templates`, `GET /templates/:key`, `POST /templates/:key/status|rollback`, `GET /templates/:key/preview`, `GET/PUT /collections`, `GET/PUT /assets`. Admin routes require the corresponding existing admin permissions (`overview.read`, `content.read`, `catalog.manage`) and audit mutations.

See `API_REFERENCE.md` for the full generated route table (`GET /api/v1/openapi.json` when running locally).
