# Intelligent Daily Planner

The daily planner creates a chronological timeline from authorized calendar events, tasks, meals, routines, reminders and user-created time blocks, and can suggest a flexible schedule without touching fixed appointments.

## Preferences
Per-user `life_planner_preferences`: time zone, working hours, planning hours, quiet hours, weekday availability, buffer minutes, minimum notice and whether to hide optional suggestions. Read/update via `GET/PATCH/PUT /life/planner/preferences`.

## Daily timeline
`GET /life/planner/daily?date=YYYY-MM-DD` returns time zone, fixed events (authorized own/shared; masked spouse events appear as busy without titles), flexible tasks, meal/routine/reminder items and accepted time blocks, plus counts and assumptions.

## Suggestions
`POST /life/planner/daily/generate` builds a deterministic suggestion using working/planning hours, quiet hours, buffers and notice. Suggestion items include fixed/flexible classification, start/end, reason and assumptions. Tasks that cannot fit are listed as unscheduled with reasons. `POST /life/planner/daily/accept` creates personal `planner_time_blocks` for accepted flexible items only; fixed appointments are never modified. `DELETE /life/planner/daily/suggestion?date=` discards/hides a suggestion.

## Time blocks and reorder
Create/edit/cancel personal flexible blocks (`/life/planner/time-blocks`). Moving a fixed block requires explicit confirmation. `POST /life/planner/reorder` allows moving flexible timeline items earlier/later and refuses fixed appointments or overlapping violations.

## Limitations
The planner is suggestion-only and deterministic; it does not solve global optimization, does not read private spouse event titles and does not auto-reschedule tasks without user action.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
