# Automation Templates

The seed ships 58 original automation templates across 12 categories, generated deterministically by `scripts/generate-intelligent-life-seed.mts` into `database/seeds/intelligent_life.sql`.

Categories cover household rhythms, meals and groceries, shopping, finances, planning, tasks, calendar, projects, maintenance, family, celebrations and travel.

Each template includes key, category, title, description, suggested scope, trigger type/config, optional condition AST, one or more safe actions, execution policy, original art metadata, provenance and license, and a version.

Templates are published catalog entries. Installation copies the definition into a new paused personal/shared rule (`POST /life/automation/templates/:key/install`); editing the rule creates a snapshot and permission checks apply. Installing always creates paused rules by default even if a caller asks for enabled, and returns the created rule including permission state.

Admins manage templates through `GET/POST /admin/life/automation-templates` and `POST /admin/life/automation-templates/:key/status` (draft/in_review/published/archived) with validation, version snapshots and audit records. Private couple rules never appear in admin endpoints.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
