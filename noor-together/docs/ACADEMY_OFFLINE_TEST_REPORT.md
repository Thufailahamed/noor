# Academy Offline Test Report (Phase 10.2)

**Status: server-side offline ledger verified; full on-device offline learning is NOT complete.**

## Implemented & tested

- `academy_downloads` ledger: register/list/remove endpoints owner-scoped. In 10.2 registration
  now validates published content and type (lesson/course/worksheet); unknown ids/wrong types
  return 422; audio/video/article return honest `download_unavailable` instead of accepting
  unbacked entries. List returns only `status='downloaded'` rows.
- API tests cover valid lesson/course registration and 422 for fake lesson id and mismatched
  content type; database tests assert no personal download rows seeded.
- Story checkpoint saves call the server immediately after each step with retry (up to 3 attempts,
  increasing delay) and a visible non-blocking problem banner; server replay derives state, so a
  reconnect replay cannot corrupt progress. Lesson progress writes remain idempotent upserts.
- Copy corrected: My Learning/Offline registrations now explicitly say full on-device caching of
  lessons/illustrations/media is not yet implemented and registered lessons still need a
  connection; removed previous misleading “stay available on this device” claim.
- Server APIs for progress, checkpoints, workbook/worksheet responses and workshop responses
  are idempotent/upsert and owner-scoped, making a future outbox feasible.

## Not implemented / Blocked

- Durable on-device cache for lessons/illustrations/audio/video and service-worker-like asset
  packs; content version integrity/checksum validation on device; download resume/pause/progress
  transfer UI; Wi-Fi-only policy.
- Durable offline mutation queue/outbox for lesson progress, journal, worksheet and workshop
  responses; currently writes require connectivity (story checkpoint surfaces retry problem).
- Airplane-mode device test, kill/relaunch offline, account switch cleanup of Academy caches,
  corrupted asset detection, storage eviction and real offline workshop sharing behaviour were
  not run (no device/simulator programme + features not built). No claim made that offline
  learning works end-to-end.
