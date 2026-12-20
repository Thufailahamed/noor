# Hajj and Umrah planning

## Shared planner

- `pilgrimage_goals` (extended Phase 3 table) stores couple plans with kind (`hajj`/`umrah`), title, target year/date, status (`planning`/`ready`/`completed`/`archived`), notes and checklist.
- Checklist items support owner roles `shared`, `mine`, `partner`. Personal items (`mine` stored as the creator's user id) are filtered out for the spouse server-side. Updates merge hidden personal items so a spouse's edit cannot delete the other person's private checklist.
- `GET /deen/pilgrimage` returns plans, published guides (none currently), pending guide titles, relevant published duas, and official links (Saudi Ministry of Hajj and Umrah https://www.haj.gov.sa and Nusuk https://www.nusuk.sa) with explicit advice to verify current official requirements.
- `POST /deen/pilgrimage/plans`, `PATCH /:id`, `DELETE /:id` are couple-scoped and publish `deen.pilgrimage.plan.updated` (id only).

## Reviewed pilgrimage guide

`islamic_content` supports `content_type='pilgrimage_guide'`. The publication gate requires `scholarly` approval and a D1 trigger blocks publication with any other approval kind. No scholar-reviewed guide is seeded, so the guide list is empty and the UI states that drafts remain unpublished. No ritual steps, duas or historical details were invented.

## Pilgrimage savings

- `deen_savings_goals` (kind, title, target_minor, currency, target_date) and `deen_savings_contributions` (amount, optional note, visibility `private` default).
- `GET /deen/pilgrimage/savings` returns shared total only from contributions explicitly marked `shared`; individual contributions marked private are excluded from the spouse's view and from the shared total. Each user sees their own personal total.
- Manual entries only: no bank connections, no banking credentials, no money movement. Integration points for Phase 8 shared life management are documented in `CHARITY_PLANNING.md`.

## Mobile

`PilgrimageScreen` and `SavingsScreen` provide create plan, checklist add/toggle/delete, official resource links, savings goals and private/shared contributions.
