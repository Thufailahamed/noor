# Creative template catalog

Source: `packages/creative/src/templates.ts`, seeded by `scripts/generate-creative-seed.mts` into `database/seeds/creative_studio.sql`.

## Inventory (635 published templates)

| Category | Count |
|---|---|
| scrapbook_page | 150 (100 legacy page templates + 50 new structured pages) |
| scrapbook_cover | 50 (30 legacy covers + 20 new covers) |
| collage | 100 |
| wedding | 50 |
| anniversary | 50 |
| love_card | 50 |
| ramadan | 30 |
| eid | 30 |
| travel | 30 |
| invitation | 30 |
| film | 25 |
| annual_recap | 20 |
| gift | 20 |

Every template carries category/collection, tags, supported dimensions/media types, editable placeholders, required/optional assets, typography presets, palette, layout constraints, animation defaults, procedural preview metadata, licensing (`provenance`, `license`, commercial use, future-Plus entitlement label), publication status, engine descriptor, version and position.

## Engines

- `design`: cards, invitations, covers, posters, gifts and seasonal designs built with `buildDesignDocument`.
- `collage` / `magic`: layouts over user-selected photos using deterministic layout arithmetic.
- `scrapbook_legacy`: conversion of the original 100 Phase 7 page templates into schema-v2 layers.
- `film`: points to one of the 25 pure film templates in `packages/creative/src/film.ts`.
- `gift` / `annual`: carries archetype or annual configuration.

## Entitlements

Templates are labelled `free` or `plus_future` for future planning only. No purchase is required or processed in this phase; every published template is instantiable in the current build.

## Instantiation

`POST /creative/templates/:key/instantiate` and `POST /creative/projects` (with `templateKey`) instantiate editable documents while recording `metadata.template = { key, version, category }`. Version mismatches on project creation return `template_version_mismatch`.

## Admin lifecycle

Admin endpoints in `creative-admin.ts` support create/update draft, status changes (draft/published/archived), version snapshots in `creative_template_versions`, rollback as a new draft version and synthetic-placeholder preview. Publishing/rollback/save actions are audited. Tested template versioning, rollback, provenance and publication checks are in `services/api/test/creative.test.ts` and `database/test/migrations.test.mjs`.
