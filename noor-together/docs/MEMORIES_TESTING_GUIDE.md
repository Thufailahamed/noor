# Our Memories Testing Guide

## Automated suites

Run from the repository root (`/Users/thufailahamed/Downloads/noor`):

```bash
corepack pnpm --filter @noor-together/memories test      # pure domain: catalog, scrapbook doc, dates, PDF, film timeline (13 tests)
node --test noor-together/database/test/migrations.test.mjs  # migrations + seeds twice + Phase 7 invariants (8 tests)
corepack pnpm --filter @noor-together/api test           # API integration incl. phase7.test.ts (174 tests at handover)
corepack pnpm --filter @noor-together/mobile test        # copy, navigation registry, design, Phase 7 mobile checks (44 tests)
```

Typechecks / builds:

```bash
corepack pnpm --filter @noor-together/api typecheck
corepack pnpm --filter @noor-together/api build          # wrangler deploy --dry-run
corepack pnpm --filter @noor-together/admin typecheck && corepack pnpm --filter @noor-together/admin build
corepack pnpm --filter @noor-together/mobile typecheck && corepack pnpm --filter @noor-together/mobile build
corepack pnpm --filter @noor-together/memories typecheck
corepack pnpm --filter @noor-together/api-client typecheck
corepack pnpm --filter @noor-together/ui typecheck
```

## API test coverage (`services/api/test/phase7.test.ts`)

1. **Secure media pipeline & ownership** — upload authorization, magic-byte MIME rejection (image/video/audio including video container rejected as audio), abort/release, finalize, duplicate prevention, private media denial for spouse/third account, legacy `/media/:id` bypass closed, private/shared memory lifecycle, personal notes hidden/excluded from FTS, revoke sharing clears frames and media access, variant upload/serve, recent deletion list/restore/permanent delete rules.
2. **Quota** — default 1 GB, usage breakdown, account config shrink blocks new session with 402 `storage_full`, reconcile.
3. **Memories/search/calendar/On This Day/map/travel/voice** — drafts private, explicit activate/share, archive/restore, tags, FTS search by description/category/tag with authorization, favorites, calendar event vs creation dates + Hijri estimate, deterministic On This Day + hide + pause, approximate map labels, voice audio validation, travel collection add/remove (private memory rejected for spouse), travel book PDF export/download.
4. **Albums** — templates, members, contributions by both spouses, removing contribution does not delete original and returns it to private, cover settings, favorite, export, owner-only delete, archive hides from spouse, delete keeps originals.
5. **Scrapbook** — 100 templates / 30 covers / 100 stickers / 42 frames / 20 capsules / 10 film templates seeded; create with template; private hidden from spouse; third account blocked; add/duplicate/reorder pages; structured save with embedded media and caption; version history; stale baseVersion conflict; page lock conflict; collaborator saves latest version with session; restore version as new version; comments/bookmarks/preview; PDF/JSON exports; PNG export waits for device artifact and completes via upload; page delete and owner-only scrapbook delete; original media preserved.
6. **Timeline/firsts/wedding book** — milestone CRUD/hide/firsts, year filtering, wedding book sections, private memory rejected, export.
7. **Anniversaries/recaps** — default wedding date, custom date, settings, presentation requiring shared memory, recap candidates exclude private memory, submitted private ref dropped, publish visible to spouse.
8. **Capsules** — draft privacy, sealed metadata only, items 403 before due, media blocked until open, due notification delivery via `runMemoryMaintenance`, opening unlocks contents/media, cancel owner-only, cross-couple 404, unlink cancellation and immediate access cut.
9. **Frames/garden** — private memory rejected; shared memory accepted; frame media authorization; edit/remove; garden symbolic notice, revoke clears links; frame/garden delete.
10. **Films/keepsakes/exports** — deterministic timeline preview, JSON export complete, MP4 job honest `requiresDeviceRender`, cancel, keepsake PDF complete + download.
11. **Isolation & maintenance** — unrelated pair blocked from memory/album/scrapbook/capsule/frame resources; expired upload session release; recent-deletion purge after window decrements storage.
12. **Admin studio & least privilege** — analyst forbidden, non-admin couple forbidden, editor overview contains counts not private memory text, template validation/save/publish/update/rollback, entitlements config changes quota, admin endpoints exclude private content.

## Database tests

`database/test/migrations.test.mjs` applies all 23 migrations and all seeds twice, then asserts Phase 7 seed counts, provenance/licence non-empty, home interaction routes, zero fake personal memories, unique page index/reference constraints, storage CHECK, memory visibility CHECK, time capsule status CHECK and FTS5 availability.

## Manual/device verification still required

Automated tests cover server behaviour and pure logic; the following need native device or simulator passes with two accounts and a third unrelated account:

- Image picker → local manipulation → upload sessions → thumbnails/gallery/full-screen; video picker/playback; voice recording permission/recording/playback/waveform.
- Gesture manipulation (drag, pinch resize, twist rotate), snapping guides, undo/redo, autosave, offline local draft/sync, conflict dialog, edit reservation conflict between two devices.
- Both personal themes (Azure Blue / Blossom Pink) light/dark and reduced motion across new screens.
- Screen reader labels, dynamic type, RTL layout, tablet layout.
- Time capsule opening animation, anniversary presentation, film silver preview, keepsake PNG capture via view-shot, download/share via expo-file-system/sharing.
- Push delivery (existing Expo credentials missing), two-device realtime updates.

## Test hygiene notes

- `call` helper parses response as text, producing harmless console warnings on PDF/PNG binary responses in tests; status assertions remain valid.
- Tests run against Miniflare D1/R2/DO/Queue bindings configured in `wrangler.jsonc` and seeded with `memories.sql` included in `vitest.config.ts` and database test seed list.
