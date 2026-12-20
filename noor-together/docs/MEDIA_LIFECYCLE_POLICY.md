# Media Lifecycle Policy

## States

`media_assets.status`:

| State | Meaning |
|---|---|
| `pending` / `uploading` / `processing` | Session/storage being prepared or validated (asset rows normally appear at `available`; enum retained for future staged processing) |
| `available` | Stored in R2 and serveable to authorised users |
| `failed` | Validation/processing failed; not served |
| `archived` | Retained but logically archived (row-level support; UI exposes media removal/archival through memory status) |
| `pending_deletion` | In Recently Deleted (30-day default), root owner can restore; spouse access blocked |
| `deleted` | Purged: R2 objects and variants removed, metadata row retained with `purged_at` and placeholder `r2_key` (`purged:{id}`) |

Upload sessions have their own lifecycle: `pending → uploading → completed | expired | aborted | failed` (processing supported by schema).

## Creation

1. Upload session (30-minute expiry, storage reservation).
2. Content PUT → temporary R2 object + checksum.
3. Finalize → final R2 object + `media_assets` + original `media_variants` + metadata job + commit transaction.
4. Attached to memory/album/scrapbook/capsule/etc → `media_references` rows inserted; `recomputeMediaAccess` updates `visibility`.
5. Optional variants uploaded → `media_variants` rows and storage charged.

## Reference tracking

`media_references` is unique on `(media_id, ref_type, ref_id)`. Reference types currently written: `memory`, `album`, `milestone`, `scrapbook`, `capsule`, `frame`, `export` (and FKs from `album_media`, `memory_media`, `relationship_milestone_media`, `time_capsule_items`, `scrapbook_pages`, `memory_wall_frames`, etc. provide database-level links).

Removing a reference:

- Memory media change/delete removes only that memory's reference; asset is recomputed (coupled visibility may fall back to private).
- Album item removal removes the album reference only; original file stays owned by uploader.
- Scrapbook page save rebuilds the scrapbook's references from all page documents; removed media references disappear.
- Frame/garden clearing after memory sharing revocation removes frame references so private media cannot stay visible.
- Export media has an `export` reference to the job.

## Recently Deleted and purging

- Soft delete sets `pending_deletion`, records `deleted_at`, schedules `media_deletion_jobs.delete_after` = now + 30 days (`RECENTLY_DELETED_DAYS`).
- Owner-only restore cancels the job and returns to `available` (access recomputed from remaining references).
- Permanent delete is owner-only, requires explicit `{confirm:'DELETE'}`, rejects with `409 media_in_use` while non-export references exist (remove from memories/albums/scrapbooks/frames first), deletes original + variant R2 objects, marks `deleted`, and adjusts storage.
- Hourly/daily `runMemoryMaintenance` purges jobs past `delete_after` (originals + all variants), marks `deleted`, cancels pending edit sessions, and records negative storage transactions.
- Couple dissolution: access stops immediately (membership middleware). Sealed capsules are cancelled. After 30 days, `runHousekeeping` deletes all media R2 objects (original + variants + temp uploads) and cascades couple rows. Surviving spouse retains their account and any independently owned original files? **Current schema:** `media_assets.couple_id REFERENCES couples(id) ON DELETE CASCADE`, and personal (couple_id NULL) avatars are separate; couple media is purged with the dissolved couple. See `MEMORY_OWNERSHIP_POLICY.md` for the export-before-unlink guidance and limitation.
- Account deletion flows from existing auth code; owned media rows cascade. Documented limitation: there is no automatic transfer of shared media to the surviving spouse on account deletion; couples should export before deleting an account.

## Orphan detection and cleanup

- Upload temp objects are removed on finalize/abort/expiry; maintenance releases reservations for expired sessions and deletes temp objects where present.
- Deletion jobs process overdue items; a generic sweep for R2 objects with no metadata row is not implemented (R2 lifecycle rules can be configured for the `uploads/` prefix as defence in depth).
- `storage_accounts` can drift only through failed external operations; `/memories/storage/reconcile` recalculates counters from actual rows.

## Backups and retention

- D1 and R2 retention depends on the Cloudflare account's backup/versioning configuration; this repository does not configure automatic R2 versioning or D1 time-travel exports. Operators must configure and document backup retention before production.
- Recently Deleted provides a 30-day recovery window for user-deleted media; it is not a full backup.
- Exports downloaded/shared outside NOOR Together are outside this lifecycle and cannot be recalled.
