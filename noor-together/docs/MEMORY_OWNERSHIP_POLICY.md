# Memory Ownership Policy

This policy is enforced in API authorization and database relationships. It complements `MEMORIES_PRIVACY_ARCHITECTURE.md`.

## Principles

1. **Personal ownership of originals.** Every `media_assets` row has an `owner_id`. Only that user can move their original to Recently Deleted, permanently delete it, upload its variants, or delete it from the media record.
2. **Authorship of memories.** A memory's `author_id` is its owner. Only the author can edit, archive, delete, restore, or revoke sharing of that memory. A spouse can read a shared memory but cannot edit/delete it. Drafts and private memories are visible only to the author.
3. **Explicit sharing.** Private is the default (`memories.visibility = 'private'`, drafts forced private). Sharing is an explicit action; changing visibility creates a `memory_sharing_events` row and publishes an ID-only realtime hint.
4. **Shared contributions.** Shared albums and shared scrapbooks allow both spouses to contribute:
   - Albums: both active members can add media, add memories, update captions/order/favourites and remove items from the album. Only the owner can change visibility, archive, delete the album, or transfer ownership (transfer UI not implemented). Removing an album item **never** deletes the original media; it removes only the album reference and recomputes visibility.
   - Scrapbooks: both spouses can edit pages of a shared scrapbook, create/duplicate/reorder/delete pages, comment and export. Only the owner can change visibility, archive or delete the scrapbook. Page-level edit reservations and server-authoritative revisions prevent silent overwrites.
5. **Revocation.** The author can revoke sharing at any time (`POST /memories/:id/revoke-sharing` or PATCH visibility private). Effects are immediate on the next request: spouse loses memory and media access; frames and garden links pointing at the memory are cleared; frame media references are removed; media access is recomputed. Album/scrapbook-level revocation similarly recomputes access; frames referencing media that is no longer shared lose couple visibility. Already-downloaded/exported copies outside NOOR Together cannot be recalled.
6. **Sealed capsules.** A capsule has a creator (`created_by`). Both spouses can see its title, cover, description and opening date, but its items and media are hidden server-side until `open_at <= now`. The creator can edit/cancel before opening; either spouse can open once due. Media inside a sealed capsule is not made couple-visible until the capsule is opened. If the couple unlinks, draft/sealed capsules are cancelled and access ends.
7. **Garden and frames.** A memory must be `visibility='shared'` and `status='active'` to be linked to a wall frame or commemorative plant; frames only show couple-visible media (or explicitly shared media). Private memories are never displayed. Removing a link never deletes the memory or media.

## Couple unlinking

- `DELETE /couples/current` with `{confirm:'UNLINK'}` calls `dissolve()`: couple status becomes `dissolved`, members marked left, invitations revoked, future letters cancelled, **sealed/draft time capsules cancelled**, delivery jobs cancelled, game sessions cancelled, journeys paused/abandoned, realtime tickets deleted and channel connections disconnected.
- Access stops immediately because every API authorization derives couple membership from the session.
- After 30 days (purge window) the dissolved couple and its rows/media are purged by housekeeping (including R2 originals, variants and temp uploads).
- **Limitation:** because `media_assets.couple_id` cascades on couple purge, couple-scoped original files are deleted with the dissolved space; there is no automatic split/transfer of shared media to each spouse. Each spouse should export their memories/media before unlinking. Personal avatar media (`couple_id IS NULL`) is owned individually and survives.

## Account deletion

- Existing auth account deletion removes the user row; rows owned via `ON DELETE CASCADE` (including their uploaded media and authored private memories) are removed; shared rows referencing the user use `ON DELETE SET NULL` where specified or cascade depending on schema. Integration routes preserving the spouse's access to shared content are limited; exporting first is strongly recommended.
- Documents/limitations are stated in the privacy screen and this policy. No silent deletion of the other spouse's independently owned originals occurs: deleting your account removes your own rows, not the spouse's account.

## What one spouse cannot do to the other

- Read private memories, personal notes, drafts, unreferenced uploads, sealed capsule items, or private albums/scrapbooks.
- Access private media by guessing an ID through either `/memories/media/:id` or legacy `/media/:id`.
- Edit, archive, delete, restore or revoke sharing of the other spouse's memory.
- Permanently delete the other spouse's uploaded original.
- Change visibility or delete the other spouse's private album/scrapbook, or change a shared resource's visibility without being owner.
- Temporarily lock a shared scrapbook page forever: reservations expire after 2 minutes and maintenance releases stale locks; stale saves return a conflict instead of overwriting.

## Exports and keepsakes

- Generating an export requires active couple membership and authorized access to the resource. Exported files are stored as `export` media owned by the requester (couple-visible for couple exports).
- Sharing/downloading an export is an explicit user action. Exports leave the platform's control once shared externally.
