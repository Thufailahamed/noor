# Wedding & Nikah Book

A dedicated premium keepsake experience for Nikah and wedding memories, built on the same privacy and media foundations as Our Memories.

## Data model

- `wedding_books`: one per couple (`couple_id` PK), `title` (default "Our Wedding Book"), `subtitle`, `cover_style_key`, `cover_media_id`, `date`, `updated_by/updated_at`.
- `wedding_book_sections`: `couple_id`, `key`, `title`, `body`, `enabled`, `memory_ids` JSON, `media_ids` JSON, `milestone_ids` JSON, `position`, `updated_at`, unique `(couple_id, key)`.
- Default sections created lazily: Our Story, Engagement, Nikah Ceremony, Wedding Preparations, Wedding Day, Family Photographs, Wedding Gifts, Wedding Letters, Favorite Moments, Honeymoon, Our First Home, Personal Duas, Future Aspirations. Couples can rename, hide, edit, add custom sections and reorder (position follows submitted order) — no cultural wedding custom is assumed.

## API

- `GET /memories/wedding-book` — returns book + sections; ensures defaults.
- `PATCH /memories/wedding-book` — update title/subtitle/coverStyleKey/coverMediaId/date/sections. Validation:
  - every selected `memoryId` must be accessible to caller, `visibility='shared'` and `status='active'` (private memories rejected with 400);
  - every `mediaId` must belong to couple, be available, and be owned by caller or couple-visible;
  - unknown/malformed values rejected by `weddingBookUpdateSchema`.
  - Response returns the normalized book.
- `POST /memories/wedding-book/export` — creates `memory_export_jobs` kind `wedding_book`, format `pdf`; `processExportJob` builds a valid PDF summarising enabled sections + text and completes with `result_media_id` and structured `result_payload` (book, sections). Download authorized through `/memories/media/:id`.

## Mobile UI (`apps/mobile/src/features/memories/story.tsx` → `WeddingBookScreen`)

- Book cover preview (`BookCoverArt`) with title/subtitle/photo upload (optimized private image).
- Editable title/subtitle/wedding date.
- Section list with Included/Hidden status, toggle visibility, Edit sheet: section title, multiline notes/duas/memories, selectable shared-memory chips. Add custom section.
- Save book and Export PDF (saves first, downloads/shares artifact or routes to Exports).
- Privacy notice explains that only explicitly shared memories and user-selected media appear.

## Template/artwork

Wedding covers: 15 original metadata cover styles in `memories_asset_library` (`kind='wedding_cover'`), with palettes/patterns (ivory, champagne, gold botanical, geometric motifs, navy, rose, emerald, minimal, old world etc.). The mobile cover preview uses `BookCoverArt` with original `MemoryPattern`/`MemoryMotif` rendering; cover designer integrates wedding cover palette. No depiction of religious figures, no AI calligraphy, no cultural assumptions.

## Limitations

- PDF export includes section text and manifest; photo-embedded raster wedding book rendering is not implemented server-side.
- No dedicated per-section media picker beyond memory-linked photos/cover photo; mediaIds field accepted via API.
- No drag reorder UI (sections save in current list order); add custom section always appends.
- No separate wedding-book reader with page-turn animation; sections render in the editor/export.
