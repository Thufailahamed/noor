# Academy Content Review Workflow

Implemented in `services/api/src/routes/academy-admin.ts` and Academy Studio.

## Flow

1. **Create draft** — `POST /admin/academy/lessons` (`catalog.manage`). Blocks are validated with
   `validateLessonBlocks` (422 on invalid); source ids must exist in the registry; duplicate
   course+slug is rejected (409) so revisions go through corrections.
2. **Review** — `POST /admin/academy/lessons/:id/review` (`content.review`) records
   editorial/religious/professional decisions (`approved` / `changes_requested` / `rejected`)
   with reviewer and note. Approval updates the matching review column
   (`editorial_approved` / `scholarly_approved` / `professionally_reviewed`) and moves the lesson
   to `in_review`; `changes_requested` moves it to `correction_required`.
3. **Publish** — `POST /admin/academy/lessons/:id/publish` (`catalog.manage`) re-checks everything:
   editorial approval always; scholarly approval + ≥1 source for religious classification;
   professional review for professional classification. Blockers return 422 with reasons.
   DB triggers independently abort any SQL-level publish without approved review.
4. **Correct** — see `ACADEMY_CONTENT_CORRECTIONS.md`.
5. **Audit** — every create/review/publish/correct writes an `audit_logs` row. Reviewer notes are
   admin-only; learners never see internal notes.

## Permissions

`content.read` lists/views, `catalog.manage` creates/publishes/corrects, `content.review` records
review decisions. Content admins cannot read private user journals/reflections/answers through
any Academy Studio endpoint — those tables are never queried by admin routes.

## Verification

API integration test "Academy Studio admin gate": draft invisible to learners → publish blocked
(422) → editorial approval → publish succeeds → invalid blocks rejected (422) → non-admin 403 →
overview JSON contains no private journal text.
