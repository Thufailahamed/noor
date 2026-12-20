# Media Security (Phase 4.1)

Extends [SECURITY_AND_PRIVACY.md](SECURITY_AND_PRIVACY.md) for private couple media used by daily activities, letters, drawings, voice letters, postcards and Open When letters.

## Upload

`POST /api/v1/media` (authenticated user; optional `?scope=avatar`):

- Content-Type must be in the existing `MEDIA_TYPES` allowlist (images + audio). Other types → `415`.
- Body size hard-limited by middleware to 10 MB (`MAX_MEDIA_BYTES`) → `413`.
- Empty body → `400`.
- Requires active couple membership unless avatar scope → `403 no_couple`.
- Couple storage quota checked against entitlements (free vs Plus expanded storage) → `402 storage_full`.
- Object key: `couples/{coupleId}/{userId}/{mediaId}` (or `personal/{userId}/{mediaId}` for avatars); stored in R2 private bucket bound as `MEDIA`.
- Metadata row `media_assets`: `id`, `couple_id`, owner, `r2_key`, `mime`, `bytes`, `created_at`.
- No public URLs exist. The app never exposes the R2 key to clients.

## Read

`GET /api/v1/media/:id` (authenticated user, bearer or cookie):

- Authorized if the asset is personal and owned by caller, **or** belongs to caller's active couple, **or** is the active spouse's avatar.
- Otherwise `404` (not distinguishing missing vs unauthorized).
- Response headers: exact stored content-type and `cache-control: private, no-store`.
- Streamed from R2; no signed public links, no query-string tokens.

## Authorization rules by feature

| Feature | Validation on reference | Notes |
|---|---|---|
| Daily answer photo (`interaction_type=photo`) | `media_assets` row with same `couple_id`, `mime` starts `image/` | media id hidden until mutual reveal |
| Daily answer voice (`interaction_type=voice`) | same couple, `mime` starts `audio/` | hidden until reveal; VoicePlayer streams via authenticated fetch |
| Love notes | existing image attachment rules; private couple media | — |
| Voice letters | `assertAudioMedia`: same couple, `mime` starts `audio/`, bytes ≤10 MB | draft privacy enforced separately |
| Postcards | `assertImageMedia`: same couple, `mime` starts `image/`; optional `drawingId` author-owned | — |
| Open When letters | same image rule; optional `drawingId` and `voiceLetterId` must be author-owned, same couple, not deleted | content hidden while sealed/locked |

Cross-couple references are rejected (`invalid_media` / `invalid_drawing` / `validation_failed`) — covered by tests in `phase41.test.ts`.

## Drawing data (non-R2)

Drawings are JSON vector strokes in D1 (bounded by validation schema); they are couple-private data, not media files. They follow the same draft privacy and couple scoping rules.

## Client-side handling

- Mobile `PrivateImage` and `VoicePlayer` load media through `api` with Authorization headers (no token in URL); images are cached in memory only through the app's authorized layer.
- `expo-image-picker` for photos (existing pickPhoto flow) and `expo-audio` recording produce local files; uploads read the local file and post to `/media`.
- SecureStore local drafts contain text/metadata only (no audio/photo blobs); drawings drafts include stroke metadata locally.
- Screenshots / screen recording protection is not implemented (platform limitation).

## Retention & deletion

- Soft-deleting a note/postcard/voice letter/drawing removes it from list/inbox reads; the underlying R2 object is removed on account deletion (existing flow). A background garbage-collection job for orphaned media after soft deletes is not implemented and is tracked as a follow-up.
- Couple/inbox states do not duplicate media.

## Verification & limits

- Automated tests verify MIME/ownership checks, private access isolation, third-couple rejection, no pre-reveal media ids, and voice-letter draft privacy.
- Not verified: live R2 bucket configuration, CDN/cache behavior at edge, virus scanning (no malware scanning is implemented; uploads are restricted to image/audio MIME and size), audio transcoding (files are stored as uploaded; recording preset is AAC/m4a on iOS), and device-level HLS/streaming playback. No external security audit has been performed.
