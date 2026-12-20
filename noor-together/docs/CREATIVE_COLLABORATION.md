# Creative collaboration

## Shared projects

Projects with `visibility='shared'` are accessible to the couple's other member (owner or shared active project). Members are recorded in `creative_project_members` (owner/editor roles). Private projects return 404 to the spouse; unrelated accounts never access them.

## Concurrent editing protection

- Project-level optimistic versioning (`creative_projects.version`) rejects stale full-document saves with `version_conflict`.
- Page-level versions (`creative_pages.version`) allow saving individual pages, with server-side page edit reservations (`creative_edit_sessions`). Acquisition returns the active reservation or `page_locked` (409) if the spouse holds that page; reservations expire (`expiresAt`). Releasing happens via DELETE or expiry.
- Page-save requests include `baseVersion` (and optionally `editSessionId`); stale versions return conflict. The editor records version snapshots (manual/autosave, pruned to 60) and supports viewing/restoring versions (restore creates a new version and keeps history).
- Version duplicates create a new project copy.

## Presence, comments and realtime

- Comments are optional page/project notes scoped to the couple; authors and project owner can delete; spouses who can edit may resolve.
- Realtime events (`creative.project.updated`, `creative.comment.created`, `creative.export.updated`, `creative.film.updated`, `creative.gift.updated`) are emitted through the existing couple channel for synchronization/revalidation and contain IDs/status only, not private content.
- The mobile editor shows save status (saved/saving/unsaved/offline/conflict), a conflict dialog to reload latest or keep the draft, and page edit reservation acquire/release.

## Limits

- No CRDT/operational-transform real-time co-drawing; collaboration is page-level reservation + optimistic versions + comments.
- Presence/typing indicators and automatic background merge are not implemented.
- Comments are minimal (no threads/mentions/attachments).
