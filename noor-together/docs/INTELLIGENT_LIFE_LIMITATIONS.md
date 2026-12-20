# Intelligent Life Limitations

- No native iOS/Android device or simulator QA, screenshots or recordings were produced in this session.
- No production load tests (1k–500k couples), Cloudflare telemetry, external security audit, penetration test or accessibility audit were performed.
- All new mobile screens are English-only; the 10 prepared locales fall back to English. No human translation.
- Automation execution has synchronous bounded dispatch for immediate UX plus cron drain; there is no durable queue-based exactly-once guarantee beyond idempotency keys, and high-volume burst behaviour is untested.
- Scheduler/templates are deterministic heuristics, not optimal solvers. Planner does not auto-apply suggestions. Find Time Together is bounded to search ranges/durations.
- Finance forecast/scenarios/calculators are illustrative estimates with zero default return and no live rates/tax/investment modelling; not financial advice.
- Grocery/meal suggestions use static recipe/ingredient metadata and explicit preferences; no barcode provider, external recipe source, nutritional/medical validation or guaranteed allergen/halal certification.
- No bank/payment/booking/purchase integrations exist anywhere; automation excludes these actions by design.
- Emergency reference is informational only and not an emergency response service; no offline sync guarantee beyond app cache.
- No E2EE for new records; D1 at-rest encryption depends on Cloudflare. Admin tokens remain sessionStorage from earlier phases.
- Legacy Ramadan Kitchen recipe catalog remains separate; non-shopping offline sync remains API-ready only; no PDF export for annual planning book/scenarios.
- Realtime new event types are covered by types/tests but two-device websocket behaviour was not manually verified.
- Documentation regenerated for schema/registry from code; API_REFERENCE.md may lag until regenerated from a running API instance with openapi output.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
