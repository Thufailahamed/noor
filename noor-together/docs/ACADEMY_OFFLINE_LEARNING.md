# Academy Offline Learning (Phase 10.2 Update)

**Honest status:** server-side download ledger + retryable story checkpoints exist; full
on-device offline learning/media caching and durable mutation outbox are **not implemented**.

## Implemented

- `GET/POST/DELETE`-style `/academy/downloads` ledger records owner-scoped content registrations.
  In 10.2 POST validates published lesson/course/worksheet content, applies adult guard and
  rejects unavailable media types (422); GET lists only active downloaded rows; remove marks
  status removed. Tests added for valid/invalid/mismatched types.
- `PUT /academy/lessons/:id/progress` and story checkpoint endpoint are idempotent upserts
  (story state server-replayed) enabling safe reconnect retry.
- Story player saves after each step immediately with debounce and up to 3 retry attempts with
  escalating delay; shows visible save-problem banner and recovered node.
- Mobile copy in My Learning/Course honestly states caching is not implemented and lessons still
  need connection; removed previous false claim.

## Not implemented / blocked

- Durable device cache of lesson JSON/images/audio/video, versioned asset packs, checksum/
  corrupted asset detection, pause/resume download UI, Wi-Fi-only policy, cache eviction.
- Durable Academy outbox for offline lesson/journal/worksheet/workshop writes; no airplane-mode
  sync testing; no account-switch cache wipe for Academy (no cache exists).
- Offline workshop/shared learning live participation is not fabricated; server state authoritative.
- See `ACADEMY_OFFLINE_TEST_REPORT.md` for limits. Do not claim offline mastery.
