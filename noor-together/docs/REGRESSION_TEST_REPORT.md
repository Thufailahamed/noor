# Regression Test Report (Phase 8.2)

All pre-existing suites were re-run after 8.2 changes (same commands as baseline):

| Suite | Baseline | After 8.2 fixes |
| --- | --- | --- |
| API (`services/api`) | 16 files / 205 tests | **16 / 205 pass** |
| Mobile (`apps/mobile`) | 11 / 56 | **11 / 56 pass** |
| Life package | 2 / 49 | **2 / 49 pass** |
| Deen package | 2 / 20 | **2 / 20 pass** |
| Memories package | 1 / 13 | **1 / 13 pass** |
| Creative package | 1 / 29 | **1 / 29 pass** |
| Typecheck mobile/API/life/types/design-tokens/localization | clean | **clean** (mobile re-verified after gallery/duas edits) |
| Expo export iOS+Android | (Phase 8.1: ~11MB) | **pass, 11 MB Hermes each** |
| Admin `next build` | pass (prior phases) | **pass** |

## Intentional behaviour changes (tests updated accordingly)

- `resolvePalette('auto', *)` → `'ocean'` for all roles. `design.test.ts` updated;
  contrast loop unchanged and passing. Users with stored `auto`+wife role flip to Azure
  Blue (manual re-pick available). This is the §8 correction, not a regression.
- `AyahDto` gained required `basmalah` field (additive on the wire). Producers updated
  (`mapAyahs`, `verifiedPassage`); mobile reader renders it. No test constructed AyahDto
  literals that broke (de en package tests pass).
- Finance aggregates exclude non-display/non-budget currencies and report exclusions
  (additive response fields). Single-currency tests unaffected (all pass).
- PATCH currency change now returns 400 (transactions/savings/budgets). No existing test
  relabelled currency.
- Automation tick emission IDs changed (`…:t{T}` suffix) and celebration matching now
  honours `daysBefore`. No existing test referenced old IDs directly (phase81 passes).
- Calendar: removed participants lose details access even on shared-visibility events.
  Existing life tests pass; add the dedicated regression test (see E2E report).

## Previous-phase features (§73 checklist)

Realtime hints, pairing/unlink, games engine, connect/messaging, salon/home scene,
entitlements, notifications: covered by the same 205 API tests + 56 mobile tests above —
all pass. No 8.2 change touched game rules, home scene rendering, or entitlement
calculation. Device-level regression (simulator goldens) remains outstanding from prior
phases and was not run in 8.2 either.

## Environment caveat

Global `pnpm` shim on this machine is broken; suites were run via repo-local
`node_modules/.bin/vitest|tsc` (equivalent commands). Wrangler dry-run not re-run
(binary unavailable). See BUILD_VERIFICATION_REPORT.md.
