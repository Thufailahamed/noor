# Creative export system

## Formats and handling

| Output | Where rendered | How stored | Notes |
|---|---|---|---|
| JPEG/PNG image/design page | On device (`react-native-view-shot`) | Uploaded to private media; export artifact row | `POST /creative/exports` starts a processing job; `complete` attaches owned uploaded media |
| PDF print/book | Device renders page JPEGs; server assembles PDF with DCTDecode images | Stored by server as artifact with media id | Requires `pageMediaIds`; real binary multi-page PDF; raster pages only |
| JSON manifest | Server | Stored as artifact | Template/project or film timeline metadata; not a visual/playable file |
| MP4 film | Intended on device (NoorStudio native module) | Uploaded private video; artifact row | Native module not bundled; JSON only in this build |

## Job lifecycle

`creative_export_jobs` tracks kind, format, resolution, options JSON, status (`queued`/`processing`/`completed`/`failed`/`cancelled`), progress, stage, result payload, result media id, error, timestamps. For device-rendered exports the job starts as `processing`/`awaiting_device_render`; only the requester can cancel/retry/complete. `complete` verifies the uploaded media belongs to the requester and matches the job's output expectations. Film jobs have a separate table/state machine (`film_render_jobs`) with their own plan and artifact columns (`creative_exports.film_job_id`).

## Artifacts

`creative_exports` records title, format, mime, bytes, page count, width/height, checksum, media id, source fingerprint, retention timestamp and created time. Visibility is private for personal/private projects and shared only for genuinely shared project/print/film contexts; artifact listing filters to accessible rows.

## Retention & cleanup

Seed/admin settings include `retentionDays: 30` planning value. Scheduled review/cleanup of old export artifacts and their media is not fully wired to automatic deletion in this phase; existing media lifecycle deletion rules still apply when users delete media. Large exports are stored in R2/media storage; D1 stores metadata only.

## Verification

API tests verify PDF binary generation/page count, PNG/JPEG export completion, rejection of stolen media, job cancel/retry/complete authorization, JSON film manifest content, and film MP4 completion only with owned MP4 upload. Device capture/upload itself is not automated-tested.
