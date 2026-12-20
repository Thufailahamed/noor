# Intelligent Life Privacy Architecture

Phase 8.1 maintains privacy-by-default across all new modules.

## Core rules
1. **Authorization at read time.** Every query filters by couple and ownership/visibility. Cross-module links re-check access through `authorizeResource` and omit unauthorized titles/routes (`restrictedResourceCount`).
2. **Private-by-default new records.** Forecast snapshots, calculator presets, scenarios (unless explicitly shared), emergency contacts/records, automations (personal or shared), quick notes, evening reflections, comanage preferences and search history default private/owner-only.
3. **Surprise protection.** Celebrations/anniversaries/gifts with `surprise=1` are forced private to creator and excluded from spouse lists, dashboards, search, exports, digests, notifications, realtime and admin counts. Surprise cannot be switched to shared without turning surprise off.
4. **No private leakage via realtime.** New realtime events carry IDs/status/version only. Mobile only uses them to invalidate `['life']` queries; authorized REST reads apply visibility. Masked availability/calendar entries never include titles or descriptions.
5. **Neutral notifications and digests.** Morning/evening notification previews and daily/weekly digests contain counts only — no titles, amounts, religious activity, relationship notes or names.
6. **No surveillance or scoring.** No location tracking, spouse surveillance, relationship/religious scoring, contribution ranking or inferred availability from private activity. Explicit availability windows only.
7. **No external processing.** Automation/scheduling/briefing/parser/recommendations/forecast all run in process with deterministic rules; queries are never sent to external AI/search providers.
8. **Admin isolation.** Admin endpoints expose catalog definitions, counts and validation only; no couple automations, budgets, projects, celebrations, emergency records or family data. All admin mutations are audited with existing permissions.
9. **Automation permissions.** Sensitive shared-rule permissions require spouse approval; pending rules/versions do not execute. Assigning work to spouse requires their acceptance.
10. **Honest limitations.** No new E2EE claim; D1 at-rest encryption depends on Cloudflare, admin tokens remain sessionStorage, native device QA and external security audit are outstanding.

See [AUTOMATION_SAFETY_AND_PERMISSIONS.md](AUTOMATION_SAFETY_AND_PERMISSIONS.md) and `docs/OUR_LIFE_PRIVACY_ARCHITECTURE.md`.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
