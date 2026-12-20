# Intelligent Life Admin Console

Admin section `life-intelligent` ("Intelligent Life studio") is added to the Next.js console with permission `content.read` for viewing and `catalog.manage` for mutations.

## UI capabilities
- Aggregate counts from `/admin/life/overview` (intelligent artwork, automation templates, planning templates, routine/project/celebration templates, ingredients, calculators) plus existing Phase 8 overview cards.
- Registry display and synthetic automation definition validation via `/admin/life/automation/validate`.
- Automation template publish/archive actions.
- Planning template publish/archive and rollback-as-draft with key/version input.
- Ingredient dictionary list and add form.
- Financial calculator definitions with publish/archive actions.
- Read-only views of autopilot routines, project templates and celebration templates.

## Isolation and audit
Admin endpoints expose catalog definitions/counts only. All mutations require admin permission and are audited through existing `audit_logs`; version snapshots use existing `life_admin_versions`. No private couple automations, budgets, projects, celebrations, emergency contacts or family records are returned. Existing `life-overview` preserves `artworkTotal = 340` and adds `intelligentArtworkTotal = 360`.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
