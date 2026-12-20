# Academy Studio Audit (Phase 10.2)

## Before

- Single page with count cards, lesson table, browser `prompt()` correction reason and story
  JSON validation textarea. No story creation/review/publish UI, coverage view, workshop/source/
  review listings or catalog validation. Error responses from API did not expose details in UI.
  Advertised imprecise "visual builder writes same schema" note while no builder existed.

## After (functional workspace, desktop-oriented, tabbed)

- **Overview:** counts for lessons/stories/workshops/sources/reviews plus gate summary and
  privacy boundary statement.
- **Lessons:** search/status filter; row selection opens review panel with review type
  (editorial/religious/professional), note, Approve/Request changes, Publish with server gate
  re-check (blockers returned as error), correction reason input for published lessons that
  creates a new version and routes to re-review. Draft lesson form with structured block JSON
  template (server validates every block); no placeholder buttons.
- **Stories & simulations:** list; select loads detail with validation errors/warnings, node &
  choice coverage, endings/paths, review history. Textarea loads current definition for
  validation/formatting, can create a new draft from pasted JSON or starter template (server
  validates graph; force draft), record editorial approval/changes, publish through gate.
- **Workshops:** registry list with step privacy labels; Validate selected definition via
  server endpoint showing errors/warnings. **Not an editor** — label states definitions are
  versioned/seeded catalog data in this phase; no fake controls.
- **Sources & reviews:** source registry table with verification status/last_verified and recent
  lesson/immersive review decisions (metadata only).
- **Catalog validation:** runs `GET /admin/academy/content-validation` (domain pipeline) and
  displays machine-readable JSON report.

## Backend endpoints added

`GET /admin/academy/content-validation`, `GET /admin/academy/stories`,
`GET /admin/academy/stories/:key`, `POST /admin/academy/stories`, `POST /admin/academy/stories/:key/review`,
`GET /admin/academy/sources`, `GET /admin/academy/reviews`, `GET /admin/academy/workshops`,
`POST /admin/academy/workshops/validate` (plus existing lessons/review/publish/correct/story
validate/publish). All require admin role + permission (`content.read` /`catalog.manage` /
`content.review`), all mutations audited, no private learner tables queried.

## Tests & verification

- API mastery test admin flows: broken story create 422, valid draft create 201, detail coverage
  valid, private journal text absent from detail/list, publish blocked before review 422, review
  approval 200, publish 200 and learner-accessible; non-admin endpoints 403; lesson Studio flow
  existing test still passes; workshop validation test passes; content-validation report valid.
- Admin TypeScript typecheck + Next production build pass (`next build`).
- Database tests verify lesson/story/workshop publish triggers.

## Remaining gaps / risks

- No visual drag-and-drop lesson/story/workshop builder or live mobile preview iframe; block
  editing is JSON over the validated typed schema (no executable content).
- No story version bumping/correction endpoint beyond draft edit workflow; published stories
  cannot be corrected from Studio yet (add story correction workflow in later phase).
- No workshop create/edit/review/publish workflow; only inspect + validate.
- Admin audio/visual Studio QA and accessibility checks not run in browser/device.
- Inherited Phase 8.2 P1: admin tokens remain in `sessionStorage` (needs httpOnly cookie auth).
