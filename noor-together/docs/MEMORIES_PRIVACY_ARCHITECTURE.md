# Memories Privacy Architecture

## Defaults

- New memories default to **private**. Drafts are always private and visible only to the author.
- Uploaded media starts `visibility='private'`; it becomes `couple`-visible only when referenced by an explicitly shared resource (shared memory/album/scrapbook/frame/garden/milestone/film/export/opened capsule).
- `personalNotes` are returned only to the author and excluded from the shared FTS search index.
- Private scrapbooks/albums are visible only to their owner.
- Sealed time capsule contents are never returned before the opening date (metadata: title, description, style, open date, item count only).

## Server-side authorization points

| Resource | Check |
|---|---|
| Memory read/list/search/calendar/on-this-day/map/firsts/recap candidates | SQL filter `couple_id = session couple AND deleted_at IS NULL AND (author_id = user OR (visibility='shared' AND status<>'draft'))` |
| Memory edit/delete/restore/revoke | Author only (`author_id = user`); partner gets 403/404 |
| Media stream/info/variants/favorite | Owner OR active couple + status available + visibility `couple`; private asset for spouse/third account → 404. Legacy `/media/:id` requires owner or couple + `visibility='couple'` and excludes deleted/pending_deletion/failed |
| Album read | Couple + deleted null + (owner or shared); archived only owner |
| Album edit | Owner or shared active member for metadata/cover; owner only for visibility/archive/delete |
| Scrapbook read/edit | Couple + deleted null + (owner or shared); archived only owner; private only owner |
| Scrapbook page save | Shared owner/member, baseVersion match, page lock check; embedded media must be owner-authorised or couple-visible |
| Capsules | Draft only creator; sealed metadata for both spouses; items only when `open_at <= now` or opened; open endpoint enforces date; media unlocked on open |
| Frames/garden | Couple shared resources; linked memory must be shared active; media must be couple-visible; private memory rejected |
| Exports/keepsakes | Requester's couple; selected memories must be accessible; shared presentation/recap/wedding book selections require `visibility='shared'` |
| Admin studio | Requires admin role permissions (`content.read`/`catalog.manage`); no route reads couple memories, media, albums, scrapbooks, capsules, letters or scrapbooks. Overview exposes counts/aggregates only |
| Search | FTS query joined back to authorization filter; third/private memories excluded; personal notes excluded |

Authorization is enforced on every request from session membership (`membershipOf`), never from a client-provided couple id.

## Privacy boundaries by surface

- **Virtual home frames / wall:** only explicitly shared memories or couple-visible media. Revoking sharing clears the frame memory/media/caption and frame media reference. No automatic display of private memories.
- **Memory Garden:** only explicitly shared memories; clearing on revocation; symbolic only — no health/activity/worship dependency or score semantics.
- **Annual recap, anniversary presentation, wedding book:** only selected shared/eligible items; private journals, worship records, private messages, financial data and relationship scores are never auto-included. Recap candidates include shared active memories, milestones, travel, scrapbooks and shared albums only; the API filters submitted items against eligible candidates.
- **Notifications:** generic category copy and routes only; no photos, captions, letters or sealed contents on lock screens. New categories (`new_memory`, `album_contribution`, `scrapbook_update`, `time_capsule`, `on_this_day`, `export_completed`, `shared_keepsake`, `anniversary`) are neutral-only by default. On This Day and anniversary reminders require explicit enablement in notification preferences. Capsule due notifications never contain contents.
- **Realtime:** events carry ids/status only (`memory.created`, `memory.updated`, `memory.deleted`, `album.*`, `scrapbook.*`, `milestone.created`, `capsule.scheduled`, `capsule.opened`, `memory.frame.updated`, `memory.garden.updated`, `memory.sharing.revoked`, `memory.export.updated`, `film.updated`, `anniversary.updated`). Clients refetch authorized REST endpoints. No media or sealed contents over WebSockets; private drafts don't trigger broadcasts.
- **Analytics:** product events (`memory_created`, `memory_upload_success`, `memory_album_created`, `memory_scrapbook_created`, `memory_export_completed`, etc.) contain name, user id, couple id only — never content, captions, locations or media.
- **External services:** no AI classification, facial recognition, transcription, external map tracking or analytics of media content. Map is a private list/label visualization without third-party map tiles or geolocation tracking.
- **Local caches:** queries held in memory; SecureStore drafts keyed by user id + couple/book/page so another account on the same device cannot read drafts by normal app navigation. No full logout wipe of SecureStore memory drafts is implemented (limitation). Temporary downloads in app cache can be cleared from Storage.

## Encryption claim

- Transport is encrypted by HTTPS/WSS in deployment.
- **End-to-end encryption is NOT implemented and no E2EE claim is made.** Server-side authorization and private R2 storage protect access; the server/operators with infrastructure access could technically read stored data. The privacy screen explicitly states this (`endToEndEncryption: false`), along with admin-access and external-AI boundaries.

## Verification

Automated tests in `services/api/test/phase7.test.ts` cover:
- upload validation/quota/dedup/variants/recent deletion/ownership;
- private memory/media isolation for spouse and unrelated third couples;
- legacy `/media/:id` no longer bypasses private memory visibility;
- personal notes hidden from spouse and excluded from search;
- sharing/revocation clearing frames/garden and media access;
- album contribution removal not deleting originals;
- scrapbook private visibility, version conflicts, page locks, restore-as-new-version, media reference updates;
- capsule sealed content hiding, cross-couple 404, due/open gating, unlink cancellation, due notification delivery;
- presentation/recap/wedding-book requiring shared memories;
- admin permissions and absence of private content in admin responses.

Not verified: external security audit, penetration test, R2 bucket policy review in live Cloudflare account, device-level screenshot protection, full logout SecureStore cleanup.
