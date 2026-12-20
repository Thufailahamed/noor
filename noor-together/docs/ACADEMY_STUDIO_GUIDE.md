# Academy Studio Guide (Phase 10.2)

Console section `academy-studio` (`apps/admin/lib/academy-admin.tsx`) backed by
`services/api/src/routes/academy-admin.ts`. Detailed audit: `ACADEMY_STUDIO_AUDIT.md`.

## Functional tabs

1. **Overview** — aggregate counts (lessons/stories/workshops/sources/reviews) and gate/privacy
   summary.
2. **Lessons** — search/status filter; inspect selected lesson; record editorial/religious/
   professional review with note; publish (server re-checks classification gate); create draft
   lesson from structured block JSON (validated server-side with detailed errors); request
   changes; correction reason creates vN+1 and returns to re-review.
3. **Stories & simulations** — list; selected detail shows validation errors/warnings, coverage
   (reachable nodes/choices/endings/paths), review history; edit/validate JSON graph; publish
   gated on validation + approved review; record editorial approval/changes; create draft from
   pasted JSON or starter template (always created as unreviewed draft).
4. **Workshops** — registry with steps/privacy labels; validate selected definition server-side
   (step privacy, assets, sources, review rule). **Inspect/validate only** in this phase; no
   fake editor controls.
5. **Sources & reviews** — source registry with verification status and last_verified; recent
   lesson/immersive review decisions.
6. **Catalog validation** — run domain validation pipeline endpoint and display JSON report.

## Permissions & privacy

`content.read` view/validate, `catalog.manage` create/publish/correct, `content.review` record
reviews. Every mutation audited. Studio endpoints query only catalog/review tables; tests assert
private journal text never appears in overview/story list/detail. Reload/Refresh re-fetches all
tabs; errors displayed with retry and no silent failure.

## Not built / inherited risks

- No drag-and-drop visual builders or in-console live mobile preview; editing uses validated JSON
  over typed schemas (no executable content).
- No workshop create/review/publish UI; no published-story correction version workflow yet.
- Admin token storage remains `sessionStorage` (inherited Phase 8.2 P1-06).
- Next production build/typecheck pass; no browser accessibility/E2E automation run.
