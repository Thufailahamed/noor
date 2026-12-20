# Our Memories Quality Report (Phase 8.2)

Scope: 49 memories screens (dashboard, compose, gallery, albums, scrapbooks, story,
experiences, celebrations) + Creative Studio 12 screens. Backend `routes/memories*.ts`,
`routes/creative*.ts`; migrations 0023 (58 tables) + 0024 (27 tables). API suites
phase7/creative pass (205 total API tests).

## Verified sound

- Media privacy: no signed/public URLs; Bearer-authenticated private streaming with byte
  ranges, `private, no-store`; visibility recomputed from live references (private media
  becomes couple-visible only when referenced by shared objects). Isolation tests cover
  cross-couple and third-user access.
- Upload sessions: reservation → commit/release, SHA-256 dedupe, magic-byte validation,
  30-day recently-deleted recovery, quota accounts (1GB free / 20GB Plus defaults).
- Legacy scrapbook editor is real: gestures, undo/redo (cap 30), local draft + server
  autosave, edit-session leases, optimistic `baseVersion` conflicts with dialog.
- Time capsules: server-gated open dates, neutral notifications, unlink handling.
- No mock/TODO placeholders found in memories/creative screens; buttons are wired to typed
  API client with error toasts.

## Fixed in 8.2

- Video/audio falsely claimed metadata-stripped (P1-04) — client now honest; server refuses
  `metadata_removed=1` for non-images and no longer fabricates a completed metadata job.
- Variant replacement double-charged quota — net-delta charging.
- Creative Studio: PNG export always 400 → real PNG capture; selection outline leaked into
  exports → hidden during capture; “Decrease” adjustment increased values → fixed.
- Gallery unreachable beyond first 60 memories → cursor “Load more”.
- Legacy scrapbook PDF label implied page-rendered book → “Export text PDF”.
- Future Simulator bar (Life, but adjacent) hardcoded — computed.

## Open P1/P2

- **Film MP4 export does not exist end-to-end (P1-09):** no native module; legacy film jobs
  stick at processing. Preview is a static slideshow (transitions are labels; video scenes
  render through the image component). Two parallel film systems exposed.
- Creative photo adjustments mostly invisible in the RN renderer (colour matrix computed
  but ignored; tint overlays only). No Skia in mobile deps — documented deviation stands.
- Creative editor undo/redo doesn't schedule server autosave; no pinch gestures (buttons).
- Whole-file uploads (client + worker memory) — large videos will fail before quota;
  no chunking/resume/progress despite server “upload session” naming.
- Client-trusted dimensions/duration/takenAt at finalize (schema caps only).
- No-op chips (privacy-policy “chips”, “Joined”), un-gated “Plus” template labels,
  decorative voice waveform, batch download caps at 3 files (disclosed in toast).
- No image cache/offline for gallery (token re-read per image by design).

## §24 dashboard redesign status

**Not redesigned in 8.2.** Editorial dashboard (featured/recent/albums/scrapbooks) remains
the Phase 7 layout with fixes above. Visual redesign + device QA remain future work.
