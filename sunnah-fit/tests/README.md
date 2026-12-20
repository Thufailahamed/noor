# Cross-cutting tests

Unit and integration tests currently live next to the code they verify:

- `packages/*/test/*.test.ts` — pure domain logic, validation, AI, API client, config
- `apps/mobile/test/*.test.ts` — persistence, dev isolation, sync queue, subscription preview, scanner/coach services, dashboard aggregation
- `apps/api/test/api.test.ts` — real workerd + D1 integration tests (25)

Run everything from the repository root:

```bash
pnpm test
```

This directory is reserved for future cross-app contract and device-farm suites. The committed mobile E2E smoke flow lives at `apps/mobile/.maestro/smoke.yaml` and was executed successfully on an iPhone 17 Pro (iOS 26.5) simulator during Phase 1 verification (including a cold restart to confirm onboarding completion and local data persisted).
