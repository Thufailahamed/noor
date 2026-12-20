# Creative Studio admin

Location: `apps/admin/lib/creative-admin.tsx`, wired into `sections.ts` and `section-view.tsx` as:

- **Creative Studio overview** (`creative-overview`, permission `overview.read`): aggregate template counts by category/publication, asset/collection totals, anonymised project/film/export/job counts by status. No private couple content.
- **Creative Studio templates, assets & collections** (`creative-studio`, read permission `content.read`; mutations need `catalog.manage`).

## Capabilities

- Filter/search templates by query/category/status with pagination; inspect template detail (supported dimensions/media, asset links, engine) and version history; preview synthetic placeholder document (server `preview` endpoint is explicitly synthetic only).
- Save or update draft templates with original provenance and licence fields; publish/unpublish/archive; rollback any stored version as a new draft version (history retained). Mutations are audited with `creative.template.*` actions and version snapshots in `creative_template_versions`.
- Browse/search original asset metadata; create/update asset metadata with provenance/licence; toggle publication.
- Browse/create/update asset collections and membership.

## Verification

- Admin TypeScript check passes and `next build` production build succeeds (Next.js 16.5.1 Turbopack, 3 routes).
- Server admin routes are covered partly by API tests (overview aggregate counts and metadata endpoints, permission checks); the admin UI itself has no browser automation test and was not interacted with in a browser in this environment.

## Limits

- The create-template form in admin creates valid design/gift/film-engine templates with representative defaults; it does not expose every engine tuple field (e.g., multi-dimension editing, arbitrary custom engine JSON, document layout JSON editing). Advanced template editing still happens via API or seed code.
- No scheduled publication, content-review queue workflow, or asset preview rendering in admin.
