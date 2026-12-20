# Intelligent Life Security Notes

Security follows existing NOOR Together authentication/session/couple guards. New routes use `requireUser`, `requireCouple()` and admin permission middleware. Validation uses Zod schemas appended in `packages/validation/src/life.ts`. Body sizes inherit global JSON limits. Rate limits inherit global API limits.

Key checks: cross-couple isolation tests in `phase81.test.ts`; private/surprise isolation for celebrations/gifts/anniversaries; sensitive shared automation permission approval; simulation no-op; template apply and undo safety; idempotent outbox executions; dependency cycle rejection; foreign keys enforced in migration; admin restricted analyst role cannot mutate templates.

Outstanding: external security review, penetration test, load test, admin token storage hardening, E2EE evaluation, dependency audit.

---

Phase 8.1 implementation note: deterministic/local processing only, additive schema `0026_intelligent_life.sql`, no routine LLM inference and no autonomous booking, payment or purchase. See [PHASE_8_1_REPORT.md](PHASE_8_1_REPORT.md) for verification evidence and limitations.
