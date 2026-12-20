# Academy Worksheets

23 published worksheet definitions (`WORKSHEETS` in `programs.ts`, seeded with typed fields:
text / long_text / choice / number), covering the brief's initial collection: marriage
expectations, shared values, communication preferences, household responsibilities, financial
discussion planner, monthly budget discussion, family boundaries, career planning, appreciation
exercise, newlywed planning, parenting preparation, long-distance planning, Ramadan preparation,
shared goals, annual reflection.

## Privacy model

- Responses default to `visibility='private'` (`academy_worksheet_responses`, UNIQUE per
  user+worksheet). Sharing is an explicit per-worksheet toggle; the spouse reads it only through
  the same owner/couple-scoped reads as journal sharing. Unsharing is immediate.
- Nothing is auto-converted into goals/tasks/budgets. Lessons *offer* related tools (budget
  planner, Together Time, task list, Our Deen) with explicit confirmation before navigation;
  creating records there is always a separate, user-initiated step in those modules.
- Users can edit and re-save responses; export is via the owner's journal export and worksheet
  reads (owner-scoped). Deleting an account cascades responses via FK.

## Mobile

Worksheets screen renders fields from the definition (no per-worksheet UI code), a
share toggle, and a save action. Saving never notifies the spouse automatically; a shared
worksheet becomes visible to them in their own worksheets view.

## Verification

API test: 23 worksheets listed; a private response is invisible to the spouse's worksheets list.
