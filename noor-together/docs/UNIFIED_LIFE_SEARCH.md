# Unified Life Search

Unified search provides one authorized search across calendars, tasks, shopping lists, recipes, projects, goals, travel, inventory, documents, financial metadata, planning templates and automation rules.

## Search behavior
`GET /life/search?q=&types=` requires query length >=2 and filters strictly by ownership/visibility coupling rules per entity:
- shared records or owned records only,
- masked spouse calendar entries never expose titles,
- private documents/finances/automation rules remain invisible to the spouse,
- surprise celebrations/gifts remain creator-only,
- search results show type, title, subtitle, route and visibility, never private excerpts the viewer cannot access.

Ranking (`rankSearchResults`) is deterministic: exact/title prefix matching, recency/recent search boosts and stable tie-breaks. `GET/DELETE /life/search/recent` stores up to 10 recent queries privately per user. Search history never stores sensitive body content.

## Mobile
`future/search` provides text input, type chips, result cards and recent query chips. No external search service or LLM is used.

Domain logic lives in `packages/life/src`, API routes in `services/api/src/routes/life-*.ts`, validation in `packages/validation/src/life.ts`, D1 tables in `database/migrations/0026_intelligent_life.sql` and deterministic seed data in `database/seeds/intelligent_life.sql`. Mobile screens live in `apps/mobile/src/features/life/intelligent*.tsx` and are registered in the Journey `future` module.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
