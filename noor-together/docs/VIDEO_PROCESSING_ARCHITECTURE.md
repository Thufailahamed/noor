# Video Processing Architecture

## Supported formats and limits

- Allowed MIME types: `video/mp4`, `video/quicktime`, `video/webm`, `video/x-m4v`.
- Magic bytes validated via MP4/QuickTime ftyp brands, WebM EBML header, etc.
- Configurable limits (`MEMORY_LIMITS` in `packages/memories/src/helpers.ts`): max 250 MB per video, max 10 minutes declared duration per video.
- Mobile picker: `expo-image-picker` videos, `quality: 0.8`, `videoMaxDuration: 600` seconds; upload via secure upload session.

## Storage and playback

- Videos are stored as uploaded in R2 (no server-side transcoding). A `media_assets` row (kind `video`) and original variant are created.
- Authorized playback uses `expo-video` (`VideoView` + `useVideoPlayer`) with authenticated `VideoSource` headers pointed at `/api/v1/memories/media/:id`. The endpoint supports HTTP byte ranges so native players can stream and seek.
- Playback interruption: players pause on interruption; pulling the app offline leaves the poster/placeholder; the UI never crashes on missing media.
- Videos browsed in the media library must be uploaded first (no client-side thumbnail extraction yet; grids show a dark video placeholder with a play badge).
- Video items can appear in memories, albums, milestones, capsules (sealed until opened), scrapbook elements (poster/play badge, tap in reader opens playback sheet), and memory films.

## Why not transcode in Workers

Cloudflare Worker requests have CPU/time limits and no media transcoding runtime. Phase 7 deliberately avoids expensive encoding in ordinary requests and does not run a continuously running GPU/encoding server.

## Memory films and future async rendering

- Film composition is deterministic (ordered items, durations, pan/zoom metadata, transitions). Preview is a lightweight in-app stepped preview; JSON timeline export works end-to-end.
- `POST /memories/films/:id/export` with `format: 'mp4'` creates a `memory_export_jobs` row (`film_export`, status `processing`, progress 25) with a full `result_payload` timeline manifest (`requiresDeviceRender: true`) and publishes an export update. It does not claim an MP4 file exists.
- **Phase 7.1:** implement native on-device composition (iOS AVFoundation / Android Media3 Transformer via a compatible Expo native module or config plugin), advance job progress from the device, upload the rendered MP4 through an export upload session, and call `/memories/exports/:id/complete`. Alternatively, an isolated asynchronous rendering service can be evaluated for advanced exports.
- Cloudflare Queues is used for orchestration (job/capsule/export/cleanup messages), not for video encoding.

## Validation and security

- Upload-session ownership, couple membership, visibility and storage quota apply to video exactly as for images.
- Video media inside private memories remains private; sealed capsule video is not accessible to the spouse until the capsule is opened; opening a capsule recomputes media visibility and grants authorized streaming.
- No precise GPS or EXIF is published from videos; locations are voluntary user-entered labels.
- Known limits: no server-side metadata probing (client-declared duration/dimensions), no malware scanning, no adaptive HLS/DASH, no thumbnail generation, no transcoding fallback for unsupported codecs (native player support depends on device codecs).
