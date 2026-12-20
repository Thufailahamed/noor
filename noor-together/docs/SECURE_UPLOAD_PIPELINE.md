# Secure Upload Pipeline

All new Our Memories media uses the upload-session pipeline instead of the legacy one-shot `/media` route (legacy remains for Phase 4/6 features).

## Flow

1. **Authorize** — `POST /api/v1/memories/media/upload-sessions` (authenticated user with active couple)
   Body: `mime`, `bytes`, optional `kind`, `originalName`, `declaredWidth/Height/DurationMs`, `takenAt`, `metadataRemoved`.
   - MIME must be an allowed image/video/audio/export type. Size caps: image 25 MB, video 250 MB, audio 25 MB, export 50 MB. Videos > 10 minutes declared are rejected.
   - Server computes `used_bytes + reserved_bytes + bytes <= limit_bytes` atomically (`UPDATE ... WHERE`). Failure → `402 storage_full`. Quota configuration comes from `memories_admin_settings.storage_config` with defaults 1 GB free / 20 GB Plus.
   - Creates `media_upload_sessions` row (status `pending`, 30-minute expiry), writes a `storage_transactions` reservation, returns a short-lived scoped upload path and expiry. `Idempotency-Key` returns the existing session.
2. **Upload bytes** — `PUT /api/v1/memories/media/upload-sessions/:id/content`
   - Session must belong to caller and active couple and not be closed/expired.
   - `Content-Type` must equal the session MIME (raw-body routes bypass the 64 KB JSON limit and have a 260 MB body limit).
   - Byte length must be non-empty, ≤ declared and ≤ max.
   - **Magic-byte validation** (`detectUploadedMime`) checks actual content: PNG/JPEG/WebP signatures, HEIC/HEIF ftyp brands, MP4/QuickTime/M4V ftyp brands, WebM EBML header, M4A/MP4 audio brand (`M4A `, `M4B `), MP3/ID3, WAV/RIFF WAVE, Ogg, AAC ADTS, PDF `%PDF-`. A video MP4 container is rejected when declared as `audio/mp4`.
   - Bytes are stored temporarily at `uploads/{coupleId}/{sessionId}`, SHA-256 checksum computed, status becomes `uploading`.
   - Retrying the PUT before finalize simply overwrites the same temporary object (safe retry / basic resumability).
3. **Finalize** — `POST /api/v1/memories/media/upload-sessions/:id/finalize`
   - Re-reads the temp object, re-validates size/magic bytes/checksum (optional client checksum must match).
   - **Duplicate prevention**: same couple + SHA-256 + byte length already available → temp object deleted, reservation released, returns existing media with `duplicate: true`.
   - Otherwise moves bytes to `couples/{coupleId}/{ownerId}/{mediaId}`, inserts `media_assets` (status `available`, visibility `private`), original `media_variants` row, metadata `media_processing_jobs` row, marks session `completed`, deletes temp object, and **commits storage**: `reserved_bytes -= reserved`, `used_bytes += actual`, ledger `commit` transaction.
   - Returns `{ media, duplicate, session }`.
4. **Abort** — `POST /api/v1/memories/media/upload-sessions/:id/abort` deletes temp object, sets `aborted`, releases reservation. Expired sessions are released by hourly maintenance (`uploadsExpired`).
5. **Variants** — `POST /api/v1/memories/media/:id/variants` with header `x-variant-kind: thumbnail|gallery|fullscreen|preview` and JPEG/PNG/WebP body ≤12 MB:
   - Asset must be authorized to caller; magic bytes validated; variant bytes accounted in storage (`used_bytes` + transaction).
   - Stored at `couples/{coupleId}/variants/{mediaId}-{kind}`; older variant object deleted and row upserted; variants are served via `GET /memories/media/:id?variant=kind` with fallback to original if absent.
6. **Access** — `GET /memories/media/:id` uses server-side authorization and visibility checks (see `MEDIA_STORAGE_ARCHITECTURE.md`).

## Enforcement and trust boundaries

- Every session operation authenticates the caller, checks couple membership derived from the session, and checks ownership of the session (`owner_id`).
- Client-supplied MIME, extensions and dimensions are never trusted for type acceptance; magic bytes are checked. Dimensions/duration are advisory metadata recorded from the client and not independently probed server-side (documented limitation).
- Upload session IDs are random UUIDs and not sufficient on their own: a valid session token/bearer is still required.
- Malware/virus scanning is not implemented.
- Multipart chunked uploads are not implemented; large files are sent in one PUT with retry/restart and cancellation. Progress UI reports state transitions.
- Temporary sessions and reservations are bounded by the 30-minute expiry and maintenance cleanup.
- Raw upload paths are excluded from the JSON body-limit middleware only for the specific upload-session content and variant routes.
