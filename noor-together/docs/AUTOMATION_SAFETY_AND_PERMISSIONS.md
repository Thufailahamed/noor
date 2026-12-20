# Automation Safety and Permissions

Automation safety is enforced in three places: schema/validation, runtime evaluation and execution gating.

## Permission model
Permissions are derived from triggers and actions:
- `read:own` / `read:shared`
- `write:own_tasks` / `write:own_reminders`
- `write:shared_tasks`, `write:calendar_draft`, `write:project`, `write:financial_draft` (sensitive for shared rules)
- `write:shopping_list`, `write:meal_suggestion`, `write:activity_inbox`

Sensitive shared permissions require explicit spouse approval. When a rule is created or edited with shared sensitive permissions, those permissions start pending. A pending permission blocks execution (simulation reports it would not run) until the spouse approves through `/life/automation/rules/:id/permissions/approve`. Non-sensitive shared permissions and own permissions are granted automatically.

## Confirmation gates
Actions flagged `requiresConfirmation` (draft calendar event, project milestone update, draft recurring expense) and task assignments to the spouse create a `pending_confirmation` execution requiring explicit confirmation. Tasks assigned to the spouse become an assignment request the spouse can accept or decline.

## Loop and volume controls
Default execution policy bounds actions per rule, chain depth, daily executions and cooldown. Execution uniqueness is enforced on `(couple_id, rule_id, event_id, rule_version)`. A single domain event chain cannot loop indefinitely; the hourly/daily cron drains leftover outbox entries in bounded batches.

## Reversibility
Supported generated records store undo metadata (created entity type/id). Undo archives/removes only automation-created records and reports steps it cannot reverse automatically. Calendar drafts and financial drafts are never activated automatically.

## Privacy
Triggers for shared rules read only explicitly shared records. Private records never trigger shared rules. Realtime events carry IDs/status flags only. Execution history omits private payloads.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
