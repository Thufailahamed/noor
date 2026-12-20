# Creative Studio testing guide

Run from the repository root unless noted:

```sh
# Creative engine (29 tests)
cd noor-together/packages/creative && ../../../node_modules/.bin/vitest run

# API integration (14 files / 180 tests; 6 Phase 7.1 tests in test/creative.test.ts)
cd noor-together/services/api && ./node_modules/.bin/vitest run
# just Creative Studio:
cd noor-together/services/api && ./node_modules/.bin/vitest run test/creative.test.ts

# Database migrations + seeds (9 tests)
cd noor-together && node --test database/test/migrations.test.mjs

# Mobile tests (9 files / 48 tests)
cd noor-together/apps/mobile && ../../../node_modules/.bin/vitest run

# Typechecks (root binaries)
node_modules/.bin/tsc -p noor-together/packages/creative/tsconfig.json
node_modules/.bin/tsc -p noor-together/services/api/tsconfig.json
node_modules/.bin/tsc -p noor-together/apps/mobile/tsconfig.json --noEmit
cd noor-together/apps/admin && ../../../node_modules/.bin/tsc -p tsconfig.json --noEmit

# Admin production build
cd noor-together/apps/admin && ./node_modules/.bin/next build
```

## What the Creative Studio tests cover

- **Engine**: normalization/limits, legacy conversion, layer ops, snapping/alignment/group, transforms, aspect adapters, history, interactive object authorization/sealed sanitization/reading plan, image parameters/masks/frames, print geometry/validation/PDF assembly, 100 collage layouts + Magic Layouts determinism, 25 film templates/timeline/scrubbing/audio rules/composition/export planning, 8 gifts visibility/validation, cards/invitation policies, Memory Room/Globe/Cinema helpers, template catalog counts/provenance, rendering plans.
- **API**: template discovery/favourites/search, assets/collections, blank/template instantiate, project CRUD/folders/restore/delete, document/page saves, optimistic conflicts, page edit locks between spouses, versions/preview/restore/duplicate, comments, page add/reorder, export job lifecycle/cancel/retry/security, print project specs/PDFs from JPEG pages/rejection of PNG or stolen media, gift sealed scheduling/delivery/send/open/cancel/delete/media access/unlink cancellation, film timeline save/media authorization/Quran audio rule/private switch/scene edit/reorder/JSON manifest/MP4 job security/cinema sessions/reactions/memory link, outsider isolation and admin aggregates/metadata/versions/rollback.
- **Mobile**: all 12 new screens registered with copy/feature/components/links; copy avoids competitor names, E2EE/score claims; film/card honesty statements.

## If you add features

Add pure logic tests in `packages/creative/test`, route tests in `services/api/test/creative.test.ts` (include an outsider/private check), and update `manifest.ts`, `journey.tsx`, `en.ts` and `apps/mobile/test/creative.test.ts` for new screens. Regenerate seeds if catalog data changes and rerun the database tests.
