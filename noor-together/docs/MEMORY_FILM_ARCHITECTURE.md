# Memory Film Architecture

Memory Films are deterministic, template-based cinematic compositions of selected photographs, short video clips, titles, captions, dates and optional voice/audio. They do not use generative video AI and do not add music automatically.

## Templates

Ten initial templates (`filmTemplates` in `packages/memories/src/catalog.ts`, seeded as `memories_asset_library.kind='film_template'`):

| Key | Title | Theme | Default aspect | Transition |
|---|---|---|---|---|
| film-wedding | Our Wedding | wedding_elegance | 16:9 | dissolve |
| film-year | Our Year Together | modern_minimalist | 16:9 | fade |
| film-first-ramadan | Our First Ramadan | ramadan_together | 16:9 | dissolve |
| film-travels | Our Travels | travel_journal | 16:9 | slide |
| film-anniversary | Our Anniversary | anniversary_luxury | 16:9 | fade |
| film-everyday | Everyday Moments | everyday_moments | 9:16 | zoom |
| film-story | Our Story | romantic_botanical | 16:9 | dissolve |
| film-eid | Eid Joy | eid_celebrations | 1:1 | slide |
| film-home | Home Sweet Home | everyday_moments | 4:5 | fade |
| film-nikah | Our Nikah | our_nikah | 16:9 | dissolve |

## Data model

- `memory_films`: couple, created_by, title, `template_key`, `theme_key`, `aspect_ratio` (`16:9|9:16|1:1|4:5`), `transition_style` (fade/slide/zoom/dissolve), `duration_ms`, optional user-provided `audio_media_id`, status (`draft|ready|exporting|exported|failed`), timestamps.
- `memory_film_items`: film, couple, `position`, `kind` (`photo|video|title|text|date|voice`), optional `media_id`, `memory_id`, title/body/caption/date, optional `duration_ms` (1000–15000), pan_zoom, transition.
- `memory_export_jobs` kind `film_export`, format `json` or `mp4`.

## Deterministic timeline compiler

`buildFilmTimeline(template, items, aspectRatio)` in `packages/memories/src/helpers.ts`:

- Default clip lengths: photo = template perItemMs (3.2–5.0s), video = min(item duration, 15s) or 6s, title 3.2s, text 3.5s, date 2.6s, voice 6s; minimum 1200ms; total capped at 5 minutes (drops later items when cap reached).
- Pan/zoom cycles by photo index: zoom_in, pan_right, zoom_out, pan_left; non-photo `none`.
- Applies template transition style to each entry; outputs startMs/endMs/durationMs per item, totalDurationMs, maxDurationMs.
- Same input → identical timeline, tested in `packages/memories/test/memories.test.ts` and API tests.

## API

- `GET /memories/films/templates`, `GET/POST /memories/films`, `GET/PATCH/DELETE /memories/films/:id`.
- `POST /memories/films/:id/items`, `PATCH/DELETE /items/:itemId`, `POST /reorder` (must send complete item order), `GET /:id/timeline`.
- Media/memory/audio references validated for couple ownership/visibility; duration restored; film duration refreshed after item changes; `film.updated` realtime event ids only.
- `POST /memories/films/:id/export` `{format:'json'|'mp4'}`:
  - JSON: `processExportJob` writes a JSON timeline manifest as export media, completes, downloadable.
  - MP4: job created status `processing` (progress 25) with result_payload manifest including `requiresDeviceRender: true`, timeline, aspectRatio, transitionStyle, theme, audioMediaId; film status `exporting`. Job can be cancelled/retried; completion via `/memories/exports/:id/complete` with uploaded rendered video mediaId (once native renderer exists).
- `processExportJob` also supports `film_export` in background queue.

## Mobile experience

- Films list + create sheet (title, template description, aspect ratio).
- Film detail: dark editorial stage, Play preview stepping through items with timing, photo/video/audio display or title/date cards and pan/zoom caption; timeline list with timings/pan-zoom/transition and accessible move earlier/later/remove; add item sheet (photo/video library/upload, title/text/date/voice, caption, duration); aspect ratio & transition controls; export JSON (downloads manifest), export MP4 (creates tracked job with honest limitation notice), delete film.

## Platform limitations & Phase 7.1

- **MP4 encoding is not implemented in Phase 7.** No native AVFoundation/Media3 Transformer module is bundled; Cloudflare Workers do not transcode. The app creates and tracks the job + manifest and documents the limitation in UI and report.
- Stepped preview is image/text/timing based; it is not a real-time video compositor or animated pan/zoom playback.
- No automatic music; optional audioMediaId can be set via API/update but mobile film UI does not yet provide an audio picker (only voice/timeline items).
- Phase 7.1: add native on-device composition module, progress reporting, artifact upload/complete, advanced templates, optional licensed audio picker, transition rendering.
