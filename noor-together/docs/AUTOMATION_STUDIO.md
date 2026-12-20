# Automation Studio

Automation Studio lets a spouse build bounded personal or shared household rules: *When something happens, if conditions fit, do one or more safe actions*.

## Supported triggers (18)
Scheduled once, scheduled recurring, task created, task completed, calendar event approaching, meal plan updated, shopping item completed, pantry quantity updated, bill due approaching, shared expense recorded, savings contribution recorded, goal milestone completed, trip confirmed, document expiration approaching, household item added, maintenance date approaching, project milestone updated, celebration approaching.

## Supported actions (12)
Create task, create draft calendar event, create reminder, add shopping item, create checklist, update authorized project milestone, generate meal plan suggestion, generate planning summary, add to activity inbox, suggest shared activity, create draft recurring expense, open planning workflow.

## Studio behavior
- Templates (58 across 12 categories) install paused as a draft copy; users review simulation before enabling.
- Rule builder in mobile (`future/automation`) supports choosing trigger/action, naming, main config value and enable state.
- API supports create/read/update/duplicate/pause/resume/delete, permission approval, simulation/test, execution history, confirm/cancel/undo and manual outbox processing.
- Editing a rule creates a version snapshot and re-checks sensitive shared permission approval.
- Execution history is human-readable and stores no private payload dumps.

## Explicitly excluded
Arbitrary executable code, scripts, webhooks, external messages, payments, purchases, bookings, deletes of user records, and actions based on private spouse data. See [AUTOMATION_SAFETY_AND_PERMISSIONS.md](AUTOMATION_SAFETY_AND_PERMISSIONS.md) and [AUTOMATION_TEMPLATES.md](AUTOMATION_TEMPLATES.md).

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
