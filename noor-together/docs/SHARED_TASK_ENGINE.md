# Shared Task Engine

## Behaviour
- Personal (`scope='personal'`, default private) and shared (`scope='shared'`, default shared) tasks.
- Views: today, upcoming, all, completed, board, category and assignee filters; pagination via limit/cursor.
- Fields: title, description, notes, category, priority, due date/timestamp, reminder timestamp, list, recurrence (daily/weekly/monthly/yearly + interval + count), parent recurrence link, position, checklist, attachments API, completion history, optimistic `version`.
- Assignment by agreement: assigning your spouse creates a `task_assignments` request (`status='requested'`) and an activity inbox item; they accept (sets assignee) or decline. No gender-based assignment and no automatic assignment.
- Completing a recurring task writes completion history and creates the next occurrence with the same checklist and recurrence. Conflicts on `baseVersion` return `409 version_conflict`.
- Comments and checklist items are authorized against the task's visibility. Private tasks are invisible to the spouse (404 on direct access).
- Shared task events publish IDs only; private tasks are not broadcast.

## Reuse and limits
Reuses the existing `shared_tasks` table via additive columns; no duplicate task table. Board view currently returns open/in-progress items via the API view filter; completed tasks are shown under the completed view. Attachments UI is API-ready but not yet exposed on mobile.
