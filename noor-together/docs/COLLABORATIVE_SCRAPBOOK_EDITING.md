# Collaborative Scrapbook Editing

Both spouses can contribute to a shared scrapbook. Collaboration is page-grained, server-authoritative and optimistic, with explicit conflict recovery.

## Model

- A scrapbook belongs to a couple space (`scrapbooks.couple_id`) with an `owner_id`. `visibility='shared'` allows both spouses to read and edit; `private` allows only the owner; archived scrapbooks are owner-only.
- Pages carry a monotonically increasing `version` (`scrapbook_pages.version`) and an immutable history in `scrapbook_page_versions` (unique `(page_id, version)`).
- `scrapbook_edit_sessions` stores a temporary page-level reservation (`page_id`, `user_id`, `base_version`, `acquired_at`, `expires_at`, `released_at`, `last_heartbeat_at`). A partial unique index enforces at most one active reservation per page (`WHERE released_at IS NULL`).
- Reservation TTL is 2 minutes; acquiring/refreshing extends it; maintenance expires stale reservations (`sessionsExpired`).

## Editing flow (mobile editor)

1. Page opens with its server document and `version` (or a local device draft if one exists for that user/page, restored with a notification).
2. Gestures update local state continuously; nothing is sent per pointer movement.
3. Autosave debounces 1700 ms after the last meaningful document change (plus a 450 ms local SecureStore draft). Manual Save is available.
4. Before saving, the client acquires/refreshes an edit session with its `baseVersion`:
   - If another active session exists for the spouse → `409 page_locked`; client keeps local draft and informs the user.
   - If `baseVersion` is stale → `409 version_conflict`; client opens the conflict dialog without overwriting.
5. `PATCH /memories/scrapbooks/:id/pages/:pageId` with `{document, baseVersion, editSessionId?, note?}`:
   - Server checks authorization and archived status.
   - Server checks `page.version === baseVersion`; mismatch → `409 version_conflict` (latest document remains intact).
   - Active session check: if held by spouse → `409 page_locked`; if `editSessionId` provided it must match caller's unexpired session.
   - Document normalised by `normalizePageDocument`; embedded media/voice references validated (`invalid_media` if unavailable/unauthorized).
   - Atomic D1 batch: update page with `WHERE version=baseVersion` (bumps version), insert version history row (unique constraint backstops concurrency), release caller's edit session, bump scrapbook version/last_edited_by.
   - Rebuilds media references/memory links from all page documents, updates media visibility, audits product event, publishes `scrapbook.page.updated` (ids/version only) and privacy-safe notification to partner for shared books.
6. On success, client updates local version, clears dirty flag, deletes local draft, releases session (already released by server). If edits continue, next save acquires a fresh session.

## Idempotency and reconnection

- Save is naturally idempotent per document/version: a retry with an old baseVersion after a successful write returns `409 version_conflict` rather than re-applying. The client compares document JSON; if unchanged since last successful save it marks clean without a request.
- On network failure/offline, the editor stores the structured document in SecureStore (`noor.scrapbook.page.{userId}.{bookId}.{pageId}`), shows "Saved on this device · will sync". On reconnect/manual save it retries.
- Conflict dialog offers **Reload latest version** (fetch server page, replace local state, clear local draft) or close to keep local draft (`saveStatus='local'`). It never silently overwrites concurrent edits.
- No WebSocket document streaming; realtime events are hints to refetch authorized reads.

## Collaborative features

- Shared page creation, duplication, deletion and atomic reordering (two-phase page index update to respect unique `(scrapbook_id, page_index)`; deleted pages move to an out-of-range index so renumbering is safe).
- Version history list and restore-as-new-version (server checks baseVersion/active lock, creates a new version with note "Restored earlier version", keeps history).
- Comments on book/page with author-only delete; per-user bookmarks; partner notification on shared page save.
- Media contributions from either spouse validated against ownership/visibility; removing a media element from a page updates references without deleting the original file.

## Limits

- No CRDT/OT merging of simultaneous edits on the *same* page; reservation + version conflict + reload/local draft is the conflict model. Independent pages can be edited simultaneously.
- No live cursors/presence in editor.
- Edit session acquisition occurs at save time in mobile; two clients can both edit locally before the first saves, at which point the second receives `version_conflict` (documented and tested at API level; double-device device QA pending).
- Local drafts are not automatically wiped on logout (key scoping prevents other accounts from loading them).
